import { cheerpjRuntime } from "./cheerpjRuntime";

/**
 * Parse raw javac output lines into structured diagnostics.
 * Example javac diagnostic:
 *   /str/Main.java:4: error: ';' expected
 */
function parseJavacDiagnostics(rawOutput) {
  if (!rawOutput) return [];
  const lines = rawOutput.split(/\r?\n/);
  const diagnostics = [];
  const pattern = /^(?:\/str\/)?([^:\s]+\.java):(\d+):\s*(error|warning|note):\s*(.+)$/;

  let current = null;
  for (const line of lines) {
    const match = line.match(pattern);
    if (match) {
      if (current) diagnostics.push(current);
      current = {
        file: match[1],
        line: Number(match[2]),
        severity: match[3],
        message: match[4].trim(),
        details: [],
      };
    } else if (current && line.trim().length > 0 && !/^\d+\s+errors?$/.test(line.trim())) {
      current.details.push(line);
    }
  }
  if (current) diagnostics.push(current);
  return diagnostics;
}

/**
 * Explicitly invoke Java 17 javac inside CheerpJ's virtual filesystem.
 *
 * @param {Array<{filename: string, content: string}>} files
 * @param {{ timeoutMs?: number }} [options]
 */
export async function compileJava(files, options = {}) {
  if (!cheerpjRuntime.isReady()) {
    throw new Error("Cannot compile: Java 17 runtime is still initializing.");
  }

  if (!Array.isArray(files) || files.length === 0) {
    throw new Error("No Java source files provided for compilation.");
  }

  const normalizedFiles = files.map((file) => ({
    filename: file.filename.replace(/^\/+/, ""),
    content: String(file.content ?? ""),
  }));

  const result = await cheerpjRuntime.runJob(
    {
      type: "compile",
      files: normalizedFiles,
    },
    {
      timeoutMs: options.timeoutMs ?? 30000,
    }
  );

  const rawOutput = (result.rawOutput || "").replace(/\/str\//g, "");
  const diagnostics = parseJavacDiagnostics(result.rawOutput || "");

  return {
    success: Boolean(result.success),
    timedOut: Boolean(result.timedOut),
    exitCode: result.exitCode ?? -1,
    diagnostics,
    rawOutput:
      rawOutput ||
      (result.success ? "" : "Compilation failed with unknown javac error."),
    compileTimeMs: result.durationMs ?? 0,
  };
}
