import { useState } from "react";
import { Code2, Cpu, Lightbulb, Plus, Sparkles, Trash2 } from "lucide-react";
import { needsExpectedResolution, resolveCodingPayloadExpected } from "../../utils/codingAutoCompute";
import { useToast } from "../ui/ToastContext";

export const JAVA_RETURN_TYPES = [
  "int",
  "long",
  "double",
  "boolean",
  "String",
  "int[]",
  "long[]",
  "double[]",
  "String[]",
  "int[][]",
  "void",
];

export const JAVA_PARAM_TYPES = JAVA_RETURN_TYPES.filter((t) => t !== "void");

export function buildJavaStarterCode(methodDef = {}) {
  const className = (methodDef.className || "Solution").trim() || "Solution";
  const methodName = (methodDef.methodName || "solve").trim() || "solve";
  const returnType = methodDef.returnType || "int";
  const params = Array.isArray(methodDef.params) ? methodDef.params : [];
  const paramStr = params
    .filter((p) => p?.name && p?.type)
    .map((p) => `${p.type} ${p.name}`)
    .join(", ");

  const defaultReturns = {
    void: "",
    int: "        return 0;",
    long: "        return 0L;",
    double: "        return 0.0;",
    boolean: "        return false;",
    String: '        return "";',
    "int[]": "        return new int[0];",
    "long[]": "        return new long[0];",
    "double[]": "        return new double[0];",
    "String[]": "        return new String[0];",
    "int[][]": "        return new int[0][0];",
  };
  const retLine = defaultReturns[returnType] ?? "        return null;";
  const body = retLine ? `\n${retLine}\n` : "\n";

  return (
    `import java.util.*;\n\n` +
    `class ${className} {\n` +
    `    public ${returnType} ${methodName}(${paramStr}) {${body}    }\n` +
    `}\n`
  );
}

export function createDefaultCodingPayload() {
  const methodDef = {
    className: "Solution",
    methodName: "solve",
    returnType: "int",
    params: [{ name: "nums", type: "int[]" }],
    comparison: "exact",
    starter_code: "",
  };
  methodDef.starter_code = buildJavaStarterCode(methodDef);

  return {
    title: "",
    topic: "Arrays",
    difficulty: "Medium",
    description: "",
    hint: "",
    constraints: ["1 <= nums.length <= 10^4"],
    example_testcases: [
      {
        input: "nums = [2, 7, 11, 15]",
        output: "4",
        explanation: "Walk through how the sample input produces the expected output.",
      },
    ],
    method_definition: methodDef,
    solution: methodDef.starter_code,
    input_testcases: [
      {
        label: "Sample Case 1",
        input: { nums: [2, 7, 11, 15] },
        expected: 4,
        is_sample: true,
      },
    ],
  };
}

export const CODING_PRESETS = [
  {
    key: "two-sum",
    label: "Two Sum (Easy)",
    prompt: "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
    marks: 10,
    payload: {
      title: "Two Sum",
      topic: "Arrays & Hashing",
      difficulty: "Easy",
      description:
        "Given an array of integers `nums` and an integer `target`, return indices of the two numbers such that they add up to `target`.\n\nYou may assume that each input would have exactly one solution, and you may not use the same element twice.\n\nYou can return the answer in any order.",
      hint: "Use a HashMap to remember each value's index while scanning once from left to right, then look up (target - nums[i]).",
      constraints: [
        "2 <= nums.length <= 10^4",
        "-10^9 <= nums[i] <= 10^9",
        "Only one valid answer exists.",
      ],
      example_testcases: [
        {
          input: "nums = [2, 7, 11, 15], target = 9",
          output: "[0, 1]",
          explanation: "Because nums[0] + nums[1] == 9, we return [0, 1].",
        },
        {
          input: "nums = [3, 2, 4], target = 6",
          output: "[1, 2]",
          explanation: "Because nums[1] + nums[2] == 6, we return [1, 2].",
        },
      ],
      method_definition: {
        className: "Solution",
        methodName: "twoSum",
        returnType: "int[]",
        params: [
          { name: "nums", type: "int[]" },
          { name: "target", type: "int" },
        ],
        comparison: "unordered_int_array",
        starter_code:
          "import java.util.*;\n\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        return new int[0];\n    }\n}\n",
      },
      solution:
        "import java.util.*;\n\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        Map<Integer, Integer> seen = new HashMap<>();\n        for (int i = 0; i < nums.length; i++) {\n            int need = target - nums[i];\n            if (seen.containsKey(need)) {\n                return new int[] { seen.get(need), i };\n            }\n            seen.put(nums[i], i);\n        }\n        return new int[0];\n    }\n}\n",
      input_testcases: [
        { label: "Sample 1", input: { nums: [2, 7, 11, 15], target: 9 }, expected: [0, 1], is_sample: true },
        { label: "Sample 2", input: { nums: [3, 2, 4], target: 6 }, expected: [1, 2], is_sample: true },
        { label: "Duplicates", input: { nums: [3, 3], target: 6 }, expected: [0, 1], is_sample: false },
        { label: "Negatives", input: { nums: [-3, 4, 3, 90], target: 0 }, expected: [0, 2], is_sample: false },
      ],
    },
  },
  {
    key: "valid-anagram",
    label: "Valid Anagram (Easy)",
    prompt: "Given two strings s and t, return true if t is an anagram of s, and false otherwise.",
    marks: 10,
    payload: {
      title: "Valid Anagram",
      topic: "Strings & Frequency Map",
      difficulty: "Easy",
      description:
        "Given two strings `s` and `t`, return `true` if `t` is an anagram of `s`, and `false` otherwise.\n\nAn anagram is formed by rearranging all characters of a string with the exact same character frequencies.",
      hint: "Return false immediately if s.length() != t.length(). Then track character counts in a fixed int[26] array.",
      constraints: [
        "1 <= s.length, t.length <= 5 * 10^4",
        "s and t consist of lowercase English letters.",
      ],
      example_testcases: [
        {
          input: 's = "anagram", t = "nagaram"',
          output: "true",
          explanation: "Both strings contain three a's and one each of n, g, r, and m.",
        },
        {
          input: 's = "rat", t = "car"',
          output: "false",
          explanation: "Letter counts differ ('t' vs 'c').",
        },
      ],
      method_definition: {
        className: "Solution",
        methodName: "isAnagram",
        returnType: "boolean",
        params: [
          { name: "s", type: "String" },
          { name: "t", type: "String" },
        ],
        comparison: "exact",
        starter_code:
          "import java.util.*;\n\nclass Solution {\n    public boolean isAnagram(String s, String t) {\n        return false;\n    }\n}\n",
      },
      solution:
        "import java.util.*;\n\nclass Solution {\n    public boolean isAnagram(String s, String t) {\n        if (s.length() != t.length()) return false;\n        int[] counts = new int[26];\n        for (int i = 0; i < s.length(); i++) {\n            counts[s.charAt(i) - 'a']++;\n            counts[t.charAt(i) - 'a']--;\n        }\n        for (int c : counts) {\n            if (c != 0) return false;\n        }\n        return true;\n    }\n}\n",
      input_testcases: [
        { label: "Sample 1", input: { s: "anagram", t: "nagaram" }, expected: true, is_sample: true },
        { label: "Sample 2", input: { s: "rat", t: "car" }, expected: false, is_sample: true },
        { label: "Different Lengths", input: { s: "ab", t: "a" }, expected: false, is_sample: false },
        { label: "Single Char", input: { s: "z", t: "z" }, expected: true, is_sample: false },
      ],
    },
  },
];

export function formatTypedValueForInput(value, javaType) {
  if (value === undefined || value === null) return "";
  if (javaType === "String") return String(value);
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

export function parseTypedValueFromInput(rawText, javaType) {
  const trimmed = String(rawText ?? "").trim();
  if (javaType === "void") return null;
  if (javaType === "String") {
    if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return String(rawText ?? "");
      }
    }
    return String(rawText ?? "");
  }
  if (javaType === "boolean") {
    return trimmed.toLowerCase() === "true";
  }
  if (javaType === "int" || javaType === "long") {
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (javaType === "double") {
    const parsed = Number.parseFloat(trimmed);
    return Number.isNaN(parsed) ? 0.0 : parsed;
  }
  if (javaType.endsWith("[]")) {
    try {
      const normalized = trimmed.startsWith("[") ? trimmed : `[${trimmed}]`;
      const parsed = JSON.parse(normalized);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
    return [];
  }
  return rawText;
}

export default function CodingQuestionEditor({ question, onChange }) {
  const { addToast } = useToast();
  const [computingExpected, setComputingExpected] = useState(false);
  const payload = question.payload || createDefaultCodingPayload();
  const methodDef = payload.method_definition || createDefaultCodingPayload().method_definition;
  const params = Array.isArray(methodDef.params) ? methodDef.params : [];
  const examples = Array.isArray(payload.example_testcases) ? payload.example_testcases : [];
  const testCases = Array.isArray(payload.input_testcases) ? payload.input_testcases : [];
  const constraintsText = Array.isArray(payload.constraints) ? payload.constraints.join("\n") : "";
  const hasMissingExpected = needsExpectedResolution(payload);

  const updatePayload = (patch) => {
    const nextPayload = { ...payload, ...patch };
    onChange({
      payload: nextPayload,
      ...(patch.title !== undefined && !question.prompt?.trim() ? { prompt: patch.title } : {}),
    });
  };

  const updateMethodDef = (patch) => {
    const nextMethod = { ...methodDef, ...patch };
    if (patch.params !== undefined || patch.returnType !== undefined || patch.methodName !== undefined || patch.className !== undefined) {
      const prevGenerated = buildJavaStarterCode(methodDef).trim();
      if (!methodDef.starter_code || methodDef.starter_code.trim() === prevGenerated) {
        nextMethod.starter_code = buildJavaStarterCode(nextMethod);
      }
    }
    updatePayload({ method_definition: nextMethod });
  };

  const applyPreset = (preset) => {
    onChange({
      prompt: preset.prompt,
      marks: preset.marks,
      payload: structuredClone(preset.payload),
    });
  };

  const addParam = () => {
    const nextName = `arg${params.length + 1}`;
    const nextParams = [...params, { name: nextName, type: "int" }];
    const nextTests = testCases.map((tc) => ({
      ...tc,
      input: { ...(tc.input || {}), [nextName]: 0 },
    }));
    const nextMethod = { ...methodDef, params: nextParams };
    nextMethod.starter_code = buildJavaStarterCode(nextMethod);
    updatePayload({ method_definition: nextMethod, input_testcases: nextTests });
  };

  const updateParam = (idx, patch) => {
    const oldParam = params[idx];
    const nextParams = params.map((p, i) => (i === idx ? { ...p, ...patch } : p));
    const nextTests = testCases.map((tc) => {
      const nextInput = { ...(tc.input || {}) };
      if (patch.name && patch.name !== oldParam.name) {
        nextInput[patch.name] = nextInput[oldParam.name] ?? "";
        delete nextInput[oldParam.name];
      }
      return { ...tc, input: nextInput };
    });
    updatePayload({
      method_definition: {
        ...methodDef,
        params: nextParams,
        starter_code: buildJavaStarterCode({ ...methodDef, params: nextParams }),
      },
      input_testcases: nextTests,
    });
  };

  const removeParam = (idx) => {
    if (params.length <= 1) return;
    const removed = params[idx];
    const nextParams = params.filter((_, i) => i !== idx);
    const nextTests = testCases.map((tc) => {
      const nextInput = { ...(tc.input || {}) };
      delete nextInput[removed.name];
      return { ...tc, input: nextInput };
    });
    updatePayload({
      method_definition: {
        ...methodDef,
        params: nextParams,
        starter_code: buildJavaStarterCode({ ...methodDef, params: nextParams }),
      },
      input_testcases: nextTests,
    });
  };

  const addExample = () => {
    updatePayload({
      example_testcases: [
        ...examples,
        { input: "", output: "", explanation: "" },
      ],
    });
  };

  const addTestCase = () => {
    const blankInput = {};
    params.forEach((p) => {
      blankInput[p.name] = parseTypedValueFromInput("", p.type);
    });
    updatePayload({
      input_testcases: [
        ...testCases,
        {
          label: `Hidden Case ${testCases.length + 1}`,
          input: blankInput,
          expected: null,
          is_sample: false,
        },
      ],
    });
  };

  const handleComputeExpected = async () => {
    if (!payload.solution?.trim()) {
      addToast("Please enter a Reference Java Solution first.", "warning");
      return;
    }
    setComputingExpected(true);
    try {
      const { payload: nextPayload, computedCount, error } = await resolveCodingPayloadExpected(payload);
      if (computedCount > 0) {
        updatePayload(nextPayload);
        addToast(`Computed expected output for ${computedCount} testcase(s) from Solution.`, "success");
      } else if (error) {
        addToast(error, "error");
      } else {
        addToast("All testcases already have expected outputs.", "info");
      }
    } catch (err) {
      addToast(err.message || "Failed to compute outputs using Java runtime.", "error");
    } finally {
      setComputingExpected(false);
    }
  };

  return (
    <div className="space-y-5 rounded-xl border border-sky-200 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-sky-900">
              LeetCode Java Problem Studio
            </h4>
            <p className="text-[11px] text-slate-500">
              Evaluated client-side in Java 17 WebAssembly. Marks scale by passed testcases.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {CODING_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => applyPreset(preset)}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50"
            >
              <Sparkles className="h-3 w-3" />
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Core Metadata */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sm:col-span-1">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Question Title *
          </label>
          <input
            type="text"
            value={payload.title || ""}
            onChange={(e) => {
              const title = e.target.value;
              onChange({
                prompt: title || question.prompt,
                payload: { ...payload, title },
              });
            }}
            placeholder="e.g. Two Sum"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Topic *
          </label>
          <input
            type="text"
            value={payload.topic || ""}
            onChange={(e) => updatePayload({ topic: e.target.value })}
            placeholder="e.g. Arrays & Hashing"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Difficulty
          </label>
          <select
            value={payload.difficulty || "Medium"}
            onChange={(e) => updatePayload({ difficulty: e.target.value })}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          >
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>
      </div>

      {/* Description & Optional Hint */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Question Description *
          </label>
          <textarea
            rows={4}
            value={payload.description || ""}
            onChange={(e) => updatePayload({ description: e.target.value })}
            placeholder="Describe the problem statement, inputs, and return value clearly..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
        </div>
        <div className="space-y-3">
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
              Hint (Optional)
            </label>
            <textarea
              rows={2}
              value={payload.hint || ""}
              onChange={(e) => updatePayload({ hint: e.target.value })}
              placeholder="Optional algorithmic clue students can expand..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Constraints (One per line)
            </label>
            <textarea
              rows={2}
              value={constraintsText}
              onChange={(e) =>
                updatePayload({
                  constraints: e.target.value.split("\n"),
                })
              }
              placeholder={"2 <= nums.length <= 10^4\n-10^9 <= nums[i] <= 10^9"}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-brand-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Example Testcases */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Example Testcases (Shown with Description)
          </span>
          <button
            type="button"
            onClick={addExample}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Example
          </button>
        </div>
        <div className="space-y-2.5">
          {examples.map((ex, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-12"
            >
              <input
                type="text"
                placeholder="Input: nums = [2,7,11,15], target = 9"
                value={ex.input || ""}
                onChange={(e) => {
                  const next = examples.map((item, i) => (i === idx ? { ...item, input: e.target.value } : item));
                  updatePayload({ example_testcases: next });
                }}
                className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-brand-600 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Output: [0, 1]"
                value={ex.output || ""}
                onChange={(e) => {
                  const next = examples.map((item, i) => (i === idx ? { ...item, output: e.target.value } : item));
                  updatePayload({ example_testcases: next });
                }}
                className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-brand-600 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Explanation / Description"
                value={ex.explanation || ""}
                onChange={(e) => {
                  const next = examples.map((item, i) => (i === idx ? { ...item, explanation: e.target.value } : item));
                  updatePayload({ example_testcases: next });
                }}
                className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-brand-600 focus:outline-none"
              />
              <div className="flex items-center justify-end sm:col-span-1">
                {examples.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove example testcase"
                    onClick={() =>
                      updatePayload({
                        example_testcases: examples.filter((_, i) => i !== idx),
                      })
                    }
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Method Definition */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Method Definition
          </span>
          <button
            type="button"
            onClick={() => updateMethodDef({ starter_code: buildJavaStarterCode(methodDef) })}
            className="text-xs font-semibold text-brand-600 hover:text-brand-700"
          >
            Regenerate Starter Code
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Class Name</label>
            <input
              type="text"
              value={methodDef.className || "Solution"}
              onChange={(e) => updateMethodDef({ className: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Method Name *</label>
            <input
              type="text"
              value={methodDef.methodName || ""}
              onChange={(e) => updateMethodDef({ methodName: e.target.value })}
              placeholder="twoSum"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Return Type</label>
            <select
              value={methodDef.returnType || "int"}
              onChange={(e) => updateMethodDef({ returnType: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
            >
              {JAVA_RETURN_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Comparison</label>
            <select
              value={methodDef.comparison || "exact"}
              onChange={(e) => updateMethodDef({ comparison: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="exact">Exact Match</option>
              <option value="unordered_int_array">Unordered int[]</option>
            </select>
          </div>
        </div>

        {/* Parameters */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Method Parameters
            </span>
            <button
              type="button"
              onClick={addParam}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Parameter
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {params.map((prm, idx) => (
              <div key={idx} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                <select
                  value={prm.type}
                  onChange={(e) => updateParam(idx, { type: e.target.value })}
                  className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                >
                  {JAVA_PARAM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={prm.name}
                  placeholder="paramName"
                  onChange={(e) => updateParam(idx, { name: e.target.value })}
                  className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                />
                {params.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove parameter"
                    onClick={() => removeParam(idx)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Starter Code & Reference Solution */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Student Starter Code
            </label>
            <textarea
              rows={6}
              spellCheck={false}
              value={methodDef.starter_code || ""}
              onChange={(e) => updateMethodDef({ starter_code: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-sky-50/40 p-2.5 font-mono text-xs text-slate-800 focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Reference Java Solution *
            </label>
            <textarea
              rows={6}
              spellCheck={false}
              value={payload.solution || ""}
              onChange={(e) => updatePayload({ solution: e.target.value })}
              placeholder="Paste the complete accepted Java Solution class..."
              className="w-full rounded-lg border border-slate-300 bg-emerald-50/30 p-2.5 font-mono text-xs text-slate-800 focus:border-brand-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Grading Input Testcases */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Input Testcases (Used for Java Execution & Marking)
            </span>
            <p className="text-[11px] text-slate-500">
              Hidden testcases only require inputs — expected outputs are computed client-side during student execution from your Java Solution. Student score = (passed / {testCases.length}) x marks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasMissingExpected && (
              <button
                type="button"
                disabled={computingExpected}
                onClick={handleComputeExpected}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
              >
                <Cpu className="h-3.5 w-3.5" />
                {computingExpected ? "Running Java..." : "Compute Hidden Outputs"}
              </button>
            )}
            <button
              type="button"
              onClick={addTestCase}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100"
            >
              <Plus className="h-3.5 w-3.5" /> Add Input Testcase
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {testCases.map((tc, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={tc.label || `Test Case ${idx + 1}`}
                    onChange={(e) => {
                      const next = testCases.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item));
                      updatePayload({ input_testcases: next });
                    }}
                    className="w-36 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={Boolean(tc.is_sample)}
                      onChange={(e) => {
                        const next = testCases.map((item, i) => (i === idx ? { ...item, is_sample: e.target.checked } : item));
                        updatePayload({ input_testcases: next });
                      }}
                      className="h-3.5 w-3.5 rounded text-brand-600"
                    />
                    Sample Testcase (visible to Run Sample)
                  </label>
                </div>
                {testCases.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove input testcase"
                    onClick={() =>
                      updatePayload({
                        input_testcases: testCases.filter((_, i) => i !== idx),
                      })
                    }
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {params.map((prm) => (
                  <div key={prm.name}>
                    <label className="mb-0.5 block font-mono text-[11px] font-semibold text-slate-600">
                      {prm.name} ({prm.type})
                    </label>
                    <input
                      type="text"
                      defaultValue={formatTypedValueForInput((tc.input || {})[prm.name], prm.type)}
                      key={`${idx}-${prm.name}-${formatTypedValueForInput((tc.input || {})[prm.name], prm.type)}`}
                      onBlur={(e) => {
                        const parsed = parseTypedValueFromInput(e.target.value, prm.type);
                        const next = testCases.map((item, i) =>
                          i === idx
                            ? { ...item, input: { ...(item.input || {}), [prm.name]: parsed } }
                            : item
                        );
                        updatePayload({ input_testcases: next });
                      }}
                      placeholder={prm.type.endsWith("[]") ? "[1, 2, 3]" : "value"}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-brand-600 focus:outline-none"
                    />
                  </div>
                ))}
                {methodDef.returnType !== "void" && (
                  <div>
                    <label className="mb-0.5 block font-mono text-[11px] font-semibold text-emerald-700">
                      Expected ({methodDef.returnType}){" "}
                      {!tc.is_sample && (
                        <span className="font-sans font-normal text-slate-400">(optional for hidden)</span>
                      )}
                    </label>
                    <input
                      type="text"
                      defaultValue={formatTypedValueForInput(tc.expected, methodDef.returnType)}
                      key={`${idx}-expected-${formatTypedValueForInput(tc.expected, methodDef.returnType)}`}
                      onBlur={(e) => {
                        const raw = e.target.value;
                        const parsed =
                          raw.trim() === ""
                            ? null
                            : parseTypedValueFromInput(raw, methodDef.returnType);
                        const next = testCases.map((item, i) => (i === idx ? { ...item, expected: parsed } : item));
                        updatePayload({ input_testcases: next });
                      }}
                      placeholder={
                        !tc.is_sample
                          ? "Auto-computed from Solution"
                          : methodDef.returnType.endsWith("[]")
                          ? "[0, 1]"
                          : "expected"
                      }
                      className="w-full rounded border border-emerald-300 bg-emerald-50/40 px-2.5 py-1.5 font-mono text-xs focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
