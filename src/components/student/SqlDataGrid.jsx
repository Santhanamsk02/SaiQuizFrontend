function formatCellValue(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

/**
 * Light-themed PostgreSQL table data grid with column types, NULL pills, booleans,
 * row numbers, and horizontal scrolling.
 */
export function SqlDataGrid({
  fields = [],
  rows = [],
  emptyMessage = "0 rows returned.",
  compact = false,
  showRowNumbers = true,
  caption = null,
  fontSize = null,
  mismatchColumns = [],
  mismatchRows = [],
  mismatchCells = null,
  mismatchTone = "actual", // "actual" (rose) | "expected" (amber)
}) {
  const normalizedFields = fields.map((f) =>
    typeof f === "string" ? { name: f, typeName: null } : f
  );
  const mismatchColSet = new Set(Array.isArray(mismatchColumns) ? mismatchColumns : []);
  const mismatchRowSet = new Set(Array.isArray(mismatchRows) ? mismatchRows : []);
  const isExpectedTone = mismatchTone === "expected";

  const customFontPx = fontSize ? Math.min(24, Math.max(11, Number(fontSize))) : null;
  const gridTextStyle = customFontPx
    ? { fontSize: `${Math.max(11, customFontPx - (compact ? 1 : 0))}px` }
    : undefined;

  if (normalizedFields.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-xs text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-sky-200/80 bg-white">
      {caption && (
        <div className="border-b border-sky-100 bg-sky-50/60 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-900">
          {caption}
        </div>
      )}
      <div
        className="overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label={caption || "SQL data grid"}
      >
        <table
          style={gridTextStyle}
          className={`w-full border-collapse text-left font-mono ${
            gridTextStyle ? "" : compact ? "text-[11px]" : "text-xs"
          }`}
        >
          <thead>
            <tr className="border-b border-sky-100 bg-sky-50/70 text-slate-700">
              {showRowNumbers && (
                <th scope="col" className="w-10 border-r border-sky-100 px-2.5 py-2 text-center font-semibold text-slate-400">
                  #
                </th>
              )}
              {normalizedFields.map((field, idx) => {
                const isColMismatch = mismatchColSet.has(idx);
                return (
                  <th
                    key={`${field.name}-${idx}`}
                    scope="col"
                    title={isColMismatch ? `Column mismatch: "${field.name}"` : undefined}
                    className={`whitespace-nowrap border-r px-3 py-2 last:border-r-0 transition-colors ${
                      isColMismatch
                        ? isExpectedTone
                          ? "border-amber-300 bg-amber-100/90 text-amber-950 ring-1 ring-inset ring-amber-400"
                          : "border-rose-300 bg-rose-100/90 text-rose-950 ring-1 ring-inset ring-rose-400"
                        : "border-sky-100/70"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-bold ${
                          isColMismatch
                            ? isExpectedTone
                              ? "text-amber-950"
                              : "text-rose-950"
                            : "text-slate-800"
                        }`}
                      >
                        {field.name}
                      </span>
                      {field.typeName && (
                        <span className="rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 border border-sky-200/70">
                          {field.typeName}
                        </span>
                      )}
                      {isColMismatch && (
                        <span
                          className={`rounded px-1 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${
                            isExpectedTone
                              ? "bg-amber-200/90 text-amber-950"
                              : "bg-rose-200/90 text-rose-900"
                          }`}
                        >
                          !
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={normalizedFields.length + (showRowNumbers ? 1 : 0)}
                  className="px-3 py-4 text-center font-sans text-xs text-slate-500"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row, rIdx) => {
                const cells = Array.isArray(row)
                  ? row
                  : normalizedFields.map((f) => row?.[f.name] ?? null);
                const isRowMismatch = mismatchRowSet.has(rIdx);
                const rowCellSet = new Set(
                  mismatchCells && Array.isArray(mismatchCells[rIdx]) ? mismatchCells[rIdx] : []
                );
                const rowTrClass = isRowMismatch
                  ? isExpectedTone
                    ? "bg-amber-50/90 hover:bg-amber-100/75"
                    : "bg-rose-50/90 hover:bg-rose-100/75"
                  : "transition-colors hover:bg-sky-50/40";
                return (
                  <tr key={rIdx} className={rowTrClass} data-mismatch-row={isRowMismatch ? "true" : undefined}>
                    {showRowNumbers && (
                      <td
                        title={isRowMismatch ? `Row ${rIdx + 1} differs` : undefined}
                        className={`border-r px-2.5 py-1.5 text-center text-[10px] font-semibold ${
                          isRowMismatch
                            ? isExpectedTone
                              ? "border-amber-200 border-l-4 border-l-amber-500 bg-amber-100/90 text-amber-900"
                              : "border-rose-200 border-l-4 border-l-rose-500 bg-rose-100/90 text-rose-800"
                            : "border-slate-100 bg-slate-50/50 text-slate-400"
                        }`}
                      >
                        <span className="inline-flex items-center gap-0.5">
                          {isRowMismatch && <span aria-hidden="true">!</span>}
                          <span>{rIdx + 1}</span>
                        </span>
                      </td>
                    )}
                    {normalizedFields.map((field, cIdx) => {
                      const raw = cells[cIdx];
                      const isColMismatch = mismatchColSet.has(cIdx);
                      const isCellMismatch = rowCellSet.has(cIdx);
                      const tdHighlightClass = isCellMismatch
                        ? isExpectedTone
                          ? "bg-amber-100/95 ring-1 ring-inset ring-amber-400 font-bold text-amber-950"
                          : "bg-rose-100/95 ring-1 ring-inset ring-rose-400 font-bold text-rose-950"
                        : isColMismatch
                        ? isExpectedTone
                          ? "bg-amber-50/55"
                          : "bg-rose-50/55"
                        : "";

                      if (raw === null || raw === undefined) {
                        return (
                          <td
                            key={cIdx}
                            className={`border-r border-slate-100/80 px-3 py-1.5 last:border-r-0 ${tdHighlightClass}`}
                          >
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">
                              NULL
                            </span>
                          </td>
                        );
                      }
                      if (typeof raw === "boolean") {
                        return (
                          <td
                            key={cIdx}
                            className={`border-r border-slate-100/80 px-3 py-1.5 last:border-r-0 ${tdHighlightClass}`}
                          >
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                raw
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border border-rose-200"
                              }`}
                            >
                              {String(raw)}
                            </span>
                          </td>
                        );
                      }
                      const isNumeric = typeof raw === "number";
                      return (
                        <td
                          key={cIdx}
                          className={`whitespace-nowrap border-r border-slate-100/80 px-3 py-1.5 last:border-r-0 ${
                            isCellMismatch
                              ? isExpectedTone
                                ? "text-amber-950"
                                : "text-rose-950"
                              : "text-slate-800"
                          } ${isNumeric ? "text-right font-semibold text-sky-950" : ""} ${tdHighlightClass}`}
                        >
                          {formatCellValue(raw)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
