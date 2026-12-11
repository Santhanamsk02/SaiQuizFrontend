import { useState } from "react";
import {
  CheckCircle2,
  Code2,
  Database,
  ListChecks,
  Play,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import { createDefaultQuestion } from "../admin/QuestionEditorFields";
import CodingQuestionEditor from "../admin/CodingQuestionEditor";
import SqlQuestionEditor from "../admin/SqlQuestionEditor";
import CodingExamWorkspace from "../student/CodingExamWorkspace";
import SqlExamWorkspace from "../student/SqlExamWorkspace";
import QuestionBankPickerModal from "./QuestionBankPickerModal";
import { makeBlockId } from "./lmsConstants";
import { Badge, Button, Modal } from "../ui/Common";
import { questionTypeLabel } from "../../utils/formatters";

export function AttachedQuestionsEditor({ questions = [], onChange }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualDraft, setManualDraft] = useState(() => createDefaultQuestion("mcq"));

  const existingBankIds = questions
    .filter((q) => q.bank_item_id)
    .map((q) => q.bank_item_id);

  const handleBankSelect = (pickedItems) => {
    const newEntries = (pickedItems || []).map((item) => ({
      id: makeBlockId("aq"),
      source: "question_bank",
      bank_item_id: item.id,
      question_type: item.question_type,
      prompt: item.prompt || item.payload?.title || "",
      marks: Number(item.marks || 1),
      subject: item.subject || "",
      topic: item.topic || "",
      payload: item.payload || {},
    }));
    onChange([...questions, ...newEntries]);
  };

  const openManualModal = (type = "mcq") => {
    if (type === "multiple_select") {
      setManualDraft({
        question_type: "multiple_select",
        prompt: "",
        marks: 2,
        payload: { options: ["", "", "", ""], correct_option_indices: [0], explanation: "" },
      });
    } else {
      setManualDraft(createDefaultQuestion(type));
    }
    setManualOpen(true);
  };

  const handleSaveManual = (e) => {
    e.preventDefault();
    const promptText =
      (manualDraft.prompt || "").trim() ||
      (manualDraft.payload?.title || "").trim() ||
      "Practice Question";
    const entry = {
      id: makeBlockId("mq"),
      source: "manual",
      bank_item_id: null,
      question_type: manualDraft.question_type,
      prompt: promptText,
      marks: Number(manualDraft.marks || 1),
      payload: manualDraft.payload || {},
    };
    onChange([...questions, entry]);
    setManualOpen(false);
  };

  const removeQuestion = (idx) => {
    onChange(questions.filter((_, i) => i !== idx));
  };

  const mType = manualDraft.question_type;
  const mPayload = manualDraft.payload || {};

  return (
    <div className="space-y-3 rounded-2xl border border-sky-200/80 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-sky-600" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Attached Quiz &amp; Coding Questions
          </span>
          <Badge variant="info">{questions.length}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>
            <Database className="h-3.5 w-3.5 text-sky-600" />
            Add from Question Bank
          </Button>
          <Button variant="primary" size="sm" onClick={() => openManualModal("mcq")}>
            <Plus className="h-3.5 w-3.5" />
            Add Manual Question
          </Button>
        </div>
      </div>

      {questions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-sky-200 bg-sky-50/30 p-4 text-center text-xs text-slate-500">
          No quiz or coding questions attached yet. Pull questions from the Question Bank or create custom ones manually.
        </p>
      ) : (
        <div className="divide-y divide-sky-100 rounded-xl border border-sky-100">
          {questions.map((q, idx) => (
            <div key={q.id || idx} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="info">
                    {q.question_type === "multiple_select"
                      ? "Multiple Select"
                      : questionTypeLabel(q.question_type)}
                  </Badge>
                  <Badge variant={q.source === "question_bank" ? "sky" : "neutral"}>
                    {q.source === "question_bank" ? `Bank #${q.bank_item_id}` : "Manual"}
                  </Badge>
                  <span className="font-mono text-[11px] font-semibold text-slate-500">
                    {q.marks}m
                  </span>
                </div>
                <p className="truncate text-xs font-bold text-slate-900">
                  {q.payload?.title || q.prompt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeQuestion(idx)}
                aria-label="Remove attached question"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <QuestionBankPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        existingBankIds={existingBankIds}
        onSelect={handleBankSelect}
      />

      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Add Manual Question to Lesson"
        subtitle="Create an interactive MCQ, Multiple Select, True/False, Fillup, Match, Java Coding, or SQL problem."
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSaveManual} className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "mcq", label: "MCQ" },
              { id: "multiple_select", label: "Multiple Select" },
              { id: "true_false", label: "True / False" },
              { id: "fillup", label: "Fill in Blank" },
              { id: "match", label: "Match" },
              { id: "coding", label: "Java Coding" },
              { id: "sql", label: "SQL" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => openManualModal(t.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                  mType === t.id
                    ? "border-sky-500 bg-sky-600 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-sky-50"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {mType === "coding" ? (
            <CodingQuestionEditor
              question={manualDraft}
              onChange={(nextQ) => setManualDraft(nextQ)}
            />
          ) : mType === "sql" ? (
            <SqlQuestionEditor
              question={manualDraft}
              onChange={(nextQ) => setManualDraft(nextQ)}
            />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px]">
                <textarea
                  rows={2}
                  required
                  value={manualDraft.prompt || ""}
                  onChange={(e) => setManualDraft((d) => ({ ...d, prompt: e.target.value }))}
                  placeholder="Enter question prompt..."
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                />
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={manualDraft.marks || 1}
                  onChange={(e) => setManualDraft((d) => ({ ...d, marks: Number(e.target.value) }))}
                  placeholder="Marks"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </div>

              {(mType === "mcq" || mType === "multiple_select") && (
                <div className="space-y-2">
                  {(mPayload.options || []).map((opt, idx) => {
                    const checked =
                      mType === "multiple_select"
                        ? (mPayload.correct_option_indices || []).includes(idx)
                        : Number(mPayload.correct_option_index) === idx;
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type={mType === "multiple_select" ? "checkbox" : "radio"}
                          name="manual_correct"
                          checked={checked}
                          onChange={() => {
                            if (mType === "multiple_select") {
                              const cur = mPayload.correct_option_indices || [];
                              const next = cur.includes(idx)
                                ? cur.filter((x) => x !== idx)
                                : [...cur, idx].sort((a, b) => a - b);
                              setManualDraft((d) => ({
                                ...d,
                                payload: { ...d.payload, correct_option_indices: next.length ? next : [idx] },
                              }));
                            } else {
                              setManualDraft((d) => ({
                                ...d,
                                payload: { ...d.payload, correct_option_index: idx },
                              }));
                            }
                          }}
                          className="h-4 w-4 accent-sky-600"
                        />
                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) => {
                            const nextOpts = [...(mPayload.options || [])];
                            nextOpts[idx] = e.target.value;
                            setManualDraft((d) => ({
                              ...d,
                              payload: { ...d.payload, options: nextOpts },
                            }));
                          }}
                          placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {mType === "true_false" && (
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-600">Correct Answer:</span>
                  {[true, false].map((val) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() =>
                        setManualDraft((d) => ({
                          ...d,
                          payload: { ...d.payload, correct_answer: val },
                        }))
                      }
                      className={`rounded-xl border px-4 py-1.5 text-xs font-bold ${
                        Boolean(mPayload.correct_answer) === val
                          ? "border-emerald-500 bg-emerald-600 text-white"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      {val ? "True" : "False"}
                    </button>
                  ))}
                </div>
              )}

              {mType === "fillup" && (
                <input
                  type="text"
                  required
                  value={(mPayload.accepted_answers || [""]).join(", ")}
                  onChange={(e) =>
                    setManualDraft((d) => ({
                      ...d,
                      payload: {
                        ...d.payload,
                        accepted_answers: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    }))
                  }
                  placeholder="Accepted answers (comma separated)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              )}

              {mType === "match" && (
                <div className="space-y-2">
                  {(mPayload.pairs || []).map((pair, idx) => (
                    <div key={idx} className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={pair.left}
                        onChange={(e) => {
                          const next = (mPayload.pairs || []).map((p, i) =>
                            i === idx ? { ...p, left: e.target.value } : p
                          );
                          setManualDraft((d) => ({ ...d, payload: { ...d.payload, pairs: next } }));
                        }}
                        placeholder={`Left item #${idx + 1}`}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={pair.right}
                        onChange={(e) => {
                          const next = (mPayload.pairs || []).map((p, i) =>
                            i === idx ? { ...p, right: e.target.value } : p
                          );
                          setManualDraft((d) => ({ ...d, payload: { ...d.payload, pairs: next } }));
                        }}
                        placeholder={`Matching right #${idx + 1}`}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setManualDraft((d) => ({
                        ...d,
                        payload: {
                          ...d.payload,
                          pairs: [...(d.payload.pairs || []), { left: "", right: "" }],
                        },
                      }))
                    }
                  >
                    + Add Match Pair
                  </Button>
                </div>
              )}

              <input
                type="text"
                value={mPayload.explanation || ""}
                onChange={(e) =>
                  setManualDraft((d) => ({
                    ...d,
                    payload: { ...d.payload, explanation: e.target.value },
                  }))
                }
                placeholder="Explanation (optional)"
                className="w-full rounded-xl border border-slate-300 bg-sky-50/40 px-3 py-2 text-xs"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-sky-100 pt-3">
            <Button variant="secondary" size="sm" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Attach Question
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function ObjectiveQuestionInteractiveCard({ question }) {
  const qType = question.question_type;
  const p = question.payload || {};
  const [singleAns, setSingleAns] = useState(null);
  const [multiAns, setMultiAns] = useState([]);
  const [boolAns, setBoolAns] = useState(null);
  const [textAns, setTextAns] = useState("");
  const [matchAns, setMatchAns] = useState({});
  const [checked, setChecked] = useState(false);

  const shuffledRight = (p.pairs || []).map((pair) => pair.right);

  let isCorrect = false;
  if (checked) {
    if (qType === "mcq") {
      isCorrect = Number(singleAns) === Number(p.correct_option_index);
    } else if (qType === "multiple_select") {
      const exp = [...(p.correct_option_indices || [])].sort((a, b) => a - b);
      const act = [...multiAns].sort((a, b) => a - b);
      isCorrect = exp.length > 0 && exp.length === act.length && exp.every((v, i) => v === act[i]);
    } else if (qType === "true_false") {
      isCorrect = boolAns === Boolean(p.correct_answer);
    } else if (qType === "fillup") {
      const accepted = (p.accepted_answers || []).map((a) =>
        p.case_sensitive ? a.trim() : a.trim().toLowerCase()
      );
      const clean = p.case_sensitive ? textAns.trim() : textAns.trim().toLowerCase();
      isCorrect = accepted.includes(clean);
    } else if (qType === "match") {
      const pairs = p.pairs || [];
      isCorrect =
        pairs.length > 0 &&
        pairs.every((pair, idx) => (matchAns[idx] || "") === pair.right);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-sky-200/80 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="info">
            {qType === "multiple_select" ? "Multiple Select" : questionTypeLabel(qType)}
          </Badge>
          <span className="font-mono text-[11px] font-semibold text-slate-500">
            {question.marks}m
          </span>
        </div>
        {checked && (
          <Badge variant={isCorrect ? "success" : "danger"}>
            {isCorrect ? "Correct" : "Incorrect"}
          </Badge>
        )}
      </div>

      <p className="whitespace-pre-wrap text-sm font-bold text-slate-900">{question.prompt}</p>

      {(qType === "mcq" || qType === "multiple_select") && (
        <div className="space-y-2">
          {(p.options || []).map((opt, idx) => {
            const active = qType === "multiple_select" ? multiAns.includes(idx) : singleAns === idx;
            const correct =
              qType === "multiple_select"
                ? (p.correct_option_indices || []).includes(idx)
                : Number(p.correct_option_index) === idx;
            let cls = "border-slate-200 bg-white text-slate-800 hover:border-sky-300";
            if (checked && correct) cls = "border-emerald-400 bg-emerald-50 text-emerald-900";
            else if (checked && active && !correct) cls = "border-rose-400 bg-rose-50 text-rose-900";
            else if (active) cls = "border-sky-500 bg-sky-50 text-sky-900";

            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setChecked(false);
                  if (qType === "multiple_select") {
                    setMultiAns((prev) =>
                      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
                    );
                  } else {
                    setSingleAns(idx);
                  }
                }}
                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${cls}`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-current/20 bg-white/80 font-mono text-[11px] font-bold">
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="flex-1">{opt}</span>
                {checked && correct && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                {checked && active && !correct && <XCircle className="h-4 w-4 text-rose-600" />}
              </button>
            );
          })}
        </div>
      )}

      {qType === "true_false" && (
        <div className="flex gap-2">
          {[true, false].map((val) => (
            <button
              key={String(val)}
              type="button"
              onClick={() => {
                setBoolAns(val);
                setChecked(false);
              }}
              className={`rounded-xl border px-4 py-2 text-xs font-bold ${
                checked && val === Boolean(p.correct_answer)
                  ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                  : boolAns === val
                  ? "border-sky-500 bg-sky-50 text-sky-900"
                  : "border-slate-200 bg-white text-slate-700"
              }`}
            >
              {val ? "True" : "False"}
            </button>
          ))}
        </div>
      )}

      {qType === "fillup" && (
        <input
          type="text"
          value={textAns}
          onChange={(e) => {
            setTextAns(e.target.value);
            setChecked(false);
          }}
          placeholder="Type your answer..."
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium focus:border-sky-500 focus:outline-none"
        />
      )}

      {qType === "match" && (
        <div className="space-y-2">
          {(p.pairs || []).map((pair, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-sky-100 bg-sky-50/40 px-3 py-2 text-xs font-semibold text-slate-800">
                {pair.left}
              </div>
              <select
                value={matchAns[idx] || ""}
                onChange={(e) => {
                  setMatchAns((prev) => ({ ...prev, [idx]: e.target.value }));
                  setChecked(false);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="">Select match...</option>
                {shuffledRight.map((r, ri) => (
                  <option key={ri} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3 pt-1">
        <Button variant="primary" size="sm" onClick={() => setChecked(true)}>
          Check Answer
        </Button>
      </div>

      {checked && p.explanation && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3 text-xs text-slate-700">
          <strong className="text-sky-800">Explanation: </strong>
          {p.explanation}
        </div>
      )}
    </div>
  );
}

export function AttachedQuestionsPlayer({ questions = [] }) {
  const [activeIdeQuestion, setActiveIdeQuestion] = useState(null);
  const [ideAnswers, setIdeAnswers] = useState({});

  if (!questions || questions.length === 0) return null;

  return (
    <div className="space-y-4 border-t border-sky-100 pt-6">
      <div className="flex items-center gap-2">
        <ListChecks className="h-4.5 w-4.5 text-sky-600" />
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
          Practice &amp; Assessment Questions ({questions.length})
        </h3>
      </div>

      <div className="space-y-3">
        {questions.map((q, idx) => {
          if (q.question_type === "coding" || q.question_type === "sql") {
            const p = q.payload || {};
            return (
              <div
                key={q.id || idx}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50/60 via-white to-blue-50/40 p-4 shadow-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">
                      {q.question_type === "sql" ? "PostgreSQL Lab" : "Java 17 Coding"}
                    </Badge>
                    <Badge variant={p.difficulty === "Hard" ? "danger" : p.difficulty === "Easy" ? "success" : "warning"}>
                      {p.difficulty || "Medium"}
                    </Badge>
                    <span className="font-mono text-xs text-slate-500">{q.marks}m</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{p.title || q.prompt}</p>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setActiveIdeQuestion(q)}
                >
                  {q.question_type === "sql" ? (
                    <Database className="h-3.5 w-3.5" />
                  ) : (
                    <Code2 className="h-3.5 w-3.5" />
                  )}
                  <Play className="h-3.5 w-3.5" />
                  Launch {q.question_type === "sql" ? "SQL Studio" : "Java IDE"}
                </Button>
              </div>
            );
          }

          return <ObjectiveQuestionInteractiveCard key={q.id || idx} question={q} />;
        })}
      </div>

      <Modal
        open={Boolean(activeIdeQuestion)}
        onClose={() => setActiveIdeQuestion(null)}
        title={
          activeIdeQuestion?.payload?.title ||
          activeIdeQuestion?.prompt ||
          "Interactive Coding Workspace"
        }
        maxWidth="max-w-7xl"
      >
        {activeIdeQuestion?.question_type === "sql" ? (
          <SqlExamWorkspace
            question={activeIdeQuestion}
            answer={ideAnswers[activeIdeQuestion.id] || {}}
            showAnswerEnabled
            practiceMode
            onAnswerChange={(next) =>
              setIdeAnswers((prev) => ({ ...prev, [activeIdeQuestion.id]: next }))
            }
          />
        ) : activeIdeQuestion ? (
          <CodingExamWorkspace
            question={activeIdeQuestion}
            answer={ideAnswers[activeIdeQuestion.id] || {}}
            showAnswerEnabled
            practiceMode
            onAnswerChange={(next) =>
              setIdeAnswers((prev) => ({ ...prev, [activeIdeQuestion.id]: next }))
            }
          />
        ) : null}
      </Modal>
    </div>
  );
}
