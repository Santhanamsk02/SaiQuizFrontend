import { useRef, useState } from "react";
import { Bold, Check, Code, Copy, Italic, Link2, List, ListOrdered } from "lucide-react";

/**
 * Rich-text inline tokenizer supporting **bold**, *italic*, `code`, and [label](url).
 */
function renderInlineTokens(text, keyPrefix = "t") {
  const str = String(text || "");
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  const parts = str.split(tokenRegex);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}_${idx}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={key} className="italic text-slate-800">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={key}
          className="rounded border border-sky-200/80 bg-sky-50 px-1.5 py-0.5 font-mono text-[0.9em] font-semibold text-sky-900"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const href = linkMatch[2].trim();
      const safeHref = /^https?:\/\//i.test(href) ? href : "#";
      return (
        <a
          key={key}
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <span key={key}>{part}</span>;
  });
}

export function RichTextRenderer({ text, className = "" }) {
  const lines = String(text || "").split(/\r?\n/);
  const blocks = [];
  let listBuf = null;

  const flushList = () => {
    if (listBuf) {
      blocks.push(listBuf);
      listBuf = null;
    }
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
    const numMatch = trimmed.match(/^\d+\.\s+(.*)$/);

    if (bulletMatch) {
      if (!listBuf || listBuf.kind !== "ul") {
        flushList();
        listBuf = { kind: "ul", items: [] };
      }
      listBuf.items.push(bulletMatch[1]);
    } else if (numMatch) {
      if (!listBuf || listBuf.kind !== "ol") {
        flushList();
        listBuf = { kind: "ol", items: [] };
      }
      listBuf.items.push(numMatch[1]);
    } else {
      flushList();
      if (trimmed) {
        blocks.push({ kind: "p", text: line, key: idx });
      }
    }
  });
  flushList();

  if (blocks.length === 0) return null;

  return (
    <div className={`space-y-2.5 text-sm leading-relaxed text-slate-700 ${className}`}>
      {blocks.map((blk, i) => {
        if (blk.kind === "ul") {
          return (
            <ul key={`ul_${i}`} className="list-disc space-y-1 pl-5 text-slate-700">
              {blk.items.map((item, j) => (
                <li key={j}>{renderInlineTokens(item, `ul_${i}_${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (blk.kind === "ol") {
          return (
            <ol key={`ol_${i}`} className="list-decimal space-y-1 pl-5 text-slate-700">
              {blk.items.map((item, j) => (
                <li key={j}>{renderInlineTokens(item, `ol_${i}_${j}`)}</li>
              ))}
            </ol>
          );
        }
        return <p key={`p_${i}`}>{renderInlineTokens(blk.text, `p_${i}`)}</p>;
      })}
    </div>
  );
}

export function RichParagraphEditor({ value, onChange, placeholder = "Write paragraph content..." }) {
  const areaRef = useRef(null);

  const wrapSelection = (before, after = "", fallback = "text") => {
    const el = areaRef.current;
    const raw = String(value || "");
    if (!el) {
      onChange(`${raw}${before}${fallback}${after}`);
      return;
    }
    const start = el.selectionStart ?? raw.length;
    const end = el.selectionEnd ?? raw.length;
    const selected = raw.slice(start, end) || fallback;
    const next = `${raw.slice(0, start)}${before}${selected}${after}${raw.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertLinePrefix = (prefix) => {
    const el = areaRef.current;
    const raw = String(value || "");
    if (!el) {
      onChange(`${raw}${raw ? "\n" : ""}${prefix}`);
      return;
    }
    const start = el.selectionStart ?? raw.length;
    const lineStart = raw.lastIndexOf("\n", start - 1) + 1;
    const next = `${raw.slice(0, lineStart)}${prefix}${raw.slice(lineStart)}`;
    onChange(next);
    requestAnimationFrame(() => el.focus());
  };

  return (
    <div className="overflow-hidden rounded-xl border border-sky-200 bg-white">
      <div className="flex flex-wrap items-center gap-1 border-b border-sky-100 bg-sky-50/60 px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => wrapSelection("**", "**", "bold text")}
          title="Bold (**text**)"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white hover:text-sky-800"
        >
          <Bold className="h-3.5 w-3.5" />
          <span>Bold</span>
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("*", "*", "italic text")}
          title="Italic (*text*)"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white hover:text-sky-800"
        >
          <Italic className="h-3.5 w-3.5" />
          <span>Italic</span>
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("`", "`", "code")}
          title="Inline Code (`code`)"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white hover:text-sky-800"
        >
          <Code className="h-3.5 w-3.5" />
          <span>Code</span>
        </button>
        <button
          type="button"
          onClick={() => insertLinePrefix("- ")}
          title="Bullet list item"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white hover:text-sky-800"
        >
          <List className="h-3.5 w-3.5" />
          <span>Bullets</span>
        </button>
        <button
          type="button"
          onClick={() => insertLinePrefix("1. ")}
          title="Numbered list item"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white hover:text-sky-800"
        >
          <ListOrdered className="h-3.5 w-3.5" />
          <span>Numbered</span>
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("[", "](https://example.com)", "Link Label")}
          title="Insert link"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white hover:text-sky-800"
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>Link</span>
        </button>
      </div>
      <textarea
        ref={areaRef}
        rows={4}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full resize-y px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none"
      />
    </div>
  );
}

const KEYWORDS_BY_LANG = new Set([
  "public", "private", "protected", "class", "interface", "extends", "implements", "static", "final", "void",
  "return", "if", "else", "for", "while", "switch", "case", "break", "continue", "new", "try", "catch",
  "finally", "throw", "throws", "import", "package", "def", "lambda", "async", "await", "yield", "with",
  "as", "from", "function", "const", "let", "var", "export", "default", "true", "false", "null", "None",
  "SELECT", "FROM", "WHERE", "JOIN", "INNER", "LEFT", "RIGHT", "ON", "GROUP", "BY", "HAVING", "ORDER",
  "ASC", "DESC", "LIMIT", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "CREATE", "TABLE",
  "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "NOT", "NULL", "AND", "OR", "IN", "AS", "DISTINCT", "COUNT",
  "SUM", "AVG", "MIN", "MAX", "CASE", "WHEN", "THEN", "ELSE", "END", "int", "long", "double", "boolean",
  "String", "List", "Map", "Set", "Integer", "varchar", "INT", "VARCHAR", "NUMERIC", "DATE",
]);

function highlightLineTokens(line) {
  const tokenRegex = /(\/\/.*$|--.*$|#.*$|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  const result = [];
  let lastIdx = 0;
  let match;
  let k = 0;
  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      result.push(<span key={`p_${k++}`}>{line.slice(lastIdx, match.index)}</span>);
    }
    const tok = match[0];
    let cls = "text-slate-800";
    if (tok.startsWith("//") || tok.startsWith("--") || tok.startsWith("#")) {
      cls = "italic text-slate-400";
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      cls = "text-emerald-700";
    } else if (/^\d/.test(tok)) {
      cls = "text-amber-700 font-semibold";
    } else if (KEYWORDS_BY_LANG.has(tok) || KEYWORDS_BY_LANG.has(tok.toUpperCase())) {
      cls = "text-sky-700 font-bold";
    }
    result.push(
      <span key={`t_${k++}`} className={cls}>
        {tok}
      </span>
    );
    lastIdx = tokenRegex.lastIndex;
  }
  if (lastIdx < line.length) {
    result.push(<span key={`e_${k++}`}>{line.slice(lastIdx)}</span>);
  }
  return result.length > 0 ? result : "\u00A0";
}

export function SyntaxCodeViewer({ code = "", language = "java", filename = "" }) {
  const [copied, setCopied] = useState(false);
  const lines = String(code || "").split(/\r?\n/);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(String(code || ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-sky-200/90 bg-white shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-sky-50/90 via-white to-blue-50/60 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className="rounded-md border border-sky-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-sky-800">
            {language || "code"}
          </span>
          {filename && (
            <span className="font-mono text-xs font-semibold text-slate-600">{filename}</span>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-900"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <div className="overflow-x-auto bg-slate-50/40 p-3 font-mono text-xs leading-6">
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, idx) => (
              <tr key={idx} className="hover:bg-sky-50/60">
                <td className="w-9 select-none pr-3 text-right text-[11px] text-slate-400">
                  {idx + 1}
                </td>
                <td className="whitespace-pre text-slate-800">{highlightLineTokens(line)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Lightweight readable math expression formatter supporting superscripts (^),
 * subscripts (_), fractions (\frac{a}{b}), roots (\sqrt{x}), and common symbols.
 */
export function MathFormulaRenderer({ expression = "" }) {
  const normalized = String(expression || "")
    .replace(/\\leq/g, "≤")
    .replace(/\\geq/g, "≥")
    .replace(/\\neq/g, "≠")
    .replace(/\\approx/g, "≈")
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·")
    .replace(/\\pm/g, "±")
    .replace(/\\pi/g, "π")
    .replace(/\\theta/g, "θ")
    .replace(/\\alpha/g, "α")
    .replace(/\\beta/g, "β")
    .replace(/\\gamma/g, "γ")
    .replace(/\\sum/g, "∑")
    .replace(/\\int/g, "∫")
    .replace(/\\infty/g, "∞")
    .replace(/\\to/g, "→")
    .replace(/\\sqrt\{([^}]+)\}/g, "√($1)")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1) / ($2)");

  const tokens = normalized.split(/(\^\{[^}]+\}|\^[A-Za-z0-9]+|_\{[^}]+\}|_[A-Za-z0-9]+)/g);

  return (
    <span className="font-serif text-lg font-medium tracking-wide text-slate-900 sm:text-xl">
      {tokens.map((tok, i) => {
        if (tok.startsWith("^")) {
          const inner = tok.startsWith("^{") ? tok.slice(2, -1) : tok.slice(1);
          return (
            <sup key={i} className="ml-0.5 text-[0.72em] font-semibold text-sky-800">
              {inner}
            </sup>
          );
        }
        if (tok.startsWith("_")) {
          const inner = tok.startsWith("_{") ? tok.slice(2, -1) : tok.slice(1);
          return (
            <sub key={i} className="ml-0.5 text-[0.72em] font-semibold text-slate-600">
              {inner}
            </sub>
          );
        }
        return <span key={i}>{tok}</span>;
      })}
    </span>
  );
}
