import { useEffect, useState } from "react";
import {
  Database,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Table2,
} from "lucide-react";
import { SqlDataGrid } from "./SqlDataGrid";

/**
 * Interactive PostgreSQL Table, Constraint & Foreign-Key Relationship Viewer.
 */
export function DatabaseTableViewer({
  inspection,
  loading = false,
  error = "",
  onResetDatabase,
  isSandbox = false,
  fontSize = 14,
}) {
  const effectiveFont = Math.min(24, Math.max(11, Number(fontSize) || 14));
  const tableStyle = {
    fontSize: `${effectiveFont}px`,
    lineHeight: `${Math.round(effectiveFont * 1.45)}px`,
  };
  const badgeStyle = {
    fontSize: `${Math.max(10, effectiveFont - 2)}px`,
  };
  const tables = inspection?.tables || [];
  const relationships = inspection?.relationships || [];
  const [selectedTableName, setSelectedTableName] = useState("");
  const [viewMode, setViewMode] = useState("both"); // both | schema | records

  useEffect(() => {
    if (tables.length === 0) {
      setSelectedTableName("");
      return;
    }
    const exists = tables.some((t) => t.fullName === selectedTableName);
    if (!exists) {
      setSelectedTableName(tables[0].fullName);
    }
  }, [tables, selectedTableName]);

  const activeTable =
    tables.find((t) => t.fullName === selectedTableName) || tables[0] || null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-sky-50/60 px-3 py-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
          <Database className="h-4 w-4 text-sky-600" />
          <span>Database Explorer</span>
          {tables.length > 0 && (
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-700 border border-sky-200">
              {tables.length} table{tables.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border border-sky-200/80 bg-white p-0.5 text-[11px] font-semibold shadow-2xs"
            role="group"
            aria-label="Table view mode"
          >
            {[
              { id: "both", label: "All" },
              { id: "schema", label: "Schema" },
              { id: "records", label: "Records" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`rounded-md px-2.5 py-0.5 transition-all ${
                  viewMode === m.id
                    ? "bg-sky-50 text-sky-700 ring-1 ring-sky-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {onResetDatabase && (
            <button
              type="button"
              onClick={onResetDatabase}
              disabled={loading}
              title={isSandbox ? "Restore initial seed database" : "Reload problem tables"}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : isSandbox ? (
                <RotateCcw className="h-3 w-3" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              <span>{isSandbox ? "Reset DB" : "Reload"}</span>
            </button>
          )}
        </div>
      </div>

      {loading && tables.length === 0 && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-sky-100 bg-sky-50/40 p-6 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          <span>Initializing PostgreSQL tables &amp; seed records...</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {!loading && tables.length === 0 && !error && (
        <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 p-6 text-xs text-slate-500">
          <Table2 className="h-5 w-5 text-slate-400" />
          <p>No user tables found in this session.</p>
        </div>
      )}

      {tables.length > 0 && (
        <>
          {/* Table Tabs */}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Database tables">
            {tables.map((t) => {
              const active = activeTable?.fullName === t.fullName;
              return (
                  <button
                  key={t.fullName}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedTableName(t.fullName)}
                  style={tableStyle}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-semibold transition-colors ${
                    active
                      ? "border-sky-500 bg-sky-600 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  <span className="font-mono">{t.fullName}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                      active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {t.rowCount}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Foreign Key Relationships Strip */}
          {relationships.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-sky-200/80 bg-sky-50/40 p-2.5 text-xs">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-800">
                <Link2 className="h-3.5 w-3.5 text-sky-600" />
                <span>Foreign Key Relationships</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {relationships.map((rel, idx) => {
                  const src =
                    rel.sourceSchema === "public"
                      ? `${rel.sourceTable}.${rel.sourceColumn}`
                      : `${rel.sourceSchema}.${rel.sourceTable}.${rel.sourceColumn}`;
                  const tgt =
                    rel.targetSchema === "public"
                      ? `${rel.targetTable}.${rel.targetColumn}`
                      : `${rel.targetSchema}.${rel.targetTable}.${rel.targetColumn}`;
                  return (
                    <span
                      key={`${rel.constraintName}-${idx}`}
                      style={badgeStyle}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2 py-0.5 font-mono text-sky-900"
                    >
                      <span>{src}</span>
                      <span className="font-sans text-sky-500">→</span>
                      <span>{tgt}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {activeTable && (
            <div className="space-y-3">
              {(viewMode === "both" || viewMode === "schema") && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Structure · {activeTable.fullName} ({activeTable.columns.length} columns)
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table style={tableStyle} className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 font-bold uppercase text-slate-600" style={badgeStyle}>
                          <th scope="col" className="px-3 py-2">Column</th>
                          <th scope="col" className="px-3 py-2">Type</th>
                          <th scope="col" className="px-3 py-2">Keys / Constraints</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeTable.columns.map((col) => (
                          <tr key={col.name}>
                            <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                              {col.name}
                            </td>
                            <td className="px-3 py-1.5">
                              <span
                                style={badgeStyle}
                                className="rounded border border-sky-200/70 bg-sky-50 px-1.5 py-0.5 font-mono font-medium text-sky-800"
                              >
                                {col.dataType}
                              </span>
                            </td>
                            <td className="px-3 py-1.5">
                              <div className="flex flex-wrap gap-1">
                                {col.isPrimaryKey && (
                                  <span
                                    title="Primary Key"
                                    style={badgeStyle}
                                    className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-bold text-amber-800"
                                  >
                                    <KeyRound className="h-3 w-3" />
                                    PK
                                  </span>
                                )}
                                {col.isForeignKey && col.references && (
                                  <span
                                    title={`References ${col.references.table}.${col.references.column}`}
                                    style={badgeStyle}
                                    className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-bold text-indigo-800"
                                  >
                                    <Link2 className="h-3 w-3" />
                                    FK →{" "}
                                    {col.references.schema !== "public"
                                      ? `${col.references.schema}.`
                                      : ""}
                                    {col.references.table}.{col.references.column}
                                  </span>
                                )}
                                {!col.nullable && (
                                  <span
                                    style={badgeStyle}
                                    className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700"
                                  >
                                    NOT NULL
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {(viewMode === "both" || viewMode === "records") && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Records · {activeTable.fullName} ({activeTable.rowCount} row
                    {activeTable.rowCount === 1 ? "" : "s"}
                    {activeTable.truncated ? `, showing first ${activeTable.rows.length}` : ""})
                  </div>
                  <SqlDataGrid
                    fields={activeTable.fields}
                    rows={activeTable.rows}
                    compact
                    fontSize={effectiveFont}
                    emptyMessage="Table is currently empty (0 rows)."
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
