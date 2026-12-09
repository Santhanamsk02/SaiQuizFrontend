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

/**
 * Serialize a typed LeetCode test-case input object into deterministic stdin lines
 * consumed by the generated Java 17 harness.
 */
export function encodeHarnessInput(inputObj, params) {
  const lines = [];
  for (const param of params) {
    const val = inputObj?.[param.name];
    switch (param.type) {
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
        throw new Error(`Unsupported parameter type in Java test harness: ${param.type}`);
    }
  }
  return lines.join("\n") + "\n";
}

function getJavaReadStatements(param, idx) {
  const varName = `arg${idx}`;
  switch (param.type) {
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
    default:
      throw new Error(`Unsupported parameter type: ${param.type}`);
  }
}

function getJavaSerializeExpression(returnType, resultVar) {
  switch (returnType) {
    case "int":
    case "long":
    case "double":
    case "boolean":
      return `String.valueOf(${resultVar})`;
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
    default:
      return `String.valueOf(${resultVar})`;
  }
}

/**
 * Generate a problem-specific batch Java 17 Main.java harness wrapping the user's Solution class
 * so all testcases run inside a single JVM invocation (avoiding WebAssembly memory exhaustion).
 */
export function generateLeetCodeHarness(methodSignature) {
  const { className = "Solution", methodName, returnType, params = [] } = methodSignature;
  const readStmts = params.map((p, idx) => "            " + getJavaReadStatements(p, idx)).join("\n");
  const argList = params.map((_, idx) => `arg${idx}`).join(", ");
  const callStmt =
    returnType === "void"
      ? `sol.${methodName}(${argList});\n                String jsonResult = "null";`
      : `${returnType} res = sol.${methodName}(${argList});\n                String jsonResult = ${getJavaSerializeExpression(returnType, "res")};`;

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

export function compareOutputs(actual, expected, comparison = "exact") {
  if (comparison === "unordered_int_array") {
    if (!Array.isArray(actual) || !Array.isArray(expected)) return false;
    if (actual.length !== expected.length) return false;
    const a = [...actual].sort((x, y) => x - y);
    const b = [...expected].sort((x, y) => x - y);
    return a.every((v, i) => v === b[i]);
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

  const compileResult = await compileJava([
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
      compareOutputs(entry.parsed, tc.expected, methodSignature.comparison || "exact");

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
