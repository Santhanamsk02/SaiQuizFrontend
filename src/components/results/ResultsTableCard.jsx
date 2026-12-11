import { useMemo, useState } from "react";
import { Download, Eye, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge, Button, Card } from "../ui/Common";
import { formatDateTime, formatDurationSeconds, statusMeta } from "../../utils/formatters";

function escapeCsv(value) {
  const str = value == null ? "" : String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function ResultsTableCard({
  title,
  mode = "quiz",
  results = [],
  emptyText = "No submissions recorded yet.",
  exportFilename = "quiz_results.csv",
  onInspectAttempt,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return results.filter((row) => {
      if (statusFilter === "passed" && row.passed !== true) return false;
      if (statusFilter === "failed" && row.passed !== false) return false;
      if (
        statusFilter === "flagged" &&
        !(row.violation_count > 0 || row.attempt_status === "terminated_malpractice")
      ) {
        return false;
      }
      if (statusFilter === "pending" && row.assignment_status !== "pending") return false;

      if (!q) return true;
      if (mode === "quiz") {
        return (
          row.student_name.toLowerCase().includes(q) ||
          row.student_email.toLowerCase().includes(q) ||
          (row.student_phone || "").toLowerCase().includes(q)
        );
      }
      return row.quiz_title.toLowerCase().includes(q);
    });
  }, [results, search, statusFilter, mode]);

  const handleExportCsv = () => {
    const headers = [
      mode === "quiz" ? "Student Name" : "Quiz Title",
      ...(mode === "quiz" ? ["Email", "Phone"] : []),
      "Attempt",
      "Max Attempts",
      "Status",
      "Score",
      "Max Score",
      "Percentage",
      "Outcome",
      "Duration (s)",
      "Violations",
      "Submitted At",
    ];

    const lines = [headers.map(escapeCsv).join(",")];
    filtered.forEach((r) => {
      const outcome = r.passed === true ? "Passed" : r.passed === false ? "Failed" : "—";
      const cols = [
        mode === "quiz" ? r.student_name : r.quiz_title,
        ...(mode === "quiz" ? [r.student_email, r.student_phone || ""] : []),
        r.attempt_number || "—",
        r.max_attempts,
        r.attempt_status || r.assignment_status,
        r.score ?? "",
        r.max_score ?? "",
        r.percentage ?? "",
        outcome,
        r.duration_seconds ?? "",
        r.violation_count ?? 0,
        r.submitted_at || "",
      ];
      lines.push(cols.map(escapeCsv).join(","));
    });

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = exportFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">
            Showing {filtered.length} of {results.length} record{results.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={mode === "quiz" ? "Search student..." : "Search quiz..."}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter results"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-brand-600 focus:outline-none sm:flex-initial"
            >
              <option value="all">All Outcomes</option>
              <option value="passed">Passed</option>
              <option value="failed">Failed</option>
              <option value="flagged">Flagged / Terminated</option>
              <option value="pending">Pending</option>
            </select>

            {results.length > 0 && (
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            )}
          </div>
        </div>
      </div>

      {results.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">{emptyText}</div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          No records match the current search or filter.
        </div>
      ) : (
        <>
          {/* Mobile Adaptive Cards */}
          <div className="divide-y divide-slate-100 md:hidden">
            {filtered.map((row) => {
              const meta = statusMeta(row.attempt_status || row.assignment_status);
              const pct = row.percentage != null ? Math.round(row.percentage) : null;
              return (
                <div key={row.row_key || row.assignment_id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900">
                        {mode === "quiz" ? row.student_name : row.quiz_title}
                      </p>
                      {mode === "quiz" && (
                        <p className="truncate text-xs text-slate-500">{row.student_email}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {row.attempt_number && (
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          #{row.attempt_number}/{row.max_attempts}
                        </span>
                      )}
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </div>
                  </div>

                  {pct !== null && (
                    <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex items-center justify-between font-mono text-xs">
                        <span className="font-semibold text-slate-700">
                          Score: {row.score}/{row.max_score}
                        </span>
                        <span
                          className={`font-bold ${
                            row.passed ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {row.percentage}% ({row.passed ? "Passed" : "Failed"})
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full ${
                            row.passed ? "bg-emerald-500" : "bg-rose-500"
                          }`}
                          style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-3">
                      <span className="font-mono">{formatDurationSeconds(row.duration_seconds)}</span>
                      {row.attempt_id && (
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            row.violation_count > 0 ? "text-rose-700" : "text-emerald-700"
                          }`}
                        >
                          {row.violation_count > 0 ? (
                            <ShieldAlert className="h-3.5 w-3.5" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5" />
                          )}
                          {row.violation_count} flags
                        </span>
                      )}
                    </div>

                    {row.attempt_id && row.attempt_status !== "in_progress" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onInspectAttempt?.(row.attempt_id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">{mode === "quiz" ? "Student" : "Quiz"}</th>
                  <th className="px-4 py-3">Attempt</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Score & Progress</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Integrity</th>
                  <th className="px-4 py-3">Submitted</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((row) => {
                  const meta = statusMeta(row.attempt_status || row.assignment_status);
                  const pct = row.percentage != null ? Math.round(row.percentage) : null;
                  return (
                    <tr
                      key={row.row_key || row.assignment_id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-6 py-3.5">
                        {mode === "quiz" ? (
                          <div>
                            <p className="font-semibold text-slate-900">{row.student_name}</p>
                            <p className="text-xs text-slate-500">{row.student_email}</p>
                          </div>
                        ) : (
                          <p className="font-semibold text-slate-900">{row.quiz_title}</p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {row.attempt_number ? (
                          <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                            #{row.attempt_number} / {row.max_attempts}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                      </td>

                      <td className="px-4 py-3.5">
                        {pct !== null ? (
                          <div className="min-w-[140px] space-y-1">
                            <div className="flex items-center justify-between font-mono text-xs">
                              <span className="font-semibold text-slate-900">
                                {row.score}/{row.max_score}
                              </span>
                              <span
                                className={`font-bold ${
                                  row.passed ? "text-emerald-700" : "text-rose-700"
                                }`}
                              >
                                {row.percentage}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  row.passed ? "bg-emerald-500" : "bg-rose-500"
                                }`}
                                style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {row.passed === true ? (
                          <Badge variant="success">Passed</Badge>
                        ) : row.passed === false ? (
                          <Badge variant="danger">Failed</Badge>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                        {formatDurationSeconds(row.duration_seconds)}
                      </td>

                      <td className="px-4 py-3.5">
                        {row.attempt_id ? (
                          row.violation_count > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-xs font-semibold text-rose-700">
                              <ShieldAlert className="h-3 w-3" />
                              {row.violation_count} flag{row.violation_count === 1 ? "" : "s"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Clean
                            </span>
                          )
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {formatDateTime(row.submitted_at)}
                      </td>

                      <td className="px-6 py-3.5 text-right">
                        {row.attempt_id && row.attempt_status !== "in_progress" ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => onInspectAttempt?.(row.attempt_id)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Inspect
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
