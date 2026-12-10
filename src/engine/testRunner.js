import { compileJava } from "./javaCompiler";
import { executeJava } from "./javaExecutor";

const RESULT_MARKER = "__SUMMA_RESULT__:";
const BATCH_CASE_MARKER = "__SAI_CASE__:";

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(String(str ?? ""));
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64Utf8(b64) {
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return b64;
  }
}

const NODE_TYPE_SOURCES = {
  ListNode: `public class ListNode {
    public int val;
    public ListNode next;
    public ListNode() {}
    public ListNode(int val) { this.val = val; }
    public ListNode(int val, ListNode next) { this.val = val; this.next = next; }
}
`,
  TreeNode: `public class TreeNode {
    public int val;
    public TreeNode left;
    public TreeNode right;
    public TreeNode() {}
    public TreeNode(int val) { this.val = val; }
    public TreeNode(int val, TreeNode left, TreeNode right) {
        this.val = val;
        this.left = left;
        this.right = right;
    }
}
`,
  Node: `import java.util.*;

public class Node {
    public int val;
    public List<Node> neighbors;
    public Node() {
        val = 0;
        neighbors = new ArrayList<Node>();
    }
    public Node(int _val) {
        val = _val;
        neighbors = new ArrayList<Node>();
    }
    public Node(int _val, ArrayList<Node> _neighbors) {
        val = _val;
        neighbors = _neighbors;
    }
}
`,
};

function stripJavaComments(src) {
  return String(src || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/.*$/gm, " ");
}

function buildDsaHelperFiles(methodSignature, code) {
  const cleanCode = stripJavaComments(code);
  const sigText = [
    methodSignature?.returnType || "",
    ...(methodSignature?.params || []).map((p) => p?.type || ""),
    cleanCode,
  ].join(" ");

  const helperFiles = [];
  for (const typeName of ["ListNode", "TreeNode", "Node"]) {
    const typeRegex = new RegExp(`\\b${typeName}\\b`);
    const definedInCode = new RegExp(`\\bclass\\s+${typeName}\\b`);
    if (typeRegex.test(sigText) && !definedInCode.test(cleanCode)) {
      helperFiles.push({
        filename: `${typeName}.java`,
        content: NODE_TYPE_SOURCES[typeName],
      });
    }
  }
  return helperFiles;
}

const FAST_PRIMITIVE_OR_ARRAY_TYPES = new Set([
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
]);

function normalizeJavaType(rawType) {
  let text = String(rawType || "").replace(/\s+/g, " ").trim();
  text = text.replace(/\s*\[\s*\]/g, "[]");
  if (!text.includes("<")) return text;
  return text
    .replace(/\s*<\s*/g, "<")
    .replace(/\s*>\s*/g, ">")
    .replace(/\s*,\s*/g, ", ")
    .replace(/>\s+>/g, ">>");
}

function splitTopLevelGenericArgs(inner) {
  const args = [];
  let depth = 0;
  let buf = "";
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === "<") depth++;
    else if (ch === ">") depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) {
      if (buf.trim()) args.push(buf.trim());
      buf = "";
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) args.push(buf.trim());
  return args;
}

function stripGenericSuffix(base) {
  const idx = base.indexOf("<");
  return idx === -1 ? base : base.slice(0, idx).trim();
}

function parseJavaTypeAst(rawType) {
  const norm = normalizeJavaType(rawType);
  if (norm === "void") return { kind: "void", normType: "void" };
  if (norm === "?" || norm.startsWith("? super ")) {
    return { kind: "boxed", name: "Object", normType: "Object" };
  }
  if (norm.startsWith("? extends ")) {
    return parseJavaTypeAst(norm.slice("? extends ".length));
  }

  let dims = 0;
  let baseStr = norm;
  while (baseStr.endsWith("[]")) {
    dims++;
    baseStr = baseStr.slice(0, -2).trim();
  }
  if (dims > 0) {
    const element = parseJavaTypeAst(norm.slice(0, -2).trim());
    const rawBaseNoGeneric = stripGenericSuffix(baseStr).replace(/^java\.util\./, "");
    return {
      kind: "array",
      normType: norm,
      dims,
      rawCreationBase: rawBaseNoGeneric,
      element,
    };
  }

  const ltIdx = norm.indexOf("<");
  if (ltIdx !== -1 && norm.endsWith(">")) {
    const rawBase = norm.slice(0, ltIdx).trim().replace(/^java\.util\./, "");
    const args = splitTopLevelGenericArgs(norm.slice(ltIdx + 1, -1));
    const singleArgCollections = new Set([
      "List",
      "ArrayList",
      "LinkedList",
      "Set",
      "HashSet",
      "LinkedHashSet",
      "TreeSet",
      "Queue",
      "Deque",
      "ArrayDeque",
      "Stack",
      "Collection",
      "Iterable",
    ]);
    if (singleArgCollections.has(rawBase) && args.length === 1) {
      return {
        kind: "collection",
        iface: rawBase,
        normType: norm,
        element: parseJavaTypeAst(args[0]),
      };
    }
    const mapTypes = new Set(["Map", "HashMap", "LinkedHashMap", "TreeMap"]);
    if (mapTypes.has(rawBase) && args.length === 2) {
      return {
        kind: "map",
        iface: rawBase,
        normType: norm,
        key: parseJavaTypeAst(args[0]),
        value: parseJavaTypeAst(args[1]),
      };
    }
    return { kind: "custom", normType: norm, baseName: rawBase };
  }

  if (["int", "long", "double", "float", "short", "byte", "boolean", "char"].includes(norm)) {
    return { kind: "primitive", name: norm, normType: norm };
  }
  if (
    [
      "Integer",
      "Long",
      "Double",
      "Float",
      "Short",
      "Byte",
      "Boolean",
      "Character",
      "String",
      "Object",
    ].includes(norm)
  ) {
    return { kind: "boxed", name: norm, normType: norm };
  }
  if (norm === "ListNode" || norm === "TreeNode" || norm === "Node") {
    return { kind: "node", name: norm, normType: norm };
  }
  return { kind: "custom", normType: norm, baseName: norm };
}

/**
 * Serialize a typed LeetCode test-case input object into deterministic stdin lines
 * consumed by the generated Java 17 harness.
 */
export function encodeHarnessInput(inputObj, params) {
  const lines = [];
  for (const param of params) {
    const val = inputObj?.[param.name];
    const pType = normalizeJavaType(param.type);
    if (!FAST_PRIMITIVE_OR_ARRAY_TYPES.has(pType)) {
      lines.push(toBase64Utf8(JSON.stringify(val === undefined ? null : val)));
      continue;
    }
    switch (pType) {
      case "int":
      case "long":
      case "double":
      case "boolean":
        lines.push(String(val));
        break;
      case "String":
        lines.push(toBase64Utf8(val ?? ""));
        break;
      case "int[]":
      case "long[]":
      case "double[]": {
        const arr = Array.isArray(val) ? val : [];
        lines.push(String(arr.length));
        lines.push(arr.join(" "));
        break;
      }
      case "String[]": {
        const arr = Array.isArray(val) ? val : [];
        lines.push(String(arr.length));
        for (const item of arr) {
          lines.push(toBase64Utf8(item ?? ""));
        }
        break;
      }
      case "int[][]": {
        const matrix = Array.isArray(val) ? val : [];
        lines.push(String(matrix.length));
        for (const row of matrix) {
          const r = Array.isArray(row) ? row : [];
          lines.push(String(r.length));
          lines.push(r.join(" "));
        }
        break;
      }
      default:
        lines.push(toBase64Utf8(JSON.stringify(val === undefined ? null : val)));
        break;
    }
  }
  return lines.join("\n") + "\n";
}

function createConverterBuilder() {
  const methodByType = new Map();
  const methodBodies = [];

  function scalarExpr(ast, valExpr) {
    if (ast.kind === "primitive") {
      switch (ast.name) {
        case "int":
          return `__toInt(${valExpr})`;
        case "long":
          return `__toLong(${valExpr})`;
        case "double":
          return `__toDouble(${valExpr})`;
        case "float":
          return `__toFloat(${valExpr})`;
        case "short":
          return `__toShort(${valExpr})`;
        case "byte":
          return `__toByte(${valExpr})`;
        case "boolean":
          return `__toBool(${valExpr})`;
        case "char":
          return `__toChar(${valExpr})`;
      }
    }
    if (ast.kind === "boxed") {
      switch (ast.name) {
        case "Integer":
          return `(${valExpr} == null ? null : Integer.valueOf(__toInt(${valExpr})))`;
        case "Long":
          return `(${valExpr} == null ? null : Long.valueOf(__toLong(${valExpr})))`;
        case "Double":
          return `(${valExpr} == null ? null : Double.valueOf(__toDouble(${valExpr})))`;
        case "Float":
          return `(${valExpr} == null ? null : Float.valueOf(__toFloat(${valExpr})))`;
        case "Short":
          return `(${valExpr} == null ? null : Short.valueOf(__toShort(${valExpr})))`;
        case "Byte":
          return `(${valExpr} == null ? null : Byte.valueOf(__toByte(${valExpr})))`;
        case "Boolean":
          return `(${valExpr} == null ? null : Boolean.valueOf(__toBool(${valExpr})))`;
        case "Character":
          return `(${valExpr} == null ? null : Character.valueOf(__toChar(${valExpr})))`;
        case "String":
          return `(${valExpr} == null ? null : String.valueOf(${valExpr}))`;
        case "Object":
          return valExpr;
      }
    }
    if (ast.kind === "node") {
      if (ast.name === "ListNode") return `buildListNode(${valExpr})`;
      if (ast.name === "TreeNode") return `buildTreeNode(${valExpr})`;
      if (ast.name === "Node") return `buildGraphNode(${valExpr})`;
    }
    if (ast.kind === "custom") {
      return `(${ast.normType}) null`;
    }
    return `${ensureConverter(ast)}(${valExpr})`;
  }

  function mapKeyExpr(keyAst, strVar) {
    const kName = keyAst.name || keyAst.normType;
    switch (kName) {
      case "Integer":
      case "int":
        return `Integer.valueOf(Integer.parseInt(${strVar}))`;
      case "Long":
      case "long":
        return `Long.valueOf(Long.parseLong(${strVar}))`;
      case "Double":
      case "double":
        return `Double.valueOf(Double.parseDouble(${strVar}))`;
      case "Float":
      case "float":
        return `Float.valueOf(Float.parseFloat(${strVar}))`;
      case "Short":
      case "short":
        return `Short.valueOf(Short.parseShort(${strVar}))`;
      case "Byte":
      case "byte":
        return `Byte.valueOf(Byte.parseByte(${strVar}))`;
      case "Boolean":
      case "boolean":
        return `Boolean.valueOf(Boolean.parseBoolean(${strVar}))`;
      case "Character":
      case "char":
        return `Character.valueOf(${strVar}.isEmpty() ? '\\0' : ${strVar}.charAt(0))`;
      default:
        return strVar;
    }
  }

  function ensureConverter(ast) {
    if (methodByType.has(ast.normType)) {
      return methodByType.get(ast.normType);
    }
    const fnName = `__conv_${methodByType.size}`;
    methodByType.set(ast.normType, fnName);

    if (ast.kind === "array") {
      const elemExpr = scalarExpr(ast.element, "list.get(i)");
      const isGenericElem = ast.element.normType.includes("<");
      const trailingDims = "[]".repeat(Math.max(0, ast.dims - 1));
      const suppressWarn = isGenericElem ? '@SuppressWarnings("unchecked")\n    ' : "";
      const charStringFastPath =
        ast.normType === "char[]"
          ? "\n        if (val instanceof String) return ((String) val).toCharArray();"
          : "";
      const allocExpr = `new ${ast.rawCreationBase}[list.size()]${trailingDims}`;
      methodBodies.push(`    ${suppressWarn}private static ${ast.normType} ${fnName}(Object val) {
        if (val == null) return null;${charStringFastPath}
        if (!(val instanceof List)) return new ${ast.rawCreationBase}[0]${trailingDims};
        List<?> list = (List<?>) val;
        ${ast.normType} arr = ${allocExpr};
        for (int i = 0; i < list.size(); i++) {
            arr[i] = ${elemExpr};
        }
        return arr;
    }`);
      return fnName;
    }

    if (ast.kind === "collection") {
      const elemExpr = scalarExpr(ast.element, "item");
      let concreteInit = "new ArrayList<>()";
      if (ast.iface === "LinkedList" || ast.iface === "Queue" || ast.iface === "Deque") {
        concreteInit = "new LinkedList<>()";
      } else if (ast.iface === "ArrayDeque") {
        concreteInit = "new ArrayDeque<>()";
      } else if (ast.iface === "Stack") {
        concreteInit = "new Stack<>()";
      } else if (ast.iface === "TreeSet") {
        concreteInit = "new TreeSet<>()";
      } else if (ast.iface === "Set" || ast.iface === "HashSet" || ast.iface === "LinkedHashSet") {
        concreteInit = "new LinkedHashSet<>()";
      }
      methodBodies.push(`    private static ${ast.normType} ${fnName}(Object val) {
        if (val == null) return null;
        ${ast.normType} col = ${concreteInit};
        if (val instanceof List) {
            for (Object item : (List<?>) val) {
                col.add(${elemExpr});
            }
        }
        return col;
    }`);
      return fnName;
    }

    if (ast.kind === "map") {
      const keyExpr = mapKeyExpr(ast.key, "String.valueOf(e.getKey())");
      const valExpr = scalarExpr(ast.value, "e.getValue()");
      const concreteInit = ast.iface === "TreeMap" ? "new TreeMap<>()" : "new LinkedHashMap<>()";
      methodBodies.push(`    private static ${ast.normType} ${fnName}(Object val) {
        if (val == null) return null;
        ${ast.normType} map = ${concreteInit};
        if (val instanceof Map) {
            for (Map.Entry<?, ?> e : ((Map<?, ?>) val).entrySet()) {
                map.put(${keyExpr}, ${valExpr});
            }
        }
        return map;
    }`);
      return fnName;
    }

    methodBodies.push(`    private static ${ast.normType} ${fnName}(Object val) {
        return ${scalarExpr(ast, "val")};
    }`);
    return fnName;
  }

  function buildReadExpr(ast) {
    if (ast.kind === "primitive" || ast.kind === "boxed" || ast.kind === "node" || ast.kind === "custom") {
      return scalarExpr(ast, "readJsonValue(br)");
    }
    return `${ensureConverter(ast)}(readJsonValue(br))`;
  }

  return {
    buildReadExpr,
    getJavaMethodsText: () => (methodBodies.length > 0 ? "\n" + methodBodies.join("\n\n") + "\n" : ""),
  };
}

function getJavaReadStatements(param, idx, converterBuilder) {
  const varName = `arg${idx}`;
  const pType = normalizeJavaType(param.type);
  switch (pType) {
    case "int":
      return `int ${varName} = Integer.parseInt(readLineRequired(br));`;
    case "long":
      return `long ${varName} = Long.parseLong(readLineRequired(br));`;
    case "double":
      return `double ${varName} = Double.parseDouble(readLineRequired(br));`;
    case "boolean":
      return `boolean ${varName} = Boolean.parseBoolean(readLineRequired(br));`;
    case "String":
      return `String ${varName} = decodeB64(readLineRequired(br));`;
    case "int[]":
      return `int[] ${varName} = readIntArray(br);`;
    case "long[]":
      return `long[] ${varName} = readLongArray(br);`;
    case "double[]":
      return `double[] ${varName} = readDoubleArray(br);`;
    case "String[]":
      return `String[] ${varName} = readStringArray(br);`;
    case "int[][]":
      return `int[][] ${varName} = readIntMatrix(br);`;
    default: {
      const ast = parseJavaTypeAst(pType);
      return `${pType} ${varName} = ${converterBuilder.buildReadExpr(ast)};`;
    }
  }
}

function getJavaSerializeExpression(returnType, resultVar) {
  const rType = normalizeJavaType(returnType);
  switch (rType) {
    case "int":
    case "long":
    case "double":
    case "float":
    case "short":
    case "byte":
    case "boolean":
      return `String.valueOf(${resultVar})`;
    case "char":
      return `toJsonString(String.valueOf(${resultVar}))`;
    case "String":
      return `toJsonString(${resultVar})`;
    case "int[]":
      return `toJsonIntArray(${resultVar})`;
    case "long[]":
      return `toJsonLongArray(${resultVar})`;
    case "double[]":
      return `toJsonDoubleArray(${resultVar})`;
    case "String[]":
      return `toJsonStringArray(${resultVar})`;
    case "int[][]":
      return `toJsonIntMatrix(${resultVar})`;
    case "Set<Integer>":
      return `toJsonSortedIntSet(${resultVar})`;
    case "Set<String>":
      return `toJsonSortedStringSet(${resultVar})`;
    case "ListNode":
      return `toJsonListNode(${resultVar})`;
    case "TreeNode":
      return `toJsonTreeNode(${resultVar})`;
    case "Node":
      return `toJsonGraphNode(${resultVar})`;
    default:
      return `toJsonAny(${resultVar})`;
  }
}

/**
 * Generate a problem-specific batch Java 17 Main.java harness wrapping the user's Solution class
 * so all testcases run inside a single JVM invocation (avoiding WebAssembly memory exhaustion).
 */
export function generateLeetCodeHarness(methodSignature) {
  const { className = "Solution", methodName, params = [] } = methodSignature;
  const returnType = normalizeJavaType(methodSignature?.returnType || "int");
  const converterBuilder = createConverterBuilder();
  const readStmts = params
    .map((p, idx) => "            " + getJavaReadStatements(p, idx, converterBuilder))
    .join("\n");
  const argList = params.map((_, idx) => `arg${idx}`).join(", ");
  const sigText = [returnType, ...params.map((p) => normalizeJavaType(p?.type))].join(" ");
  const hasListNode = /\bListNode\b/.test(sigText);
  const hasTreeNode = /\bTreeNode\b/.test(sigText);
  const hasGraphNode = /\bNode\b/.test(sigText);
  const callStmt =
    returnType === "void"
      ? `sol.${methodName}(${argList});\n                String jsonResult = "null";`
      : `${returnType} res = sol.${methodName}(${argList});\n                String jsonResult = ${getJavaSerializeExpression(returnType, "res")};`;

  const listNodeMethods = hasListNode
    ? `
    private static ListNode buildListNode(Object val) {
        if (!(val instanceof List)) return null;
        List<?> arr = (List<?>) val;
        if (arr.isEmpty()) return null;
        ListNode dummy = new ListNode(0);
        ListNode cur = dummy;
        for (Object item : arr) {
            if (item instanceof Number) {
                cur.next = new ListNode(((Number) item).intValue());
                cur = cur.next;
            }
        }
        return dummy.next;
    }

    private static String toJsonListNode(ListNode head) {
        if (head == null) return "[]";
        StringBuilder sb = new StringBuilder("[");
        Set<ListNode> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        ListNode cur = head;
        boolean first = true;
        int limit = 100000;
        while (cur != null && limit-- > 0) {
            if (!seen.add(cur)) {
                throw new IllegalStateException("Cycle detected in returned ListNode.");
            }
            if (!first) sb.append(",");
            sb.append(cur.val);
            first = false;
            cur = cur.next;
        }
        return sb.append("]").toString();
    }
`
    : "";

  const treeNodeMethods = hasTreeNode
    ? `
    private static TreeNode buildTreeNode(Object val) {
        if (!(val instanceof List)) return null;
        List<?> arr = (List<?>) val;
        if (arr.isEmpty() || !(arr.get(0) instanceof Number)) return null;
        TreeNode root = new TreeNode(((Number) arr.get(0)).intValue());
        ArrayDeque<TreeNode> q = new ArrayDeque<>();
        q.offer(root);
        int i = 1;
        while (!q.isEmpty() && i < arr.size()) {
            TreeNode cur = q.poll();
            if (i < arr.size()) {
                Object leftObj = arr.get(i++);
                if (leftObj instanceof Number) {
                    cur.left = new TreeNode(((Number) leftObj).intValue());
                    q.offer(cur.left);
                }
            }
            if (i < arr.size()) {
                Object rightObj = arr.get(i++);
                if (rightObj instanceof Number) {
                    cur.right = new TreeNode(((Number) rightObj).intValue());
                    q.offer(cur.right);
                }
            }
        }
        return root;
    }

    private static String toJsonTreeNode(TreeNode root) {
        if (root == null) return "[]";
        List<String> out = new ArrayList<>();
        LinkedList<TreeNode> q = new LinkedList<>();
        Set<TreeNode> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        q.offer(root);
        seen.add(root);
        int limit = 100000;
        while (!q.isEmpty() && limit-- > 0) {
            TreeNode cur = q.poll();
            if (cur == null) {
                out.add("null");
            } else {
                out.add(String.valueOf(cur.val));
                if (cur.left != null && !seen.add(cur.left)) {
                    throw new IllegalStateException("Cycle detected in returned TreeNode.");
                }
                if (cur.right != null && !seen.add(cur.right)) {
                    throw new IllegalStateException("Cycle detected in returned TreeNode.");
                }
                q.offer(cur.left);
                q.offer(cur.right);
            }
        }
        int lastNonNull = out.size() - 1;
        while (lastNonNull >= 0 && "null".equals(out.get(lastNonNull))) {
            lastNonNull--;
        }
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i <= lastNonNull; i++) {
            if (i > 0) sb.append(",");
            sb.append(out.get(i));
        }
        return sb.append("]").toString();
    }
`
    : "";

  const graphNodeMethods = hasGraphNode
    ? `
    private static Node buildGraphNode(Object val) {
        if (!(val instanceof List)) return null;
        List<?> adj = (List<?>) val;
        if (adj.isEmpty()) return null;
        int n = adj.size();
        Node[] nodes = new Node[n + 1];
        for (int i = 1; i <= n; i++) nodes[i] = new Node(i);
        for (int i = 0; i < n; i++) {
            Object rawNbrs = adj.get(i);
            if (rawNbrs instanceof List) {
                for (Object nb : (List<?>) rawNbrs) {
                    if (nb instanceof Number) {
                        int nbIdx = ((Number) nb).intValue();
                        if (nbIdx >= 1 && nbIdx <= n) {
                            nodes[i + 1].neighbors.add(nodes[nbIdx]);
                        }
                    }
                }
            }
        }
        return nodes[1];
    }

    private static String toJsonGraphNode(Node node) {
        if (node == null) return "[]";
        Set<Node> visited = Collections.newSetFromMap(new IdentityHashMap<>());
        TreeMap<Integer, Node> ordered = new TreeMap<>();
        ArrayDeque<Node> q = new ArrayDeque<>();
        visited.add(node);
        q.offer(node);
        int limit = 100000;
        while (!q.isEmpty() && limit-- > 0) {
            Node cur = q.poll();
            ordered.put(cur.val, cur);
            if (cur.neighbors != null) {
                for (Node nb : cur.neighbors) {
                    if (nb != null && visited.add(nb)) {
                        q.offer(nb);
                    }
                }
            }
        }
        StringBuilder sb = new StringBuilder("[");
        boolean firstNode = true;
        for (Node cur : ordered.values()) {
            if (!firstNode) sb.append(",");
            firstNode = false;
            sb.append("[");
            if (cur.neighbors != null) {
                for (int i = 0; i < cur.neighbors.size(); i++) {
                    if (i > 0) sb.append(",");
                    Node nb = cur.neighbors.get(i);
                    sb.append(nb != null ? nb.val : "null");
                }
            }
            sb.append("]");
        }
        return sb.append("]").toString();
    }
`
    : "";

  return `import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public class Main {
    private static String readLineRequired(BufferedReader br) throws IOException {
        String line = br.readLine();
        return line == null ? "" : line.trim();
    }

    private static String decodeB64(String b64) {
        if (b64 == null || b64.isEmpty()) return "";
        return new String(Base64.getDecoder().decode(b64), StandardCharsets.UTF_8);
    }

    private static int[] readIntArray(BufferedReader br) throws IOException {
        int len = Integer.parseInt(readLineRequired(br));
        String line = br.readLine();
        if (len == 0) return new int[0];
        String[] parts = line == null ? new String[0] : line.trim().split("\\\\s+");
        int[] arr = new int[len];
        for (int i = 0; i < len && i < parts.length; i++) {
            if (!parts[i].isEmpty()) arr[i] = Integer.parseInt(parts[i]);
        }
        return arr;
    }

    private static long[] readLongArray(BufferedReader br) throws IOException {
        int len = Integer.parseInt(readLineRequired(br));
        String line = br.readLine();
        if (len == 0) return new long[0];
        String[] parts = line == null ? new String[0] : line.trim().split("\\\\s+");
        long[] arr = new long[len];
        for (int i = 0; i < len && i < parts.length; i++) {
            if (!parts[i].isEmpty()) arr[i] = Long.parseLong(parts[i]);
        }
        return arr;
    }

    private static double[] readDoubleArray(BufferedReader br) throws IOException {
        int len = Integer.parseInt(readLineRequired(br));
        String line = br.readLine();
        if (len == 0) return new double[0];
        String[] parts = line == null ? new String[0] : line.trim().split("\\\\s+");
        double[] arr = new double[len];
        for (int i = 0; i < len && i < parts.length; i++) {
            if (!parts[i].isEmpty()) arr[i] = Double.parseDouble(parts[i]);
        }
        return arr;
    }

    private static String[] readStringArray(BufferedReader br) throws IOException {
        int len = Integer.parseInt(readLineRequired(br));
        String[] arr = new String[len];
        for (int i = 0; i < len; i++) {
            arr[i] = decodeB64(readLineRequired(br));
        }
        return arr;
    }

    private static int[][] readIntMatrix(BufferedReader br) throws IOException {
        int rows = Integer.parseInt(readLineRequired(br));
        int[][] matrix = new int[rows][];
        for (int r = 0; r < rows; r++) {
            matrix[r] = readIntArray(br);
        }
        return matrix;
    }

    private static String toJsonString(String s) {
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder("\\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\\\': sb.append("\\\\\\\\"); break;
                case '"': sb.append("\\\\\\""); break;
                case '\\n': sb.append("\\\\n"); break;
                case '\\r': sb.append("\\\\r"); break;
                case '\\t': sb.append("\\\\t"); break;
                default: sb.append(c);
            }
        }
        sb.append('"');
        return sb.toString();
    }

    private static String toJsonIntArray(int[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i]);
        }
        return sb.append("]").toString();
    }

    private static String toJsonLongArray(long[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i]);
        }
        return sb.append("]").toString();
    }

    private static String toJsonDoubleArray(double[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i]);
        }
        return sb.append("]").toString();
    }

    private static String toJsonStringArray(String[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(toJsonString(arr[i]));
        }
        return sb.append("]").toString();
    }

    private static String toJsonIntMatrix(int[][] matrix) {
        if (matrix == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < matrix.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(toJsonIntArray(matrix[i]));
        }
        return sb.append("]").toString();
    }

    private static Object readJsonValue(BufferedReader br) throws IOException {
        String rawJson = decodeB64(readLineRequired(br));
        if (rawJson == null || rawJson.trim().isEmpty()) return null;
        return new MiniJsonParser(rawJson).parseValue();
    }

    private static int __toInt(Object val) {
        if (val == null) return 0;
        if (val instanceof Number) return ((Number) val).intValue();
        return Integer.parseInt(String.valueOf(val));
    }

    private static long __toLong(Object val) {
        if (val == null) return 0L;
        if (val instanceof Number) return ((Number) val).longValue();
        return Long.parseLong(String.valueOf(val));
    }

    private static double __toDouble(Object val) {
        if (val == null) return 0.0;
        if (val instanceof Number) return ((Number) val).doubleValue();
        return Double.parseDouble(String.valueOf(val));
    }

    private static float __toFloat(Object val) {
        if (val == null) return 0.0f;
        if (val instanceof Number) return ((Number) val).floatValue();
        return Float.parseFloat(String.valueOf(val));
    }

    private static short __toShort(Object val) {
        if (val == null) return (short) 0;
        if (val instanceof Number) return ((Number) val).shortValue();
        return Short.parseShort(String.valueOf(val));
    }

    private static byte __toByte(Object val) {
        if (val == null) return (byte) 0;
        if (val instanceof Number) return ((Number) val).byteValue();
        return Byte.parseByte(String.valueOf(val));
    }

    private static boolean __toBool(Object val) {
        if (val == null) return false;
        if (val instanceof Boolean) return (Boolean) val;
        return Boolean.parseBoolean(String.valueOf(val));
    }

    private static char __toChar(Object val) {
        if (val == null) return '\\0';
        if (val instanceof Character) return (Character) val;
        if (val instanceof Number) return (char) ((Number) val).intValue();
        String s = String.valueOf(val);
        return s.isEmpty() ? '\\0' : s.charAt(0);
    }

    private static String toJsonSortedIntSet(Set<Integer> set) {
        if (set == null) return "null";
        List<Integer> sorted = new ArrayList<>(set);
        sorted.sort(Comparator.nullsFirst(Integer::compareTo));
        return toJsonAny(sorted);
    }

    private static String toJsonSortedStringSet(Set<String> set) {
        if (set == null) return "null";
        List<String> sorted = new ArrayList<>(set);
        sorted.sort(Comparator.nullsFirst(String::compareTo));
        return toJsonAny(sorted);
    }

    private static String toJsonAny(Object obj) {
        if (obj == null) return "null";
        if (obj instanceof Boolean || obj instanceof Number) return String.valueOf(obj);
        if (obj instanceof Character) return toJsonString(String.valueOf(obj));
        if (obj instanceof String) return toJsonString((String) obj);
${hasListNode ? "        if (obj instanceof ListNode) return toJsonListNode((ListNode) obj);\n" : ""}${hasTreeNode ? "        if (obj instanceof TreeNode) return toJsonTreeNode((TreeNode) obj);\n" : ""}${hasGraphNode ? "        if (obj instanceof Node) return toJsonGraphNode((Node) obj);\n" : ""}        if (obj.getClass().isArray()) {
            int len = java.lang.reflect.Array.getLength(obj);
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < len; i++) {
                if (i > 0) sb.append(",");
                sb.append(toJsonAny(java.lang.reflect.Array.get(obj, i)));
            }
            return sb.append("]").toString();
        }
        if (obj instanceof Collection) {
            StringBuilder sb = new StringBuilder("[");
            boolean first = true;
            for (Object item : (Collection<?>) obj) {
                if (!first) sb.append(",");
                sb.append(toJsonAny(item));
                first = false;
            }
            return sb.append("]").toString();
        }
        if (obj instanceof Map) {
            Map<?, ?> rawMap = (Map<?, ?>) obj;
            List<Map.Entry<?, ?>> entries = new ArrayList<>(rawMap.entrySet());
            entries.sort((a, b) -> {
                Object ka = a.getKey();
                Object kb = b.getKey();
                if (ka instanceof Integer && kb instanceof Integer) {
                    return Integer.compare((Integer) ka, (Integer) kb);
                }
                return String.valueOf(ka).compareTo(String.valueOf(kb));
            });
            StringBuilder sb = new StringBuilder("{");
            boolean first = true;
            for (Map.Entry<?, ?> e : entries) {
                if (!first) sb.append(",");
                sb.append(toJsonString(String.valueOf(e.getKey()))).append(":").append(toJsonAny(e.getValue()));
                first = false;
            }
            return sb.append("}").toString();
        }
        return toJsonString(String.valueOf(obj));
    }

    private static final class MiniJsonParser {
        private final String s;
        private int pos = 0;

        MiniJsonParser(String s) {
            this.s = s;
        }

        private void skipWs() {
            while (pos < s.length() && Character.isWhitespace(s.charAt(pos))) pos++;
        }

        Object parseValue() {
            skipWs();
            if (pos >= s.length()) return null;
            char c = s.charAt(pos);
            if (c == '{') return parseObject();
            if (c == '[') return parseArray();
            if (c == '"') return parseString();
            if (c == 't' && s.startsWith("true", pos)) { pos += 4; return Boolean.TRUE; }
            if (c == 'f' && s.startsWith("false", pos)) { pos += 5; return Boolean.FALSE; }
            if (c == 'n' && s.startsWith("null", pos)) { pos += 4; return null; }
            return parseNumber();
        }

        private List<Object> parseArray() {
            List<Object> list = new ArrayList<>();
            pos++; // '['
            skipWs();
            if (pos < s.length() && s.charAt(pos) == ']') { pos++; return list; }
            while (pos < s.length()) {
                list.add(parseValue());
                skipWs();
                if (pos < s.length() && s.charAt(pos) == ',') { pos++; continue; }
                if (pos < s.length() && s.charAt(pos) == ']') { pos++; break; }
                break;
            }
            return list;
        }

        private Map<String, Object> parseObject() {
            Map<String, Object> map = new LinkedHashMap<>();
            pos++; // '{'
            skipWs();
            if (pos < s.length() && s.charAt(pos) == '}') { pos++; return map; }
            while (pos < s.length()) {
                skipWs();
                String key = parseString();
                skipWs();
                if (pos < s.length() && s.charAt(pos) == ':') pos++;
                Object val = parseValue();
                map.put(key, val);
                skipWs();
                if (pos < s.length() && s.charAt(pos) == ',') { pos++; continue; }
                if (pos < s.length() && s.charAt(pos) == '}') { pos++; break; }
                break;
            }
            return map;
        }

        private String parseString() {
            StringBuilder sb = new StringBuilder();
            if (pos < s.length() && s.charAt(pos) == '"') pos++;
            while (pos < s.length()) {
                char c = s.charAt(pos++);
                if (c == '"') break;
                if (c == '\\\\' && pos < s.length()) {
                    char esc = s.charAt(pos++);
                    switch (esc) {
                        case '"': sb.append('"'); break;
                        case '\\\\': sb.append('\\\\'); break;
                        case '/': sb.append('/'); break;
                        case 'b': sb.append('\\b'); break;
                        case 'f': sb.append('\\f'); break;
                        case 'n': sb.append('\\n'); break;
                        case 'r': sb.append('\\r'); break;
                        case 't': sb.append('\\t'); break;
                        case 'u':
                            if (pos + 4 <= s.length()) {
                                sb.append((char) Integer.parseInt(s.substring(pos, pos + 4), 16));
                                pos += 4;
                            }
                            break;
                        default: sb.append(esc);
                    }
                } else {
                    sb.append(c);
                }
            }
            return sb.toString();
        }

        private Number parseNumber() {
            int start = pos;
            if (pos < s.length() && s.charAt(pos) == '-') pos++;
            while (pos < s.length() && Character.isDigit(s.charAt(pos))) pos++;
            boolean isFloat = false;
            if (pos < s.length() && s.charAt(pos) == '.') {
                isFloat = true;
                pos++;
                while (pos < s.length() && Character.isDigit(s.charAt(pos))) pos++;
            }
            if (pos < s.length() && (s.charAt(pos) == 'e' || s.charAt(pos) == 'E')) {
                isFloat = true;
                pos++;
                if (pos < s.length() && (s.charAt(pos) == '+' || s.charAt(pos) == '-')) pos++;
                while (pos < s.length() && Character.isDigit(s.charAt(pos))) pos++;
            }
            String numStr = s.substring(start, pos);
            if (isFloat) return Double.parseDouble(numStr);
            return Long.parseLong(numStr);
        }
    }
${listNodeMethods}${treeNodeMethods}${graphNodeMethods}${converterBuilder.getJavaMethodsText()}

    public static void main(String[] args) throws Exception {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        String countLine = readLineRequired(br);
        int __caseCount = countLine.isEmpty() ? 0 : Integer.parseInt(countLine);
        for (int __tc = 0; __tc < __caseCount; __tc++) {
${readStmts}
            try {
                ${className} sol = new ${className}();
                ${callStmt}
                System.out.flush();
                System.out.println("\\n${BATCH_CASE_MARKER}" + __tc + ":OK:" + jsonResult);
                System.out.flush();
            } catch (Throwable __ex) {
                System.out.flush();
                String __errMsg = __ex.getClass().getSimpleName() + (__ex.getMessage() != null ? ": " + __ex.getMessage() : "");
                String __b64Err = Base64.getEncoder().encodeToString(__errMsg.getBytes(StandardCharsets.UTF_8));
                System.out.println("\\n${BATCH_CASE_MARKER}" + __tc + ":ERR:" + __b64Err);
                System.out.flush();
            }
        }
    }
}
`;
}

function encodeBatchHarnessInput(testCases, params = []) {
  const header = `${testCases.length}\n`;
  if (!params || params.length === 0) {
    return header;
  }
  return header + testCases.map((tc) => encodeHarnessInput(tc.input, params)).join("");
}

function extractBatchHarnessResults(stdout, totalCount) {
  const lines = String(stdout ?? "").split(/\r?\n/);
  const caseResults = new Array(totalCount).fill(null);
  let pendingStdout = [];

  for (const line of lines) {
    if (line.startsWith(BATCH_CASE_MARKER)) {
      const rest = line.slice(BATCH_CASE_MARKER.length);
      const firstColon = rest.indexOf(":");
      const secondColon = firstColon !== -1 ? rest.indexOf(":", firstColon + 1) : -1;
      if (firstColon !== -1 && secondColon !== -1) {
        const idx = Number.parseInt(rest.slice(0, firstColon), 10);
        const kind = rest.slice(firstColon + 1, secondColon);
        const payloadText = rest.slice(secondColon + 1);
        const cleanStdout = pendingStdout.join("\n").trim();
        pendingStdout = [];

        if (Number.isInteger(idx) && idx >= 0 && idx < totalCount) {
          if (kind === "OK") {
            let parsedVal;
            try {
              parsedVal = JSON.parse(payloadText);
            } catch {
              parsedVal = payloadText;
            }
            caseResults[idx] = {
              hasResult: true,
              runtimeError: null,
              parsed: parsedVal,
              cleanStdout,
            };
          } else {
            caseResults[idx] = {
              hasResult: false,
              runtimeError: fromBase64Utf8(payloadText),
              parsed: undefined,
              cleanStdout,
            };
          }
          continue;
        }
      }
    }
    pendingStdout.push(line);
  }

  return caseResults;
}

function canonicalizeUnordered(val) {
  if (val === null || typeof val !== "object") {
    return JSON.stringify(val);
  }
  if (Array.isArray(val)) {
    const items = val.map((item) => canonicalizeUnordered(item)).sort();
    return `[${items.join(",")}]`;
  }
  const keys = Object.keys(val).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalizeUnordered(val[k])}`).join(",")}}`;
}

function canonicalizeObjectKeysOnly(val) {
  if (val === null || typeof val !== "object") {
    return JSON.stringify(val);
  }
  if (Array.isArray(val)) {
    return `[${val.map((item) => canonicalizeObjectKeysOnly(item)).join(",")}]`;
  }
  const keys = Object.keys(val).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalizeObjectKeysOnly(val[k])}`).join(",")}}`;
}

export function compareOutputs(actual, expected, comparison = "exact", returnType = "") {
  const normReturn = normalizeJavaType(returnType);
  if (normReturn === "ListNode" || normReturn === "TreeNode" || normReturn === "Node") {
    const normActual = actual === null ? [] : actual;
    const normExpected = expected === null ? [] : expected;
    return JSON.stringify(normActual) === JSON.stringify(normExpected);
  }
  if (comparison === "unordered_int_array") {
    if (!Array.isArray(actual) || !Array.isArray(expected)) return false;
    if (actual.length !== expected.length) return false;
    const a = [...actual].sort((x, y) => x - y);
    const b = [...expected].sort((x, y) => x - y);
    return a.every((v, i) => v === b[i]);
  }
  if (comparison === "unordered" || /^(?:java\.util\.)?(?:Hash|LinkedHash|Tree)?Set</.test(normReturn)) {
    return canonicalizeUnordered(actual) === canonicalizeUnordered(expected);
  }
  if (/^(?:java\.util\.)?(?:Hash|LinkedHash|Tree)?Map</.test(normReturn)) {
    return canonicalizeObjectKeysOnly(actual) === canonicalizeObjectKeysOnly(expected);
  }
  return JSON.stringify(actual) === JSON.stringify(expected);
}

export function normalizeStdout(text) {
  return String(text ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();
}

export function formatValue(val) {
  if (val === undefined) return "—";
  if (typeof val === "string") return JSON.stringify(val);
  return JSON.stringify(val);
}

/**
 * Run Java 17 code in Standard Mode (Main class) with optional custom stdin or test cases.
 */
export async function runStandardJava({
  code,
  customStdin = "",
  testCases = [],
  useCustomStdinOnly = true,
  timeoutMs = 8000,
  onStream = null,
}) {
  const compileResult = await compileJava([{ filename: "Main.java", content: code }]);
  if (!compileResult.success) {
    return {
      overallStatus: "Compilation Error",
      mode: "main",
      compileResult,
      testResults: [],
      passedCount: 0,
      totalCount: testCases.length,
      stdout: "",
      stderr: "",
      errorMessage: compileResult.rawOutput,
      stackTrace: "",
      totalDurationMs: compileResult.compileTimeMs,
    };
  }

  if (useCustomStdinOnly || testCases.length === 0) {
    const exec = await executeJava({
      mainClass: "Main",
      stdin: customStdin,
      timeoutMs,
      onStream,
    });
    return {
      overallStatus: exec.success ? "Executed" : exec.status,
      mode: "main",
      compileResult,
      testResults: [],
      passedCount: exec.success ? 1 : 0,
      totalCount: 0,
      stdout: exec.stdout,
      stderr: exec.stderr,
      errorMessage: exec.errorMessage,
      stackTrace: exec.stackTrace,
      totalDurationMs: compileResult.compileTimeMs + exec.durationMs,
    };
  }

  const testResults = [];
  let passedCount = 0;
  let totalExecMs = 0;
  let combinedStdout = "";
  let combinedStderr = "";
  let firstError = "";
  let firstStack = "";
  let overallStatus = "Accepted (Local Practice)";

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    const exec = await executeJava({
      mainClass: "Main",
      stdin: tc.stdin ?? "",
      timeoutMs,
    });
    totalExecMs += exec.durationMs;

    if (i === 0) {
      combinedStdout = exec.stdout;
      combinedStderr = exec.stderr;
    }

    if (!exec.success) {
      if (!firstError) {
        firstError = exec.errorMessage;
        firstStack = exec.stackTrace;
      }
      if (exec.timedOut) overallStatus = "Time Limit Exceeded";
      else if (exec.aborted) overallStatus = "Stopped";
      else overallStatus = exec.status;

      testResults.push({
        index: i + 1,
        label: tc.label || `Test Case ${i + 1}`,
        passed: false,
        status: exec.status,
        inputDisplay: tc.stdin ?? "(empty)",
        expectedDisplay: tc.expectedStdout ?? "",
        actualDisplay: normalizeStdout(exec.stdout),
        stdout: exec.stdout,
        stderr: exec.stderr,
        errorMessage: exec.errorMessage,
        stackTrace: exec.stackTrace,
        durationMs: exec.durationMs,
      });

      if (exec.timedOut || exec.aborted) break;
      continue;
    }

    const actualNorm = normalizeStdout(exec.stdout);
    const expectedNorm = normalizeStdout(tc.expectedStdout ?? "");
    const passed = tc.expectedStdout === undefined ? true : actualNorm === expectedNorm;
    if (passed) {
      passedCount++;
    } else if (overallStatus === "Accepted (Local Practice)") {
      overallStatus = "Wrong Answer";
    }

    testResults.push({
      index: i + 1,
      label: tc.label || `Test Case ${i + 1}`,
      passed,
      status: passed ? "Passed" : "Wrong Answer",
      inputDisplay: tc.stdin ?? "(empty)",
      expectedDisplay: expectedNorm,
      actualDisplay: actualNorm,
      stdout: exec.stdout,
      stderr: exec.stderr,
      errorMessage: passed ? "" : `Expected "${expectedNorm}", got "${actualNorm}".`,
      stackTrace: "",
      durationMs: exec.durationMs,
    });
  }

  return {
    overallStatus,
    mode: "main",
    compileResult,
    testResults,
    passedCount,
    totalCount: testCases.length,
    stdout: combinedStdout,
    stderr: combinedStderr,
    errorMessage: firstError,
    stackTrace: firstStack,
    totalDurationMs: compileResult.compileTimeMs + totalExecMs,
  };
}

/**
 * Run LeetCode-style class Solution against structured test cases.
 */
export async function runLeetCodeSolution({
  code,
  methodSignature,
  testCases,
  timeoutMs = 8000,
  onProgress = null,
}) {
  if (/\bpublic\s+class\s+Main\b/.test(code)) {
    return {
      overallStatus: "Compilation Error",
      mode: "solution",
      compileResult: {
        success: false,
        diagnostics: [
          {
            file: "Solution.java",
            line: 1,
            severity: "error",
            message:
              "In LeetCode Solution mode, define 'class Solution' without 'public class Main' (or switch to Standard Main mode).",
            details: [],
          },
        ],
        rawOutput:
          "Solution.java:1: error: In LeetCode Solution mode, define 'class Solution' without 'public class Main' (or switch to Standard Java Main mode).",
        compileTimeMs: 0,
      },
      testResults: [],
      passedCount: 0,
      totalCount: testCases.length,
      stdout: "",
      stderr: "",
      errorMessage:
        "Define 'class Solution' in LeetCode mode, or switch to Standard Java (Main) mode.",
      stackTrace: "",
      totalDurationMs: 0,
    };
  }

  let harnessCode;
  try {
    harnessCode = generateLeetCodeHarness(methodSignature);
  } catch (err) {
    return {
      overallStatus: "Runtime Error",
      mode: "solution",
      compileResult: { success: true, diagnostics: [], rawOutput: "", compileTimeMs: 0 },
      testResults: [],
      passedCount: 0,
      totalCount: testCases.length,
      stdout: "",
      stderr: "",
      errorMessage: err.message,
      stackTrace: "",
      totalDurationMs: 0,
    };
  }

  onProgress?.({
    phase: "compiling",
    current: 0,
    total: testCases.length,
    passedCount: 0,
    message: "Compiling Java source...",
  });

  const helperFiles = buildDsaHelperFiles(methodSignature, code);
  const compileResult = await compileJava([
    ...helperFiles,
    { filename: "Solution.java", content: code },
    { filename: "Main.java", content: harnessCode },
  ]);

  if (!compileResult.success) {
    // Filter out internal Main.java lines if Solution.java failed, while keeping helpful messages
    return {
      overallStatus: "Compilation Error",
      mode: "solution",
      compileResult,
      testResults: [],
      passedCount: 0,
      totalCount: testCases.length,
      stdout: "",
      stderr: "",
      errorMessage: compileResult.rawOutput,
      stackTrace: "",
      totalDurationMs: compileResult.compileTimeMs,
    };
  }

  const testResults = [];
  let passedCount = 0;
  let overallStatus = "Accepted (Local Practice)";
  let firstError = "";
  let firstStack = "";
  let firstStdout = "";
  let firstStderr = "";

  onProgress?.({
    phase: "running",
    current: testCases.length > 0 ? 1 : 0,
    total: testCases.length,
    passedCount: 0,
    message: `Executing ${testCases.length} testcase(s) in single JVM batch...`,
  });

  let streamBuffer = "";
  let seenCases = 0;
  const batchStdin = encodeBatchHarnessInput(testCases, methodSignature.params || []);
  const batchTimeoutMs = Math.max(timeoutMs, 15000 + testCases.length * 400);

  const exec = await executeJava({
    mainClass: "Main",
    stdin: batchStdin,
    timeoutMs: batchTimeoutMs,
    onStream: (stream, chunk) => {
      if (stream !== "stdout" || !chunk) return;
      streamBuffer += chunk;
      const lines = streamBuffer.split(/\r?\n/);
      streamBuffer = lines.pop() || "";
      for (const line of lines) {
        if (line.startsWith(BATCH_CASE_MARKER)) {
          seenCases += 1;
          onProgress?.({
            phase: "running",
            current: Math.min(testCases.length, seenCases + 1),
            total: testCases.length,
            passedCount,
            message: `Executed ${seenCases} of ${testCases.length} testcase(s)...`,
          });
        }
      }
    },
  });

  const extractedBatch = extractBatchHarnessResults(exec.stdout, testCases.length);
  firstStderr = exec.stderr;
  if (!exec.success) {
    firstError = exec.errorMessage;
    firstStack = exec.stackTrace;
    if (exec.timedOut) overallStatus = "Time Limit Exceeded";
    else if (exec.aborted) overallStatus = "Stopped";
    else overallStatus = exec.status;
  }

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    const entry = extractedBatch[i];
    if (i === 0 && entry) {
      firstStdout = entry.cleanStdout;
    }

    if (!entry) {
      if (overallStatus === "Accepted (Local Practice)") {
        overallStatus = exec.status || "Runtime Error";
      }
      testResults.push({
        index: i + 1,
        label: tc.label || `Test Case ${i + 1}`,
        is_sample: tc.is_sample !== false,
        passed: false,
        status: exec.status || "Error",
        inputDisplay: JSON.stringify(tc.input),
        expectedDisplay: formatValue(tc.expected),
        actualDisplay: "—",
        actualValue: null,
        stdout: "",
        stderr: exec.stderr,
        errorMessage: exec.errorMessage || "Execution did not finish for this testcase.",
        stackTrace: exec.stackTrace,
        durationMs: Math.round((exec.durationMs || 0) / Math.max(1, testCases.length)),
      });
      continue;
    }

    if (entry.runtimeError) {
      if (!firstError) firstError = entry.runtimeError;
      if (overallStatus === "Accepted (Local Practice)") {
        overallStatus = "Runtime Error";
      }
      testResults.push({
        index: i + 1,
        label: tc.label || `Test Case ${i + 1}`,
        is_sample: tc.is_sample !== false,
        passed: false,
        status: "Runtime Error",
        inputDisplay: JSON.stringify(tc.input),
        expectedDisplay: formatValue(tc.expected),
        actualDisplay: "—",
        actualValue: null,
        stdout: entry.cleanStdout,
        stderr: exec.stderr,
        errorMessage: entry.runtimeError,
        stackTrace: "",
        durationMs: Math.round((exec.durationMs || 0) / Math.max(1, testCases.length)),
      });
      continue;
    }

    const passed =
      entry.hasResult &&
      compareOutputs(
        entry.parsed,
        tc.expected,
        methodSignature.comparison || "exact",
        methodSignature.returnType || ""
      );

    if (passed) {
      passedCount++;
    } else if (overallStatus === "Accepted (Local Practice)") {
      overallStatus = "Wrong Answer";
    }

    testResults.push({
      index: i + 1,
      label: tc.label || `Test Case ${i + 1}`,
      is_sample: tc.is_sample !== false,
      passed,
      status: passed ? "Passed" : "Failed",
      inputDisplay: JSON.stringify(tc.input),
      expectedDisplay: formatValue(tc.expected),
      actualDisplay: entry.hasResult ? formatValue(entry.parsed) : "(no return value)",
      actualValue: entry.hasResult ? entry.parsed : null,
      stdout: entry.cleanStdout,
      stderr: exec.stderr,
      errorMessage: passed
        ? ""
        : `Expected ${formatValue(tc.expected)}, got ${entry.hasResult ? formatValue(entry.parsed) : "nothing"}.`,
      stackTrace: "",
      durationMs: Math.round((exec.durationMs || 0) / Math.max(1, testCases.length)),
    });
  }

  return {
    overallStatus,
    mode: "solution",
    compileResult,
    testResults,
    passedCount,
    totalCount: testCases.length,
    stdout: firstStdout,
    stderr: firstStderr,
    errorMessage: firstError,
    stackTrace: firstStack,
    totalDurationMs: compileResult.compileTimeMs + (exec.durationMs || 0),
  };
}

/**
 * Resolve any testcases missing an expected output (e.g. hidden testcases or custom inputs)
 * using the reference Java solution on the client, then execute and grade the student's code.
 */
export async function runLeetCodeAgainstReference({
  code,
  referenceSolution,
  methodSignature,
  testCases = [],
  timeoutMs = 12000,
  onProgress = null,
}) {
  const returnType = methodSignature?.returnType || "int";
  const needsRefIndices = [];
  const needsRefCases = [];

  if (returnType !== "void") {
    testCases.forEach((tc, idx) => {
      if (tc.expected === null || tc.expected === undefined || tc.expected === "") {
        needsRefIndices.push(idx);
        needsRefCases.push(tc);
      }
    });
  }

  let resolvedCases = testCases.map((tc) => ({ ...tc }));
  if (needsRefCases.length > 0 && referenceSolution && referenceSolution.trim()) {
    onProgress?.({
      phase: "preparing",
      current: 0,
      total: testCases.length,
      passedCount: 0,
      message: `Preparing ${needsRefCases.length} testcase output(s)...`,
    });
    const refResult = await runLeetCodeSolution({
      code: referenceSolution,
      methodSignature,
      testCases: needsRefCases,
      timeoutMs,
      onProgress: (prog) => {
        onProgress?.({
          phase: "preparing",
          current: prog.current,
          total: needsRefCases.length,
          passedCount: 0,
          message:
            prog.phase === "compiling"
              ? "Preparing testcase evaluator..."
              : `Evaluating expected output ${prog.current}/${needsRefCases.length}...`,
        });
      },
    });
    if (refResult.compileResult && !refResult.compileResult.success) {
      return {
        overallStatus: "Reference Error",
        mode: "solution",
        compileResult: {
          success: false,
          diagnostics: [],
          rawOutput: "Reference solution failed to compile for dynamic testcase evaluation.",
          compileTimeMs: 0,
        },
        testResults: [],
        passedCount: 0,
        totalCount: testCases.length,
        stdout: "",
        stderr: "",
        errorMessage: "Reference solution failed to compile on custom/hidden inputs.",
        stackTrace: "",
        totalDurationMs: refResult.totalDurationMs || 0,
      };
    }

    (refResult.testResults || []).forEach((refItem, rIdx) => {
      const origIdx = needsRefIndices[rIdx];
      if (refItem.actualValue !== null && refItem.actualValue !== undefined) {
        resolvedCases[origIdx] = {
          ...resolvedCases[origIdx],
          expected: refItem.actualValue,
        };
      }
    });
  }

  return runLeetCodeSolution({
    code,
    methodSignature,
    testCases: resolvedCases,
    timeoutMs,
    onProgress,
  });
}
