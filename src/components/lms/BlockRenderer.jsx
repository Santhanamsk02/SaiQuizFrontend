import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookMarked,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  ExternalLink,
  HelpCircle,
  Info,
  Lightbulb,
  Play,
  Sigma,
  Sparkles,
  Video,
  XCircle,
} from "lucide-react";
import { DiagramRenderer } from "./DiagramEditorAndRenderer";
import { MathFormulaRenderer, RichTextRenderer, SyntaxCodeViewer } from "./RichTextToolbar";
import { normalizeVideoEmbedUrl } from "./lmsConstants";
import { Badge, Button, Modal } from "../ui/Common";

function difficultyVariant(diff) {
  if (diff === "Easy") return "success";
  if (diff === "Hard") return "danger";
  return "warning";
}

function AccordionBlockView({ data }) {
  const [openIndices, setOpenIndices] = useState({ 0: true });
  const items = Array.isArray(data?.items) ? data.items : [];

  const toggle = (idx) =>
    setOpenIndices((prev) => ({ ...prev, [idx]: !prev[idx] }));

  return (
    <div className="space-y-2.5 rounded-2xl border border-sky-200/80 bg-white p-4 shadow-xs">
      {data?.title && (
        <h4 className="text-sm font-bold text-slate-900">{data.title}</h4>
      )}
      <div className="divide-y divide-sky-100 rounded-xl border border-sky-100">
        {items.map((item, idx) => {
          const isOpen = Boolean(openIndices[idx]);
          return (
            <div key={idx}>
              <button
                type="button"
                onClick={() => toggle(idx)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-bold text-slate-900 transition-colors hover:bg-sky-50/50 sm:text-sm"
              >
                <span>{item.question || `Section ${idx + 1}`}</span>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-sky-600" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </button>
              {isOpen && (
                <div className="border-t border-sky-100/70 bg-sky-50/25 px-4 py-3 text-xs leading-relaxed text-slate-700 sm:text-sm">
                  <RichTextRenderer text={item.answer || ""} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function InterviewQaBlockView({ data }) {
  const [revealed, setRevealed] = useState(false);

  return (
    <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/40 via-white to-sky-50/30 p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
            <HelpCircle className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
              Interview Question
            </p>
            <h4 className="mt-0.5 text-sm font-bold text-slate-900 sm:text-base">
              {data?.question || "Interview question"}
            </h4>
          </div>
        </div>
        <Badge variant={difficultyVariant(data?.difficulty)}>
          {data?.difficulty || "Medium"}
        </Badge>
      </div>

      <div className="mt-3">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setRevealed((r) => !r)}
        >
          {revealed ? "Hide Model Answer" : "Reveal Model Answer"}
        </Button>
      </div>

      {revealed && (
        <div className="mt-3 rounded-xl border border-indigo-100 bg-white p-3.5 text-sm text-slate-800">
          <RichTextRenderer text={data?.answer || ""} />
        </div>
      )}
    </div>
  );
}

function QuizBlockView({ data }) {
  const qType = data?.quiz_type || "mcq";
  const options = Array.isArray(data?.options) ? data.options : [];
  const [selectedSingle, setSelectedSingle] = useState(null);
  const [selectedMulti, setSelectedMulti] = useState([]);
  const [selectedBool, setSelectedBool] = useState(null);
  const [checked, setChecked] = useState(false);

  const toggleMulti = (idx) => {
    if (checked) setChecked(false);
    setSelectedMulti((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  let isCorrect = false;
  if (checked) {
    if (qType === "true_false") {
      isCorrect = selectedBool === Boolean(data?.correct_answer);
    } else if (qType === "multiple_select") {
      const expected = [...(data?.correct_option_indices || [])].sort((a, b) => a - b);
      const actual = [...selectedMulti].sort((a, b) => a - b);
      isCorrect =
        expected.length > 0 &&
        expected.length === actual.length &&
        expected.every((v, i) => v === actual[i]);
    } else {
      isCorrect = Number(selectedSingle) === Number(data?.correct_option_index);
    }
  }

  const canCheck =
    qType === "true_false"
      ? selectedBool !== null
      : qType === "multiple_select"
      ? selectedMulti.length > 0
      : selectedSingle !== null;

  return (
    <div className="space-y-3 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50/50 via-white to-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
          Quick Concept Check •{" "}
          {qType === "multiple_select"
            ? "Multiple Select"
            : qType === "true_false"
            ? "True / False"
            : "Multiple Choice"}
        </span>
        {checked && (
          <Badge variant={isCorrect ? "success" : "danger"}>
            {isCorrect ? "Correct" : "Try Again"}
          </Badge>
        )}
      </div>

      <p className="text-sm font-bold text-slate-900">{data?.question}</p>

      {qType === "true_false" ? (
        <div className="flex flex-wrap gap-2.5">
          {[true, false].map((val) => {
            const active = selectedBool === val;
            const correctVal = Boolean(data?.correct_answer);
            let cls = "border-slate-200 bg-white text-slate-700 hover:border-sky-300";
            if (checked && val === correctVal) {
              cls = "border-emerald-500 bg-emerald-50 text-emerald-800";
            } else if (checked && active && !isCorrect) {
              cls = "border-rose-400 bg-rose-50 text-rose-800";
            } else if (active) {
              cls = "border-sky-500 bg-sky-50 text-sky-900";
            }
            return (
              <button
                key={String(val)}
                type="button"
                onClick={() => {
                  setSelectedBool(val);
                  setChecked(false);
                }}
                className={`rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${cls}`}
              >
                {val ? "True" : "False"}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {options.map((opt, idx) => {
            const active =
              qType === "multiple_select" ? selectedMulti.includes(idx) : selectedSingle === idx;
            const isOptCorrect =
              qType === "multiple_select"
                ? (data?.correct_option_indices || []).includes(idx)
                : Number(data?.correct_option_index) === idx;

            let cls = "border-slate-200 bg-white text-slate-800 hover:border-sky-300";
            if (checked && isOptCorrect) {
              cls = "border-emerald-400 bg-emerald-50/80 text-emerald-900";
            } else if (checked && active && !isOptCorrect) {
              cls = "border-rose-400 bg-rose-50/80 text-rose-900";
            } else if (active) {
              cls = "border-sky-500 bg-sky-50 text-sky-900";
            }

            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (qType === "multiple_select") toggleMulti(idx);
                  else {
                    setSelectedSingle(idx);
                    setChecked(false);
                  }
                }}
                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${cls}`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-current/20 bg-white/80 font-mono text-[11px] font-bold">
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="flex-1">{opt}</span>
                {checked && isOptCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                {checked && active && !isOptCorrect && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          variant="primary"
          size="sm"
          disabled={!canCheck}
          onClick={() => setChecked(true)}
        >
          Check Answer
        </Button>
        {checked && (
          <button
            type="button"
            onClick={() => {
              setChecked(false);
              setSelectedSingle(null);
              setSelectedMulti([]);
              setSelectedBool(null);
            }}
            className="text-xs font-semibold text-slate-500 hover:text-sky-700"
          >
            Reset
          </button>
        )}
      </div>

      {checked && data?.explanation && (
        <div className="rounded-xl border border-sky-200 bg-white p-3 text-xs text-slate-700">
          <span className="font-bold text-sky-800">Explanation: </span>
          {data.explanation}
        </div>
      )}
    </div>
  );
}

const CALLOUT_STYLES = {
  note: {
    wrap: "border-sky-200 bg-sky-50/70 text-sky-950",
    iconWrap: "text-sky-600",
    icon: Info,
  },
  tip: {
    wrap: "border-emerald-200 bg-emerald-50/70 text-emerald-950",
    iconWrap: "text-emerald-600",
    icon: Lightbulb,
  },
  important: {
    wrap: "border-indigo-200 bg-indigo-50/70 text-indigo-950",
    iconWrap: "text-indigo-600",
    icon: Sparkles,
  },
  warning: {
    wrap: "border-amber-300 bg-amber-50/80 text-amber-950",
    iconWrap: "text-amber-600",
    icon: AlertTriangle,
  },
};

export default function BlockRenderer({ blocks = [], onLaunchPracticeTask = null }) {
  const [zoomImage, setZoomImage] = useState(null);

  return (
    <div className="space-y-5">
      {(blocks || []).map((block, idx) => {
        const data = block?.data || {};
        const key = block?.id || `blk_${idx}`;

        if (block.type === "heading") {
          const lvl = data.level || "h2";
          if (lvl === "h1") {
            return (
              <h1 key={key} className="border-b border-sky-100 pb-2 text-2xl font-extrabold tracking-tight text-slate-900">
                {data.text}
              </h1>
            );
          }
          if (lvl === "h3") {
            return (
              <h3 key={key} className="text-base font-bold text-slate-800">
                {data.text}
              </h3>
            );
          }
          return (
            <h2 key={key} className="pt-1 text-xl font-extrabold tracking-tight text-slate-900">
              {data.text}
            </h2>
          );
        }

        if (block.type === "paragraph") {
          return <RichTextRenderer key={key} text={data.text || ""} />;
        }

        if (block.type === "definition") {
          return (
            <div
              key={key}
              className="rounded-2xl border border-sky-200 border-l-4 border-l-sky-500 bg-gradient-to-r from-sky-50/80 to-white p-4 shadow-xs"
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700">
                <BookMarked className="h-4 w-4" />
                <span>Definition</span>
              </div>
              {data.term && (
                <h4 className="mt-1 text-base font-extrabold text-slate-900">{data.term}</h4>
              )}
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{data.definition}</p>
              {data.key_point && (
                <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-900">
                  <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                  {data.key_point}
                </div>
              )}
            </div>
          );
        }

        if (block.type === "image") {
          return (
            <figure
              key={key}
              className="overflow-hidden rounded-2xl border border-sky-200/80 bg-white p-3 shadow-xs"
            >
              {data.src ? (
                <button
                  type="button"
                  onClick={() => setZoomImage({ src: data.src, caption: data.caption || data.alt })}
                  className="block w-full overflow-hidden rounded-xl bg-sky-50/30 p-2 hover:bg-sky-50/60"
                >
                  <img
                    src={data.src}
                    alt={data.alt || data.caption || "Course illustration"}
                    className="mx-auto max-h-96 w-auto rounded-lg object-contain"
                  />
                </button>
              ) : (
                <p className="p-4 text-center text-xs text-slate-400">No image uploaded.</p>
              )}
              {data.caption && (
                <figcaption className="mt-2 text-center text-xs font-medium text-slate-500">
                  {data.caption}
                </figcaption>
              )}
            </figure>
          );
        }

        if (block.type === "code") {
          return (
            <SyntaxCodeViewer
              key={key}
              code={data.code || ""}
              language={data.language || "java"}
              filename={data.filename || ""}
            />
          );
        }

        if (block.type === "table") {
          const headers = Array.isArray(data.headers) ? data.headers : [];
          const rows = Array.isArray(data.rows) ? data.rows : [];
          return (
            <div key={key} className="overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-xs">
              {data.title && (
                <div className="border-b border-sky-100 bg-sky-50/70 px-4 py-2 text-xs font-bold text-slate-800">
                  {data.title}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-sky-100 bg-sky-50/60 text-xs font-bold text-slate-800">
                      {headers.map((h, ci) => (
                        <th key={ci} scope="col" className="px-4 py-2.5">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row, ri) => (
                      <tr key={ri} className="hover:bg-sky-50/30">
                        {headers.map((_, ci) => (
                          <td key={ci} className="px-4 py-2.5 text-slate-700">
                            {row[ci] ?? ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        if (block.type === "accordion") {
          return <AccordionBlockView key={key} data={data} />;
        }

        if (block.type === "example") {
          return (
            <div
              key={key}
              className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50/40 via-white to-white p-4 shadow-xs"
            >
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-800">
                <Lightbulb className="h-4 w-4 text-sky-600" />
                <span>{data.title || "Worked Example"}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {data.input && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 font-mono text-xs">
                    <span className="font-bold text-slate-500">Input: </span>
                    <span className="text-slate-800">{data.input}</span>
                  </div>
                )}
                {data.output && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 font-mono text-xs">
                    <span className="font-bold text-emerald-700">Output: </span>
                    <span className="font-bold text-emerald-900">{data.output}</span>
                  </div>
                )}
              </div>
              {data.explanation && (
                <p className="mt-2.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                  <strong className="text-slate-900">Explanation: </strong>
                  {data.explanation}
                </p>
              )}
            </div>
          );
        }

        if (block.type === "interview_qa") {
          return <InterviewQaBlockView key={key} data={data} />;
        }

        if (block.type === "quiz") {
          return <QuizBlockView key={key} data={data} />;
        }

        if (block.type === "diagram") {
          return <DiagramRenderer key={key} data={data} />;
        }

        if (block.type === "callout") {
          const style = CALLOUT_STYLES[data.variant] || CALLOUT_STYLES.note;
          const Icon = style.icon || AlertCircle;
          return (
            <div key={key} className={`flex items-start gap-2.5 rounded-2xl border p-3.5 sm:gap-3 sm:p-4 ${style.wrap}`}>
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconWrap}`} />
              <div className="min-w-0">
                {data.title && <h4 className="text-sm font-bold">{data.title}</h4>}
                <div className="mt-1 text-xs leading-relaxed sm:text-sm">
                  <RichTextRenderer text={data.text || ""} />
                </div>
              </div>
            </div>
          );
        }

        if (block.type === "video") {
          const vid = normalizeVideoEmbedUrl(data.url);
          return (
            <div key={key} className="overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-sky-50/60 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Video className="h-4 w-4 text-sky-600" />
                  <span className="text-xs font-bold text-slate-900 sm:text-sm">
                    {data.title || "Lesson Video"}
                  </span>
                </div>
                {data.duration && <Badge variant="info">{data.duration}</Badge>}
              </div>
              <div className="p-4 space-y-3">
                {vid.kind === "iframe" ? (
                  <div className="aspect-video w-full overflow-hidden rounded-xl border border-sky-200 bg-slate-950">
                    <iframe
                      src={vid.embedUrl}
                      title={data.title || "Lesson Video"}
                      className="h-full w-full"
                      allowFullScreen
                    />
                  </div>
                ) : vid.kind === "video" ? (
                  <video
                    src={vid.embedUrl}
                    controls
                    className="aspect-video w-full rounded-xl border border-sky-200 bg-slate-950"
                  />
                ) : vid.kind === "link" ? (
                  <a
                    href={vid.embedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100"
                  >
                    <Play className="h-4 w-4" />
                    Watch Video Resource
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <p className="text-xs text-slate-400">Video URL not configured.</p>
                )}
                {data.description && (
                  <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {data.description}
                  </p>
                )}
              </div>
            </div>
          );
        }

        if (block.type === "formula") {
          return (
            <div
              key={key}
              className="rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50/70 via-white to-blue-50/50 p-4 text-center shadow-xs"
            >
              {data.title && (
                <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  <Sigma className="h-3.5 w-3.5" />
                  <span>{data.title}</span>
                </div>
              )}
              <div className="overflow-x-auto py-2">
                <MathFormulaRenderer expression={data.expression || ""} />
              </div>
              {data.description && (
                <p className="mt-2 text-xs text-slate-600">{data.description}</p>
              )}
            </div>
          );
        }

        if (block.type === "practice_task") {
          const constraints = (data.constraints || []).filter(Boolean);
          const testCases = Array.isArray(data.test_cases) ? data.test_cases : [];
          return (
            <div
              key={key}
              className="space-y-3 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50/60 via-white to-blue-50/30 p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600 text-white">
                    <Code2 className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                      Practice Task
                    </p>
                    <h4 className="text-sm font-extrabold text-slate-900 sm:text-base">
                      {data.title || "Coding Exercise"}
                    </h4>
                  </div>
                </div>
                <Badge variant={difficultyVariant(data.difficulty)}>
                  {data.difficulty || "Medium"}
                </Badge>
              </div>

              {data.problem && (
                <div className="text-xs leading-relaxed text-slate-700 sm:text-sm">
                  <RichTextRenderer text={data.problem} />
                </div>
              )}

              {constraints.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Constraints
                  </p>
                  <ul className="space-y-1 font-mono text-xs text-slate-700">
                    {constraints.map((c, ci) => (
                      <li key={ci}>• {c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {testCases.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Sample Test Cases
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {testCases.map((tc, ti) => (
                      <div key={ti} className="rounded-xl border border-sky-100 bg-white p-2.5 font-mono text-xs">
                        <div>
                          <span className="font-bold text-slate-500">In: </span>
                          <span className="text-slate-800">{tc.input}</span>
                        </div>
                        <div className="mt-1">
                          <span className="font-bold text-emerald-700">Out: </span>
                          <span className="font-semibold text-emerald-900">{tc.output}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {data.bank_item_id && onLaunchPracticeTask && (
                <div className="pt-1">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onLaunchPracticeTask(data)}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Solve Interactive Problem
                  </Button>
                </div>
              )}
            </div>
          );
        }

        if (block.type === "references") {
          const items = Array.isArray(data.items) ? data.items.filter((r) => r.title || r.url) : [];
          return (
            <div
              key={key}
              className="rounded-2xl border border-sky-200/90 bg-gradient-to-br from-sky-50/40 via-white to-white p-4 shadow-xs"
            >
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-800">
                <BookOpenCheck className="h-4 w-4 text-sky-600" />
                <span>{data.title || "References & Further Reading"}</span>
              </div>
              <div className="space-y-2">
                {items.map((ref, ri) => {
                  const rawUrl = String(ref.url || "").trim();
                  const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : null;
                  return (
                    <div
                      key={ri}
                      className="flex flex-col gap-2 rounded-xl border border-sky-100 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 sm:text-sm">
                            {ref.title || rawUrl || `Reference ${ri + 1}`}
                          </span>
                          {ref.source && <Badge variant="info">{ref.source}</Badge>}
                        </div>
                        {ref.note && (
                          <p className="mt-0.5 text-xs text-slate-500">{ref.note}</p>
                        )}
                      </div>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                        >
                          <span>Open</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }

        return null;
      })}

      <Modal
        open={Boolean(zoomImage)}
        onClose={() => setZoomImage(null)}
        title={zoomImage?.caption || "Image Preview"}
        maxWidth="max-w-5xl"
      >
        {zoomImage && (
          <div className="flex justify-center rounded-xl bg-sky-50/40 p-2">
            <img
              src={zoomImage.src}
              alt={zoomImage.caption || "Zoomed"}
              className="max-h-[78vh] w-auto object-contain"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
