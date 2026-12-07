import { useEffect, useState } from "react";
import { AlertTriangle, Clock, Mail, Phone, ShieldAlert, ShieldCheck } from "lucide-react";
import { adminApi } from "../../services/api";
import { Badge, Modal, Spinner } from "../ui/Common";
import { formatDateTime, formatDurationSeconds, statusMeta } from "../../utils/formatters";
import ScoreRing from "../results/ScoreRing";
import QuestionBreakdownList from "../results/QuestionBreakdownList";

export default function AttemptDetailModal({ attemptId, open, onClose }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!open || !attemptId) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    adminApi
      .getAttemptDetail(attemptId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Failed to load attempt details.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attemptId, open]);

  const meta = statusMeta(data?.status);
  const durationSeconds =
    data?.started_at && data?.submitted_at
      ? Math.max(
          0,
          Math.floor(
            (new Date(data.submitted_at).getTime() - new Date(data.started_at).getTime()) /
              1000
          )
        )
      : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        data
          ? `${data.student_name} — ${data.quiz_title}`
          : "Attempt Report"
      }
      subtitle={
        data
          ? `Attempt #${data.attempt_number} of ${data.max_attempts}`
          : ""
      }
      maxWidth="max-w-4xl"
    >
      {loading && <Spinner label="Loading attempt report..." />}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {!loading && !error && data && (
        <div className="space-y-6">
          {/* Hero Summary */}
          <div className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 sm:flex-row sm:items-center">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {data.passed === true ? (
                  <Badge variant="success">Passed</Badge>
                ) : data.passed === false ? (
                  <Badge variant="danger">Failed</Badge>
                ) : null}
                <Badge variant={meta.variant}>{meta.label}</Badge>
                <Badge variant={data.violation_count > 0 ? "danger" : "success"}>
                  {data.violation_count > 0 ? (
                    <ShieldAlert className="h-3 w-3" />
                  ) : (
                    <ShieldCheck className="h-3 w-3" />
                  )}
                  {data.violation_count} / {data.max_violations} Warnings
                </Badge>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  {data.student_email}
                </span>
                {data.student_phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {data.student_phone}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                <span>Started: {formatDateTime(data.started_at)}</span>
                <span>Submitted: {formatDateTime(data.submitted_at)}</span>
                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {formatDurationSeconds(durationSeconds)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <ScoreRing
                percentage={data.percentage ?? 0}
                passed={data.passed}
                size={84}
                strokeWidth={8}
              />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Score
                </p>
                <p className="font-mono text-xl font-bold text-slate-900">
                  {data.score ?? 0} / {data.max_score}
                </p>
                <p className="text-xs text-slate-500">
                  {data.graded_details.filter((d) => d.is_correct).length} /{" "}
                  {data.graded_details.length} correct
                </p>
              </div>
            </div>
          </div>

          {/* Proctoring Violation Timeline */}
          <section>
            <h3 className="mb-2.5 flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              Proctoring & Violation Timeline ({data.violations.length})
            </h3>
            {data.violations.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-800">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                Verified clean attempt — no tab switches, fullscreen exits, or malpractice events logged.
              </div>
            ) : (
              <div className="divide-y divide-rose-100 rounded-xl border border-rose-200 bg-rose-50/40">
                {data.violations.map((v, vIdx) => (
                  <div key={v.id} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 font-mono text-xs font-bold text-rose-700">
                        {vIdx + 1}
                      </span>
                      <div>
                        <span className="font-semibold capitalize text-rose-950">
                          {v.violation_type.replace(/_/g, " ")}
                        </span>
                        {v.details && <p className="text-xs text-rose-700">{v.details}</p>}
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {formatDateTime(v.occurred_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Question Breakdown */}
          <section>
            <h3 className="mb-3 text-sm font-bold text-slate-900">
              Question-by-Question Breakdown ({data.graded_details.length})
            </h3>
            <QuestionBreakdownList
              details={data.graded_details}
              answerLabel="Student Answer"
              expectedLabel="Expected Answer"
            />
          </section>
        </div>
      )}
    </Modal>
  );
}
