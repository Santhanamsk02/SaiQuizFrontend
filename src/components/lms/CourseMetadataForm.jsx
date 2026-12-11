import { useState } from "react";
import { Plus, Trash2, Upload, X } from "lucide-react";
import { Button } from "../ui/Common";

export const EMPTY_COURSE_FORM = {
  title: "",
  subtitle: "",
  description: "",
  thumbnail_url: "",
  category: "Programming",
  difficulty: "Beginner",
  learning_objectives: [""],
  prerequisites: [""],
  tags: [],
  estimated_hours: 4,
  is_published: true,
};

function DynamicStringList({ label, items = [], onChange, placeholder }) {
  const rows = Array.isArray(items) && items.length > 0 ? items : [""];

  return (
    <div className="space-y-1.5 rounded-xl border border-sky-100 bg-sky-50/40 p-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          {label}
        </span>
        <button
          type="button"
          onClick={() => onChange([...rows, ""])}
          className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
        >
          <Plus className="h-3 w-3" /> Add
        </button>
      </div>
      <div className="space-y-1.5">
        {rows.map((val, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              type="text"
              value={val}
              onChange={(e) => {
                const next = [...rows];
                next[idx] = e.target.value;
                onChange(next);
              }}
              placeholder={placeholder}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
            />
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, i) => i !== idx))}
                aria-label="Remove item"
                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CourseMetadataForm({
  form,
  onChange,
  onSubmit,
  onCancel,
  submitLabel = "Save Course",
  submitting = false,
}) {
  const [tagInput, setTagInput] = useState("");
  const setField = (patch) => onChange({ ...form, ...patch });

  const handleThumbUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || file.size > 4 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setField({ thumbnail_url: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const addTag = () => {
    const cleaned = tagInput.trim();
    if (!cleaned) return;
    const existing = Array.isArray(form.tags) ? form.tags : [];
    if (!existing.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setField({ tags: [...existing, cleaned] });
    }
    setTagInput("");
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label className="mb-1 block text-xs font-bold text-slate-700">Course Title *</label>
        <input
          type="text"
          required
          minLength={2}
          value={form.title || ""}
          onChange={(e) => setField({ title: e.target.value })}
          placeholder="e.g. Data Structures & Algorithms Mastery"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold focus:border-sky-500 focus:outline-none"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-slate-700">Short Subtitle</label>
        <input
          type="text"
          value={form.subtitle || ""}
          onChange={(e) => setField({ subtitle: e.target.value })}
          placeholder="One-line highlight shown on course cards..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
        />
      </div>

      {/* Course Thumbnail */}
      <div className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/40 p-3">
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Course Thumbnail
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={form.thumbnail_url || ""}
            onChange={(e) => setField({ thumbnail_url: e.target.value })}
            placeholder="Paste thumbnail image URL or upload..."
            className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none sm:w-auto sm:min-w-[200px]"
          />
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50">
            <Upload className="h-3.5 w-3.5" />
            <span>Upload</span>
            <input type="file" accept="image/*" onChange={handleThumbUpload} className="hidden" />
          </label>
          {form.thumbnail_url && (
            <button
              type="button"
              onClick={() => setField({ thumbnail_url: "" })}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
            >
              Clear
            </button>
          )}
        </div>
        {form.thumbnail_url && (
          <img
            src={form.thumbnail_url}
            alt="Course thumbnail preview"
            className="h-28 w-full rounded-lg border border-sky-200 object-cover"
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Category</label>
          <input
            type="text"
            value={form.category || ""}
            onChange={(e) => setField({ category: e.target.value })}
            placeholder="e.g. DSA, SQL, Web"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Difficulty</label>
          <select
            value={form.difficulty || "Beginner"}
            onChange={(e) => setField({ difficulty: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Estimated Duration (hrs)</label>
          <input
            type="number"
            step={0.5}
            min={0.5}
            value={form.estimated_hours ?? 2}
            onChange={(e) => setField({ estimated_hours: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-slate-700">Course Description</label>
        <textarea
          rows={3}
          value={form.description || ""}
          onChange={(e) => setField({ description: e.target.value })}
          placeholder="Detailed overview of what students will master..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <DynamicStringList
          label="Learning Objectives"
          items={form.learning_objectives}
          onChange={(next) => setField({ learning_objectives: next })}
          placeholder="e.g. Solve graph traversal problems"
        />
        <DynamicStringList
          label="Prerequisites"
          items={form.prerequisites}
          onChange={(next) => setField({ prerequisites: next })}
          placeholder="e.g. Basic Java syntax"
        />
      </div>

      {/* Course Tags */}
      <div className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/40 p-3">
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Course Tags
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTag();
              }
            }}
            placeholder="Add tag (e.g. Java, Recursion) and press Enter"
            className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
          />
          <Button variant="secondary" size="sm" onClick={addTag}>
            Add Tag
          </Button>
        </div>
        {(form.tags || []).length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {form.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-sky-800"
              >
                {tag}
                <button
                  type="button"
                  onClick={() => setField({ tags: form.tags.filter((t) => t !== tag) })}
                  aria-label={`Remove tag ${tag}`}
                  className="text-slate-400 hover:text-rose-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/50 px-3.5 py-2.5">
        <span className="text-xs font-bold text-slate-700">Course Visibility Status</span>
        <div className="inline-flex rounded-xl border border-sky-200 bg-white p-0.5 text-xs font-bold">
          {[
            { val: false, label: "Draft" },
            { val: true, label: "Published" },
          ].map((opt) => (
            <button
              key={String(opt.val)}
              type="button"
              onClick={() => setField({ is_published: opt.val })}
              className={`rounded-lg px-3 py-1 transition-colors ${
                Boolean(form.is_published) === opt.val
                  ? opt.val
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-700 text-white"
                  : "text-slate-600 hover:bg-sky-50"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-sky-100 pt-3">
        <Button variant="secondary" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
