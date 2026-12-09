import { cheerpjRuntime } from "./cheerpjRuntime";

/**
 * Execute a compiled Java 17 class inside CheerpJ 5.0 via __SummaRunner.
 *
 * Captures stdout, stderr, runtime exceptions, missing Main class/method,
 * standard input feeding, and timeout termination.
 */
export async function executeJava({
  mainClass = "Main",
  stdin = "",
  timeoutMs = 15000,
  onStream = null,
} = {}) {
  if (!cheerpjRuntime.isReady()) {
    throw new Error("Cannot execute: Java 17 runtime is still initializing.");
  }

  const result = await cheerpjRuntime.runJob(
    {
      type: "execute",
      mainClass,
      stdin,
    },
    {
      timeoutMs,
      onStream,
    }
  );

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
