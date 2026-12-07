import { useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { adminApi } from "../../services/api";
import { useToast } from "../ui/ToastContext";
import { Button, Modal } from "../ui/Common";

export default function BulkUploadModal({
  open,
  onClose,
  mode = "bank", // "bank" | "quiz"
  onSuccess,
}) {
  const { addToast } = useToast();
  const [file, setFile] = useState(null);
  const [defaultSubject, setDefaultSubject] = useState("General");
  const [defaultTopic, setDefaultTopic] = useState("General");
  const [saveToBank, setSaveToBank] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [errorText, setErrorText] = useState("");

  const handleDownloadTemplate = async (format) => {
    try {
      await adminApi.downloadTemplate(format);
      addToast(`Downloaded sample ${format.toUpperCase()} template.`, "success");
    } catch (err) {
      addToast(err.message || "Template download failed", "error");
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setErrorText("");
    if (!file) {
      setErrorText("Please choose a .xlsx or .csv file to upload.");
      return;
    }

    setUploading(true);
    try {
      if (mode === "bank") {
        const res = await adminApi.uploadBankFile(file, defaultSubject, defaultTopic);
        addToast(`Uploaded ${res.imported_count} question(s) to Question Bank.`, "success");
        setFile(null);
        onSuccess?.(res);
        onClose();
      } else {
        const res = await adminApi.parseUploadQuestions(
          file,
          defaultSubject,
          defaultTopic,
          saveToBank
        );
        const bankNote = res.saved_to_bank_count
          ? ` (also saved ${res.saved_to_bank_count} to Question Bank)`
          : "";
        addToast(`Added ${res.count} question(s) to quiz${bankNote}.`, "success");
        setFile(null);
        onSuccess?.(res);
        onClose();
      }
    } catch (err) {
      setErrorText(err.message || "Failed to parse uploaded file.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bulk Upload Questions (Excel / CSV)"
      subtitle="Upload MCQ, Fill-in-the-Blank, Match, and True/False questions in bulk."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleUpload} className="space-y-4">
        {/* Sample Template Box */}
        <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-brand-700" />
              <div>
                <p className="text-sm font-semibold text-brand-950">Need the column format?</p>
                <p className="text-xs text-brand-800">
                  Download a sample template with examples for MCQ, Fillup, Match & True/False.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDownloadTemplate("xlsx")}
              >
                <Download className="h-3.5 w-3.5" />
                Sample .xlsx
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDownloadTemplate("csv")}
              >
                <Download className="h-3.5 w-3.5" />
                Sample .csv
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="bulk-subject" className="mb-1 block text-xs font-semibold text-slate-700">
              Default Subject <span className="font-normal text-slate-400">(if blank in row)</span>
            </label>
            <input
              id="bulk-subject"
              type="text"
              value={defaultSubject}
              onChange={(e) => setDefaultSubject(e.target.value)}
              placeholder="e.g. Computer Science"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="bulk-topic" className="mb-1 block text-xs font-semibold text-slate-700">
              Default Topic <span className="font-normal text-slate-400">(if blank in row)</span>
            </label>
            <input
              id="bulk-topic"
              type="text"
              value={defaultTopic}
              onChange={(e) => setDefaultTopic(e.target.value)}
              placeholder="e.g. Networking"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="bulk-file" className="mb-1 block text-xs font-semibold text-slate-700">
            Select Excel (.xlsx) or CSV (.csv) File *
          </label>
          <input
            id="bulk-file"
            type="file"
            accept=".csv,.xlsx,.xlsm"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setErrorText("");
            }}
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-800 hover:file:bg-brand-100"
          />
        </div>

        {mode === "quiz" && (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={saveToBank}
              onChange={(e) => setSaveToBank(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
            />
            Also save uploaded questions to Question Bank (grouped by Subject & Topic)
          </label>
        )}

        {errorText && (
          <div
            role="alert"
            className="max-h-36 overflow-y-auto rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            {errorText}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={uploading} disabled={!file}>
            <Upload className="h-4 w-4" />
            Upload & Import
          </Button>
        </div>
      </form>
    </Modal>
  );
}
