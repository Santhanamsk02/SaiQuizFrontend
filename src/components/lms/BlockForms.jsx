import { useState } from "react";
import Editor from "@monaco-editor/react";
import { Database, Plus, Trash2, Upload } from "lucide-react";
import { DiagramBlockEditor } from "./DiagramEditorAndRenderer";
import QuestionBankPickerModal from "./QuestionBankPickerModal";
import { MathFormulaRenderer, RichParagraphEditor } from "./RichTextToolbar";
import { normalizeVideoEmbedUrl } from "./lmsConstants";
import { Badge, Button } from "../ui/Common";

const FORMULA_CHIPS = [
  { label: "∑", insert: "\\sum_{i=1}^{n} " },
  { label: "∫", insert: "\\int_{a}^{b} " },
  { label: "√", insert: "\\sqrt{x}" },
  { label: "a/b", insert: "\\frac{a}{b}" },
  { label: "x²", insert: "^{2}" },
  { label: "xᵢ", insert: "_{i}" },
  { label: "≤", insert: "\\leq " },
  { label: "≥", insert: "\\geq " },
  { label: "≠", insert: "\\neq " },
  { label: "≈", insert: "\\approx " },
  { label: "π", insert: "\\pi " },
  { label: "θ", insert: "\\theta " },
  { label: "→", insert: "\\to " },
  { label: "O(n log n)", insert: "O(n log n)" },
];

export default function BlockForm({ block, onChange }) {
  const [bankPickerMode, setBankPickerMode] = useState(null); // "quiz" | "practice" | null
  const data = block?.data || {};
  const setData = (patch) => onChange({ ...block, data: { ...data, ...patch } });

  if (block.type === "heading") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-600">Heading Level:</span>
          {["h1", "h2", "h3"].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setData({ level: lvl })}
              className={`rounded-lg border px-3 py-1 font-mono text-xs font-bold uppercase transition-colors ${
                (data.level || "h2") === lvl
                  ? "border-sky-500 bg-sky-600 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-sky-50"
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={data.text || ""}
          onChange={(e) => setData({ text: e.target.value })}
          placeholder="Enter section heading title..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
        />
      </div>
    );
  }

  if (block.type === "paragraph") {
    return (
      <RichParagraphEditor
        value={data.text || ""}
        onChange={(nextText) => setData({ text: nextText })}
      />
    );
  }

  if (block.type === "definition") {
    return (
      <div className="space-y-3">
        <input
          type="text"
          value={data.term || ""}
          onChange={(e) => setData({ term: e.target.value })}
          placeholder="Term / Concept Name (e.g. Binary Search Tree)"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
        />
        <textarea
          rows={3}
          value={data.definition || ""}
          onChange={(e) => setData({ definition: e.target.value })}
          placeholder="Clear, highlighted definition..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
        />
        <input
          type="text"
          value={data.key_point || ""}
          onChange={(e) => setData({ key_point: e.target.value })}
          placeholder="Optional key takeaway (e.g. Average search time: O(log n))"
          className="w-full rounded-xl border border-slate-300 bg-sky-50/40 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
        />
      </div>
    );
  }

  if (block.type === "image") {
    const handleFileUpload = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setData({ src: reader.result, alt: data.alt || file.name });
        }
      };
      reader.readAsDataURL(file);
    };

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={data.src || ""}
            onChange={(e) => setData({ src: e.target.value })}
            placeholder="Paste image URL or upload an image file..."
            className="min-w-0 w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sky-500 focus:outline-none sm:w-auto sm:min-w-[200px]"
          />
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100">
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Image</span>
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={data.caption || ""}
            onChange={(e) => setData({ caption: e.target.value })}
            placeholder="Caption (shown below image)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
          />
          <input
            type="text"
            value={data.alt || ""}
            onChange={(e) => setData({ alt: e.target.value })}
            placeholder="Alt text for accessibility"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
          />
        </div>
        {data.src && (
          <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-3 text-center">
            <img
              src={data.src}
              alt={data.alt || "Preview"}
              className="mx-auto max-h-52 rounded-lg object-contain"
            />
          </div>
        )}
      </div>
    );
  }

  if (block.type === "code") {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <select
            value={data.language || "java"}
            onChange={(e) => setData({ language: e.target.value })}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-sky-500 focus:outline-none"
          >
            {["java", "sql", "python", "javascript", "typescript", "html", "css", "bash", "json"].map(
              (lang) => (
                <option key={lang} value={lang}>
                  {lang.toUpperCase()}
                </option>
              )
            )}
          </select>
          <input
            type="text"
            value={data.filename || ""}
            onChange={(e) => setData({ filename: e.target.value })}
            placeholder="Optional filename (e.g. Solution.java)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-sky-500 focus:outline-none"
          />
        </div>
        <div className="h-[220px] overflow-hidden rounded-xl border border-sky-200 bg-white">
          <Editor
            height="100%"
            language={data.language || "java"}
            theme="vs"
            value={data.code || ""}
            onChange={(val) => setData({ code: val ?? "" })}
            options={{
              fontSize: 13,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              padding: { top: 10, bottom: 10 },
              fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
            }}
          />
        </div>
      </div>
    );
  }

  if (block.type === "table") {
    const headers = Array.isArray(data.headers) && data.headers.length ? data.headers : ["Col 1", "Col 2"];
    const rows = Array.isArray(data.rows) && data.rows.length ? data.rows : [["", ""]];

    const addColumn = () => {
      const nextHeaders = [...headers, `Column ${headers.length + 1}`];
      const nextRows = rows.map((r) => [...r, ""]);
      setData({ headers: nextHeaders, rows: nextRows });
    };

    const removeColumn = (cIdx) => {
      if (headers.length <= 1) return;
      setData({
        headers: headers.filter((_, i) => i !== cIdx),
        rows: rows.map((r) => r.filter((_, i) => i !== cIdx)),
      });
    };

    const addRow = () => {
      setData({ rows: [...rows, Array.from({ length: headers.length }, () => "")] });
    };

    const removeRow = (rIdx) => {
      if (rows.length <= 1) return;
      setData({ rows: rows.filter((_, i) => i !== rIdx) });
    };

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={data.title || ""}
            onChange={(e) => setData({ title: e.target.value })}
            placeholder="Table Title (optional)"
            className="min-w-0 w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold focus:border-sky-500 focus:outline-none sm:w-auto sm:min-w-[180px]"
          />
          <div className="flex gap-1.5">
            <Button variant="secondary" size="sm" onClick={addColumn}>
              <Plus className="h-3.5 w-3.5" /> Add Column
            </Button>
            <Button variant="secondary" size="sm" onClick={addRow}>
              <Plus className="h-3.5 w-3.5" /> Add Row
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-sky-200 bg-white">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-sky-100 bg-sky-50/70">
                {headers.map((h, cIdx) => (
                  <th key={cIdx} className="min-w-[130px] p-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={h}
                        onChange={(e) => {
                          const next = [...headers];
                          next[cIdx] = e.target.value;
                          setData({ headers: next });
                        }}
                        className="w-full rounded-lg border border-sky-200 bg-white px-2 py-1 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                      />
                      {headers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeColumn(cIdx)}
                          title="Delete column"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="w-10 p-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="p-2">
                      <input
                        type="text"
                        value={row[cIdx] ?? ""}
                        onChange={(e) => {
                          const next = rows.map((r, ri) =>
                            ri === rIdx
                              ? headers.map((__, ci) => (ci === cIdx ? e.target.value : r[ci] ?? ""))
                              : r
                          );
                          setData({ rows: next });
                        }}
                        className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                      />
                    </td>
                  ))}
                  <td className="p-2 text-center">
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeRow(rIdx)}
                        title="Delete row"
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (block.type === "accordion") {
    const items = Array.isArray(data.items) && data.items.length ? data.items : [{ question: "", answer: "" }];
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={data.title || ""}
            onChange={(e) => setData({ title: e.target.value })}
            placeholder="Accordion Section Heading (optional)"
            className="min-w-0 w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold sm:w-auto sm:min-w-[180px]"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setData({ items: [...items, { question: "", answer: "" }] })}
          >
            <Plus className="h-3.5 w-3.5" /> Add Q&amp;A Item
          </Button>
        </div>
        <div className="space-y-2.5">
          {items.map((item, idx) => (
            <div key={idx} className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/40 p-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={item.question || ""}
                  onChange={(e) => {
                    const next = items.map((it, i) => (i === idx ? { ...it, question: e.target.value } : it));
                    setData({ items: next });
                  }}
                  placeholder={`Question / Section Title #${idx + 1}`}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900"
                />
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setData({ items: items.filter((_, i) => i !== idx) })}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={item.answer || ""}
                onChange={(e) => {
                  const next = items.map((it, i) => (i === idx ? { ...it, answer: e.target.value } : it));
                  setData({ items: next });
                }}
                placeholder="Collapsible answer / detailed notes..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (block.type === "example") {
    return (
      <div className="space-y-3">
        <input
          type="text"
          value={data.title || ""}
          onChange={(e) => setData({ title: e.target.value })}
          placeholder="Example Title (e.g. Example 1: Two Sum Trace)"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <textarea
            rows={2}
            value={data.input || ""}
            onChange={(e) => setData({ input: e.target.value })}
            placeholder="Input (e.g. nums = [2, 7, 11, 15], target = 9)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
          />
          <textarea
            rows={2}
            value={data.output || ""}
            onChange={(e) => setData({ output: e.target.value })}
            placeholder="Output (e.g. [0, 1])"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
          />
        </div>
        <textarea
          rows={2}
          value={data.explanation || ""}
          onChange={(e) => setData({ explanation: e.target.value })}
          placeholder="Step-by-step explanation..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
      </div>
    );
  }

  if (block.type === "interview_qa") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={data.question || ""}
            onChange={(e) => setData({ question: e.target.value })}
            placeholder="Interview question..."
            className="min-w-0 w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 sm:w-auto sm:min-w-[200px]"
          />
          <select
            value={data.difficulty || "Medium"}
            onChange={(e) => setData({ difficulty: e.target.value })}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>
        <textarea
          rows={3}
          value={data.answer || ""}
          onChange={(e) => setData({ answer: e.target.value })}
          placeholder="Model interview answer..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
        />
      </div>
    );
  }

  if (block.type === "quiz") {
    const qType = data.quiz_type || "mcq";
    const options = Array.isArray(data.options) && data.options.length >= 2 ? data.options : ["", "", "", ""];
    const correctIndices = Array.isArray(data.correct_option_indices) ? data.correct_option_indices : [0];

    const toggleMultiOption = (idx) => {
      const next = correctIndices.includes(idx)
        ? correctIndices.filter((x) => x !== idx)
        : [...correctIndices, idx].sort((a, b) => a - b);
      setData({ correct_option_indices: next.length ? next : [idx] });
    };

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "mcq", label: "MCQ (Single)" },
              { id: "multiple_select", label: "Multiple Select" },
              { id: "true_false", label: "True / False" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setData({ quiz_type: t.id })}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  qType === t.id
                    ? "border-sky-500 bg-sky-600 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-sky-50"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <Button variant="secondary" size="sm" onClick={() => setBankPickerMode("quiz")}>
            <Database className="h-3.5 w-3.5 text-sky-600" />
            Import from Question Bank
          </Button>
        </div>

        <textarea
          rows={2}
          value={data.question || ""}
          onChange={(e) => setData({ question: e.target.value })}
          placeholder="Question prompt..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
        />

        {qType === "true_false" ? (
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-600">Correct Answer:</span>
            {[true, false].map((val) => (
              <button
                key={String(val)}
                type="button"
                onClick={() => setData({ correct_answer: val })}
                className={`rounded-xl border px-4 py-1.5 text-xs font-bold ${
                  Boolean(data.correct_answer) === val
                    ? "border-emerald-500 bg-emerald-600 text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {val ? "True" : "False"}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {options.map((opt, idx) => {
              const isChecked =
                qType === "multiple_select"
                  ? correctIndices.includes(idx)
                  : Number(data.correct_option_index) === idx;
              return (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type={qType === "multiple_select" ? "checkbox" : "radio"}
                    name={`${block.id}_correct`}
                    checked={isChecked}
                    onChange={() =>
                      qType === "multiple_select"
                        ? toggleMultiOption(idx)
                        : setData({ correct_option_index: idx })
                    }
                    className="h-4 w-4 accent-sky-600"
                  />
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...options];
                      next[idx] = e.target.value;
                      setData({ options: next });
                    }}
                    placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setData({ options: options.filter((_, i) => i !== idx) })}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setData({ options: [...options, ""] })}
            >
              <Plus className="h-3.5 w-3.5" /> Add Option
            </Button>
          </div>
        )}

        <input
          type="text"
          value={data.explanation || ""}
          onChange={(e) => setData({ explanation: e.target.value })}
          placeholder="Answer explanation (shown to student after answering)..."
          className="w-full rounded-xl border border-slate-300 bg-sky-50/40 px-3 py-2 text-xs"
        />

        <QuestionBankPickerModal
          open={bankPickerMode === "quiz"}
          onClose={() => setBankPickerMode(null)}
          allowedTypes={["mcq", "true_false"]}
          multiSelect={false}
          title="Import MCQ / True-False from Question Bank"
          onSelect={([picked]) => {
            if (!picked) return;
            const p = picked.payload || {};
            if (picked.question_type === "true_false") {
              setData({
                quiz_type: "true_false",
                question: picked.prompt || "",
                correct_answer: Boolean(p.correct_answer),
                explanation: p.explanation || "",
                bank_item_id: picked.id,
              });
            } else {
              setData({
                quiz_type: "mcq",
                question: picked.prompt || "",
                options: Array.isArray(p.options) && p.options.length ? p.options : ["", "", "", ""],
                correct_option_index: Number(p.correct_option_index || 0),
                explanation: p.explanation || "",
                bank_item_id: picked.id,
              });
            }
          }}
        />
      </div>
    );
  }

  if (block.type === "diagram") {
    return <DiagramBlockEditor data={data} onChange={(nextData) => onChange({ ...block, data: nextData })} />;
  }

  if (block.type === "callout") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "note", label: "Note" },
            { id: "tip", label: "Tip" },
            { id: "important", label: "Important" },
            { id: "warning", label: "Warning" },
          ].map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setData({ variant: v.id, title: data.title || v.label })}
              className={`rounded-lg border px-3 py-1 text-xs font-bold ${
                (data.variant || "note") === v.id
                  ? "border-sky-500 bg-sky-600 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-sky-50"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={data.title || ""}
          onChange={(e) => setData({ title: e.target.value })}
          placeholder="Callout Title"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        />
        <textarea
          rows={3}
          value={data.text || ""}
          onChange={(e) => setData({ text: e.target.value })}
          placeholder="Callout message..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
      </div>
    );
  }

  if (block.type === "video") {
    const preview = normalizeVideoEmbedUrl(data.url);
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="url"
            value={data.url || ""}
            onChange={(e) => setData({ url: e.target.value })}
            placeholder="Video URL (YouTube, Vimeo, Google Drive, or MP4)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-2"
          />
          <input
            type="text"
            value={data.duration || ""}
            onChange={(e) => setData({ duration: e.target.value })}
            placeholder="Duration (e.g. 12:30)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          />
        </div>
        <input
          type="text"
          value={data.title || ""}
          onChange={(e) => setData({ title: e.target.value })}
          placeholder="Video title"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        />
        <textarea
          rows={2}
          value={data.description || ""}
          onChange={(e) => setData({ description: e.target.value })}
          placeholder="Video summary / key timestamps..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
        {preview.kind === "iframe" && (
          <div className="aspect-video w-full max-w-lg overflow-hidden rounded-xl border border-sky-200 bg-slate-950">
            <iframe
              src={preview.embedUrl}
              title={data.title || "Video preview"}
              className="h-full w-full"
              allowFullScreen
            />
          </div>
        )}
      </div>
    );
  }

  if (block.type === "formula") {
    return (
      <div className="space-y-3">
        <input
          type="text"
          value={data.title || ""}
          onChange={(e) => setData({ title: e.target.value })}
          placeholder="Formula Title (e.g. Master Theorem Recurrence)"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        />
        <div className="flex flex-wrap gap-1 rounded-xl border border-sky-100 bg-sky-50/60 p-2">
          {FORMULA_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => setData({ expression: `${data.expression || ""}${chip.insert}` })}
              className="rounded-lg border border-sky-200 bg-white px-2 py-1 font-mono text-xs font-semibold text-sky-900 hover:bg-sky-100"
            >
              {chip.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={data.expression || ""}
          onChange={(e) => setData({ expression: e.target.value })}
          placeholder="e.g. T(n) = 2T(n/2) + O(n) \implies O(n log n)"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
        />
        <div className="rounded-xl border border-sky-200 bg-gradient-to-r from-sky-50/70 to-white p-4 text-center">
          <MathFormulaRenderer expression={data.expression || ""} />
        </div>
        <input
          type="text"
          value={data.description || ""}
          onChange={(e) => setData({ description: e.target.value })}
          placeholder="Optional explanation of variables..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
      </div>
    );
  }

  if (block.type === "practice_task") {
    const constraints = Array.isArray(data.constraints) ? data.constraints : [""];
    const testCases = Array.isArray(data.test_cases) ? data.test_cases : [{ input: "", output: "", is_sample: true }];

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <select
              value={data.difficulty || "Medium"}
              onChange={(e) => setData({ difficulty: e.target.value })}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
            {data.bank_item_id && (
              <Badge variant="info">Linked Bank #{data.bank_item_id}</Badge>
            )}
          </div>
          <Button variant="secondary" size="sm" onClick={() => setBankPickerMode("practice")}>
            <Database className="h-3.5 w-3.5 text-sky-600" />
            Import Coding / SQL from Bank
          </Button>
        </div>

        <input
          type="text"
          value={data.title || ""}
          onChange={(e) => setData({ title: e.target.value })}
          placeholder="Practice Task Title"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
        />
        <textarea
          rows={3}
          value={data.problem || ""}
          onChange={(e) => setData({ problem: e.target.value })}
          placeholder="Problem statement & instructions..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />

        {/* Constraints */}
        <div className="space-y-1.5 rounded-xl border border-sky-100 bg-sky-50/40 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Constraints
            </span>
            <button
              type="button"
              onClick={() => setData({ constraints: [...constraints, ""] })}
              className="text-xs font-semibold text-sky-700 hover:underline"
            >
              + Add Constraint
            </button>
          </div>
          {constraints.map((c, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={c}
                onChange={(e) => {
                  const next = [...constraints];
                  next[idx] = e.target.value;
                  setData({ constraints: next });
                }}
                placeholder="e.g. 1 <= nums.length <= 10^5"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
              {constraints.length > 1 && (
                <button
                  type="button"
                  onClick={() => setData({ constraints: constraints.filter((_, i) => i !== idx) })}
                  className="rounded p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Sample Test Cases */}
        <div className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/40 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Test Cases
            </span>
            <button
              type="button"
              onClick={() => setData({ test_cases: [...testCases, { input: "", output: "", is_sample: true }] })}
              className="text-xs font-semibold text-sky-700 hover:underline"
            >
              + Add Test Case
            </button>
          </div>
          {testCases.map((tc, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                type="text"
                value={tc.input || ""}
                onChange={(e) => {
                  const next = testCases.map((row, i) => (i === idx ? { ...row, input: e.target.value } : row));
                  setData({ test_cases: next });
                }}
                placeholder="Input"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
              <input
                type="text"
                value={tc.output || ""}
                onChange={(e) => {
                  const next = testCases.map((row, i) => (i === idx ? { ...row, output: e.target.value } : row));
                  setData({ test_cases: next });
                }}
                placeholder="Expected Output"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
              {testCases.length > 1 && (
                <button
                  type="button"
                  onClick={() => setData({ test_cases: testCases.filter((_, i) => i !== idx) })}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <QuestionBankPickerModal
          open={bankPickerMode === "practice"}
          onClose={() => setBankPickerMode(null)}
          allowedTypes={["coding", "sql"]}
          multiSelect={false}
          title="Import Coding / SQL Problem from Question Bank"
          onSelect={([picked]) => {
            if (!picked) return;
            const p = picked.payload || {};
            const rawTests = Array.isArray(p.example_testcases) && p.example_testcases.length
              ? p.example_testcases.map((ex) => ({
                  input: ex.input || "",
                  output: ex.output || "",
                  is_sample: true,
                }))
              : (p.input_testcases || []).slice(0, 3).map((tc) => ({
                  input: typeof tc.input === "string" ? tc.input : JSON.stringify(tc.input || {}),
                  output: tc.expected !== undefined ? JSON.stringify(tc.expected) : "(Computed)",
                  is_sample: true,
                }));
            setData({
              title: p.title || picked.prompt || "",
              difficulty: p.difficulty || "Medium",
              problem: p.description || picked.prompt || "",
              constraints: Array.isArray(p.constraints) && p.constraints.length ? p.constraints : [""],
              test_cases: rawTests.length ? rawTests : [{ input: "", output: "", is_sample: true }],
              bank_item_id: picked.id,
              question_type: picked.question_type,
            });
          }}
        />
      </div>
    );
  }

  if (block.type === "references") {
    const items =
      Array.isArray(data.items) && data.items.length
        ? data.items
        : [{ title: "", url: "", source: "", note: "" }];

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={data.title || ""}
            onChange={(e) => setData({ title: e.target.value })}
            placeholder="Section Title (e.g. References & Further Reading)"
            className="min-w-0 w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold sm:w-auto sm:min-w-[180px]"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              setData({ items: [...items, { title: "", url: "", source: "", note: "" }] })
            }
          >
            <Plus className="h-3.5 w-3.5" /> Add Reference
          </Button>
        </div>

        <div className="space-y-2.5">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/40 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={item.title || ""}
                  onChange={(e) =>
                    setData({
                      items: items.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r)),
                    })
                  }
                  placeholder="Resource Title (e.g. MDN Array Documentation)"
                  className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold sm:w-auto sm:min-w-[180px]"
                />
                <input
                  type="text"
                  value={item.source || ""}
                  onChange={(e) =>
                    setData({
                      items: items.map((r, i) => (i === idx ? { ...r, source: e.target.value } : r)),
                    })
                  }
                  placeholder="Source (e.g. MDN / Oracle Docs)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:w-40"
                />
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setData({ items: items.filter((_, i) => i !== idx) })}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="url"
                  value={item.url || ""}
                  onChange={(e) =>
                    setData({
                      items: items.map((r, i) => (i === idx ? { ...r, url: e.target.value } : r)),
                    })
                  }
                  placeholder="https://..."
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={item.note || ""}
                  onChange={(e) =>
                    setData({
                      items: items.map((r, i) => (i === idx ? { ...r, note: e.target.value } : r)),
                    })
                  }
                  placeholder="Short note (optional)"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
