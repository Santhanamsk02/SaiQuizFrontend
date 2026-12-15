/**
 * Deterministic PostgreSQL SQL formatter.
 * Preserves string literals ('...'), double-quoted identifiers ("..."),
 * dollar-quoted strings ($tag$...$tag$), single-line comments (-- ...),
 * and block comments (/* ... * /).
 *
 * Formats:
 * - Top-level & subquery clauses (WITH, SELECT, FROM, JOIN, ON, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, UNION, etc.)
 * - Multi-condition WHERE / HAVING / ON predicates (breaking on logical AND / OR while preserving BETWEEN ... AND ...)
 * - Searched and simple CASE ... WHEN ... THEN ... ELSE ... END expressions (including nested CASE)
 * - Nested subqueries and CTEs with proper 4-space indentation
 * - Keyword spacing (e.g. IN (...), OVER (...), VALUES (...)) vs function calls (COUNT(...))
 */

const INDENT = "    ";

const MAJOR_CLAUSES = [
  "SELECT DISTINCT",
  "SELECT",
  "FROM",
  "WHERE",
  "GROUP BY",
  "HAVING",
  "ORDER BY",
  "LIMIT",
  "OFFSET",
  "FETCH FIRST",
  "FETCH NEXT",
  "UNION ALL",
  "UNION",
  "INTERSECT ALL",
  "INTERSECT",
  "EXCEPT ALL",
  "EXCEPT",
  "WITH RECURSIVE",
  "WITH",
  "INSERT INTO",
  "VALUES",
  "UPDATE",
  "SET",
  "DELETE FROM",
  "RETURNING",
  "ON CONFLICT",
  "DO UPDATE SET",
  "DO NOTHING",
  "NATURAL LEFT OUTER JOIN",
  "NATURAL LEFT JOIN",
  "NATURAL RIGHT OUTER JOIN",
  "NATURAL RIGHT JOIN",
  "NATURAL INNER JOIN",
  "NATURAL JOIN",
  "LEFT OUTER JOIN",
  "RIGHT OUTER JOIN",
  "FULL OUTER JOIN",
  "INNER JOIN",
  "LEFT JOIN",
  "RIGHT JOIN",
  "FULL JOIN",
  "CROSS JOIN",
  "JOIN",
  "ON",
  "USING",
];

// Clauses whose items/body should break onto an indented line right after the clause keyword
const LINE_BREAK_AFTER_CLAUSE = new Set([
  "SELECT",
  "SELECT DISTINCT",
  "WHERE",
  "GROUP BY",
  "HAVING",
  "ORDER BY",
  "SET",
]);

// Clauses indented one level deeper relative to the enclosing query
const SUB_CLAUSES = new Set(["ON", "USING"]);

// Logical-predicate clauses where top-level AND / OR should start a new indented line
const PREDICATE_CLAUSES = new Set(["WHERE", "HAVING", "ON"]);

// Comma-separated list clauses where commas break onto a new line
const COMMA_BREAK_CLAUSES = new Set([
  "SELECT",
  "SELECT DISTINCT",
  "FROM",
  "GROUP BY",
  "ORDER BY",
  "SET",
  "WITH",
  "WITH RECURSIVE",
  "RETURNING",
]);

// Keywords that must keep a space before "(" (unlike SQL function calls)
const SPACE_BEFORE_PAREN_KEYWORDS = new Set([
  "IN",
  "NOT",
  "AND",
  "OR",
  "ON",
  "USING",
  "VALUES",
  "SET",
  "WHERE",
  "HAVING",
  "FROM",
  "JOIN",
  "AS",
  "WITH",
  "EXISTS",
  "ANY",
  "ALL",
  "SOME",
  "CASE",
  "WHEN",
  "THEN",
  "ELSE",
  "END",
  "OVER",
  "FILTER",
  "WITHIN",
  "CHECK",
  "CONSTRAINT",
  "REFERENCES",
  "UNIQUE",
  "PRIMARY",
  "FOREIGN",
  "KEY",
  "BETWEEN",
  "LIKE",
  "ILIKE",
  "SIMILAR",
  "TO",
  "UNION",
  "INTERSECT",
  "EXCEPT",
  "SELECT",
  "DISTINCT",
  "ORDER",
  "GROUP",
  "BY",
  "INTO",
  "TABLE",
  "LATERAL",
]);

const UPPER_KEYWORDS = new Set([
  "SELECT", "DISTINCT", "FROM", "WHERE", "AND", "OR", "NOT", "IN", "IS", "NULL",
  "AS", "ON", "USING", "JOIN", "INNER", "LEFT", "RIGHT", "FULL", "OUTER", "CROSS", "NATURAL",
  "GROUP", "BY", "HAVING", "ORDER", "ASC", "DESC", "NULLS", "FIRST", "LAST",
  "LIMIT", "OFFSET", "FETCH", "NEXT", "ONLY", "UNION", "ALL", "INTERSECT", "EXCEPT",
  "WITH", "RECURSIVE", "LATERAL",
  "CASE", "WHEN", "THEN", "ELSE", "END", "OVER", "PARTITION", "FILTER", "WITHIN",
  "ROWS", "RANGE", "GROUPS", "UNBOUNDED", "PRECEDING", "FOLLOWING", "CURRENT", "ROW",
  "BETWEEN", "LIKE", "ILIKE", "SIMILAR", "TO", "ESCAPE",
  "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "RETURNING", "CONFLICT", "DO", "NOTHING",
  "CREATE", "ALTER", "DROP", "TABLE", "VIEW", "INDEX", "SCHEMA", "IF", "EXISTS",
  "PRIMARY", "FOREIGN", "KEY", "REFERENCES", "UNIQUE", "CHECK", "DEFAULT", "CONSTRAINT", "CASCADE",
  "TRUE", "FALSE", "UNKNOWN", "ANY", "SOME",
  "INT", "INTEGER", "BIGINT", "SMALLINT", "NUMERIC", "DECIMAL", "VARCHAR", "CHAR", "TEXT",
  "BOOLEAN", "BOOL", "DATE", "TIMESTAMP", "TIMESTAMPTZ", "TIME", "INTERVAL", "FLOAT", "DOUBLE", "PRECISION",
  "JSON", "JSONB", "UUID", "SERIAL", "BIGSERIAL",
  "CURRENT_DATE", "CURRENT_TIMESTAMP", "CURRENT_TIME", "LOCALTIMESTAMP",
  "ROLLUP", "CUBE", "GROUPING", "SETS", "WINDOW", "FOR",
]);

const UPPER_FUNCTIONS = new Set([
  "COUNT", "SUM", "AVG", "MIN", "MAX",
  "COALESCE", "NULLIF", "GREATEST", "LEAST", "CAST",
  "ROUND", "FLOOR", "CEIL", "CEILING", "ABS", "MOD", "POWER", "SQRT", "TRUNC",
  "LENGTH", "CHAR_LENGTH", "LOWER", "UPPER", "INITCAP", "TRIM", "LTRIM", "RTRIM",
  "SUBSTRING", "SUBSTR", "CONCAT", "CONCAT_WS", "REPLACE", "SPLIT_PART", "LEFT", "RIGHT",
  "REGEXP_REPLACE", "REGEXP_MATCHES", "POSITION", "STRPOS",
  "ROW_NUMBER", "RANK", "DENSE_RANK", "NTILE", "PERCENT_RANK", "CUME_DIST",
  "LAG", "LEAD", "FIRST_VALUE", "LAST_VALUE", "NTH_VALUE",
  "DATE_TRUNC", "DATE_PART", "TO_CHAR", "TO_DATE", "TO_TIMESTAMP", "TO_NUMBER",
  "EXTRACT", "AGE", "NOW", "MAKE_DATE",
  "STRING_AGG", "ARRAY_AGG", "JSON_AGG", "JSONB_AGG", "UNNEST", "GENERATE_SERIES",
  "EXISTS",
]);

const MULTI_CHAR_OPS = [
  "->>",
  "#>>",
  "->",
  "#>",
  "::",
  "||",
  "<>",
  "!=",
  "<=",
  ">=",
  "@>",
  "<@",
  "!~*",
  "!~",
  "~*",
];

// Words/operators/punct after which "-" or "+" is unary rather than binary
const UNARY_PREV_WORDS = new Set([
  "SELECT", "DISTINCT", "WHERE", "AND", "OR", "NOT", "WHEN", "THEN", "ELSE", "CASE",
  "ON", "HAVING", "SET", "VALUES", "RETURNING", "LIMIT", "OFFSET", "AS", "BY",
  "BETWEEN", "IN", "LIKE", "ILIKE", "ALL", "ANY", "SOME", "FROM", "EXISTS",
]);

function tokenizeSqlPreservingLiterals(sql) {
  const tokens = [];
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];

    // Single-line comment
    if (ch === "-" && sql[i + 1] === "-") {
      const end = sql.indexOf("\n", i);
      const val = end === -1 ? sql.slice(i) : sql.slice(i, end);
      tokens.push({ type: "line_comment", value: val });
      i = end === -1 ? sql.length : end;
      continue;
    }

    // Block comment
    if (ch === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      const val = end === -1 ? sql.slice(i) : sql.slice(i, end + 2);
      tokens.push({ type: "block_comment", value: val });
      i = end === -1 ? sql.length : end + 2;
      continue;
    }

    // Dollar-quoted string ($tag$...$tag$ or $$...$$)
    if (ch === "$") {
      const dollarMatch = sql.slice(i).match(/^\$[a-zA-Z0-9_]*\$/);
      if (dollarMatch) {
        const tag = dollarMatch[0];
        const end = sql.indexOf(tag, i + tag.length);
        const closePos = end === -1 ? sql.length : end + tag.length;
        tokens.push({ type: "literal", value: sql.slice(i, closePos) });
        i = closePos;
        continue;
      }
    }

    // Single-quoted literal (supports '' escapes)
    if (ch === "'") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "'" && sql[j + 1] === "'") {
          j += 2;
          continue;
        }
        if (sql[j] === "'") {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ type: "literal", value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // Double-quoted identifier (supports "" escapes)
    if (ch === '"') {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === '"' && sql[j + 1] === '"') {
          j += 2;
          continue;
        }
        if (sql[j] === '"') {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ type: "ident", value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // Whitespace
    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < sql.length && /\s/.test(sql[j])) j++;
      tokens.push({ type: "ws", value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // Word / identifier / number
    if (/[a-zA-Z0-9_$]/.test(ch)) {
      let j = i + 1;
      while (j < sql.length && /[a-zA-Z0-9_$]/.test(sql[j])) j++;
      tokens.push({ type: "word", value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // Multi-character operators
    let matchedOp = null;
    for (const op of MULTI_CHAR_OPS) {
      if (sql.startsWith(op, i)) {
        matchedOp = op;
        break;
      }
    }
    if (matchedOp) {
      tokens.push({ type: "op", value: matchedOp });
      i += matchedOp.length;
      continue;
    }

    // Structural punctuation
    if (ch === "(" || ch === ")" || ch === "," || ch === ";" || ch === ".") {
      tokens.push({ type: "punct", value: ch });
      i++;
      continue;
    }

    // Single-character operator
    tokens.push({ type: "op", value: ch });
    i++;
  }

  return tokens;
}

function makeIndent(level) {
  return INDENT.repeat(Math.max(0, level));
}

function attachWsMetadata(tokens) {
  const nonWs = [];
  let hadNewlineBefore = false;
  for (const tok of tokens) {
    if (tok.type === "ws") {
      if (tok.value.includes("\n")) hadNewlineBefore = true;
      continue;
    }
    nonWs.push({ ...tok, hadNewlineBefore });
    hadNewlineBefore = false;
  }
  return nonWs;
}

function isSubqueryStart(nonWs, openParenIdx) {
  for (let i = openParenIdx + 1; i < nonWs.length; i++) {
    const t = nonWs[i];
    if (t.type === "line_comment" || t.type === "block_comment") continue;
    if (t.type === "word") {
      const up = t.value.toUpperCase();
      return up === "SELECT" || up === "WITH";
    }
    if (t.type === "punct" && t.value === "(") {
      // e.g. ((SELECT ...))
      return isSubqueryStart(nonWs, i);
    }
    return false;
  }
  return false;
}

function shouldBreakBooleanParen(nonWs, openParenIdx, inPredicateContext) {
  if (!inPredicateContext) return false;
  let depth = 1;
  let logicalOps = 0;
  let approxLen = 0;
  for (let i = openParenIdx + 1; i < nonWs.length; i++) {
    const t = nonWs[i];
    if (t.type === "punct") {
      if (t.value === "(") depth++;
      else if (t.value === ")") {
        depth--;
        if (depth === 0) break;
      }
    } else if (depth === 1 && t.type === "word") {
      const up = t.value.toUpperCase();
      if (up === "AND" || up === "OR") logicalOps++;
    }
    approxLen += t.value.length + 1;
  }
  return logicalOps >= 2 || (logicalOps >= 1 && approxLen > 75);
}

export function formatSql(rawSql) {
  if (!rawSql || !rawSql.trim()) return rawSql || "";

  const rawTokens = tokenizeSqlPreservingLiterals(rawSql);
  const nonWs = attachWsMetadata(rawTokens);
  if (nonWs.length === 0) return "";

  const out = [];

  const createQueryFrame = (baseLevel, parentType = "query") => ({
    kind: "query",
    parentType,
    baseLevel,
    clauseLevel: baseLevel,
    activeClause: "",
    pendingBetween: false,
  });

  const scopes = [createQueryFrame(0, "root")];
  const caseStack = [];
  let pendingUnaryOperand = false;

  const topScope = () => scopes[scopes.length - 1];

  const currentQueryFrame = () => {
    for (let i = scopes.length - 1; i >= 0; i--) {
      if (scopes[i].kind === "query") return scopes[i];
    }
    return scopes[0];
  };

  const currentLineLevel = () => {
    if (caseStack.length > 0) {
      const cf = caseStack[caseStack.length - 1];
      return cf.inWhen || cf.inNestedCaseBranch ? cf.whenLevel + 1 : cf.whenLevel;
    }
    const sc = topScope();
    if (sc.kind === "paren") return sc.bodyLevel;
    return sc.clauseLevel;
  };

  const lastOut = () => (out.length > 0 ? out[out.length - 1] : "");

  const endsWithNewline = () => {
    const s = lastOut();
    return s === "" || /\n[ \t]*$/.test(s);
  };

  const ensureNewline = (level) => {
    pendingUnaryOperand = false;
    if (out.length === 0) {
      if (level > 0) out.push(makeIndent(level));
      return;
    }
    // Trim trailing spaces on current line
    while (out.length > 0 && /^[ \t]+$/.test(out[out.length - 1])) {
      out.pop();
    }
    if (out.length > 0) {
      out[out.length - 1] = out[out.length - 1].replace(/[ \t]+$/, "");
    }
    if (out.length > 0 && !out[out.length - 1].endsWith("\n")) {
      out.push("\n");
    }
    if (level > 0) out.push(makeIndent(level));
  };

  const ensureSpace = () => {
    if (pendingUnaryOperand) {
      pendingUnaryOperand = false;
      return;
    }
    const prev = lastOut();
    if (!prev) return;
    if (
      prev.endsWith(" ") ||
      prev.endsWith("\n") ||
      prev.endsWith("\t") ||
      prev.endsWith("(") ||
      prev.endsWith(".") ||
      prev.endsWith("::") ||
      prev.endsWith("->") ||
      prev.endsWith("->>") ||
      prev.endsWith("#>") ||
      prev.endsWith("#>>")
    ) {
      return;
    }
    out.push(" ");
  };

  const nextCodeToken = (startIdx) => {
    for (let i = startIdx + 1; i < nonWs.length; i++) {
      if (nonWs[i].type !== "line_comment" && nonWs[i].type !== "block_comment") {
        return nonWs[i];
      }
    }
    return null;
  };

  const prevCodeToken = (startIdx) => {
    for (let i = startIdx - 1; i >= 0; i--) {
      if (nonWs[i].type !== "line_comment" && nonWs[i].type !== "block_comment") {
        return nonWs[i];
      }
    }
    return null;
  };

  const peekWordAt = (idx) => {
    const t = nonWs[idx];
    return t && t.type === "word" ? t.value.toUpperCase() : "";
  };

  for (let idx = 0; idx < nonWs.length; idx++) {
    const tok = nonWs[idx];
    const scope = topScope();
    const qFrame = currentQueryFrame();

    // 1. Line comments
    if (tok.type === "line_comment") {
      if (tok.hadNewlineBefore || out.length === 0) {
        ensureNewline(currentLineLevel());
      } else {
        ensureSpace();
      }
      out.push(tok.value);
      ensureNewline(currentLineLevel());
      continue;
    }

    // 2. Block comments
    if (tok.type === "block_comment") {
      if (tok.hadNewlineBefore && out.length > 0) {
        ensureNewline(currentLineLevel());
      } else {
        ensureSpace();
      }
      out.push(tok.value);
      if (tok.value.includes("\n")) {
        ensureNewline(currentLineLevel());
      } else {
        out.push(" ");
      }
      continue;
    }

    // 3. Punctuation
    if (tok.type === "punct") {
      if (tok.value === "(") {
        const prev = prevCodeToken(idx);
        const prevUpper = prev && prev.type === "word" ? prev.value.toUpperCase() : "";
        const isPrevKeyword =
          prev &&
          prev.type === "word" &&
          SPACE_BEFORE_PAREN_KEYWORDS.has(prevUpper);

        if (isPrevKeyword || (prev && (prev.type === "op" || prev.value === ","))) {
          ensureSpace();
        }

        if (isSubqueryStart(nonWs, idx)) {
          const parentContentLevel = currentLineLevel();
          out.push("(");
          const subFrame = createQueryFrame(parentContentLevel + 1, "subquery");
          scopes.push(subFrame);
          ensureNewline(subFrame.baseLevel);
        } else {
          const inPred =
            PREDICATE_CLAUSES.has(qFrame.activeClause) ||
            (caseStack.length > 0 && caseStack[caseStack.length - 1].inWhen);
          const breakInner =
            prevUpper !== "OVER" &&
            !UPPER_FUNCTIONS.has(prevUpper) &&
            shouldBreakBooleanParen(nonWs, idx, inPred);

          const parentContentLevel = currentLineLevel();
          out.push("(");
          scopes.push({
            kind: "paren",
            bodyLevel: breakInner ? parentContentLevel + 1 : parentContentLevel,
            multiline: breakInner,
            pendingBetween: false,
          });
          if (breakInner) {
            ensureNewline(parentContentLevel + 1);
          }
        }
        continue;
      }

      if (tok.value === ")") {
        const popped = scopes.length > 1 ? scopes.pop() : null;
        if (popped && popped.kind === "query") {
          ensureNewline(Math.max(0, popped.baseLevel - 1));
        } else if (popped && popped.kind === "paren" && popped.multiline) {
          ensureNewline(Math.max(0, popped.bodyLevel - 1));
        } else if (endsWithNewline()) {
          // If content inside ended with newline (e.g. SUM(CASE ... END)), align ) cleanly
          ensureNewline(currentLineLevel());
        }
        out.push(")");
        continue;
      }

      if (tok.value === ",") {
        if (scope.kind === "query" && caseStack.length === 0) {
          out.push(",");
          if (qFrame.activeClause === "WITH" || qFrame.activeClause === "WITH RECURSIVE") {
            ensureNewline(qFrame.baseLevel);
          } else if (COMMA_BREAK_CLAUSES.has(qFrame.activeClause)) {
            ensureNewline(qFrame.baseLevel + 1);
          } else {
            ensureNewline(qFrame.clauseLevel);
          }
        } else {
          out.push(", ");
        }
        continue;
      }

      if (tok.value === ";") {
        while (scopes.length > 1) scopes.pop();
        caseStack.length = 0;
        scopes[0] = createQueryFrame(0, "root");
        // Strip any trailing whitespace before semicolon
        if (out.length > 0) {
          out[out.length - 1] = out[out.length - 1].replace(/[ \t]+$/, "");
        }
        out.push(";\n\n");
        continue;
      }

      if (tok.value === ".") {
        if (out.length > 0) {
          out[out.length - 1] = out[out.length - 1].replace(/[ \t]+$/, "");
        }
        out.push(".");
        continue;
      }
    }

    // 4. Operators
    if (tok.type === "op") {
      // No-space PostgreSQL operators
      if (
        tok.value === "::" ||
        tok.value === "->" ||
        tok.value === "->>" ||
        tok.value === "#>" ||
        tok.value === "#>>"
      ) {
        if (out.length > 0) {
          out[out.length - 1] = out[out.length - 1].replace(/[ \t]+$/, "");
        }
        out.push(tok.value);
        continue;
      }

      const prev = prevCodeToken(idx);
      const next = nextCodeToken(idx);
      const prevUpper = prev && prev.type === "word" ? prev.value.toUpperCase() : "";

      // Wildcard "*" (SELECT *, COUNT(*), t.*)
      if (tok.value === "*") {
        const isWildcard =
          !prev ||
          prev.value === "(" ||
          prev.value === "," ||
          prev.value === "." ||
          prevUpper === "SELECT" ||
          prevUpper === "DISTINCT";
        if (isWildcard) {
          if (prev && prev.value !== "." && prev.value !== "(") ensureSpace();
          out.push("*");
          continue;
        }
      }

      // Unary + or - (e.g. -10, amount > -5, (-x))
      if (tok.value === "-" || tok.value === "+") {
        const isUnary =
          !prev ||
          prev.value === "(" ||
          prev.value === "," ||
          prev.type === "op" ||
          (prev.type === "word" && UNARY_PREV_WORDS.has(prevUpper));
        if (isUnary) {
          if (prev && prev.value !== "(") ensureSpace();
          out.push(tok.value);
          pendingUnaryOperand = true;
          continue;
        }
      }

      // Binary operator
      ensureSpace();
      out.push(tok.value);
      if (next) out.push(" ");
      continue;
    }

    // 5. Words / Keywords / Clauses
    if (tok.type === "word") {
      const upper = tok.value.toUpperCase();
      const twoWords = `${upper} ${peekWordAt(idx + 1)}`;
      const threeWords = `${twoWords} ${peekWordAt(idx + 2)}`;
      const fourWords = `${threeWords} ${peekWordAt(idx + 3)}`;

      // Detect major SQL clauses only when in a query scope (not inside function/IN/OVER parens) and not inside a CASE expression
      let matchedClause = null;
      if (scope.kind === "query" && caseStack.length === 0) {
        for (const candidate of [fourWords, threeWords, twoWords, upper]) {
          if (MAJOR_CLAUSES.includes(candidate)) {
            matchedClause = candidate;
            break;
          }
        }
      }

      if (matchedClause) {
        const wordCount = matchedClause.split(" ").length;
        const isSub = SUB_CLAUSES.has(matchedClause);
        const clauseLineLevel = isSub ? qFrame.baseLevel + 1 : qFrame.baseLevel;
        qFrame.activeClause = matchedClause;
        qFrame.pendingBetween = false;

        if (matchedClause === "UNION" || matchedClause === "UNION ALL" || matchedClause === "INTERSECT" || matchedClause === "EXCEPT") {
          ensureNewline(qFrame.baseLevel);
        } else if (out.length > 0) {
          ensureNewline(clauseLineLevel);
        }

        out.push(matchedClause);

        if (LINE_BREAK_AFTER_CLAUSE.has(matchedClause)) {
          qFrame.clauseLevel = qFrame.baseLevel + 1;
          ensureNewline(qFrame.clauseLevel);
        } else if (isSub) {
          qFrame.clauseLevel = qFrame.baseLevel + 1;
          out.push(" ");
        } else {
          qFrame.clauseLevel = qFrame.baseLevel;
          out.push(" ");
        }

        idx += wordCount - 1;
        continue;
      }

      // CASE expression start
      if (upper === "CASE") {
        const baseLvl = currentLineLevel();
        ensureSpace();
        out.push("CASE");
        const nextTok = nextCodeToken(idx);
        const isSearched = nextTok && nextTok.type === "word" && nextTok.value.toUpperCase() === "WHEN";
        caseStack.push({
          baseLevel: baseLvl,
          whenLevel: baseLvl + 1,
          inWhen: false,
          inNestedCaseBranch: false,
          whenMultiline: false,
        });
        if (!isSearched) {
          // Simple CASE <expr>: space before expression, newline before first WHEN
          out.push(" ");
        }
        continue;
      }

      // WHEN inside CASE
      if (upper === "WHEN" && caseStack.length > 0) {
        const cf = caseStack[caseStack.length - 1];
        cf.inWhen = true;
        cf.inNestedCaseBranch = false;
        cf.whenMultiline = false;
        ensureNewline(cf.whenLevel);
        out.push("WHEN ");
        continue;
      }

      // THEN inside CASE
      if (upper === "THEN" && caseStack.length > 0) {
        const cf = caseStack[caseStack.length - 1];
        cf.inWhen = false;
        const nextTok = nextCodeToken(idx);
        const nextIsCase = nextTok && nextTok.type === "word" && nextTok.value.toUpperCase() === "CASE";
        cf.inNestedCaseBranch = Boolean(nextIsCase);
        if (cf.whenMultiline) {
          ensureNewline(cf.whenLevel + 1);
          out.push("THEN");
        } else {
          ensureSpace();
          out.push("THEN");
        }
        if (nextIsCase) {
          ensureNewline(cf.whenLevel + 1);
        } else {
          out.push(" ");
        }
        continue;
      }

      // ELSE inside CASE
      if (upper === "ELSE" && caseStack.length > 0) {
        const cf = caseStack[caseStack.length - 1];
        cf.inWhen = false;
        const nextTok = nextCodeToken(idx);
        const nextIsCase = nextTok && nextTok.type === "word" && nextTok.value.toUpperCase() === "CASE";
        cf.inNestedCaseBranch = Boolean(nextIsCase);
        ensureNewline(cf.whenLevel);
        out.push("ELSE");
        if (nextIsCase) {
          ensureNewline(cf.whenLevel + 1);
        } else {
          out.push(" ");
        }
        continue;
      }

      // END closing CASE
      if (upper === "END" && caseStack.length > 0) {
        const cf = caseStack.pop();
        if (caseStack.length > 0) {
          caseStack[caseStack.length - 1].inNestedCaseBranch = false;
        }
        ensureNewline(cf.baseLevel);
        out.push("END");
        continue;
      }

      // Track BETWEEN ... AND ... at current scope level so BETWEEN's AND stays inline
      if (upper === "BETWEEN") {
        scope.pendingBetween = true;
      }

      // Logical AND / OR formatting in WHERE, HAVING, ON, CASE WHEN, or multi-line paren groups
      if (upper === "AND" || upper === "OR") {
        if (upper === "AND" && scope.pendingBetween) {
          scope.pendingBetween = false;
          ensureSpace();
          out.push("AND ");
          continue;
        }

        const activeCase = caseStack.length > 0 ? caseStack[caseStack.length - 1] : null;
        if (activeCase && activeCase.inWhen) {
          activeCase.whenMultiline = true;
          ensureNewline(activeCase.whenLevel + 1);
          out.push(upper, " ");
          continue;
        }

        if (
          (scope.kind === "query" && PREDICATE_CLAUSES.has(qFrame.activeClause)) ||
          (scope.kind === "paren" && scope.multiline)
        ) {
          ensureNewline(scope.kind === "paren" ? scope.bodyLevel : qFrame.clauseLevel);
          out.push(upper, " ");
          continue;
        }
      }

      const next = nextCodeToken(idx);
      const isFunctionCall =
        next &&
        next.type === "punct" &&
        next.value === "(" &&
        !SPACE_BEFORE_PAREN_KEYWORDS.has(upper);

      const formattedWord =
        UPPER_KEYWORDS.has(upper) || (isFunctionCall && UPPER_FUNCTIONS.has(upper))
          ? upper
          : tok.value;

      ensureSpace();
      out.push(formattedWord);
      if (!isFunctionCall && next && next.type !== "punct" && next.type !== "op") {
        out.push(" ");
      }
      continue;
    }

    // 6. String literal or double-quoted identifier
    ensureSpace();
    out.push(tok.value);
  }

  return (
    out
      .join("")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim() + "\n"
  );
}
