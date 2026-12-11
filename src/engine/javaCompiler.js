import { cheerpjRuntime } from "./cheerpjRuntime";

const COMPILE_BUNDLE_CACHE = new Map();
const MAX_BUNDLE_CACHE = 24;

/**
 * Deterministic fast hash for normalized Java source sets + classpath mode.
 */
export function computeFilesHash(files, useDsaHelpers = true) {
  const normalized = (files || [])
    .map((f) => `${f.filename.replace(/^\/+/, "")}:${String(f.content ?? "")}`)
    .sort()
    .join("\n---\n");
  let h = 2166136261;
  const payload = `${useDsaHelpers ? "1" : "0"}|${normalized}`;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${(h >>> 0).toString(36)}_${payload.length}`;
}

export function getCachedCompileBundle(buildHash) {
  if (!buildHash || !COMPILE_BUNDLE_CACHE.has(buildHash)) return null;
  const entry = COMPILE_BUNDLE_CACHE.get(buildHash);
  // Refresh LRU recency
  COMPILE_BUNDLE_CACHE.delete(buildHash);
  COMPILE_BUNDLE_CACHE.set(buildHash, entry);
  return entry;
}

export function setCachedCompileBundle(buildHash, entry) {
  if (!buildHash || !entry?.bundle) return;
  if (COMPILE_BUNDLE_CACHE.has(buildHash)) {
    COMPILE_BUNDLE_CACHE.delete(buildHash);
  }
  COMPILE_BUNDLE_CACHE.set(buildHash, entry);
  if (COMPILE_BUNDLE_CACHE.size > MAX_BUNDLE_CACHE) {
    const oldest = COMPILE_BUNDLE_CACHE.keys().next().value;
    COMPILE_BUNDLE_CACHE.delete(oldest);
  }
}

/**
 * Parse raw javac output lines into structured diagnostics.
 * Example javac diagnostic:
 *   /str/Main.java:4: error: ';' expected
 */
export function parseJavacDiagnostics(rawOutput) {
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
 * Compile Java 17 sources in-memory inside a CheerpJ Web Worker (with client LRU caching).
 *
 * @param {Array<{filename: string, content: string}>} files
 * @param {{ timeoutMs?: number, useDsaHelpers?: boolean }} [options]
 */
export async function compileJava(files, options = {}) {
  if (!cheerpjRuntime.isReady()) {
    throw new Error("Cannot compile: Java 17 runtime is still initializing.");
  }

  if (!Array.isArray(files) || files.length === 0) {
    throw new Error("No Java source files provided for compilation.");
  }

  const useDsaHelpers = options.useDsaHelpers !== false;
  const normalizedFiles = files.map((file) => ({
    filename: file.filename.replace(/^\/+/, ""),
    content: String(file.content ?? ""),
  }));
  const buildHash = computeFilesHash(normalizedFiles, useDsaHelpers);

  const cached = getCachedCompileBundle(buildHash);
  if (cached) {
    return {
      success: true,
      cached: true,
      timedOut: false,
      exitCode: 0,
      bundle: cached.bundle,
      useDsaHelpers: cached.useDsaHelpers,
      buildHash,
      diagnostics: [],
      rawOutput: "",
      compileTimeMs: 0,
    };
  }

  const result = await cheerpjRuntime.runJob(
    {
      type: "compile",
      files: normalizedFiles,
      buildHash,
      useDsaHelpers,
    },
    {
      timeoutMs: options.timeoutMs ?? 30000,
    }
  );

  const rawOutput = (result.rawOutput || "").replace(/\/str\//g, "");
  const diagnostics = parseJavacDiagnostics(result.rawOutput || "");

  if (result.success && result.bundle) {
    setCachedCompileBundle(buildHash, {
      bundle: result.bundle,
      useDsaHelpers,
    });
  }

  return {
    success: Boolean(result.success),
    cached: Boolean(result.cached),
    timedOut: Boolean(result.timedOut),
    exitCode: result.exitCode ?? -1,
    bundle: result.bundle || "",
    useDsaHelpers,
    buildHash,
    diagnostics,
    rawOutput:
      rawOutput ||
      (result.success ? "" : "Compilation failed with unknown javac error."),
    compileTimeMs: result.durationMs ?? 0,
  };
}
