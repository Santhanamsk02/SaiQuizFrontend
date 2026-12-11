/**
 * SQL Result Comparison Engine
 *
 * Compares PostgreSQL query results against expected outputs with full support for:
 * - Column names & column ordering
 * - PostgreSQL data types (integers, bigints, floats, numeric/decimal, booleans, dates, JSON/arrays)
 * - Explicit NULL vs empty-string/zero distinction
 * - Duplicate rows (multiset / bag equality)
 * - Decimal precision tolerance
 * - Ordered (ORDER BY) vs unordered multiset comparison
 * - Empty result sets (including column schema validation)
 * - Multiple result sets
 */

const NUMERIC_OIDS = new Set([20, 21, 23, 700, 701, 1700]);
const BOOL_OIDS = new Set([16]);
const DATE_OIDS = new Set([1082]);
const TIMESTAMP_OIDS = new Set([1114, 1184]);

const NUMERIC_STRING_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const INTEGER_STRING_RE = /^[+-]?\d+$/;

function isPlainObject(val) {
  return val !== null && typeof val === "object" && !Array.isArray(val) && !(val instanceof Date);
}

function tryParseNumeric(val, dataTypeID, peerValue) {
  if (typeof val === "number") {
    return Number.isFinite(val) ? { isNum: true, num: val, raw: String(val) } : { isNum: false };
  }
  if (typeof val === "bigint") {
    return { isNum: true, num: Number(val), bigInt: val, raw: val.toString() };
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    const isNumericColumn = dataTypeID != null && NUMERIC_OIDS.has(dataTypeID);
    const peerIsNumber = typeof peerValue === "number" || typeof peerValue === "bigint";
    if ((isNumericColumn || peerIsNumber) && NUMERIC_STRING_RE.test(trimmed)) {
      const num = Number(trimmed);
      if (Number.isFinite(num)) {
        const bigInt = INTEGER_STRING_RE.test(trimmed) ? BigInt(trimmed) : undefined;
        return { isNum: true, num, bigInt, raw: trimmed };
      }
    }
  }
  return { isNum: false };
}

function normalizeDateString(val, dataTypeID) {
  if (val instanceof Date) {
    const iso = val.toISOString();
    return dataTypeID != null && DATE_OIDS.has(dataTypeID) ? iso.slice(0, 10) : iso;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (dataTypeID != null && DATE_OIDS.has(dataTypeID)) {
      const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
      if (match) return match[1];
    }
    if (dataTypeID != null && TIMESTAMP_OIDS.has(dataTypeID)) {
      return trimmed.replace("T", " ").replace(/Z$/, "");
    }
  }
  return null;
}

/**
 * Compare two individual SQL cell values with type awareness.
 */
export function valuesEqual(actualVal, expectedVal, options = {}) {
  const { epsilon = 1e-5, dataTypeID = null } = options;

  const actualNull = actualVal === null || actualVal === undefined;
  const expectedNull = expectedVal === null || expectedVal === undefined;

  if (actualNull || expectedNull) {
    return actualNull === expectedNull;
  }

  // Booleans
  if (typeof actualVal === "boolean" || typeof expectedVal === "boolean") {
    if (typeof actualVal === "boolean" && typeof expectedVal === "boolean") {
      return actualVal === expectedVal;
    }
    if (dataTypeID != null && BOOL_OIDS.has(dataTypeID)) {
      const normActual = actualVal === true || actualVal === "t" || actualVal === "true";
      const normExpected = expectedVal === true || expectedVal === "t" || expectedVal === "true";
      return normActual === normExpected;
    }
    return false;
  }

  // Dates / Timestamps
  if (
    actualVal instanceof Date ||
    expectedVal instanceof Date ||
    (dataTypeID != null && (DATE_OIDS.has(dataTypeID) || TIMESTAMP_OIDS.has(dataTypeID)))
  ) {
    const dA = normalizeDateString(actualVal, dataTypeID);
    const dB = normalizeDateString(expectedVal, dataTypeID);
    if (dA !== null && dB !== null) {
      return dA === dB;
    }
  }

  // Numeric / Decimal / Integer / BigInt
  const numA = tryParseNumeric(actualVal, dataTypeID, expectedVal);
  const numB = tryParseNumeric(expectedVal, dataTypeID, actualVal);
  if (numA.isNum && numB.isNum) {
    if (numA.bigInt !== undefined && numB.bigInt !== undefined) {
      return numA.bigInt === numB.bigInt;
    }
    // Compare decimal strings accurately when both are large or exact decimals
    if (
      Math.abs(numA.num) > Number.MAX_SAFE_INTEGER ||
      Math.abs(numB.num) > Number.MAX_SAFE_INTEGER
    ) {
      return numA.raw === numB.raw;
    }
    return Math.abs(numA.num - numB.num) <= epsilon;
  }

  // Arrays (PostgreSQL arrays or JSON arrays)
  if (Array.isArray(actualVal) && Array.isArray(expectedVal)) {
    if (actualVal.length !== expectedVal.length) return false;
    return actualVal.every((item, idx) => valuesEqual(item, expectedVal[idx], { epsilon }));
  }

  // Plain Objects (JSON / JSONB)
  if (isPlainObject(actualVal) && isPlainObject(expectedVal)) {
    const keysA = Object.keys(actualVal).sort();
    const keysB = Object.keys(expectedVal).sort();
    if (keysA.length !== keysB.length) return false;
    return keysA.every(
      (k, idx) =>
        k === keysB[idx] && valuesEqual(actualVal[k], expectedVal[k], { epsilon })
    );
  }

  // Strings and fallback
  if (typeof actualVal === "string" && typeof expectedVal === "string") {
    return actualVal === expectedVal;
  }

  return Object.is(actualVal, expectedVal);
}

/**
 * Produce a canonical string key for a normalized value so unordered rows can be
 * sorted deterministically while preserving duplicates, NULLs, and decimal equivalence.
 */
function canonicalCellKey(val, dataTypeID = null, decimalScale = 5) {
  if (val === null || val === undefined) return "NULL:";

  if (typeof val === "boolean") {
    return `BOOL:${val ? "1" : "0"}`;
  }

  if (
    val instanceof Date ||
    (dataTypeID != null && (DATE_OIDS.has(dataTypeID) || TIMESTAMP_OIDS.has(dataTypeID)))
  ) {
    const d = normalizeDateString(val, dataTypeID);
    if (d !== null) return `DATE:${d}`;
  }

  const numInfo = tryParseNumeric(val, dataTypeID, typeof val === "number" ? val : 0);
  if (numInfo.isNum) {
    if (numInfo.bigInt !== undefined) {
      return `NUM:${numInfo.bigInt.toString()}`;
    }
    const factor = 10 ** decimalScale;
    const quantized = Math.round(numInfo.num * factor) / factor;
    return `NUM:${quantized.toFixed(decimalScale)}`;
  }

  if (Array.isArray(val)) {
    return `ARR:[${val.map((v) => canonicalCellKey(v, null, decimalScale)).join(",")}]`;
  }

  if (isPlainObject(val)) {
    const entries = Object.keys(val)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalCellKey(val[k], null, decimalScale)}`);
    return `OBJ:{${entries.join(",")}}`;
  }

  return `STR:${String(val)}`;
}

function canonicalRowKey(row, fields = [], decimalScale = 5) {
  return JSON.stringify(
    row.map((cell, idx) => canonicalCellKey(cell, fields[idx]?.dataTypeID ?? null, decimalScale))
  );
}

/**
 * Normalize an array-of-objects or array-of-arrays expected row list into array-of-arrays
 * aligned to column order.
 */
export function normalizeRowsToMatrix(rows, columns = []) {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    if (Array.isArray(row)) {
      return row;
    }
    if (isPlainObject(row)) {
      return columns.map((col) => (Object.prototype.hasOwnProperty.call(row, col) ? row[col] : null));
    }
    return [row];
  });
}

/**
 * Format any SQL cell value for human-readable mismatch diagnostics.
 */
export function formatCellForDisplay(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

/**
 * Detect whether a SQL query has an outer ORDER BY clause (outside CTEs/subqueries/window OVER).
 */
export function hasTopLevelOrderBy(sql = "") {
  const cleaned = String(sql)
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:''|[^'])*'/g, "''");

  let depth = 0;
  let upperOutside = "";
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) upperOutside += ch;
  }
  return /\bORDER\s+BY\b/i.test(upperOutside);
}

function colNamesEqual(actName, expName, caseSensitiveColumns) {
  return caseSensitiveColumns
    ? String(actName) === String(expName)
    : String(actName).toLowerCase() === String(expName).toLowerCase();
}

/**
 * Compute per-row / per-cell mismatch indices between actualMatrix and expectedMatrix
 * assuming equal column counts. Works even when row counts differ.
 */
function computeRowAndCellDiff(
  actualMatrix,
  expectedMatrix,
  actualFields,
  expectedCols,
  { epsilon = 1e-5, orderSensitive = false } = {}
) {
  const actLen = actualMatrix.length;
  const expLen = expectedMatrix.length;
  const numCols = expectedCols.length;
  const mismatchedActualRows = [];
  const mismatchedExpectedRows = [];
  const mismatchedActualCells = {};
  const mismatchedExpectedCells = {};
  let firstCellMismatch = null;

  if (orderSensitive) {
    const sharedLen = Math.min(actLen, expLen);
    for (let r = 0; r < sharedLen; r++) {
      const actRow = actualMatrix[r];
      const expRow = expectedMatrix[r];
      const diffCols = [];
      for (let c = 0; c < numCols; c++) {
        const dataTypeID = actualFields[c]?.dataTypeID ?? null;
        if (!valuesEqual(actRow[c], expRow[c], { epsilon, dataTypeID })) {
          diffCols.push(c);
          if (!firstCellMismatch) {
            firstCellMismatch = {
              rowIndex: r,
              columnIndex: c,
              columnName: expectedCols[c],
              expected: expRow[c],
              actual: actRow[c],
            };
          }
        }
      }
      if (diffCols.length > 0) {
        mismatchedActualRows.push(r);
        mismatchedExpectedRows.push(r);
        mismatchedActualCells[r] = diffCols;
        mismatchedExpectedCells[r] = diffCols;
      }
    }
    for (let r = sharedLen; r < actLen; r++) {
      mismatchedActualRows.push(r);
    }
    for (let r = sharedLen; r < expLen; r++) {
      mismatchedExpectedRows.push(r);
    }
    return {
      mismatchedActualRows,
      mismatchedExpectedRows,
      mismatchedActualCells,
      mismatchedExpectedCells,
      firstCellMismatch,
    };
  }

  // Unordered multiset matching: pair exact canonical rows 1-to-1 first so only
  // truly different, extra, or missing rows are highlighted.
  const expectedBuckets = new Map();
  const expMeta = expectedMatrix.map((row, idx) => {
    const key = canonicalRowKey(row, actualFields);
    if (!expectedBuckets.has(key)) expectedBuckets.set(key, []);
    expectedBuckets.get(key).push(idx);
    return { row, idx, key };
  });

  const matchedExpIndices = new Set();
  const unmatchedActual = [];
  for (let r = 0; r < actLen; r++) {
    const row = actualMatrix[r];
    const key = canonicalRowKey(row, actualFields);
    const bucket = expectedBuckets.get(key);
    if (bucket && bucket.length > 0) {
      const expIdx = bucket.shift();
      matchedExpIndices.add(expIdx);
    } else {
      unmatchedActual.push({ row, idx: r, key });
    }
  }

  const unmatchedExpected = expMeta.filter((entry) => !matchedExpIndices.has(entry.idx));
  unmatchedActual.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.idx - b.idx));
  unmatchedExpected.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.idx - b.idx));

  const pairCount = Math.min(unmatchedActual.length, unmatchedExpected.length);
  for (let k = 0; k < pairCount; k++) {
    const actItem = unmatchedActual[k];
    const expItem = unmatchedExpected[k];
    const diffCols = [];
    for (let c = 0; c < numCols; c++) {
      const dataTypeID = actualFields[c]?.dataTypeID ?? null;
      if (!valuesEqual(actItem.row[c], expItem.row[c], { epsilon, dataTypeID })) {
        diffCols.push(c);
        if (!firstCellMismatch) {
          firstCellMismatch = {
            columnIndex: c,
            columnName: expectedCols[c],
            expectedRow: expItem.row,
            actualRow: actItem.row,
            expected: expItem.row[c],
            actual: actItem.row[c],
            actualRowIndex: actItem.idx,
            expectedRowIndex: expItem.idx,
          };
        }
      }
    }
    if (diffCols.length > 0) {
      mismatchedActualRows.push(actItem.idx);
      mismatchedExpectedRows.push(expItem.idx);
      mismatchedActualCells[actItem.idx] = diffCols;
      mismatchedExpectedCells[expItem.idx] = diffCols;
    }
  }

  for (let k = pairCount; k < unmatchedActual.length; k++) {
    mismatchedActualRows.push(unmatchedActual[k].idx);
  }
  for (let k = pairCount; k < unmatchedExpected.length; k++) {
    mismatchedExpectedRows.push(unmatchedExpected[k].idx);
  }

  mismatchedActualRows.sort((a, b) => a - b);
  mismatchedExpectedRows.sort((a, b) => a - b);

  return {
    mismatchedActualRows,
    mismatchedExpectedRows,
    mismatchedActualCells,
    mismatchedExpectedCells,
    firstCellMismatch,
  };
}

/**
 * Compare a single actual SQL result set against an expected result object.
 *
 * @param {Object} actual - { fields: [{ name, dataTypeID }], rows: any[][] | object[] }
 * @param {Object} expected - { columns: string[], rows: any[][] | object[], orderSensitive?: boolean }
 * @param {Object} options - { caseSensitiveColumns?: boolean, epsilon?: number, orderSensitive?: boolean }
 */
export function compareSqlResult(actual, expected, options = {}) {
  const {
    caseSensitiveColumns = false,
    epsilon = 1e-5,
    orderSensitive: optionOrderSensitive,
  } = options;

  if (!expected) {
    return {
      passed: true,
      reason: "Executed successfully (no expected output specified).",
      mismatchDetail: null,
      diff: null,
    };
  }

  const actualFields = (actual?.fields || []).map((f) =>
    typeof f === "string" ? { name: f, dataTypeID: null } : f
  );
  const actualCols = actualFields.map((f) => f.name);
  const expectedCols = expected.columns || [];

  const orderSensitive =
    optionOrderSensitive !== undefined
      ? Boolean(optionOrderSensitive)
      : Boolean(expected.orderSensitive);

  // 1. Validate column count and column names/ordering
  if (actualCols.length !== expectedCols.length) {
    const mismatchedActualColumns = [];
    const mismatchedExpectedColumns = [];
    for (let i = 0; i < actualCols.length; i++) {
      if (i >= expectedCols.length || !colNamesEqual(actualCols[i], expectedCols[i], caseSensitiveColumns)) {
        mismatchedActualColumns.push(i);
      }
    }
    for (let i = 0; i < expectedCols.length; i++) {
      if (i >= actualCols.length || !colNamesEqual(actualCols[i], expectedCols[i], caseSensitiveColumns)) {
        mismatchedExpectedColumns.push(i);
      }
    }
    return {
      passed: false,
      reason: `Column count mismatch: expected ${expectedCols.length} column(s) [${expectedCols.join(
        ", "
      )}], got ${actualCols.length} [${actualCols.join(", ")}].`,
      mismatchDetail: {
        type: "column_count",
        expected: expectedCols,
        actual: actualCols,
      },
      diff: {
        mismatchedActualColumns,
        mismatchedExpectedColumns,
        mismatchedActualRows: [],
        mismatchedExpectedRows: [],
        mismatchedActualCells: {},
        mismatchedExpectedCells: {},
        orderSensitive,
      },
    };
  }

  const mismatchedColIndices = [];
  for (let i = 0; i < expectedCols.length; i++) {
    if (!colNamesEqual(actualCols[i], expectedCols[i], caseSensitiveColumns)) {
      mismatchedColIndices.push(i);
    }
  }

  const actualMatrix = normalizeRowsToMatrix(actual?.rows || [], actualCols);
  const expectedMatrix = normalizeRowsToMatrix(expected.rows || [], expectedCols);

  if (mismatchedColIndices.length > 0) {
    const firstIdx = mismatchedColIndices[0];
    const expName = String(expectedCols[firstIdx]);
    const actName = String(actualCols[firstIdx]);
    // Also surface any row count/value differences when column counts match
    const rowDiff = computeRowAndCellDiff(actualMatrix, expectedMatrix, actualFields, expectedCols, {
      epsilon,
      orderSensitive,
    });
    return {
      passed: false,
      reason: `Column mismatch at position ${firstIdx + 1}: expected "${expName}", got "${actName}".`,
      mismatchDetail: {
        type: "column_name",
        columnIndex: firstIdx,
        expected: expName,
        actual: actName,
        mismatchedColumns: mismatchedColIndices,
      },
      diff: {
        mismatchedActualColumns: mismatchedColIndices,
        mismatchedExpectedColumns: mismatchedColIndices,
        mismatchedActualRows: rowDiff.mismatchedActualRows,
        mismatchedExpectedRows: rowDiff.mismatchedExpectedRows,
        mismatchedActualCells: rowDiff.mismatchedActualCells,
        mismatchedExpectedCells: rowDiff.mismatchedExpectedCells,
        orderSensitive,
      },
    };
  }

  const rowDiff = computeRowAndCellDiff(actualMatrix, expectedMatrix, actualFields, expectedCols, {
    epsilon,
    orderSensitive,
  });

  // 2. Validate row count
  if (actualMatrix.length !== expectedMatrix.length) {
    return {
      passed: false,
      reason: `Row count mismatch: expected ${expectedMatrix.length} row(s), got ${actualMatrix.length}.`,
      mismatchDetail: {
        type: "row_count",
        expectedCount: expectedMatrix.length,
        actualCount: actualMatrix.length,
      },
      diff: {
        mismatchedActualColumns: [],
        mismatchedExpectedColumns: [],
        mismatchedActualRows: rowDiff.mismatchedActualRows,
        mismatchedExpectedRows: rowDiff.mismatchedExpectedRows,
        mismatchedActualCells: rowDiff.mismatchedActualCells,
        mismatchedExpectedCells: rowDiff.mismatchedExpectedCells,
        orderSensitive,
      },
    };
  }

  // 3. Empty result sets with matching columns pass immediately
  if (expectedMatrix.length === 0 && actualMatrix.length === 0) {
    return {
      passed: true,
      reason: "Matched empty result set with expected columns.",
      mismatchDetail: null,
      diff: null,
    };
  }

  // 4. Ordered comparison (row-by-row)
  if (orderSensitive) {
    if (rowDiff.mismatchedActualRows.length > 0 && rowDiff.firstCellMismatch) {
      const m = rowDiff.firstCellMismatch;
      return {
        passed: false,
        reason: `Row ${m.rowIndex + 1}, column "${m.columnName}" mismatch: expected ${formatCellForDisplay(
          m.expected
        )}, got ${formatCellForDisplay(m.actual)}.`,
        mismatchDetail: {
          type: "cell_value",
          rowIndex: m.rowIndex,
          columnIndex: m.columnIndex,
          columnName: m.columnName,
          expected: m.expected,
          actual: m.actual,
        },
        diff: {
          mismatchedActualColumns: [],
          mismatchedExpectedColumns: [],
          mismatchedActualRows: rowDiff.mismatchedActualRows,
          mismatchedExpectedRows: rowDiff.mismatchedExpectedRows,
          mismatchedActualCells: rowDiff.mismatchedActualCells,
          mismatchedExpectedCells: rowDiff.mismatchedExpectedCells,
          orderSensitive: true,
        },
      };
    }
    return {
      passed: true,
      reason: `Matched ${actualMatrix.length} ordered row(s).`,
      mismatchDetail: null,
      diff: null,
    };
  }

  // 5. Unordered multiset comparison (preserves duplicate row counts)
  if (rowDiff.mismatchedActualRows.length > 0 || rowDiff.mismatchedExpectedRows.length > 0) {
    const m = rowDiff.firstCellMismatch;
    const reason = m
      ? `Unordered row mismatch at column "${m.columnName}": expected ${formatCellForDisplay(
          m.expected
        )}, got ${formatCellForDisplay(m.actual)}.`
      : `Unordered row mismatch across ${rowDiff.mismatchedActualRows.length} row(s).`;
    return {
      passed: false,
      reason,
      mismatchDetail: m
        ? {
            type: "unordered_row_mismatch",
            columnIndex: m.columnIndex,
            columnName: m.columnName,
            expectedRow: m.expectedRow,
            actualRow: m.actualRow,
          }
        : {
            type: "unordered_row_mismatch",
          },
      diff: {
        mismatchedActualColumns: [],
        mismatchedExpectedColumns: [],
        mismatchedActualRows: rowDiff.mismatchedActualRows,
        mismatchedExpectedRows: rowDiff.mismatchedExpectedRows,
        mismatchedActualCells: rowDiff.mismatchedActualCells,
        mismatchedExpectedCells: rowDiff.mismatchedExpectedCells,
        orderSensitive: false,
      },
    };
  }

  return {
    passed: true,
    reason: `Matched ${actualMatrix.length} unordered row(s).`,
    mismatchDetail: null,
    diff: null,
  };
}

/**
 * Compare multiple result sets returned by a multi-statement SQL execution.
 */
export function compareMultipleResultSets(actualResultSets = [], expectedResultSets = [], options = {}) {
  const actualTabular = actualResultSets.filter((rs) => rs.fields && rs.fields.length > 0);
  if (actualTabular.length !== expectedResultSets.length) {
    return {
      passed: false,
      reason: `Result set count mismatch: expected ${expectedResultSets.length} result table(s), got ${actualTabular.length}.`,
      setComparisons: [],
      diff: null,
    };
  }

  const setComparisons = [];
  for (let i = 0; i < expectedResultSets.length; i++) {
    const cmp = compareSqlResult(actualTabular[i], expectedResultSets[i], options);
    setComparisons.push({ index: i, ...cmp });
    if (!cmp.passed) {
      return {
        passed: false,
        reason: `Result set ${i + 1}: ${cmp.reason}`,
        setComparisons,
        mismatchDetail: cmp.mismatchDetail || null,
        diff: cmp.diff || null,
      };
    }
  }

  return {
    passed: true,
    reason: `Matched all ${expectedResultSets.length} result set(s).`,
    setComparisons,
    diff: null,
  };
}
