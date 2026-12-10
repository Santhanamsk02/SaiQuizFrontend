import { PGlite, types } from "@electric-sql/pglite";

/**
 * Map common PostgreSQL OIDs to readable SQL type names for column metadata.
 */
const PG_OID_TYPE_NAMES = {
  16: "boolean",
  17: "bytea",
  18: "char",
  19: "name",
  20: "bigint",
  21: "smallint",
  23: "integer",
  25: "text",
  26: "oid",
  114: "json",
  142: "xml",
  700: "real",
  701: "double precision",
  1000: "boolean[]",
  1005: "smallint[]",
  1007: "integer[]",
  1009: "text[]",
  1016: "bigint[]",
  1042: "char",
  1043: "varchar",
  1082: "date",
  1083: "time",
  1114: "timestamp",
  1184: "timestamptz",
  1186: "interval",
  1266: "timetz",
  1700: "numeric",
  2950: "uuid",
  3802: "jsonb",
};

/**
 * Deterministic parsers to avoid browser-timezone shifting on DATE/TIMESTAMP values.
 */
export const DETERMINISTIC_PG_PARSERS = {
  [types.DATE]: (val) => val,
  [types.TIMESTAMP]: (val) => val,
  [types.TIMESTAMPTZ]: (val) => val,
  [types.TIME]: (val) => val,
  [types.TIMETZ]: (val) => val,
  [types.INTERVAL]: (val) => val,
};

export function getTypeNameFromOid(oid) {
  return PG_OID_TYPE_NAMES[oid] || `oid(${oid})`;
}

export function quoteIdent(identifier) {
  return `"${String(identifier).replace(/"/g, '""')}"`;
}

/**
 * Convert a 1-based PostgreSQL error character position into { line, column }.
 */
export function positionToLineColumn(sql, positionStr) {
  const pos = Number(positionStr);
  if (!Number.isFinite(pos) || pos < 1 || typeof sql !== "string") {
    return { line: null, column: null };
  }
  const clamped = Math.min(pos - 1, sql.length);
  const prefix = sql.slice(0, clamped);
  const lines = prefix.split("\n");
  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
  };
}

/**
 * Normalize a PostgreSQL DatabaseError or JS Error into structured diagnostics.
 */
export function normalizePgError(err, sql = "") {
  const message = err?.message || String(err || "Unknown PostgreSQL error");
  const position = err?.position ?? null;
  const { line, column } = positionToLineColumn(sql, position);
  return {
    message,
    code: err?.code || null,
    severity: err?.severity || "ERROR",
    detail: err?.detail || null,
    hint: err?.hint || null,
    position: position != null ? Number(position) : null,
    line,
    column,
    schema: err?.schema || null,
    table: err?.table || null,
    columnName: err?.column || null,
    constraint: err?.constraint || null,
  };
}

/**
 * Create an isolated in-memory PGlite instance with deterministic temporal parsers.
 */
export async function createPGliteInstance() {
  const db = await PGlite.create({
    dataDir: "memory://",
    parsers: DETERMINISTIC_PG_PARSERS,
  });
  await db.waitReady;
  return db;
}

/**
 * Reset a PGlite instance cleanly back to an empty public schema without restarting WASM.
 */
export async function resetDatabase(db) {
  if (!db) return;
  try {
    if (typeof db.isInTransaction === "function" && db.isInTransaction()) {
      await db.exec("ROLLBACK;");
    }
  } catch {
    // Ignore rollback errors if no active transaction
  }

  await db.exec("DISCARD ALL;");

  const schemasRes = await db.query(
    `
    SELECT nspname
    FROM pg_namespace
    WHERE nspname NOT LIKE 'pg_%'
      AND nspname <> 'information_schema'
    ORDER BY nspname;
    `
  );

  for (const row of schemasRes.rows) {
    await db.exec(`DROP SCHEMA IF EXISTS ${quoteIdent(row.nspname)} CASCADE;`);
  }

  await db.exec("CREATE SCHEMA public; SET search_path TO public;");
}

/**
 * Initialize schema and seed data on a database instance.
 */
export async function seedDatabase(db, schemaSql = "", seedSql = "") {
  await resetDatabase(db);
  if (schemaSql && schemaSql.trim()) {
    await db.exec(schemaSql);
  }
  if (seedSql && seedSql.trim()) {
    await db.exec(seedSql);
  }
}

/**
 * Normalize values returned from PGlite so they serialize cleanly across postMessage.
 */
export function serializeCellValue(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) {
    return `\\x${Array.from(value, (b) => b.toString(16).padStart(2, "0")).join("")}`;
  }
  if (Array.isArray(value)) {
    return value.map(serializeCellValue);
  }
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = serializeCellValue(v);
    }
    return out;
  }
  return value;
}

/**
 * Execute SQL statements on a PGlite instance using rowMode: 'array' so duplicate
 * or aliased column names never overwrite each other.
 */
export async function executeSqlOnDb(db, sql) {
  const trimmed = String(sql || "").trim();
  const startedAt = performance.now();

  if (!trimmed) {
    return {
      success: false,
      resultSets: [],
      rows: [],
      fields: [],
      command: null,
      rowCount: 0,
      affectedRows: 0,
      notices: [],
      messages: [],
      durationMs: 0,
      error: {
        message: "Query is empty. Enter a PostgreSQL query before running.",
        code: "EMPTY_QUERY",
        severity: "ERROR",
        line: 1,
        column: 1,
      },
    };
  }

  const notices = [];
  try {
    const rawResults = await db.exec(trimmed, {
      rowMode: "array",
      onNotice: (notice) => {
        if (notice?.message) {
          notices.push({
            severity: notice.severity || "NOTICE",
            message: notice.message,
            detail: notice.detail || null,
            hint: notice.hint || null,
          });
        }
      },
    });

    const durationMs = Math.round(performance.now() - startedAt);
    const resultSets = (rawResults || []).map((rs, idx) => {
      const fields = (rs.fields || []).map((f) => ({
        name: f.name,
        dataTypeID: f.dataTypeID,
        typeName: getTypeNameFromOid(f.dataTypeID),
      }));
      const rows = (rs.rows || []).map((row) => row.map(serializeCellValue));
      return {
        index: idx,
        command: rs.command || null,
        rowCount: rs.rowCount ?? rows.length,
        affectedRows: rs.affectedRows ?? 0,
        fields,
        rows,
      };
    });

    // Prefer the last statement that returned columns (e.g., SELECT or RETURNING),
    // or fall back to the last statement overall.
    const tabularSets = resultSets.filter((rs) => rs.fields.length > 0);
    const primarySet =
      tabularSets.length > 0
        ? tabularSets[tabularSets.length - 1]
        : resultSets[resultSets.length - 1] || null;

    const messages = resultSets.map((rs, i) => {
      const count = rs.fields.length > 0 ? rs.rows.length : rs.rowCount ?? rs.affectedRows ?? 0;
      return `Statement ${i + 1}: ${rs.command || "OK"} (${count} row${count === 1 ? "" : "s"})`;
    });

    return {
      success: true,
      resultSets,
      tabularResultSets: tabularSets,
      rows: primarySet?.rows || [],
      fields: primarySet?.fields || [],
      command: primarySet?.command || null,
      rowCount: primarySet?.rowCount ?? 0,
      affectedRows: primarySet?.affectedRows ?? 0,
      notices,
      messages,
      durationMs,
      error: null,
    };
  } catch (err) {
    const durationMs = Math.round(performance.now() - startedAt);
    return {
      success: false,
      resultSets: [],
      tabularResultSets: [],
      rows: [],
      fields: [],
      command: null,
      rowCount: 0,
      affectedRows: 0,
      notices,
      messages: [],
      durationMs,
      error: normalizePgError(err, trimmed),
    };
  }
}

/**
 * Inspect live tables, columns, primary keys, foreign keys, relationships, and sample records
 * directly from PGlite's system catalogs.
 */
export async function inspectDatabaseOnDb(db, maxRowsPerTable = 200) {
  const tablesRes = await db.query(
    `
    SELECT table_schema, table_name
    FROM information_schema.tables
    WHERE table_type = 'BASE TABLE'
      AND table_schema NOT IN ('pg_catalog', 'information_schema')
    ORDER BY (table_schema = 'public') DESC, table_schema ASC, table_name ASC;
    `
  );

  const columnsRes = await db.query(
    `
    SELECT
      table_schema,
      table_name,
      column_name,
      ordinal_position,
      data_type,
      udt_name,
      character_maximum_length,
      numeric_precision,
      numeric_scale,
      is_nullable,
      column_default
    FROM information_schema.columns
    WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
    ORDER BY table_schema ASC, table_name ASC, ordinal_position ASC;
    `
  );

  const pkRes = await db.query(
    `
    SELECT
      n.nspname AS table_schema,
      c.relname AS table_name,
      a.attname AS column_name
    FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord) ON true
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
    WHERE con.contype = 'p'
      AND n.nspname NOT IN ('pg_catalog', 'information_schema')
    ORDER BY n.nspname, c.relname, k.ord;
    `
  );

  const uqRes = await db.query(
    `
    SELECT
      con.conname AS constraint_name,
      n.nspname AS table_schema,
      c.relname AS table_name,
      array_agg(a.attname ORDER BY k.ord) AS columns
    FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord) ON true
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
    WHERE con.contype = 'u'
      AND n.nspname NOT IN ('pg_catalog', 'information_schema')
    GROUP BY con.conname, n.nspname, c.relname;
    `
  );

  const fkRes = await db.query(
    `
    SELECT
      con.conname AS constraint_name,
      ns_src.nspname AS source_schema,
      cl_src.relname AS source_table,
      att_src.attname AS source_column,
      ns_tgt.nspname AS target_schema,
      cl_tgt.relname AS target_table,
      att_tgt.attname AS target_column
    FROM pg_constraint con
    JOIN pg_class cl_src ON cl_src.oid = con.conrelid
    JOIN pg_namespace ns_src ON ns_src.oid = cl_src.relnamespace
    JOIN pg_class cl_tgt ON cl_tgt.oid = con.confrelid
    JOIN pg_namespace ns_tgt ON ns_tgt.oid = cl_tgt.relnamespace
    JOIN unnest(con.conkey, con.confkey) WITH ORDINALITY AS cols(src_attnum, tgt_attnum, ord) ON true
    JOIN pg_attribute att_src ON att_src.attrelid = cl_src.oid AND att_src.attnum = cols.src_attnum
    JOIN pg_attribute att_tgt ON att_tgt.attrelid = cl_tgt.oid AND att_tgt.attnum = cols.tgt_attnum
    WHERE con.contype = 'f'
      AND ns_src.nspname NOT IN ('pg_catalog', 'information_schema')
    ORDER BY ns_src.nspname, cl_src.relname, cols.ord;
    `
  );

  const pkSet = new Set(
    pkRes.rows.map((r) => `${r.table_schema}.${r.table_name}.${r.column_name}`)
  );
  const singleUniqueSet = new Set();
  const compositeUniquesByTable = new Map();
  for (const r of uqRes.rows || []) {
    const tblKey = `${r.table_schema}.${r.table_name}`;
    const cols = Array.isArray(r.columns) ? r.columns : [];
    if (cols.length === 1) {
      singleUniqueSet.add(`${tblKey}.${cols[0]}`);
    } else if (cols.length > 1) {
      if (!compositeUniquesByTable.has(tblKey)) compositeUniquesByTable.set(tblKey, []);
      compositeUniquesByTable.get(tblKey).push(cols);
    }
  }

  const fkByColKey = new Map();
  const relationships = fkRes.rows.map((r) => {
    const rel = {
      constraintName: r.constraint_name,
      sourceSchema: r.source_schema,
      sourceTable: r.source_table,
      sourceColumn: r.source_column,
      targetSchema: r.target_schema,
      targetTable: r.target_table,
      targetColumn: r.target_column,
    };
    fkByColKey.set(`${r.source_schema}.${r.source_table}.${r.source_column}`, rel);
    return rel;
  });

  const colsByTable = new Map();
  for (const col of columnsRes.rows) {
    const key = `${col.table_schema}.${col.table_name}`;
    if (!colsByTable.has(key)) colsByTable.set(key, []);

    let formattedType = col.udt_name || col.data_type;
    if (formattedType === "varchar" && col.character_maximum_length) {
      formattedType = `varchar(${col.character_maximum_length})`;
    } else if (formattedType === "numeric" && col.numeric_precision != null) {
      formattedType =
        col.numeric_scale != null
          ? `numeric(${col.numeric_precision},${col.numeric_scale})`
          : `numeric(${col.numeric_precision})`;
    } else if (formattedType === "int4") {
      formattedType = "integer";
    } else if (formattedType === "int8") {
      formattedType = "bigint";
    } else if (formattedType === "bool") {
      formattedType = "boolean";
    }

    const colKey = `${key}.${col.column_name}`;
    const fk = fkByColKey.get(colKey) || null;

    colsByTable.get(key).push({
      name: col.column_name,
      dataType: formattedType,
      nullable: col.is_nullable === "YES",
      defaultValue: col.column_default,
      isPrimaryKey: pkSet.has(colKey),
      isUnique: singleUniqueSet.has(colKey),
      isForeignKey: Boolean(fk),
      references: fk
        ? {
            schema: fk.targetSchema,
            table: fk.targetTable,
            column: fk.targetColumn,
          }
        : null,
    });
  }

  const tables = [];
  for (const tbl of tablesRes.rows) {
    const schema = tbl.table_schema;
    const name = tbl.table_name;
    const fullName = schema === "public" ? name : `${schema}.${name}`;
    const qualifiedIdent = `${quoteIdent(schema)}.${quoteIdent(name)}`;

    const countRes = await db.query(`SELECT COUNT(*) AS cnt FROM ${qualifiedIdent};`);
    const rowCount = Number(countRes.rows[0]?.cnt ?? 0);

    const dataRes = await db.exec(
      `SELECT * FROM ${qualifiedIdent} LIMIT ${Math.max(1, Number(maxRowsPerTable) || 200)};`,
      { rowMode: "array" }
    );
    const firstResult = dataRes[0] || { fields: [], rows: [] };

    tables.push({
      schema,
      name,
      fullName,
      columns: colsByTable.get(`${schema}.${name}`) || [],
      uniqueConstraints: compositeUniquesByTable.get(`${schema}.${name}`) || [],
      fields: (firstResult.fields || []).map((f) => ({
        name: f.name,
        dataTypeID: f.dataTypeID,
        typeName: getTypeNameFromOid(f.dataTypeID),
      })),
      rows: (firstResult.rows || []).map((r) => r.map(serializeCellValue)),
      rowCount,
      truncated: rowCount > maxRowsPerTable,
    });
  }

  return {
    schemas: Array.from(new Set(tables.map((t) => t.schema))),
    tables,
    relationships,
  };
}
