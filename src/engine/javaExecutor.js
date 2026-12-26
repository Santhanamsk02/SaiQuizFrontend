import { cheerpjRuntime } from "./cheerpjRuntime";
import {
  computeFilesHash,
  getCachedCompileBundle,
  parseJavacDiagnostics,
  setCachedCompileBundle,
} from "./javaCompiler";

function normalizeExecutionResult(result) {
  const runnerStatus = result.runnerStatus || (result.success ? "OK" : "RUNTIME_ERROR");

  let statusLabel = "Success";
  if (result.timedOut || runnerStatus === "TIME_LIMIT_EXCEEDED") {
    statusLabel = "Time Limit Exceeded";
  } else if (result.aborted || runnerStatus === "ABORTED") {
    statusLabel = "Stopped";
  } else if (runnerStatus === "MISSING_MAIN_CLASS" || runnerStatus === "MISSING_MAIN_METHOD") {
    statusLabel = "Missing Main Entry Point";
  } else if (!result.success || runnerStatus !== "OK") {
    statusLabel = "Runtime Error";
  }

  const errorMessage =
    result.exceptionSummary ||
    (statusLabel === "Success" ? "" : result.stderr || result.rawConsole || "Execution failed.");

  return {
    success: Boolean(result.success) && runnerStatus === "OK",
    status: statusLabel,
    runnerStatus,
    timedOut: Boolean(result.timedOut),
    aborted: Boolean(result.aborted),
    exitCode: result.exitCode ?? -1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    errorMessage,
    stackTrace: result.exceptionStack ?? "",
    durationMs: result.durationMs ?? 0,
  };
}

/**
 * Build a worker payload for either cached bundle execution or single-turn compile-and-execute.
 */
export function buildCompileOrBundlePayload({
  files,
  useDsaHelpers = true,
  mainClass = "Main",
  stdin = "",
}) {
  const normalizedFiles = (files || []).map((file) => ({
    filename: file.filename.replace(/^\/+/, ""),
    content: String(file.content ?? ""),
  }));
  const buildHash = computeFilesHash(normalizedFiles, useDsaHelpers);
  const cached = getCachedCompileBundle(buildHash);

  if (cached?.bundle) {
    return {
      isCached: true,
      buildHash,
      useDsaHelpers: cached.useDsaHelpers,
      bundle: cached.bundle,
      payload: {
        type: "execute-bundle",
        bundle: cached.bundle,
        useDsaHelpers: cached.useDsaHelpers,
        buildHash,
        mainClass,
        stdin,
      },
    };
  }

  return {
    isCached: false,
    buildHash,
    useDsaHelpers,
    bundle: "",
    payload: {
      type: "compile-and-execute",
      files: normalizedFiles,
      buildHash,
      useDsaHelpers,
      mainClass,
      stdin,
    },
  };
}

/**
 * Interpret either a `compile-execute-result` or `execute-result` worker message cleanly.
 */
export function parseWorkerRunMessage(msg, buildHash, useDsaHelpers) {
  if (!msg) {
    return {
      compileResult: { success: false, diagnostics: [], rawOutput: "No response from Java worker.", compileTimeMs: 0 },
      execResult: normalizeExecutionResult({ success: false, runnerStatus: "JVM_ERROR", exceptionSummary: "No worker response." }),
    };
  }

  if (msg.type === "compile-execute-result") {
    if (!msg.compileSuccess) {
      const rawOutput = (msg.rawOutput || "").replace(/\/str\//g, "");
      const diagnostics = parseJavacDiagnostics(msg.rawOutput || "");
      return {
        compileResult: {
          success: false,
          cached: false,
          timedOut: Boolean(msg.timedOut),
          exitCode: msg.exitCode ?? 1,
          diagnostics,
          rawOutput: rawOutput || "Compilation failed with unknown javac error.",
          compileTimeMs: msg.compileTimeMs ?? msg.durationMs ?? 0,
        },
        execResult: null,
      };
    }

    if (msg.bundle && buildHash) {
      setCachedCompileBundle(buildHash, { bundle: msg.bundle, useDsaHelpers });
    }

    return {
      compileResult: {
        success: true,
        cached: Boolean(msg.cachedCompile),
        timedOut: false,
        exitCode: 0,
        bundle: msg.bundle || "",
        buildHash,
        diagnostics: [],
        rawOutput: "",
        compileTimeMs: msg.compileTimeMs ?? 0,
      },
      execResult: normalizeExecutionResult(msg),
    };
  }

  // Cached bundle execute-result
  return {
    compileResult: {
      success: true,
      cached: true,
      timedOut: false,
      exitCode: 0,
      diagnostics: [],
      rawOutput: "",
      compileTimeMs: 0,
    },
    execResult: normalizeExecutionResult(msg),
  };
}

/**
 * Execute a compiled Java 17 class (or bundle) inside CheerpJ 5.0 via __SummaRunner.
 */
export async function executeJava({
  mainClass = "Main",
  stdin = "",
  bundle = "",
  useDsaHelpers = true,
  timeoutMs = 15000,
  onStream = null,
} = {}) {
  if (!cheerpjRuntime.isReady()) {
    throw new Error("Cannot execute: Java 17 runtime is still initializing.");
  }

  const result = await cheerpjRuntime.runJob(
    bundle
      ? {
          type: "execute-bundle",
          bundle,
          useDsaHelpers,
          mainClass,
          stdin,
        }
      : {
          type: "execute",
          mainClass,
          useDsaHelpers,
          stdin,
        },
    {
      timeoutMs,
      onStream,
    }
  );

  return normalizeExecutionResult(result);
}

/**
 * Compile (if not in LRU cache) and execute in ONE worker round-trip.
 */
export async function compileAndExecuteJava({
  files,
  useDsaHelpers = true,
  mainClass = "Main",
  stdin = "",
  timeoutMs = 30000,
  onStream = null,
} = {}) {
  if (!cheerpjRuntime.isReady()) {
    throw new Error("Cannot execute: Java 17 runtime is still initializing.");
  }
  const built = buildCompileOrBundlePayload({ files, useDsaHelpers, mainClass, stdin });
  const msg = await cheerpjRuntime.runJob(built.payload, { timeoutMs, onStream });
  return parseWorkerRunMessage(msg, built.buildHash, built.useDsaHelpers);
}

/**
 * Run an already-compiled bytecode bundle in parallel across multiple test stdin shards.
 */
export async function executeParallelBundleShards({
  bundle,
  buildHash = "",
  useDsaHelpers = true,
  mainClass = "Main",
  stdinList = [],
  timeoutMs = 15000,
  onShardStream = null,
} = {}) {
  const specs = stdinList.map((stdin, shardIdx) => ({
    payload: {
      type: "execute-bundle",
      bundle,
      buildHash,
      useDsaHelpers,
      mainClass,
      stdin,
    },
    timeoutMs,
    onStream: onShardStream
      ? (stream, chunk) => onShardStream(shardIdx, stream, chunk)
      : null,
  }));
  const rawResults = await cheerpjRuntime.runParallelJobs(specs, { timeoutMs });
  return rawResults.map((res) => normalizeExecutionResult(res));
}
