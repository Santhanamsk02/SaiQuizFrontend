import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Download,
  FileSpreadsheet,
  FileText,
  Upload,
} from "lucide-react";
import { adminApi } from "../../services/api";
import { useToast } from "../ui/ToastContext";
import { Button, Modal } from "../ui/Common";

const DOCX_FORMAT_SNIPPET = `===
Question Type: coding
Subject: Java Coding
Topic: Arrays & Hashing
Marks: 10
Title: Two Sum
Difficulty: Easy
Description:
Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.
Hint:
Use a HashMap to remember seen numbers.
Constraints:
2 <= nums.length <= 10^4
Example Testcases:
Input: nums = [2, 7, 11, 15], target = 9 | Output: [0, 1] | Explanation: nums[0] + nums[1] == 9 | Image: https://example.com/diagram.png
Method Definition:
int[] twoSum(int[] nums, int target) | comparison=unordered_int_array | class=Solution
Solution:
import java.util.*;
class Solution {
    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int need = target - nums[i];
            if (seen.containsKey(need)) return new int[] { seen.get(need), i };
            seen.put(nums[i], i);
        }
        return new int[0];
    }
}
Input Testcases:
Sample 1 | nums=[2,7,11,15], target=9 | expected=[0,1] | sample=true
Sample 2 | nums=[3,2,4], target=6 | expected=[1,2] | sample=true
Duplicates | nums=[3,3], target=6 | sample=false
===`;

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
  const [defaultIsPractice, setDefaultIsPractice] = useState(true);
  const [saveToBank, setSaveToBank] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState("docx"); // "docx" | "excel"

  const handleDownloadTemplate = async (format) => {
    try {
      await adminApi.downloadTemplate(format);
      addToast(`Downloaded sample .${format} template.`, "success");
    } catch (err) {
      addToast(err.message || "Template download failed", "error");
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setErrorText("");
    if (!file) {
      setErrorText("Please choose a .xlsx, .csv, or .docx file to upload.");
      return;
    }

    setUploading(true);
    try {
      if (mode === "bank") {
        const res = await adminApi.uploadBankFile(
          file,
          defaultSubject,
          defaultTopic,
          defaultIsPractice
        );
        addToast(`Uploaded ${res.imported_count} question(s) to Question Bank.`, "success");
        setFile(null);
        onSuccess?.(res);
        onClose();
      } else {
        const res = await adminApi.parseUploadQuestions(
          file,
          defaultSubject,
          defaultTopic,
          saveToBank,
          true,
          defaultIsPractice
        );
        const bankNote = res.saved_to_bank_count
          ? ` (${res.saved_to_bank_count} saved to Question Bank)`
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
      title="Bulk Upload Questions (Excel / CSV / Word)"
      subtitle="Upload MCQ, Fillup, Match, True/False, and LeetCode Java Coding questions in bulk."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleUpload} className="space-y-4">
        {/* Sample Templates Box */}
        <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50/80 to-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-sky-700" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Download Sample Templates (Includes Coding Example)
                </p>
                <p className="text-xs text-slate-600">
                  Hidden testcases (sample=false) only need inputs — expected outputs are computed client-side during student execution from your Java Solution.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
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
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDownloadTemplate("docx")}
              >
                <FileText className="h-3.5 w-3.5 text-sky-600" />
                Sample .docx
              </Button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setGuideOpen((o) => !o)}
            className="flex w-full items-center justify-between rounded-lg border border-sky-200/80 bg-white px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50/60"
          >
            <span className="inline-flex items-center gap-1.5">
              <Code2 className="h-3.5 w-3.5" />
              View Coding &amp; Standard Question Format Guide
            </span>
            {guideOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {guideOpen && (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs">
              <div className="flex gap-1.5 border-b border-slate-100 pb-2">
                <button
                  type="button"
                  onClick={() => setGuideTab("docx")}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                    guideTab === "docx"
                      ? "bg-sky-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Word (.docx) Coding Format
                </button>
                <button
                  type="button"
                  onClick={() => setGuideTab("excel")}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                    guideTab === "excel"
                      ? "bg-sky-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Excel / CSV Coding Columns
                </button>
              </div>

              {guideTab === "docx" ? (
                <div className="space-y-2">
                  <p className="text-slate-600">
                    Write blocks separated by <code className="font-mono font-bold">===</code> (or upload a Word table). For hidden testcases (<code className="font-mono">sample=false</code>), omit <code className="font-mono">expected=...</code> — it is auto-computed from <strong>Solution</strong>!
                  </p>
                  <pre className="max-h-48 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-800">
                    {DOCX_FORMAT_SNIPPET}
                  </pre>
                </div>
              ) : (
                <div className="space-y-1.5 text-slate-700">
                  <p className="text-slate-600">
                    Set <code className="rounded bg-slate-100 px-1 font-mono">question_type</code> to{" "}
                    <code className="rounded bg-sky-50 px-1 font-mono text-sky-800">coding</code> and use these columns:
                  </p>
                  <ul className="space-y-1 pl-4 list-disc text-[11px]">
                    <li>
                      <code className="font-mono font-semibold">title</code>, <code className="font-mono font-semibold">topic</code>, <code className="font-mono font-semibold">difficulty</code>, <code className="font-mono font-semibold">description</code>, <code className="font-mono font-semibold">hint</code>
                    </li>
                    <li>
                      <code className="font-mono font-semibold">constraints</code>: one constraint per line (or separated by <code className="font-mono">;</code>).
                    </li>
                    <li>
                      <code className="font-mono font-semibold">example_testcases</code>: <code className="font-mono">Input: ... | Output: ... | Explanation: ... | Image: https://...</code> (one per line, or embed images directly in Word <code className="font-mono">.docx</code> below the example) or JSON array with <code className="font-mono">image</code>.
                    </li>
                    <li>
                      <code className="font-mono font-semibold">method_definition</code>: Java signature e.g. <code className="font-mono">int[] twoSum(int[] nums, int target) | comparison=unordered_int_array</code> or JSON object.
                    </li>
                    <li>
                      <code className="font-mono font-semibold">starter_code</code> (optional; auto-generated) &amp; <code className="font-mono font-semibold">solution</code> (Java class).
                    </li>
                    <li>
                      <code className="font-mono font-semibold">input_testcases</code>: Sample: <code className="font-mono">Sample 1 | nums=[2,7,11,15], target=9 | expected=[0,1] | sample=true</code>. Hidden (input only): <code className="font-mono">Duplicates | nums=[3,3], target=6 | sample=false</code>.
                    </li>
                  </ul>
                </div>
              )}
            </div>
          )}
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
              placeholder="e.g. Java Coding"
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
              placeholder="e.g. Arrays & Hashing"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="bulk-file" className="mb-1 block text-xs font-semibold text-slate-700">
            Select Excel (.xlsx), CSV (.csv), or Word (.docx) File *
          </label>
          <input
            id="bulk-file"
            type="file"
            accept=".csv,.xlsx,.xlsm,.docx"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setErrorText("");
            }}
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-800 hover:file:bg-brand-100"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-sky-200 bg-sky-50/60 px-3.5 py-2.5 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={defaultIsPractice}
            onChange={(e) => setDefaultIsPractice(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
          />
          <span>
            Allow uploaded questions in Student Practice by default (per-row{" "}
            <code className="font-mono font-semibold">is_practice</code> column overrides this; uncheck for Quiz-Only)
          </span>
        </label>

        {mode === "quiz" && (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={saveToBank}
              onChange={(e) => setSaveToBank(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
            />
            Also save all uploaded questions to Question Bank (Coding questions are always saved automatically)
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
