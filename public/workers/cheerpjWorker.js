/* eslint-disable no-restricted-globals */
/**
 * Dedicated Web Worker hosting CheerpJ 5.0 (OpenJDK 17 WebAssembly runtime).
 *
 * Isolation & lifecycle:
 * - Runs completely client-side in the browser; never receives backend auth tokens.
 * - Initialized once via cheerpjInit({ version: 17 }) and reused across compilations/runs.
 * - Can be terminated instantly from the main thread via worker.terminate() on timeout/infinite loop.
 */

const CHEERPJ_LOADER_URL = "https://cjrtnc.leaningtech.com/5.0/loader.js";
const STDIN_PATH = "/str/__summa_stdin.txt";

const SUMMA_RUNNER_JAVA = `
import java.io.*;
import java.lang.reflect.*;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

public class __SummaRunner {
    private static final String EVT_PREFIX = "__SUMMA_EVT__:";

    private static void emit(PrintStream rawOut, String tag, byte[] bytes, int off, int len) {
        if (len <= 0) return;
        byte[] slice = new byte[len];
        System.arraycopy(bytes, off, slice, 0, len);
        String b64 = Base64.getEncoder().encodeToString(slice);
        synchronized (rawOut) {
            rawOut.print(EVT_PREFIX + tag + ":" + b64 + "\\n");
            rawOut.flush();
        }
    }

    private static void emitString(PrintStream rawOut, String tag, String text) {
        if (text == null) text = "";
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        String b64 = Base64.getEncoder().encodeToString(bytes);
        synchronized (rawOut) {
            rawOut.print(EVT_PREFIX + tag + ":" + b64 + "\\n");
            rawOut.flush();
        }
    }

    private static class TaggedOutputStream extends OutputStream {
        private final PrintStream rawOut;
        private final String tag;
        private final ByteArrayOutputStream buf = new ByteArrayOutputStream(512);

        TaggedOutputStream(PrintStream rawOut, String tag) {
            this.rawOut = rawOut;
            this.tag = tag;
        }

        @Override
        public synchronized void write(int b) {
            buf.write(b);
            if (b == '\\n' || buf.size() >= 512) {
                flushBuffer();
            }
        }

        @Override
        public synchronized void write(byte[] b, int off, int len) {
            if (b == null) throw new NullPointerException();
            if (off < 0 || len < 0 || off + len > b.length) throw new IndexOutOfBoundsException();
            buf.write(b, off, len);
            boolean hasNewline = false;
            for (int i = off; i < off + len; i++) {
                if (b[i] == '\\n') {
                    hasNewline = true;
                    break;
                }
            }
            if (hasNewline || buf.size() >= 512) {
                flushBuffer();
            }
        }

        @Override
        public synchronized void flush() {
            flushBuffer();
        }

        private void flushBuffer() {
            if (buf.size() > 0) {
                byte[] data = buf.toByteArray();
                buf.reset();
                emit(rawOut, tag, data, 0, data.length);
            }
        }
    }

    public static void main(String[] args) {
        PrintStream rawOut = System.out;
        PrintStream rawErr = System.err;
        InputStream rawIn = System.in;

        if (args.length < 3) {
            emitString(rawOut, "STATUS", "RUNNER_INVALID_ARGS");
            return;
        }

        String classesDir = args[0];
        String mainClassName = args[1];
        String stdinFile = args[2];

        TaggedOutputStream outCapture = new TaggedOutputStream(rawOut, "OUT");
        TaggedOutputStream errCapture = new TaggedOutputStream(rawOut, "ERR");
        PrintStream capturedOut = new PrintStream(outCapture, true, StandardCharsets.UTF_8);
        PrintStream capturedErr = new PrintStream(errCapture, true, StandardCharsets.UTF_8);

        FileInputStream fileIn = null;
        try {
            File fIn = new File(stdinFile);
            if (fIn.exists()) {
                fileIn = new FileInputStream(fIn);
                System.setIn(fileIn);
            } else {
                System.setIn(new ByteArrayInputStream(new byte[0]));
            }
            System.setOut(capturedOut);
            System.setErr(capturedErr);

            URL classUrl = new File(classesDir).toURI().toURL();
            try (URLClassLoader loader = new URLClassLoader(new URL[] { classUrl }, __SummaRunner.class.getClassLoader())) {
                Class<?> cls;
                try {
                    cls = Class.forName(mainClassName, true, loader);
                } catch (ClassNotFoundException e) {
                    emitString(rawOut, "STATUS", "MISSING_MAIN_CLASS");
                    emitString(rawOut, "EXCTYPE", "ClassNotFoundException: Class '" + mainClassName + "' was not found.");
                    emitString(rawOut, "EXC", "Expected public class " + mainClassName + " with public static void main(String[] args).");
                    return;
                }

                Method mainMethod;
                try {
                    mainMethod = cls.getMethod("main", String[].class);
                } catch (NoSuchMethodException e) {
                    emitString(rawOut, "STATUS", "MISSING_MAIN_METHOD");
                    emitString(rawOut, "EXCTYPE", "NoSuchMethodException: public static void main(String[] args) not found in " + mainClassName);
                    emitString(rawOut, "EXC", "Define public static void main(String[] args) inside class " + mainClassName + ".");
                    return;
                }

                if (!Modifier.isStatic(mainMethod.getModifiers())) {
                    emitString(rawOut, "STATUS", "MISSING_MAIN_METHOD");
                    emitString(rawOut, "EXCTYPE", "IllegalStateException: main(String[] args) must be static.");
                    emitString(rawOut, "EXC", "Declare main as: public static void main(String[] args)");
                    return;
                }

                mainMethod.setAccessible(true);
                try {
                    mainMethod.invoke(null, (Object) new String[0]);
                    capturedOut.flush();
                    capturedErr.flush();
                    emitString(rawOut, "STATUS", "OK");
                } catch (InvocationTargetException ite) {
                    capturedOut.flush();
                    capturedErr.flush();
                    Throwable cause = ite.getCause() != null ? ite.getCause() : ite;
                    StringWriter sw = new StringWriter();
                    cause.printStackTrace(new PrintWriter(sw));
                    emitString(rawOut, "STATUS", "RUNTIME_ERROR");
                    emitString(rawOut, "EXCTYPE", cause.getClass().getName() + (cause.getMessage() != null ? ": " + cause.getMessage() : ""));
                    emitString(rawOut, "EXC", sw.toString());
                }
            }
        } catch (Throwable t) {
            capturedOut.flush();
            capturedErr.flush();
            StringWriter sw = new StringWriter();
            t.printStackTrace(new PrintWriter(sw));
            emitString(rawOut, "STATUS", "RUNTIME_ERROR");
            emitString(rawOut, "EXCTYPE", t.getClass().getName() + (t.getMessage() != null ? ": " + t.getMessage() : ""));
            emitString(rawOut, "EXC", sw.toString());
        } finally {
            try { capturedOut.flush(); } catch (Throwable ignored) {}
            try { capturedErr.flush(); } catch (Throwable ignored) {}
            System.setOut(rawOut);
            System.setErr(rawErr);
            System.setIn(rawIn);
            if (fileIn != null) {
                try { fileIn.close(); } catch (Throwable ignored) {}
            }
        }
    }
}
`;

let initialized = false;
let initPromise = null;
let activeJob = null;
let writtenStrFiles = [];
let runnerDir = `/files/r_${Date.now()}`;
let currentClassesDir = `/files/b_${Date.now()}_0`;
let buildSeq = 0;

const nativeConsoleLog = console.log.bind(console);
const nativeConsoleError = console.error.bind(console);
const utf8Decoder = new TextDecoder("utf-8");

function decodeBase64Utf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return utf8Decoder.decode(bytes);
}

function handleConsoleLine(line, isErrorStream) {
  if (!activeJob) {
    return;
  }

  if (line.startsWith("__SUMMA_EVT__:")) {
    const firstColon = line.indexOf(":", 14);
    if (firstColon !== -1) {
      const tag = line.slice(14, firstColon);
      const b64 = line.slice(firstColon + 1).trim();
      let decoded = "";
      try {
        decoded = decodeBase64Utf8(b64);
      } catch (_err) {
        decoded = b64;
      }

      if (tag === "OUT") {
        activeJob.stdout += decoded;
        self.postMessage({
          type: "stream",
          jobId: activeJob.jobId,
          stream: "stdout",
          chunk: decoded,
        });
        return;
      }
      if (tag === "ERR") {
        activeJob.stderr += decoded;
        self.postMessage({
          type: "stream",
          jobId: activeJob.jobId,
          stream: "stderr",
          chunk: decoded,
        });
        return;
      }
      if (tag === "STATUS") {
        activeJob.runnerStatus = decoded.trim();
        return;
      }
      if (tag === "EXCTYPE") {
        activeJob.exceptionSummary = decoded.trim();
        return;
      }
      if (tag === "EXC") {
        activeJob.exceptionStack = decoded;
        return;
      }
    }
  }

  // Raw javac or CheerpJ JVM output
  if (isErrorStream) {
    activeJob.rawErrors.push(line);
  } else {
    activeJob.rawLogs.push(line);
  }
}

function appendConsoleChunk(text, isErrorStream) {
  if (!activeJob) return;
  const key = isErrorStream ? "errLineBuffer" : "logLineBuffer";
  activeJob[key] += text;
  let nlIdx = activeJob[key].indexOf("\n");
  while (nlIdx !== -1) {
    const line = activeJob[key].slice(0, nlIdx).replace(/\r$/, "");
    activeJob[key] = activeJob[key].slice(nlIdx + 1);
    handleConsoleLine(line, isErrorStream);
    nlIdx = activeJob[key].indexOf("\n");
  }
}

function flushConsoleBuffers() {
  if (!activeJob) return;
  if (activeJob.logLineBuffer.length > 0) {
    handleConsoleLine(activeJob.logLineBuffer.replace(/\r$/, ""), false);
    activeJob.logLineBuffer = "";
  }
  if (activeJob.errLineBuffer.length > 0) {
    handleConsoleLine(activeJob.errLineBuffer.replace(/\r$/, ""), true);
    activeJob.errLineBuffer = "";
  }
}

console.log = function (...args) {
  const text = args.map((a) => (typeof a === "string" ? a : String(a))).join(" ");
  if (activeJob) {
    appendConsoleChunk(text, false);
  }
  nativeConsoleLog(...args);
};

console.error = function (...args) {
  const text = args.map((a) => (typeof a === "string" ? a : String(a))).join(" ");
  if (activeJob) {
    appendConsoleChunk(text + "\n", true);
  }
  nativeConsoleError(...args);
};

function createDirAsync(path) {
  return new Promise((resolve) => {
    if (typeof self.cheerpOSCreateDir !== "function") {
      resolve(false);
      return;
    }
    try {
      const fileRef = {};
      self.cheerpOSCreateDir(path, fileRef, 0o777, () => {
        resolve(fileRef.exists === 5);
      });
    } catch (_err) {
      resolve(false);
    }
  });
}

function listFilesAsync(dirPath) {
  return new Promise((resolve) => {
    if (typeof self.cheerpOSListFiles !== "function") {
      resolve([]);
      return;
    }
    try {
      const files = [];
      self.cheerpOSListFiles(dirPath, files, () => {
        resolve(files);
      });
    } catch (_err) {
      resolve([]);
    }
  });
}

function beginJob(jobId) {
  activeJob = {
    jobId,
    stdout: "",
    stderr: "",
    runnerStatus: "",
    exceptionSummary: "",
    exceptionStack: "",
    rawLogs: [],
    rawErrors: [],
    logLineBuffer: "",
    errLineBuffer: "",
  };
}

function finishJob() {
  flushConsoleBuffers();
  const finished = activeJob;
  activeJob = null;
  return finished;
}

async function ensureInitialized() {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    self.postMessage({
      type: "init-progress",
      stage: "loading-loader",
      progress: 10,
      message: "Loading CheerpJ 5.0 runtime loader...",
    });

    try {
      importScripts(CHEERPJ_LOADER_URL);
    } catch (err) {
      throw new Error("importScripts(" + CHEERPJ_LOADER_URL + ") failed: " + (err?.message || err));
    }

    self.postMessage({
      type: "init-progress",
      stage: "initializing-jvm",
      progress: 30,
      message: "Initializing Java 17 OpenJDK WebAssembly runtime...",
    });

    await self.cheerpjInit({
      version: 17,
      status: "none",
      preloadProgress: (loaded, total) => {
        const pct = total > 0 ? Math.min(82, 30 + Math.round((loaded / total) * 52)) : 55;
        self.postMessage({
          type: "init-progress",
          stage: "downloading-jdk",
          progress: pct,
          loaded,
          total,
          message:
            total > 0
              ? `Loading OpenJDK 17 runtime (${Math.round((loaded / total) * 100)}%)...`
              : "Loading OpenJDK 17 modules...",
        });
      },
    });

    runnerDir = `/files/r_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    await createDirAsync(runnerDir);

    self.postMessage({
      type: "init-progress",
      stage: "warming-javac",
      progress: 88,
      message: "Preparing Java 17 compiler (javac) & execution harness...",
    });

    // Compile __SummaRunner.java once into a fresh directory so javac is warmed
    // and we never hit CheerpOS unlink cacheRefCount issues.
    self.cheerpOSAddStringFile("/str/__SummaRunner.java", SUMMA_RUNNER_JAVA);

    beginJob("__init_runner__");
    let compileExit = 1;
    try {
      compileExit = await self.cheerpjRunMain(
        "com.sun.tools.javac.Main",
        "",
        "-encoding",
        "UTF-8",
        "-d",
        runnerDir,
        "/str/__SummaRunner.java"
      );
    } finally {
      const job = finishJob();
      if (compileExit !== 0) {
        const diag = [...job.rawLogs, ...job.rawErrors].join("\n");
        throw new Error(`Failed to initialize Java 17 runner (${compileExit}): ${diag}`);
      }
    }

    initialized = true;
    self.postMessage({
      type: "init-progress",
      stage: "ready",
      progress: 100,
      message: "Java 17 OpenJDK runtime ready.",
    });
  })().catch((err) => {
    initPromise = null;
    initialized = false;
    throw err;
  });

  return initPromise;
}

async function handleCompile(msg) {
  const { jobId, files } = msg;
  await ensureInitialized();

  const startedAt = performance.now();
  currentClassesDir = `/files/b_${Date.now()}_${++buildSeq}`;
  await createDirAsync(currentClassesDir);

  // Remove previously written user source files from /str/
  for (const prevPath of writtenStrFiles) {
    if (typeof self.cheerpOSRemoveStringFile === "function") {
      self.cheerpOSRemoveStringFile(prevPath);
    }
  }
  writtenStrFiles = [];

  const sourcePaths = [];
  for (const file of files) {
    const cleanName = file.filename.replace(/^\/+/, "");
    const vfsPath = `/str/${cleanName}`;
    self.cheerpOSAddStringFile(vfsPath, file.content);
    writtenStrFiles.push(vfsPath);
    sourcePaths.push(vfsPath);
  }

  beginJob(jobId);
  let exitCode = 1;
  try {
    exitCode = await self.cheerpjRunMain(
      "com.sun.tools.javac.Main",
      "",
      "-Xlint:none",
      "-encoding",
      "UTF-8",
      "-d",
      currentClassesDir,
      ...sourcePaths
    );
  } catch (err) {
    const job = finishJob();
    const durationMs = Math.round(performance.now() - startedAt);
    self.postMessage({
      type: "compile-result",
      jobId,
      success: false,
      exitCode: -1,
      rawOutput: err?.message || String(err),
      rawLogs: job.rawLogs,
      rawErrors: job.rawErrors,
      durationMs,
    });
    return;
  }

  const job = finishJob();
  const durationMs = Math.round(performance.now() - startedAt);
  const rawOutput = [...job.rawLogs, ...job.rawErrors].filter(Boolean).join("\n");

  self.postMessage({
    type: "compile-result",
    jobId,
    success: exitCode === 0,
    exitCode,
    rawOutput,
    rawLogs: job.rawLogs,
    rawErrors: job.rawErrors,
    durationMs,
  });
}

async function handleExecute(msg) {
  const { jobId, mainClass = "Main", stdin = "" } = msg;
  await ensureInitialized();

  const startedAt = performance.now();
  self.cheerpOSAddStringFile(STDIN_PATH, stdin ?? "");

  beginJob(jobId);
  let jvmExitCode = 0;
  try {
    jvmExitCode = await self.cheerpjRunMain(
      "__SummaRunner",
      runnerDir,
      currentClassesDir,
      mainClass,
      STDIN_PATH
    );
  } catch (err) {
    const job = finishJob();
    const durationMs = Math.round(performance.now() - startedAt);
    self.postMessage({
      type: "execute-result",
      jobId,
      success: false,
      exitCode: -1,
      runnerStatus: "JVM_ERROR",
      stdout: job.stdout,
      stderr: job.stderr,
      exceptionSummary: err?.message || String(err),
      exceptionStack: err?.stack || "",
      rawConsole: [...job.rawLogs, ...job.rawErrors].join("\n"),
      durationMs,
    });
    return;
  }

  const job = finishJob();
  const durationMs = Math.round(performance.now() - startedAt);
  const runnerStatus = job.runnerStatus || (jvmExitCode === 0 ? "OK" : "RUNTIME_ERROR");
  const success = runnerStatus === "OK" && jvmExitCode === 0;

  self.postMessage({
    type: "execute-result",
    jobId,
    success,
    exitCode: jvmExitCode,
    runnerStatus,
    stdout: job.stdout,
    stderr: job.stderr,
    exceptionSummary: job.exceptionSummary,
    exceptionStack: job.exceptionStack,
    rawConsole: [...job.rawLogs, ...job.rawErrors].join("\n"),
    durationMs,
  });
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg || !msg.type) return;

  try {
    if (msg.type === "init") {
      await ensureInitialized();
      self.postMessage({ type: "init-success", jobId: msg.jobId });
    } else if (msg.type === "compile") {
      await handleCompile(msg);
    } else if (msg.type === "execute") {
      await handleExecute(msg);
    }
  } catch (err) {
    if (msg.type === "init") {
      self.postMessage({
        type: "init-error",
        jobId: msg.jobId,
        error: err?.message || String(err),
      });
    } else {
      self.postMessage({
        type: "worker-error",
        jobId: msg.jobId,
        error: err?.message || String(err),
      });
    }
  }
};
