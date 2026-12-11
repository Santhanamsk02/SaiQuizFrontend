import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import BlockForm from "./BlockForms";
import BlockRenderer from "./BlockRenderer";
import { BLOCK_GROUPS, BLOCK_META_MAP, createDefaultBlock, makeBlockId } from "./lmsConstants";
import { coursesAdminApi } from "../../services/api";
import { Badge, Button, Modal } from "../ui/Common";
import { useToast } from "../ui/ToastContext";

export default function BlockEditor({ blocks = [], onChange }) {
  const { addToast } = useToast();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState("append"); // "append" | "replace"
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);
  const [uploadWarnings, setUploadWarnings] = useState([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState({});

  const handleDownloadSampleDoc = async () => {
    setDownloadingTpl(true);
    try {
      await coursesAdminApi.downloadBlocksTemplate();
      addToast("Downloaded Sample Content Blocks .docx template.", "success");
    } catch (err) {
      addToast(err.message || "Failed to download sample template.", "error");
    } finally {
      setDownloadingTpl(false);
    }
  };

  const handleUploadDocFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingDoc(true);
    setUploadWarnings([]);
    try {
      const res = await coursesAdminApi.parseBlocksDoc(file);
      const parsed = Array.isArray(res?.blocks) ? res.blocks : [];
      const warns = Array.isArray(res?.warnings) ? res.warnings : [];
      if (parsed.length === 0) {
        addToast("No valid content blocks found in document.", "error");
        setUploadWarnings(warns);
        return;
      }
      const nextBlocks = uploadMode === "replace" ? parsed : [...blocks, ...parsed];
      onChange(nextBlocks);
      addToast(
        `Imported ${parsed.length} content block${parsed.length === 1 ? "" : "s"} from ${file.name}. Remember to save changes.`,
        "success"
      );
      if (warns.length > 0) {
        setUploadWarnings(warns);
      } else {
        setUploadOpen(false);
      }
    } catch (err) {
      addToast(err.message || "Failed to parse content blocks document.", "error");
    } finally {
      setUploadingDoc(false);
    }
  };

  const addBlock = (type) => {
    const created = createDefaultBlock(type);
    onChange([...blocks, created]);
    setPickerOpen(false);
  };

  const updateBlock = (idx, updated) => {
    onChange(blocks.map((b, i) => (i === idx ? updated : b)));
  };

  const moveBlock = (idx, delta) => {
    const target = idx + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    onChange(next);
  };

  const duplicateBlock = (idx) => {
    const orig = blocks[idx];
    const cloned = {
      ...orig,
      id: makeBlockId(orig.type),
      data: JSON.parse(JSON.stringify(orig.data || {})),
    };
    const next = [...blocks];
    next.splice(idx + 1, 0, cloned);
    onChange(next);
  };

  const removeBlock = (idx) => {
    onChange(blocks.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-gradient-to-r from-sky-50/90 via-white to-blue-50/50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Lesson Content Blocks
          </span>
          <Badge variant="info">{blocks.length} block{blocks.length === 1 ? "" : "s"}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={downloadingTpl}
            onClick={handleDownloadSampleDoc}
          >
            <Download className="h-3.5 w-3.5 text-sky-600" /> Sample .docx
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setUploadWarnings([]);
              setUploadOpen(true);
            }}
          >
            <Upload className="h-3.5 w-3.5 text-sky-600" /> Upload Docs
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPreviewMode((p) => !p)}
          >
            {previewMode ? (
              <>
                <Pencil className="h-3.5 w-3.5 text-sky-600" /> Back to Editor
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5 text-sky-600" /> Student Preview
              </>
            )}
          </Button>
          <Button variant="primary" size="sm" onClick={() => setPickerOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Content Block
          </Button>
        </div>
      </div>

      {previewMode ? (
        <div className="rounded-2xl border border-sky-200 bg-white p-5 shadow-xs">
          {blocks.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No blocks added yet. Click &ldquo;Add Content Block&rdquo; to start authoring.
            </p>
          ) : (
            <BlockRenderer blocks={blocks} />
          )}
        </div>
      ) : blocks.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/30 p-8 text-center">
          <p className="text-sm font-bold text-slate-800">Start Building This Lesson</p>
          <p className="max-w-md text-xs text-slate-500">
            Combine headings, rich paragraphs, syntax-highlighted code, dynamic tables, diagrams, formulas, videos, accordions, interview Q&amp;A, references, or upload them in bulk from a Word document.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="primary" size="sm" onClick={() => setPickerOpen(true)}>
              <Plus className="h-4 w-4" /> Add Content Block
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setUploadWarnings([]);
                setUploadOpen(true);
              }}
            >
              <Upload className="h-4 w-4 text-sky-600" /> Upload from Docs
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={downloadingTpl}
              onClick={handleDownloadSampleDoc}
            >
              <Download className="h-4 w-4 text-sky-600" /> Sample .docx
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {blocks.map((block, idx) => {
            const meta = BLOCK_META_MAP[block.type] || { label: block.type };
            const Icon = meta.icon;
            const collapsed = Boolean(collapsedIds[block.id]);

            return (
              <div
                key={block.id}
                className="overflow-hidden rounded-2xl border border-sky-200/90 bg-white shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-sky-50/50 px-3.5 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedIds((prev) => ({ ...prev, [block.id]: !prev[block.id] }))
                    }
                    className="inline-flex items-center gap-2 text-xs font-bold text-slate-800"
                  >
                    <span className="font-mono text-[11px] text-slate-400">#{idx + 1}</span>
                    {Icon && <Icon className="h-4 w-4 text-sky-600" />}
                    <span>{meta.label}</span>
                    {collapsed ? (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    ) : (
                      <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveBlock(idx, -1)}
                      title="Move up"
                      aria-label="Move block up"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-sky-700 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === blocks.length - 1}
                      onClick={() => moveBlock(idx, 1)}
                      title="Move down"
                      aria-label="Move block down"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-sky-700 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateBlock(idx)}
                      title="Duplicate block"
                      aria-label="Duplicate block"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-sky-700"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBlock(idx)}
                      title="Delete block"
                      aria-label="Delete block"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {!collapsed && (
                  <div className="p-4">
                    <BlockForm
                      block={block}
                      onChange={(updated) => updateBlock(idx, updated)}
                    />
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex justify-center pt-1">
            <Button variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Content Block
            </Button>
          </div>
        </div>
      )}

      {/* Categorized 15-Block Selector Modal */}
      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Add Content Block"
        subtitle="Select a structured block type to append to this topic or subtopic."
        maxWidth="max-w-4xl"
      >
        <div className="space-y-5">
          {BLOCK_GROUPS.map((grp) => (
            <div key={grp.group} className="space-y-2.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {grp.group}
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => addBlock(item.type)}
                      className="flex items-start gap-3 rounded-xl border border-sky-100 bg-sky-50/30 p-3 text-left transition-all hover:border-sky-300 hover:bg-sky-50 hover:shadow-xs"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-sky-600 shadow-2xs ring-1 ring-sky-200/80">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">{item.label}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                          {item.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* Upload Content Blocks from Document Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Content Blocks from Document"
        subtitle="Import structured content blocks from .docx, .md, or .txt into this topic or subtopic."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs text-slate-700">
            <p className="font-bold text-sky-900">
              Supports all 14 Lesson Content Block Types:
            </p>
            <p className="mt-1 leading-relaxed">
              Heading, Paragraph, Definition, Callout, Image (URL or pasted Word image), Code Editor, Table (Word table or pipe grid), Accordion, Example, Interview Q&amp;A, Diagram, Formula, Video, and References.
            </p>
            <p className="mt-1.5 font-medium text-sky-800">
              Note: Quiz &amp; Coding Practice questions are excluded from document upload — attach those directly from Question Bank below.
            </p>
            <div className="mt-3">
              <Button
                variant="secondary"
                size="sm"
                loading={downloadingTpl}
                onClick={handleDownloadSampleDoc}
              >
                <Download className="h-3.5 w-3.5 text-sky-600" />
                Download Sample .docx Template
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Import Behavior
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setUploadMode("append")}
                className={`rounded-xl border p-3 text-left text-xs transition-colors ${
                  uploadMode === "append"
                    ? "border-sky-500 bg-sky-50 text-sky-900"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <p className="font-bold">Append to Current Blocks</p>
                <p className="mt-0.5 text-[11px] opacity-80">
                  Keep existing {blocks.length} block{blocks.length === 1 ? "" : "s"} and add uploaded blocks at the end.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setUploadMode("replace")}
                className={`rounded-xl border p-3 text-left text-xs transition-colors ${
                  uploadMode === "replace"
                    ? "border-sky-500 bg-sky-50 text-sky-900"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <p className="font-bold">Replace Current Blocks</p>
                <p className="mt-0.5 text-[11px] opacity-80">
                  Clear current lesson blocks and load only the document blocks.
                </p>
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/30 p-6 text-center transition-colors hover:border-sky-500 hover:bg-sky-50/70">
            <FileText className="h-8 w-8 text-sky-600" />
            <span className="text-xs font-bold text-slate-800">
              {uploadingDoc
                ? "Parsing document blocks..."
                : "Click to choose a .docx, .md, or .txt file"}
            </span>
            <span className="text-[11px] text-slate-500">
              Maximum size 15 MB • Editable inside Block Editor immediately after upload
            </span>
            <input
              type="file"
              accept=".docx,.md,.txt"
              disabled={uploadingDoc}
              onChange={handleUploadDocFile}
              className="hidden"
            />
          </label>

          {uploadWarnings.length > 0 && (
            <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-bold">Import Notes ({uploadWarnings.length}):</p>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
                {uploadWarnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
              <div className="pt-2 text-right">
                <Button variant="primary" size="sm" onClick={() => setUploadOpen(false)}>
                  Done
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
