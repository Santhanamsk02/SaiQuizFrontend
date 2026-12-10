import { Check, CheckCircle2, RotateCcw, Send, XCircle } from "lucide-react";
import { Button } from "../ui/Common";
import { formatCorrectAnswerText } from "../../utils/formatters";

export function objectiveTypeLabel(qType) {
  if (qType === "mcq") return "MCQ";
  if (qType === "fillup") return "Fill in the Blank";
  if (qType === "match") return "Match the Following";
  if (qType === "true_false") return "True / False";
  return qType || "Question";
}

export function isObjectiveAnswerReady(question, answer) {
  if (!question || !answer) return false;
  const qType = question.question_type;
  if (qType === "mcq") return typeof answer.selected_index === "number";
  if (qType === "true_false") return typeof answer.answer === "boolean";
  if (qType === "fillup") return Boolean((answer.text || "").trim());
  if (qType === "match") {
    const leftItems = question.payload?.left_items || [];
    const matches = answer.matches || {};
    return (
      leftItems.length > 0 &&
      leftItems.every((item) => Boolean(matches[String(item.index)]))
    );
  }
  return false;
}

/**
 * Interactive practice renderer for MCQ, Fill-up, Match, and True/False questions.
 * Displays answer controls, instant feedback banners, and Try Again / Check Answer actions.
 */
export default function ObjectiveQuestionRenderer({
  question,
  answer,
  onAnswerChange,
  checkResult,
  checking = false,
  onCheck,
  onClearFeedback,
}) {
  const qType = question.question_type;
  const isRevealed = Boolean(checkResult);
  const canCheck = isObjectiveAnswerReady(question, answer);

  const handleSelectAndClear = (nextAnswer) => {
    if (isRevealed && onClearFeedback) {
      onClearFeedback();
    }
    onAnswerChange(nextAnswer);
  };

  return (
    <div className="space-y-4">
      {/* MCQ */}
      {qType === "mcq" && (
        <div className="space-y-2">
          {(question.payload?.options || []).map((option, optIdx) => {
            const selected = answer?.selected_index === optIdx;
            const isCorrectOption =
              isRevealed && checkResult.correct_option_index === optIdx;
            const isWrongSelection =
              isRevealed && selected && !checkResult.is_correct;

            let cardClass =
              "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40";
            if (isRevealed) {
              if (isCorrectOption) {
                cardClass = "border-emerald-500 bg-emerald-50 text-emerald-950 shadow-sm";
              } else if (isWrongSelection) {
                cardClass = "border-rose-500 bg-rose-50 text-rose-950 shadow-sm";
              } else if (selected) {
                cardClass = "border-sky-400 bg-sky-50/60";
              } else {
                cardClass = "border-slate-200 bg-slate-50/60 opacity-80";
              }
            } else if (selected) {
              cardClass = "border-sky-500 bg-sky-50/80 text-slate-950 shadow-sm";
            }

            return (
              <label
                key={optIdx}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-2.5 sm:p-3 transition-all duration-150 active:scale-[0.995] ${cardClass}`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <input
                    type="radio"
                    name={`practice-q-${question.id}`}
                    checked={selected}
                    onChange={() => handleSelectAndClear({ selected_index: optIdx })}
                    className="h-3.5 w-3.5 text-sky-600 focus:ring-sky-500"
                  />
                  <span className="font-mono text-[11px] font-bold text-slate-500">
                    {String.fromCharCode(65 + optIdx)}.
                  </span>
                  <span className="whitespace-pre-wrap break-words text-[13px] font-medium leading-snug">{option}</span>
                </div>

                {isCorrectOption && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    <Check className="h-3.5 w-3.5" />
                    Correct
                  </span>
                )}
                {isWrongSelection && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                    <XCircle className="h-3.5 w-3.5" />
                    Wrong
                  </span>
                )}
              </label>
            );
          })}
        </div>
      )}

      {/* Fill in the Blank */}
      {qType === "fillup" && (
        <div className="space-y-2.5">
          <label
            htmlFor={`practice-fillup-${question.id}`}
            className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
          >
            Your Answer{" "}
            {question.payload?.case_sensitive ? "(Case-Sensitive)" : "(Case-Insensitive)"}
          </label>
          <input
            id={`practice-fillup-${question.id}`}
            type="text"
            autoComplete="off"
            value={answer?.text || ""}
            onChange={(e) => handleSelectAndClear({ text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canCheck && !checking) {
                e.preventDefault();
                onCheck();
              }
            }}
            placeholder="Type your answer and press Check Answer..."
            className={`w-full rounded-xl border px-3.5 py-2.5 text-[13px] font-medium focus:outline-none ${
              isRevealed
                ? checkResult.is_correct
                  ? "border-emerald-500 bg-emerald-50 text-emerald-950"
                  : "border-rose-500 bg-rose-50 text-rose-950"
                : "border-slate-300 bg-white text-slate-900 focus:border-sky-500"
            }`}
          />
          {isRevealed && !checkResult.is_correct && Array.isArray(checkResult.correct_answer) && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              Accepted Answer(s): {checkResult.correct_answer.join(" / ")}
            </div>
          )}
        </div>
      )}

      {/* Match the Following */}
      {qType === "match" && (() => {
        const leftItems = question.payload?.left_items || [];
        const rightOptions = question.payload?.right_options || [];
        const currentMatches = answer?.matches || {};
        const pairReviewRows = Array.isArray(checkResult?.student_answer)
          ? checkResult.student_answer
          : [];

        return (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pair each item on the left with the matching option
            </p>
            {leftItems.map((leftItem) => {
              const selectedRight = currentMatches[String(leftItem.index)] || "";
              const rowReview = pairReviewRows[leftItem.index];
              const showRowFeedback = isRevealed && rowReview;
              return (
                <div
                  key={leftItem.index}
                  className={`grid items-center gap-2.5 rounded-xl border p-3 transition-colors sm:grid-cols-[1fr_auto_1fr] ${
                    showRowFeedback
                      ? rowReview.correct
                        ? "border-emerald-400 bg-emerald-50/80"
                        : "border-rose-400 bg-rose-50/80"
                      : "border-slate-200 bg-slate-50/60"
                  }`}
                >
                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[13px] font-medium text-slate-900">
                    {leftItem.text}
                  </div>
                  <span className="hidden text-center text-slate-400 sm:block">→</span>
                  <div className="space-y-1">
                    <select
                      aria-label={`Match for ${leftItem.text}`}
                      value={selectedRight}
                      onChange={(e) => {
                        const nextMatches = {
                          ...currentMatches,
                          [String(leftItem.index)]: e.target.value,
                        };
                        handleSelectAndClear({ matches: nextMatches });
                      }}
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-[13px] font-medium focus:outline-none ${
                        showRowFeedback
                          ? rowReview.correct
                            ? "border-emerald-400 bg-emerald-50 text-emerald-950"
                            : "border-rose-400 bg-rose-50 text-rose-950"
                          : "border-slate-300 bg-white text-slate-900 focus:border-sky-500"
                      }`}
                    >
                      <option value="">Select matching option...</option>
                      {rightOptions.map((rightOpt, rIdx) => (
                        <option key={rIdx} value={rightOpt}>
                          {rightOpt}
                        </option>
                      ))}
                    </select>
                    {showRowFeedback && (
                      <p
                        className={`text-xs font-semibold ${
                          rowReview.correct ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {rowReview.correct
                          ? "Correct match"
                          : `Expected: ${rowReview.expected_right}`}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* True / False */}
      {qType === "true_false" && (
        <div className="grid max-w-md grid-cols-2 gap-3">
          {[true, false].map((val) => {
            const selected = answer?.answer === val;
            const isCorrectChoice = isRevealed && checkResult.correct_answer === val;
            const isWrongSelection =
              isRevealed && selected && !checkResult.is_correct;

            let btnClass =
              "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/40";
            if (isRevealed) {
              if (isCorrectChoice) {
                btnClass = "border-emerald-500 bg-emerald-50 text-emerald-800 shadow-sm";
              } else if (isWrongSelection) {
                btnClass = "border-rose-500 bg-rose-50 text-rose-800 shadow-sm";
              } else {
                btnClass = "border-slate-200 bg-slate-50 text-slate-400";
              }
            } else if (selected) {
              btnClass = "border-sky-500 bg-sky-50 text-sky-900 shadow-sm";
            }

            return (
              <button
                key={String(val)}
                type="button"
                onClick={() => handleSelectAndClear({ answer: val })}
                className={`rounded-xl border py-2.5 text-center text-[13px] font-bold transition-all duration-150 active:scale-[0.98] ${btnClass}`}
              >
                <div>{val ? "True" : "False"}</div>
                {isCorrectChoice && (
                  <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Correct Answer
                  </div>
                )}
                {isWrongSelection && (
                  <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                    Your Selection
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Feedback Banner + Paired Correct Answer & Explanation */}
      {isRevealed && (() => {
        const correctText = formatCorrectAnswerText(qType, checkResult);
        return (
          <div className="space-y-2.5">
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                checkResult.is_correct
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {checkResult.is_correct ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Correct! ({checkResult.earned_marks} / {checkResult.max_marks} marks)
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4 text-rose-600" />
                    Not quite right ({checkResult.earned_marks} / {checkResult.max_marks} marks) — edit your choice or try again.
                  </>
                )}
              </span>
              {checkResult.attempts_count > 0 && (
                <span className="font-mono text-[11px] opacity-80">
                  Attempts: {checkResult.attempts_count}
                </span>
              )}
            </div>

            {(correctText || checkResult.explanation) && (
              <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/55 px-3.5 py-2.5 text-xs leading-relaxed">
                {correctText && (
                  <p className="text-emerald-950">
                    <span className="font-bold uppercase tracking-wider text-emerald-800">
                      Correct Answer:{" "}
                    </span>
                    <span className="font-semibold">{correctText}</span>
                  </p>
                )}
                {checkResult.explanation && (
                  <p className="whitespace-pre-wrap text-slate-700">
                    <span className="font-bold uppercase tracking-wider text-sky-900">
                      Explanation:{" "}
                    </span>
                    {checkResult.explanation}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })()}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {isRevealed && onClearFeedback && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              onClearFeedback();
              onAnswerChange(null);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Selection
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          loading={checking}
          disabled={!canCheck}
          onClick={onCheck}
        >
          <Send className="h-3.5 w-3.5" />
          Check Answer
        </Button>
      </div>
    </div>
  );
}
