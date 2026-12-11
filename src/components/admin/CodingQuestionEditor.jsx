import { useState } from "react";
import { Code2, Cpu, ImagePlus, Lightbulb, Plus, Sparkles, Trash2, X } from "lucide-react";
import { needsExpectedResolution, resolveCodingPayloadExpected } from "../../utils/codingAutoCompute";
import { useToast } from "../ui/ToastContext";

export function readExampleImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("No file selected"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      if (!dataUrl.startsWith("data:image/") || file.type === "image/svg+xml" || file.type === "image/gif") {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxW = 1200;
        if (img.width <= maxW) {
          resolve(dataUrl);
          return;
        }
        const scale = maxW / img.width;
        const canvas = document.createElement("canvas");
        canvas.width = maxW;
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png", 0.92));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const JAVA_RETURN_TYPES = [
  "int",
  "long",
  "double",
  "float",
  "boolean",
  "char",
  "String",
  "int[]",
  "long[]",
  "double[]",
  "boolean[]",
  "char[]",
  "String[]",
  "int[][]",
  "char[][]",
  "String[][]",
  "List<Integer>",
  "List<Long>",
  "List<Double>",
  "List<Boolean>",
  "List<String>",
  "List<List<Integer>>",
  "List<List<String>>",
  "List<int[]>",
  "Set<Integer>",
  "Set<String>",
  "Map<String, Integer>",
  "Map<Integer, Integer>",
  "Map<String, String>",
  "Map<String, List<String>>",
  "Map<Integer, List<Integer>>",
  "ListNode",
  "TreeNode",
  "Node",
  "void",
];

export const JAVA_PARAM_TYPES = JAVA_RETURN_TYPES.filter((t) => t !== "void");

export function getPlaceholderForJavaType(javaType) {
  const jt = String(javaType || "").trim();
  switch (jt) {
    case "TreeNode":
      return "[3, 9, 20, null, null, 15, 7]";
    case "ListNode":
      return "[1, 2, 3, 4, 5]";
    case "Node":
      return "[[2, 4], [1, 3], [2, 4], [1, 3]]";
    case "List<List<Integer>>":
      return "[[1, 2], [3, 4]]";
    case "List<List<String>>":
      return '[["a", "b"], ["c"]]';
    case "List<String>":
    case "Set<String>":
      return '["alpha", "beta"]';
    case "char[][]":
      return '[["a","b"],["c","d"]]';
    case "char[]":
      return '["h","e","l","l","o"]';
    case "char":
    case "Character":
      return "a";
    case "Map<String, List<String>>":
      return '{"a": ["x", "y"]}';
    case "Map<String, Integer>":
      return '{"a": 1, "b": 2}';
    case "Map<Integer, Integer>":
      return '{"1": 10, "2": 20}';
    case "Map<String, String>":
      return '{"key": "value"}';
    case "Map<Integer, List<Integer>>":
      return '{"1": [2, 3], "2": [4]}';
    default:
      if (/^(?:Hash|LinkedHash|Tree)?Map</.test(jt)) {
        return '{"key": "value"}';
      }
      if (
        jt.endsWith("[]") ||
        /^(?:Array|Linked)?List</.test(jt) ||
        /^(?:Hash|LinkedHash|Tree)?Set</.test(jt) ||
        /^(?:Queue|Deque|ArrayDeque|Stack|Collection)</.test(jt)
      ) {
        return "[1, 2, 3]";
      }
      return "value";
  }
}

const NODE_DEFINITION_COMMENTS = {
  ListNode:
    "/*\n" +
    " * Definition for singly-linked list:\n" +
    " * public class ListNode {\n" +
    " *     public int val;\n" +
    " *     public ListNode next;\n" +
    " *     public ListNode() {}\n" +
    " *     public ListNode(int val) { this.val = val; }\n" +
    " *     public ListNode(int val, ListNode next) { this.val = val; this.next = next; }\n" +
    " * }\n" +
    " */\n",
  TreeNode:
    "/*\n" +
    " * Definition for a binary tree node:\n" +
    " * public class TreeNode {\n" +
    " *     public int val;\n" +
    " *     public TreeNode left;\n" +
    " *     public TreeNode right;\n" +
    " *     public TreeNode() {}\n" +
    " *     public TreeNode(int val) { this.val = val; }\n" +
    " *     public TreeNode(int val, TreeNode left, TreeNode right) {\n" +
    " *         this.val = val; this.left = left; this.right = right;\n" +
    " *     }\n" +
    " * }\n" +
    " */\n",
  Node:
    "/*\n" +
    " * Definition for a graph Node:\n" +
    " * public class Node {\n" +
    " *     public int val;\n" +
    " *     public List<Node> neighbors;\n" +
    " *     public Node() { val = 0; neighbors = new ArrayList<>(); }\n" +
    " *     public Node(int _val) { val = _val; neighbors = new ArrayList<>(); }\n" +
    " *     public Node(int _val, ArrayList<Node> _neighbors) { val = _val; neighbors = _neighbors; }\n" +
    " * }\n" +
    " */\n",
};

export function buildJavaStarterCode(methodDef = {}) {
  const className = (methodDef.className || "Solution").trim() || "Solution";
  const methodName = (methodDef.methodName || "solve").trim() || "solve";
  const returnType = methodDef.returnType || "int";
  const params = Array.isArray(methodDef.params) ? methodDef.params : [];
  const paramStr = params
    .filter((p) => p?.name && p?.type)
    .map((p) => `${p.type} ${p.name}`)
    .join(", ");

  const usedText = [returnType, ...params.map((p) => p?.type || "")].join(" ");
  const nodeHeader = ["ListNode", "TreeNode", "Node"]
    .filter((t) => new RegExp(`\\b${t}\\b`).test(usedText))
    .map((t) => NODE_DEFINITION_COMMENTS[t])
    .join("");

  let retLine;
  if (returnType === "void") {
    retLine = "";
  } else if (returnType.endsWith("[]")) {
    let dims = 0;
    let elem = returnType;
    while (elem.endsWith("[]")) {
      dims += 1;
      elem = elem.slice(0, -2).trim();
    }
    const rawElem = elem.split("<")[0].trim();
    const brackets = "[0]" + "[]".repeat(Math.max(0, dims - 1));
    retLine = `        return new ${rawElem}${brackets};`;
  } else if (/^(?:Array|Linked)?List</.test(returnType) || returnType.startsWith("Collection<")) {
    retLine = returnType.startsWith("LinkedList<")
      ? "        return new LinkedList<>();"
      : "        return new ArrayList<>();";
  } else if (/^(?:Hash|LinkedHash|Tree)?Set</.test(returnType)) {
    retLine = returnType.startsWith("TreeSet<")
      ? "        return new TreeSet<>();"
      : "        return new HashSet<>();";
  } else if (/^(?:Hash|LinkedHash|Tree)?Map</.test(returnType)) {
    retLine = returnType.startsWith("TreeMap<")
      ? "        return new TreeMap<>();"
      : "        return new HashMap<>();";
  } else if (/^(?:Queue|Deque|ArrayDeque)</.test(returnType)) {
    retLine = "        return new ArrayDeque<>();";
  } else if (returnType.startsWith("Stack<")) {
    retLine = "        return new Stack<>();";
  } else {
    const defaultReturns = {
      int: "        return 0;",
      short: "        return (short) 0;",
      byte: "        return (byte) 0;",
      long: "        return 0L;",
      double: "        return 0.0;",
      float: "        return 0.0f;",
      boolean: "        return false;",
      char: "        return '\\0';",
      Integer: "        return 0;",
      Long: "        return 0L;",
      Double: "        return 0.0;",
      Float: "        return 0.0f;",
      Boolean: "        return false;",
      Character: "        return '\\0';",
      String: '        return "";',
    };
    retLine = defaultReturns[returnType] ?? "        return null;";
  }
  const body = retLine ? `\n${retLine}\n` : "\n";

  return (
    `import java.util.*;\n\n` +
    `${nodeHeader}` +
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
        image: "",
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
  {
    key: "tree-level-order",
    label: "Tree Level Order (TreeNode)",
    prompt: "Given the root of a binary tree, return the level order traversal of its nodes' values (from left to right, level by level).",
    marks: 15,
    payload: {
      title: "Binary Tree Level Order Traversal",
      topic: "Trees & BFS",
      difficulty: "Medium",
      description:
        "Given the `root` of a binary tree, return the level order traversal of its nodes' values (i.e., from left to right, level by level) as `List<List<Integer>>`.",
      hint: "Use a Queue<TreeNode> (ArrayDeque) and process all nodes queued for the current level before moving to the next level.",
      constraints: [
        "The number of nodes in the tree is in the range [0, 2000].",
        "-1000 <= Node.val <= 1000",
      ],
      example_testcases: [
        {
          input: "root = [3,9,20,null,null,15,7]",
          output: "[[3],[9,20],[15,7]]",
          explanation: "Root 3 is level 0; 9 and 20 form level 1; 15 and 7 form level 2.",
        },
        {
          input: "root = [1]",
          output: "[[1]]",
          explanation: "Single root node.",
        },
      ],
      method_definition: {
        className: "Solution",
        methodName: "levelOrder",
        returnType: "List<List<Integer>>",
        params: [{ name: "root", type: "TreeNode" }],
        comparison: "exact",
        starter_code:
          "import java.util.*;\n\n/*\n * Definition for a binary tree node:\n * public class TreeNode {\n *     public int val;\n *     public TreeNode left;\n *     public TreeNode right;\n * }\n */\nclass Solution {\n    public List<List<Integer>> levelOrder(TreeNode root) {\n        return new ArrayList<>();\n    }\n}\n",
      },
      solution:
        "import java.util.*;\n\nclass Solution {\n    public List<List<Integer>> levelOrder(TreeNode root) {\n        List<List<Integer>> res = new ArrayList<>();\n        if (root == null) return res;\n        Queue<TreeNode> q = new ArrayDeque<>();\n        q.offer(root);\n        while (!q.isEmpty()) {\n            int size = q.size();\n            List<Integer> level = new ArrayList<>();\n            for (int i = 0; i < size; i++) {\n                TreeNode cur = q.poll();\n                level.add(cur.val);\n                if (cur.left != null) q.offer(cur.left);\n                if (cur.right != null) q.offer(cur.right);\n            }\n            res.add(level);\n        }\n        return res;\n    }\n}\n",
      input_testcases: [
        { label: "Sample 1", input: { root: [3, 9, 20, null, null, 15, 7] }, expected: [[3], [9, 20], [15, 7]], is_sample: true },
        { label: "Sample 2", input: { root: [1] }, expected: [[1]], is_sample: true },
        { label: "Empty Tree", input: { root: [] }, expected: [], is_sample: false },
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
  const jt = String(javaType || "").trim();
  const trimmed = String(rawText ?? "").trim();
  if (jt === "void") return null;
  if (jt === "String") {
    if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return String(rawText ?? "");
      }
    }
    return String(rawText ?? "");
  }
  if (jt === "char" || jt === "Character") {
    if (!trimmed) return jt === "Character" ? null : "";
    if ((trimmed.startsWith("'") && trimmed.endsWith("'")) || (trimmed.startsWith('"') && trimmed.endsWith('"'))) {
      return trimmed.slice(1, -1).charAt(0) || "";
    }
    return trimmed.charAt(0);
  }
  if (jt === "boolean" || jt === "Boolean") {
    if (jt === "Boolean" && trimmed.toLowerCase() === "null") return null;
    return trimmed.toLowerCase() === "true";
  }
  if (["int", "long", "short", "byte", "Integer", "Long", "Short", "Byte"].includes(jt)) {
    if (["Integer", "Long", "Short", "Byte"].includes(jt) && trimmed.toLowerCase() === "null") return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (["double", "float", "Double", "Float"].includes(jt)) {
    if (["Double", "Float"].includes(jt) && trimmed.toLowerCase() === "null") return null;
    const parsed = Number.parseFloat(trimmed);
    return Number.isNaN(parsed) ? 0.0 : parsed;
  }
  if (/^(?:java\.util\.)?(?:Hash|LinkedHash|Tree)?Map</.test(jt)) {
    if (!trimmed) return {};
    if (trimmed.toLowerCase() === "null") return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {
      return {};
    }
    return {};
  }
  if (
    jt.endsWith("[]") ||
    /^(?:java\.util\.)?(?:Array|Linked)?List</.test(jt) ||
    /^(?:java\.util\.)?(?:Hash|LinkedHash|Tree)?Set</.test(jt) ||
    /^(?:java\.util\.)?(?:Queue|Deque|ArrayDeque|Stack|Collection|Iterable)</.test(jt) ||
    jt === "ListNode" ||
    jt === "TreeNode" ||
    jt === "Node"
  ) {
    if (!trimmed) return [];
    if (trimmed.toLowerCase() === "null") return null;
    try {
      const normalized = trimmed.startsWith("[") ? trimmed : `[${trimmed}]`;
      const parsed = JSON.parse(normalized);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
    return [];
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return rawText;
  }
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
        { input: "", output: "", explanation: "", image: "" },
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
        <div>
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
              className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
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

              {/* Optional Example Diagram / Image URL or File Upload */}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2">
                <input
                  type="text"
                  placeholder="Optional example image URL (https://...) or upload diagram image"
                  value={ex.image || ""}
                  onChange={(e) => {
                    const next = examples.map((item, i) => (i === idx ? { ...item, image: e.target.value } : item));
                    updatePayload({ example_testcases: next });
                  }}
                  className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-brand-600 focus:outline-none sm:w-auto sm:min-w-[200px]"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-50">
                  <ImagePlus className="h-3.5 w-3.5" />
                  Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      try {
                        const dataUrl = await readExampleImageFile(file);
                        const next = examples.map((item, i) => (i === idx ? { ...item, image: dataUrl } : item));
                        updatePayload({ example_testcases: next });
                        addToast("Example image attached.", "success");
                      } catch (err) {
                        addToast(err.message || "Could not load image.", "error");
                      }
                    }}
                  />
                </label>
                {ex.image && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = examples.map((item, i) => (i === idx ? { ...item, image: "" } : item));
                      updatePayload({ example_testcases: next });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <X className="h-3 w-3" />
                    Remove Image
                  </button>
                )}
              </div>

              {ex.image && (
                <div className="rounded-lg border border-sky-200 bg-white p-2">
                  <img
                    src={ex.image}
                    alt={`Example ${idx + 1} preview`}
                    className="max-h-36 max-w-full rounded object-contain"
                  />
                </div>
              )}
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
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Return Type (any Java type)
            </label>
            <input
              type="text"
              list="coding-java-return-types"
              value={methodDef.returnType || ""}
              onChange={(e) => updateMethodDef({ returnType: e.target.value })}
              placeholder="e.g. List<List<String>>, TreeNode, int[]"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-brand-600 focus:outline-none"
            />
            <datalist id="coding-java-return-types">
              {JAVA_RETURN_TYPES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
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
              <option value="unordered">Unordered Collection / Nested List</option>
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
          <datalist id="coding-java-param-types">
            {JAVA_PARAM_TYPES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {params.map((prm, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 sm:flex-nowrap">
                <input
                  type="text"
                  list="coding-java-param-types"
                  value={prm.type || ""}
                  placeholder="Type e.g. TreeNode, char[][]"
                  onChange={(e) => updateParam(idx, { type: e.target.value })}
                  className="min-w-0 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs focus:border-brand-600 focus:outline-none sm:w-40 sm:min-w-[120px]"
                />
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
                      placeholder={getPlaceholderForJavaType(prm.type)}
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
                          : getPlaceholderForJavaType(methodDef.returnType)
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
