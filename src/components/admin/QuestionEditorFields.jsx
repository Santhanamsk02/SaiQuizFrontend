import { Trash2 } from "lucide-react";
import CodingQuestionEditor, { createDefaultCodingPayload } from "./CodingQuestionEditor";
import SqlQuestionEditor, { createDefaultSqlPayload } from "./SqlQuestionEditor";

export function createDefaultQuestion(type = "mcq") {
  if (type === "mcq") {
    return {
      question_type: "mcq",
      prompt: "",
      marks: 1,
      is_practice: true,
      payload: { options: ["", "", "", ""], correct_option_index: 0, explanation: "" },
    };
  }
  if (type === "fillup") {
    return {
      question_type: "fillup",
      prompt: "",
      marks: 1,
      is_practice: true,
      payload: { accepted_answers: [""], case_sensitive: false, explanation: "" },
    };
  }
  if (type === "match") {
    return {
      question_type: "match",
      prompt: "",
      marks: 2,
      is_practice: true,
      payload: {
        pairs: [
          { left: "", right: "" },
          { left: "", right: "" },
        ],
        explanation: "",
      },
    };
  }
  if (type === "coding") {
    return {
      question_type: "coding",
      prompt: "",
      marks: 10,
      is_practice: true,
      payload: createDefaultCodingPayload(),
    };
  }
  if (type === "sql") {
    return {
      question_type: "sql",
      prompt: "",
      marks: 10,
      is_practice: true,
      payload: createDefaultSqlPayload(),
    };
  }
  return {
    question_type: "true_false",
    prompt: "",
    marks: 1,
    is_practice: true,
    payload: { correct_answer: true, explanation: "" },
  };
}

export function sanitizeQuestionForApi(q) {
  const baseSection = q.section_id ? { section_id: q.section_id } : {};
  const explanation = String(q.payload?.explanation || "").trim();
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
        explanation,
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
        explanation,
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
        explanation,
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
          image: String(ex.image || "").trim(),
        })),
        method_definition: p.method_definition || {},
        solution: String(p.solution || "").trim(),
        input_testcases: Array.isArray(p.input_testcases) ? p.input_testcases : [],
      },
    };
  }
  if (q.question_type === "sql") {
    const p = q.payload || {};
    const title = String(p.title || q.prompt || "").trim();
    const prompt = q.prompt?.trim() || title;
    return {
      question_type: "sql",
      prompt,
      marks: Number(q.marks),
      ...(q.bank_item_id ? { bank_item_id: q.bank_item_id } : {}),
      ...baseSection,
      payload: {
        title,
        description: String(p.description || "").trim(),
        topic: String(p.topic || "SQL").trim() || "SQL",
        difficulty: p.difficulty || "Medium",
        hint: String(p.hint || "").trim(),
        constraints: (Array.isArray(p.constraints) ? p.constraints : []).map((c) => String(c).trim()).filter(Boolean),
        example_testcases: (Array.isArray(p.example_testcases) ? p.example_testcases : []).map((ex) => ({
          input: String(ex.input || "").trim(),
          output: String(ex.output || "").trim(),
          explanation: String(ex.explanation || "").trim(),
          image: String(ex.image || "").trim(),
        })),
        database_key: String(p.database_key || "").trim().toLowerCase(),
        schema_sql: String(p.schema_sql || "").trim(),
        dialect: p.dialect || "postgresql",
        order_sensitive: Boolean(p.order_sensitive),
        verification_query: String(p.verification_query || "").trim(),
        starter_code: String(p.starter_code || "-- Write your PostgreSQL query below\n"),
        solution: String(p.solution || "").trim(),
        input_testcases: (Array.isArray(p.input_testcases) ? p.input_testcases : []).map(
          (tc) => ({
            ...tc,
            use_predefined_seed: Boolean(
              tc?.use_predefined_seed ?? (Boolean(p.database_key) && !String(tc?.seed_sql || "").trim())
            ),
          })
        ),
      },
    };
  }
  return {
    question_type: q.question_type,
    prompt: q.prompt.trim(),
    marks: Number(q.marks),
    ...(q.bank_item_id ? { bank_item_id: q.bank_item_id } : {}),
    ...baseSection,
    payload: { correct_answer: Boolean(q.payload.correct_answer), explanation },
  };
}

export function bankItemToEditorQuestion(item) {
  const p = item?.payload || {};
  const type = item?.question_type || "mcq";
  if (type === "mcq") {
    return {
      question_type: "mcq",
      prompt: item?.prompt || "",
      marks: item?.marks ?? 1,
      is_practice: item?.is_practice !== false,
      payload: {
        options: Array.isArray(p.options) && p.options.length ? [...p.options] : ["", "", "", ""],
        correct_option_index: Number(p.correct_option_index ?? 0),
        explanation: p.explanation || "",
      },
    };
  }
  if (type === "fillup") {
    return {
      question_type: "fillup",
      prompt: item?.prompt || "",
      marks: item?.marks ?? 1,
      is_practice: item?.is_practice !== false,
      payload: {
        accepted_answers:
          Array.isArray(p.accepted_answers) && p.accepted_answers.length
            ? [...p.accepted_answers]
            : [""],
        case_sensitive: Boolean(p.case_sensitive),
        explanation: p.explanation || "",
      },
    };
  }
  if (type === "match") {
    return {
      question_type: "match",
      prompt: item?.prompt || "",
      marks: item?.marks ?? 2,
      is_practice: item?.is_practice !== false,
      payload: {
        pairs:
          Array.isArray(p.pairs) && p.pairs.length >= 2
            ? p.pairs.map((pr) => ({ left: pr.left || "", right: pr.right || "" }))
            : [
                { left: "", right: "" },
                { left: "", right: "" },
              ],
        explanation: p.explanation || "",
      },
    };
  }
  if (type === "coding") {
    const md = p.method_definition || {};
    return {
      question_type: "coding",
      prompt: item?.prompt || "",
      marks: item?.marks ?? 10,
      is_practice: item?.is_practice !== false,
      payload: {
        title: p.title || item?.prompt || "",
        description: p.description || "",
        topic: p.topic || item?.topic || "Java Coding",
        difficulty: p.difficulty || "Medium",
        hint: p.hint || "",
        constraints: Array.isArray(p.constraints) ? [...p.constraints] : [],
        example_testcases: Array.isArray(p.example_testcases)
          ? p.example_testcases.map((ex) => ({
              input: ex.input || "",
              output: ex.output || "",
              explanation: ex.explanation || "",
              image: ex.image || "",
            }))
          : [],
        method_definition: {
          className: md.className || "Solution",
          methodName: md.methodName || "solve",
          returnType: md.returnType || "int",
          comparison: md.comparison || "exact",
          starter_code: md.starter_code || "",
          params: Array.isArray(md.params)
            ? md.params.map((prm) => ({ name: prm.name || "", type: prm.type || "int" }))
            : [],
        },
        solution: p.solution || "",
        input_testcases: Array.isArray(p.input_testcases)
          ? p.input_testcases.map((tc, idx) => ({
              label: tc.label || `Test Case ${idx + 1}`,
              input: { ...(tc.input || {}) },
              expected: tc.expected,
              is_sample: Boolean(tc.is_sample ?? idx < 2),
            }))
          : [],
      },
    };
  }
  if (type === "sql") {
    return {
      question_type: "sql",
      prompt: item?.prompt || "",
      marks: item?.marks ?? 10,
      is_practice: item?.is_practice !== false,
      payload: {
        title: p.title || item?.prompt || "",
        description: p.description || "",
        topic: p.topic || item?.topic || "SQL",
        difficulty: p.difficulty || "Medium",
        hint: p.hint || "",
        constraints: Array.isArray(p.constraints) ? [...p.constraints] : [],
        example_testcases: Array.isArray(p.example_testcases)
          ? p.example_testcases.map((ex) => ({
              input: ex.input || "",
              output: ex.output || "",
              explanation: ex.explanation || "",
              image: ex.image || "",
            }))
          : [],
        database_key: p.database_key || "",
        database_name: p.database_name || "",
        schema_sql: p.schema_sql || "",
        dialect: p.dialect || "postgresql",
        order_sensitive: Boolean(p.order_sensitive),
        verification_query: p.verification_query || "",
        starter_code: p.starter_code || "-- Write your PostgreSQL query below\n",
        solution: p.solution || "",
        input_testcases: Array.isArray(p.input_testcases)
          ? p.input_testcases.map((tc, idx) => ({
              label: tc.label || `Dataset ${idx + 1}`,
              seed_sql: tc.seed_sql || tc.seedSql || "",
              use_predefined_seed: Boolean(tc.use_predefined_seed),
              schema_sql: tc.schema_sql || tc.schemaSql || "",
              order_sensitive: tc.order_sensitive,
              expected: tc.expected ?? null,
              is_sample: Boolean(tc.is_sample ?? idx < 2),
            }))
          : [],
      },
    };
  }
  return {
    question_type: "true_false",
    prompt: item?.prompt || "",
    marks: item?.marks ?? 1,
    is_practice: item?.is_practice !== false,
    payload: {
      correct_answer: Boolean(p.correct_answer),
      explanation: p.explanation || "",
    },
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
  if (q.question_type === "sql") {
    const p = q.payload || {};
    const hasPredefinedDb = Boolean(String(p.database_key || "").trim());
    if (!String(p.title || "").trim()) {
      return `${labelPrefix}: SQL title cannot be empty.`;
    }
    if (!String(p.description || "").trim()) {
      return `${labelPrefix}: SQL description cannot be empty.`;
    }
    if (!hasPredefinedDb && !String(p.schema_sql || "").trim()) {
      return `${labelPrefix}: Select a predefined SQL database or provide SQL Schema DDL (CREATE TABLE ...).`;
    }
    if (!String(p.solution || "").trim()) {
      return `${labelPrefix}: correct Reference SQL query is required.`;
    }
    const tests = p.input_testcases || [];
    if (!hasPredefinedDb && tests.length === 0) {
      return `${labelPrefix}: add at least one SQL seed dataset for grading.`;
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

export default function QuestionEditorFields({
  question,
  indexKey,
  onChange,
  showPracticeToggle = false,
}) {
  const { question_type: type, prompt, payload } = question;

  if (type === "coding") {
    return <CodingQuestionEditor question={question} onChange={onChange} />;
  }
  if (type === "sql") {
    return <SqlQuestionEditor question={question} onChange={onChange} />;
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
          Question Prompt {type === "fillup" && "(use ___ for blank)"}
        </label>
        <textarea
          rows={4}
          required
          value={prompt}
          onChange={(e) => onChange({ prompt: e.target.value })}
          placeholder={
            type === "fillup"
              ? "e.g. Water boils at ___ degrees Celsius at standard atmospheric pressure."
              : "Enter the question text or multi-line code snippet..."
          }
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-sky-500 focus:outline-none"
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
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                + Add option
              </button>
            )}
          </div>
          {payload.options.map((opt, optIdx) => {
            const isCorrectOpt = payload.correct_option_index === optIdx;
            return (
              <div
                key={optIdx}
                className={`flex items-center gap-2.5 rounded-xl border p-2 transition-colors ${
                  isCorrectOpt
                    ? "border-emerald-300 bg-emerald-50/70"
                    : "border-slate-200 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name={`mcq-correct-${indexKey}`}
                  checked={isCorrectOpt}
                  onChange={() =>
                    onChange({
                      payload: { ...payload, correct_option_index: optIdx },
                    })
                  }
                  aria-label={`Mark option ${optIdx + 1} as correct`}
                  className="ml-1 h-4 w-4 shrink-0 text-emerald-600 focus:ring-emerald-500"
                />
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                    isCorrectOpt
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {String.fromCharCode(65 + optIdx)}
                </span>
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const nextOpts = [...payload.options];
                    nextOpts[optIdx] = e.target.value;
                    onChange({ payload: { ...payload, options: nextOpts } });
                  }}
                  placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                  className="min-w-0 w-full flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-slate-900 focus:border-sky-300 focus:bg-white focus:outline-none"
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
                        payload: { ...payload, options: nextOpts, correct_option_index: nextCorrect },
                      });
                    }}
                    aria-label="Remove option"
                    className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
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
              <div key={ansIdx} className="flex min-w-0 items-center gap-2">
                <input
                  type="text"
                  value={ans}
                  onChange={(e) => {
                    const next = [...payload.accepted_answers];
                    next[ansIdx] = e.target.value;
                    onChange({ payload: { ...payload, accepted_answers: next } });
                  }}
                  placeholder={`Accepted answer ${ansIdx + 1}`}
                  className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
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
                    className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
                    payload: { ...payload, pairs: [...payload.pairs, { left: "", right: "" }] },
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
                  onChange({ payload: { ...payload, pairs: next } });
                }}
                placeholder={`Left item ${pIdx + 1}`}
                className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
              />
              <span className="hidden text-slate-400 sm:inline">→</span>
              <div className="flex min-w-0 items-center gap-2 sm:contents">
                <input
                  type="text"
                  value={pair.right}
                  onChange={(e) => {
                    const next = [...payload.pairs];
                    next[pIdx] = { ...next[pIdx], right: e.target.value };
                    onChange({ payload: { ...payload, pairs: next } });
                  }}
                  placeholder={`Matching right ${pIdx + 1}`}
                  className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
                />
                {payload.pairs.length > 2 ? (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        payload: { ...payload, pairs: payload.pairs.filter((_, pi) => pi !== pIdx) },
                      })
                    }
                    aria-label="Remove pair"
                    className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
          <div className="grid max-w-sm grid-cols-2 gap-3">
            {[true, false].map((val) => {
              const active = payload.correct_answer === val;
              return (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => onChange({ payload: { ...payload, correct_answer: val } })}
                  className={`rounded-xl border px-4 py-2.5 text-sm font-bold transition-all ${
                    active
                      ? "border-emerald-400 bg-emerald-50 text-emerald-900 shadow-xs"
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

      {/* Answer Explanation (Optional) */}
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
          Explanation (Optional — explains why the answer is correct)
        </label>
        <textarea
          rows={3}
          value={payload?.explanation || ""}
          onChange={(e) =>
            onChange({
              payload: { ...payload, explanation: e.target.value },
            })
          }
          placeholder="Explain why this answer is right (shown after checking in Practice or Quiz results)..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-sky-500 focus:outline-none"
        />
      </div>

      {/* Practice Visibility Toggle (only shown in Question Bank editor) */}
      {showPracticeToggle && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/60 px-3.5 py-2.5 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={question.is_practice !== false}
            onChange={(e) => onChange({ is_practice: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
          />
          <div>
            <span className="block font-bold text-slate-900">
              Show in Student Practice Page (is_practice)
            </span>
            <span className="text-slate-600">
              When checked, students can practice this question on the MCQ Practice page. Uncheck to restrict it strictly to Quizzes.
            </span>
          </div>
        </label>
      )}
    </div>
  );
}
