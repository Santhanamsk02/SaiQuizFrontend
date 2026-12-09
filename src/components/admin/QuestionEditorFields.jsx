import { Trash2 } from "lucide-react";
import CodingQuestionEditor, { createDefaultCodingPayload } from "./CodingQuestionEditor";

export function createDefaultQuestion(type = "mcq") {
  if (type === "mcq") {
    return {
      question_type: "mcq",
      prompt: "",
      marks: 1,
      payload: { options: ["", "", "", ""], correct_option_index: 0 },
    };
  }
  if (type === "fillup") {
    return {
      question_type: "fillup",
      prompt: "",
      marks: 1,
      payload: { accepted_answers: [""], case_sensitive: false },
    };
  }
  if (type === "match") {
    return {
      question_type: "match",
      prompt: "",
      marks: 2,
      payload: {
        pairs: [
          { left: "", right: "" },
          { left: "", right: "" },
        ],
      },
    };
  }
  if (type === "coding") {
    return {
      question_type: "coding",
      prompt: "",
      marks: 10,
      payload: createDefaultCodingPayload(),
    };
  }
  return {
    question_type: "true_false",
    prompt: "",
    marks: 1,
    payload: { correct_answer: true },
  };
}

export function sanitizeQuestionForApi(q) {
  const baseSection = q.section_id ? { section_id: q.section_id } : {};
  if (q.question_type === "fillup") {
    return {
      question_type: q.question_type,
      prompt: q.prompt.trim(),
      marks: Number(q.marks),
      ...(q.bank_item_id ? { bank_item_id: q.bank_item_id } : {}),
      ...baseSection,
      payload: {
        accepted_answers: q.payload.accepted_answers.map((a) => a.trim()).filter(Boolean),
        case_sensitive: Boolean(q.payload.case_sensitive),
      },
    };
  }
  if (q.question_type === "mcq") {
    return {
      question_type: q.question_type,
      prompt: q.prompt.trim(),
      marks: Number(q.marks),
      ...(q.bank_item_id ? { bank_item_id: q.bank_item_id } : {}),
      ...baseSection,
      payload: {
        options: q.payload.options.map((o) => o.trim()),
        correct_option_index: Number(q.payload.correct_option_index),
      },
    };
  }
  if (q.question_type === "match") {
    return {
      question_type: q.question_type,
      prompt: q.prompt.trim(),
      marks: Number(q.marks),
      ...(q.bank_item_id ? { bank_item_id: q.bank_item_id } : {}),
      ...baseSection,
      payload: {
        pairs: q.payload.pairs.map((p) => ({ left: p.left.trim(), right: p.right.trim() })),
      },
    };
  }
  if (q.question_type === "coding") {
    const p = q.payload || {};
    const title = String(p.title || q.prompt || "").trim();
    const prompt = q.prompt?.trim() || title;
    return {
      question_type: "coding",
      prompt,
      marks: Number(q.marks),
      ...(q.bank_item_id ? { bank_item_id: q.bank_item_id } : {}),
      ...baseSection,
      payload: {
        title,
        description: String(p.description || "").trim(),
        topic: String(p.topic || "Java Coding").trim() || "Java Coding",
        difficulty: p.difficulty || "Medium",
        hint: String(p.hint || "").trim(),
        constraints: (Array.isArray(p.constraints) ? p.constraints : []).map((c) => String(c).trim()).filter(Boolean),
        example_testcases: (Array.isArray(p.example_testcases) ? p.example_testcases : []).map((ex) => ({
          input: String(ex.input || "").trim(),
          output: String(ex.output || "").trim(),
          explanation: String(ex.explanation || "").trim(),
        })),
        method_definition: p.method_definition || {},
        solution: String(p.solution || "").trim(),
        input_testcases: Array.isArray(p.input_testcases) ? p.input_testcases : [],
      },
    };
  }
  return {
    question_type: q.question_type,
    prompt: q.prompt.trim(),
    marks: Number(q.marks),
    ...(q.bank_item_id ? { bank_item_id: q.bank_item_id } : {}),
    ...baseSection,
    payload: { correct_answer: Boolean(q.payload.correct_answer) },
  };
}

export function validateQuestionInput(q, labelPrefix = "Question") {
  if (q.question_type === "coding") {
    const p = q.payload || {};
    if (!String(p.title || "").trim()) {
      return `${labelPrefix}: coding title cannot be empty.`;
    }
    if (!String(p.description || "").trim()) {
      return `${labelPrefix}: coding description cannot be empty.`;
    }
    if (!String(p.method_definition?.methodName || "").trim()) {
      return `${labelPrefix}: method name is required in method definition.`;
    }
    if (!String(p.solution || "").trim()) {
      return `${labelPrefix}: reference Java solution is required.`;
    }
    const tests = p.input_testcases || [];
    if (tests.length === 0) {
      return `${labelPrefix}: add at least one input testcase for grading.`;
    }
    return null;
  }

  if (!q.prompt.trim()) {
    return `${labelPrefix}: prompt cannot be empty.`;
  }
  if (q.question_type === "mcq") {
    const opts = (q.payload?.options || []).map((o) => o.trim());
    if (opts.length < 2 || opts.some((o) => !o)) {
      return `${labelPrefix}: all MCQ options must be filled.`;
    }
  } else if (q.question_type === "fillup") {
    const valid = (q.payload?.accepted_answers || []).map((a) => a.trim()).filter(Boolean);
    if (valid.length === 0) {
      return `${labelPrefix}: provide at least one accepted answer.`;
    }
  } else if (q.question_type === "match") {
    const pairs = q.payload?.pairs || [];
    if (pairs.length < 2 || pairs.some((p) => !p.left.trim() || !p.right.trim())) {
      return `${labelPrefix}: all match pairs must have both sides filled.`;
    }
  }
  return null;
}

export default function QuestionEditorFields({ question, indexKey, onChange }) {
  const { question_type: type, prompt, payload } = question;

  if (type === "coding") {
    return <CodingQuestionEditor question={question} onChange={onChange} />;
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
          Question Prompt {type === "fillup" && "(use ___ for blank)"}
        </label>
        <textarea
          rows={2}
          required
          value={prompt}
          onChange={(e) => onChange({ prompt: e.target.value })}
          placeholder={
            type === "fillup"
              ? "e.g. Water boils at ___ degrees Celsius at standard atmospheric pressure."
              : "Enter the question text..."
          }
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
        />
      </div>

      {type === "mcq" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Options (select the correct option)
            </span>
            {payload.options.length < 6 && (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    payload: { ...payload, options: [...payload.options, ""] },
                  })
                }
                className="text-xs font-semibold text-brand-700 hover:underline"
              >
                + Add option
              </button>
            )}
          </div>
          {payload.options.map((opt, optIdx) => (
            <div key={optIdx} className="flex items-center gap-2.5">
              <input
                type="radio"
                name={`mcq-correct-${indexKey}`}
                checked={payload.correct_option_index === optIdx}
                onChange={() =>
                  onChange({
                    payload: { ...payload, correct_option_index: optIdx },
                  })
                }
                aria-label={`Mark option ${optIdx + 1} as correct`}
                className="h-4 w-4 text-brand-700 focus:ring-brand-600"
              />
              <input
                type="text"
                value={opt}
                onChange={(e) => {
                  const nextOpts = [...payload.options];
                  nextOpts[optIdx] = e.target.value;
                  onChange({ payload: { ...payload, options: nextOpts } });
                }}
                placeholder={`Option ${optIdx + 1}`}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
              />
              {payload.options.length > 2 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextOpts = payload.options.filter((_, oi) => oi !== optIdx);
                    const nextCorrect =
                      payload.correct_option_index >= nextOpts.length
                        ? 0
                        : payload.correct_option_index;
                    onChange({
                      payload: { options: nextOpts, correct_option_index: nextCorrect },
                    });
                  }}
                  aria-label="Remove option"
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {type === "fillup" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Accepted Answers (any one matches)
            </span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  payload: {
                    ...payload,
                    accepted_answers: [...payload.accepted_answers, ""],
                  },
                })
              }
              className="text-xs font-semibold text-brand-700 hover:underline"
            >
              + Add accepted variant
            </button>
          </div>
          <div className="space-y-2">
            {payload.accepted_answers.map((ans, ansIdx) => (
              <div key={ansIdx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={ans}
                  onChange={(e) => {
                    const next = [...payload.accepted_answers];
                    next[ansIdx] = e.target.value;
                    onChange({ payload: { ...payload, accepted_answers: next } });
                  }}
                  placeholder={`Accepted answer ${ansIdx + 1}`}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
                />
                {payload.accepted_answers.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        payload: {
                          ...payload,
                          accepted_answers: payload.accepted_answers.filter(
                            (_, ai) => ai !== ansIdx
                          ),
                        },
                      })
                    }
                    aria-label="Remove variant"
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={Boolean(payload.case_sensitive)}
              onChange={(e) =>
                onChange({
                  payload: { ...payload, case_sensitive: e.target.checked },
                })
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-brand-700"
            />
            Case-sensitive grading
          </label>
        </div>
      )}

      {type === "match" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Matching Pairs (right side will be shuffled for students)
            </span>
            {payload.pairs.length < 8 && (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    payload: { pairs: [...payload.pairs, { left: "", right: "" }] },
                  })
                }
                className="text-xs font-semibold text-brand-700 hover:underline"
              >
                + Add pair
              </button>
            )}
          </div>
          {payload.pairs.map((pair, pIdx) => (
            <div
              key={pIdx}
              className="grid grid-cols-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 sm:grid-cols-[1fr_auto_1fr_auto] sm:border-0 sm:bg-transparent sm:p-0"
            >
              <input
                type="text"
                value={pair.left}
                onChange={(e) => {
                  const next = [...payload.pairs];
                  next[pIdx] = { ...next[pIdx], left: e.target.value };
                  onChange({ payload: { pairs: next } });
                }}
                placeholder={`Left item ${pIdx + 1}`}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
              />
              <span className="hidden text-slate-400 sm:inline">→</span>
              <div className="flex items-center gap-2 sm:contents">
                <input
                  type="text"
                  value={pair.right}
                  onChange={(e) => {
                    const next = [...payload.pairs];
                    next[pIdx] = { ...next[pIdx], right: e.target.value };
                    onChange({ payload: { pairs: next } });
                  }}
                  placeholder={`Matching right ${pIdx + 1}`}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
                />
                {payload.pairs.length > 2 ? (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        payload: { pairs: payload.pairs.filter((_, pi) => pi !== pIdx) },
                      })
                    }
                    aria-label="Remove pair"
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : (
                  <span className="hidden w-6 sm:inline" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {type === "true_false" && (
        <div>
          <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Correct Answer
          </span>
          <div className="flex gap-3">
            {[true, false].map((val) => {
              const active = payload.correct_answer === val;
              return (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => onChange({ payload: { correct_answer: val } })}
                  className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? "border-brand-600 bg-brand-50 text-brand-800"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {val ? "True" : "False"}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
