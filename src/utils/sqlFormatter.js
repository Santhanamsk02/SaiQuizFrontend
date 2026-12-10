/**
 * Lightweight deterministic PostgreSQL SQL formatter.
 * Preserves string literals ('...'), double-quoted identifiers ("..."),
 * single-line comments (-- ...), and block comments (/* ... * /).
 */

const MAJOR_CLAUSES = [
  "WITH",
  "SELECT",
  "FROM",
  "WHERE",
  "GROUP BY",
  "HAVING",
  "ORDER BY",
  "LIMIT",
  "OFFSET",
  "UNION ALL",
  "UNION",
  "INTERSECT",
  "EXCEPT",
  "INSERT INTO",
  "VALUES",
  "UPDATE",
  "SET",
  "DELETE FROM",
  "RETURNING",
  "INNER JOIN",
  "LEFT OUTER JOIN",
  "LEFT JOIN",
  "RIGHT OUTER JOIN",
  "RIGHT JOIN",
  "FULL OUTER JOIN",
  "FULL JOIN",
  "CROSS JOIN",
  "JOIN",
  "ON",
];

const UPPER_KEYWORDS = new Set([
  "SELECT", "DISTINCT", "FROM", "WHERE", "AND", "OR", "NOT", "IN", "IS", "NULL",
  "AS", "ON", "JOIN", "INNER", "LEFT", "RIGHT", "FULL", "OUTER", "CROSS",
  "GROUP", "BY", "HAVING", "ORDER", "ASC", "DESC", "NULLS", "FIRST", "LAST",
  "LIMIT", "OFFSET", "UNION", "ALL", "INTERSECT", "EXCEPT", "WITH", "RECURSIVE",
  "CASE", "WHEN", "THEN", "ELSE", "END", "CAST", "OVER", "PARTITION",
  "ROWS", "RANGE", "BETWEEN", "UNBOUNDED", "PRECEDING", "FOLLOWING", "CURRENT", "ROW",
  "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "RETURNING",
  "CREATE", "TABLE", "SCHEMA", "IF", "EXISTS", "PRIMARY", "KEY", "REFERENCES",
  "COUNT", "SUM", "AVG", "MIN", "MAX", "COALESCE", "NULLIF", "ROUND",
  "ROW_NUMBER", "RANK", "DENSE_RANK", "LAG", "LEAD", "FIRST_VALUE", "LAST_VALUE",
  "DATE_TRUNC", "TO_CHAR", "EXTRACT", "TRUE", "FALSE", "LIKE", "ILIKE", "EXISTS",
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

    // Single-quoted string literal (handles '' escapes)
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

    // Double-quoted identifier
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

    // Punctuation / operator
    tokens.push({ type: "punct", value: ch });
    i++;
  }
  return tokens;
}

export function formatSql(rawSql) {
  if (!rawSql || !rawSql.trim()) return rawSql || "";

  const tokens = tokenizeSqlPreservingLiterals(rawSql);
  const nonWs = tokens.filter((t) => t.type !== "ws");
  if (nonWs.length === 0) return "";

  const out = [];
  let parenDepth = 0;

  const peekWord = (idx) => {
    const t = nonWs[idx];
    return t && t.type === "word" ? t.value.toUpperCase() : "";
  };

  for (let idx = 0; idx < nonWs.length; idx++) {
    const tok = nonWs[idx];

    if (tok.type === "line_comment") {
      if (out.length > 0 && !out[out.length - 1].endsWith("\n")) {
        out.push(" ");
      }
      out.push(tok.value, "\n");
      continue;
    }

    if (tok.type === "block_comment") {
      out.push(tok.value, " ");
      continue;
    }

    if (tok.type === "punct") {
      if (tok.value === "(") {
        parenDepth++;
        out.push("(");
        continue;
      }
      if (tok.value === ")") {
        parenDepth = Math.max(0, parenDepth - 1);
        out.push(")");
        continue;
      }
      if (tok.value === ",") {
        if (parenDepth === 0) {
          out.push(",\n    ");
        } else {
          out.push(", ");
        }
        continue;
      }
      if (tok.value === ";") {
        out.push(";\n\n");
        continue;
      }
      if (tok.value === ".") {
        out.push(".");
        continue;
      }
      // Operators like =, <, >, +, -, *, /
      const prev = out[out.length - 1] || "";
      const needsSpaceBefore =
        prev && !prev.endsWith(" ") && !prev.endsWith("\n") && !prev.endsWith("(");
      const next = nonWs[idx + 1];
      const compoundOp =
        next &&
        next.type === "punct" &&
        ["=", ">", "<", "|", ":"].includes(next.value) &&
        ["<", ">", "!", "|", ":"].includes(tok.value);
      if (compoundOp) {
        if (needsSpaceBefore && tok.value !== ":") out.push(" ");
        out.push(tok.value, next.value);
        if (tok.value !== ":") out.push(" ");
        idx++;
        continue;
      }
      if (tok.value === ":" && next?.value === ":") {
        out.push("::");
        idx++;
        continue;
      }
      if (needsSpaceBefore) out.push(" ");
      out.push(tok.value, " ");
      continue;
    }

    if (tok.type === "word") {
      const upper = tok.value.toUpperCase();
      const twoWords = `${upper} ${peekWord(idx + 1)}`;
      const threeWords = `${twoWords} ${peekWord(idx + 2)}`;

      let matchedClause = null;
      if (parenDepth === 0) {
        if (MAJOR_CLAUSES.includes(threeWords)) matchedClause = threeWords;
        else if (MAJOR_CLAUSES.includes(twoWords)) matchedClause = twoWords;
        else if (MAJOR_CLAUSES.includes(upper)) matchedClause = upper;
      }

      if (matchedClause) {
        const wordCount = matchedClause.split(" ").length;
        if (out.length > 0 && !out[out.length - 1].endsWith("\n")) {
          out.push("\n");
        }
        const indent = matchedClause === "ON" ? "    " : "";
        out.push(indent, matchedClause);
        if (matchedClause === "SELECT") {
          const after = peekWord(idx + 1);
          if (after === "DISTINCT") {
            out.push(" DISTINCT\n    ");
            idx += 1;
          } else {
            out.push("\n    ");
          }
        } else {
          out.push(" ");
        }
        idx += wordCount - 1;
        continue;
      }

      const formattedWord = UPPER_KEYWORDS.has(upper) ? upper : tok.value;
      const prev = out[out.length - 1] || "";
      const next = nonWs[idx + 1];
      const isFunctionCall = next && next.type === "punct" && next.value === "(";
      const needsSpaceBefore =
        prev &&
        !prev.endsWith(" ") &&
        !prev.endsWith("\n") &&
        !prev.endsWith("(") &&
        !prev.endsWith(".") &&
        !prev.endsWith("::");

      if (needsSpaceBefore) out.push(" ");
      out.push(formattedWord);
      if (!isFunctionCall && next && next.type !== "punct") {
        out.push(" ");
      }
      continue;
    }

    // Literal or quoted identifier
    const prev = out[out.length - 1] || "";
    const needsSpaceBefore =
      prev &&
      !prev.endsWith(" ") &&
      !prev.endsWith("\n") &&
      !prev.endsWith("(") &&
      !prev.endsWith(".") &&
      !prev.endsWith("::");
    if (needsSpaceBefore) out.push(" ");
    out.push(tok.value);
  }

  return out
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim() + "\n";
}
