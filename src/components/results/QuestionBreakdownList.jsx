import { useMemo, useState } from "react";
import { Check, CheckCircle2, MinusCircle, X, XCircle } from "lucide-react";
import { Badge } from "../ui/Common";
import { questionTypeLabel } from "../../utils/formatters";

function isUnanswered(detail) {
  const val = detail.student_answer;
  if (val === null || val === undefined || val === "") return true;
  if (detail.question_type === "match" && Array.isArray(val)) {
    return val.every((p) => !p.chosen_right);
  }
  if ((detail.question_type === "coding" || detail.question_type === "sql") && typeof val === "object") {
    return !val.code || !String(val.code).trim();
  }
  return false;
}

function renderAnswerContent(detail, key) {
  const val = detail[key];
  if (val === null || val === undefined || val === "") {
    return <span className="italic text-slate-400">No answer provided</span>;
  }
  if (detail.question_type === "true_false") {
    return (
      <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2.5 py-0.5 font-semibold text-slate-800">
        {val ? "True" : "False"}
      </span>
    );
  }
  if (detail.question_type === "fillup") {
    if (Array.isArray(val)) {
      return (
        <div className="flex flex-wrap gap-1.5">
          {val.map((ans, idx) => (
            <span
              key={idx}
              className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-xs font-semibold text-emerald-800"
            >
              {ans}
            </span>
          ))}
        </div>
      );
    }
    return <span className="font-semibold">{String(val)}</span>;
  }
  if (detail.question_type === "match" && Array.isArray(val)) {
    return (
      <ul className="space-y-1.5 text-xs">
        {val.map((pair, idx) => (
          <li
            key={idx}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5"
          >
            <span className="font-medium text-slate-700">{pair.left}</span>
            <span className="text-slate-400">→</span>
            {key === "student_answer" ? (
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  pair.correct ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {pair.correct ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                {pair.chosen_right || "—"}
              </span>
            ) : (
              <span className="font-semibold text-emerald-800">{pair.right}</span>
            )}
          </li>
        ))}
      </ul>
    );
  }
  if (detail.question_type === "coding" || detail.question_type === "sql") {
    if (key === "student_answer" && typeof val === "object") {
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                val.passed_count === val.total_count && val.total_count > 0
                  ? "success"
                  : val.passed_count > 0
                  ? "warning"
                  : "danger"
              }
            >
              {val.passed_count ?? 0} / {val.total_count ?? 0}{" "}
              {detail.question_type === "sql" ? "Datasets Matched" : "Testcases Passed"}
            </Badge>
            {val.overall_status && (
              <span className="font-mono text-[11px] font-semibold text-slate-500">
                {val.overall_status}
              </span>
            )}
          </div>
          {val.code && (
            <pre className="max-h-48 overflow-auto rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-slate-800">
              {val.code}
            </pre>
          )}
        </div>
      );
    }
    return (
      <pre className="max-h-48 overflow-auto rounded-lg border border-emerald-200 bg-white p-2.5 font-mono text-[11px] text-slate-800">
        {String(val)}
      </pre>
    );
  }
  return <span className="font-semibold">{String(val)}</span>;
}

export default function QuestionBreakdownList({
  details = [],
  answerLabel = "Your Answer",
  expectedLabel = "Correct Answer",
}) {
  const [filter, setFilter] = useState("all");

  const counts = useMemo(() => {
    let correct = 0;
    let partial = 0;
    let unanswered = 0;
    let incorrect = 0;

    details.forEach((d) => {
      if (d.is_correct) {
        correct += 1;
      } else if (isUnanswered(d)) {
        unanswered += 1;
      } else if (d.earned_marks > 0) {
        partial += 1;
      } else {
        incorrect += 1;
      }
    });
    return {
      all: details.length,
      correct,
      incorrect: incorrect + partial,
      unanswered,
    };
  }, [details]);

  const byTypeStats = useMemo(() => {
    const map = {};
    details.forEach((d) => {
      if (!map[d.question_type]) {
        map[d.question_type] = { total: 0, earned: 0, max: 0 };
      }
      map[d.question_type].total += 1;
      map[d.question_type].earned += Number(d.earned_marks || 0);
      map[d.question_type].max += Number(d.max_marks || 0);
    });
    return Object.entries(map);
  }, [details]);

  const filtered = useMemo(() => {
    return details
      .map((d, idx) => ({ detail: d, originalIndex: idx }))
      .filter(({ detail }) => {
        if (filter === "all") return true;
        if (filter === "correct") return detail.is_correct;
        if (filter === "unanswered") return !detail.is_correct && isUnanswered(detail);
        return !detail.is_correct && !isUnanswered(detail);
      });
  }, [details, filter]);

  const tabs = [
    { key: "all", label: `All (${counts.all})` },
    { key: "correct", label: `Correct (${counts.correct})` },
    { key: "incorrect", label: `Incorrect (${counts.incorrect})` },
    { key: "unanswered", label: `Unanswered (${counts.unanswered})` },
  ];

  return (
    <div className="space-y-4">
      {/* Performance by Question Type */}
      {byTypeStats.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {byTypeStats.map(([type, stat]) => {
            const pct = stat.max > 0 ? Math.round((stat.earned / stat.max) * 100) : 0;
            return (
              <div
                key={type}
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    {questionTypeLabel(type)}
                  </span>
                  <span className="font-mono text-slate-500">{stat.total} Qs</span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {Math.round(stat.earned * 100) / 100} / {Math.round(stat.max * 100) / 100} pts
                  </span>
                  <span className="font-mono text-xs font-semibold text-brand-700">{pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-brand-600 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-slate-100 p-1 sm:inline-flex">
          {tabs.map((t) => {
            const active = filter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                  active
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Question Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
          No questions in this filter category.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ detail, originalIndex }) => {
            const unanswered = !detail.is_correct && isUnanswered(detail);
            const partial = !detail.is_correct && !unanswered && detail.earned_marks > 0;

            let borderAccent = "border-l-rose-500";
            let statusPill = (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-rose-700 border border-rose-200">
                <XCircle className="h-3.5 w-3.5" />
                {detail.earned_marks} / {detail.max_marks} pts
              </span>
            );

            if (detail.is_correct) {
              borderAccent = "border-l-emerald-500";
              statusPill = (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {detail.earned_marks} / {detail.max_marks} pts
                </span>
              );
            } else if (partial) {
              borderAccent = "border-l-amber-500";
              statusPill = (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-800 border border-amber-200">
                  <MinusCircle className="h-3.5 w-3.5" />
                  {detail.earned_marks} / {detail.max_marks} pts (Partial)
                </span>
              );
            } else if (unanswered) {
              borderAccent = "border-l-slate-300";
              statusPill = (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-600 border border-slate-200">
                  <MinusCircle className="h-3.5 w-3.5" />
                  0 / {detail.max_marks} pts (Skipped)
                </span>
              );
            }

            return (
              <div
                key={detail.question_id || originalIndex}
                className={`rounded-xl border border-slate-200 border-l-4 ${borderAccent} bg-white p-3.5 shadow-sm sm:p-5`}
              >
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                        Q{originalIndex + 1}
                      </span>
                      <Badge variant="neutral">{questionTypeLabel(detail.question_type)}</Badge>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm font-semibold leading-relaxed text-slate-900">
                      {detail.prompt}
                    </p>
                  </div>
                  <div className="shrink-0">{statusPill}</div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div
                    className={`rounded-xl border p-3 text-sm ${
                      detail.is_correct
                        ? "border-emerald-200 bg-emerald-50/40"
                        : unanswered
                        ? "border-slate-200 bg-slate-50"
                        : "border-rose-200 bg-rose-50/40"
                    }`}
                  >
                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {answerLabel}
                    </p>
                    <div className="text-slate-900">
                      {renderAnswerContent(detail, "student_answer")}
                    </div>
                  </div>

                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-sm">
                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      {expectedLabel}
                    </p>
                    <div className="text-emerald-950">
                      {renderAnswerContent(detail, "correct_answer")}
                    </div>
                    {detail.explanation && (
                      <div className="mt-2.5 whitespace-pre-wrap border-t border-emerald-200/80 pt-2 text-xs leading-relaxed text-slate-700">
                        <span className="font-bold uppercase tracking-wider text-sky-900">
                          Explanation:{" "}
                        </span>
                        {detail.explanation}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
