/**
 * CheerpJ 5.0 singleton runtime manager.
 *
 * Manages a dedicated Web Worker hosting CheerpJ 5.0 (OpenJDK 17 Wasm runtime):
 * - Initializes the Java 17 runtime once per worker lifecycle.
 * - Reports loading progress and errors to React subscribers.
 * - Prevents execution before initialization completes.
 * - Prevents overlapping execution requests.
 * - Terminates runaway/infinite-loop executions via worker.terminate() and recovers cleanly.
 */

const WORKER_URL = "/workers/cheerpjWorker.js";

class CheerpJRuntimeManager {
  constructor() {
    this.worker = null;
    this.status = "idle"; // idle | loading | ready | error | terminated
    this.progress = 0;
    this.progressMessage = "Java 17 runtime not initialized.";
    this.errorMessage = null;
    this.initPromise = null;
    this.activeJob = null;
    this.jobCounter = 0;
    this.listeners = new Set();
  }

  getSnapshot() {
    return {
      status: this.status,
      progress: this.progress,
      progressMessage: this.progressMessage,
      errorMessage: this.errorMessage,
      isBusy: this.activeJob !== null,
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  isReady() {
    return this.status === "ready" && this.worker !== null;
  }

  isBusy() {
    return this.activeJob !== null;
  }

  _spawnWorker() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }

    const worker = new Worker(WORKER_URL);
    worker.onmessage = (event) => this._handleWorkerMessage(event.data);
    worker.onerror = (event) => {
      const message = event?.message || "Unexpected CheerpJ Web Worker error.";
      if (this.activeJob) {
        const job = this.activeJob;
        this.activeJob = null;
        clearTimeout(job.timer);
        job.reject(new Error(message));
      }
      this.status = "error";
      this.errorMessage = message;
      this.progressMessage = message;
      this._emit();
    };
    this.worker = worker;
    return worker;
  }

  _handleWorkerMessage(msg) {
    if (!msg || !msg.type) return;

    if (msg.type === "init-progress") {
      this.status = "loading";
      this.progress = typeof msg.progress === "number" ? msg.progress : this.progress;
      this.progressMessage = msg.message || "Loading Java 17 runtime...";
      this._emit();
      return;
    }

    if (msg.type === "init-success") {
      this.status = "ready";
      this.progress = 100;
      this.progressMessage = "Java 17 OpenJDK ready (Client-Side CheerpJ 5.0)";
      this.errorMessage = null;
      this._emit();
      if (this._resolveInit) {
        this._resolveInit();
        this._resolveInit = null;
        this._rejectInit = null;
      }
      return;
    }

    if (msg.type === "init-error") {
      this.status = "error";
      this.errorMessage = msg.error || "Failed to initialize CheerpJ 5.0 Java 17 runtime.";
      this.progressMessage = this.errorMessage;
      this._emit();
      if (this._rejectInit) {
        this._rejectInit(new Error(this.errorMessage));
        this._resolveInit = null;
        this._rejectInit = null;
      }
      return;
    }

    if (msg.type === "stream" && this.activeJob && msg.jobId === this.activeJob.jobId) {
      if (msg.stream === "stdout") {
        this.activeJob.streamedStdout += msg.chunk;
      } else if (msg.stream === "stderr") {
        this.activeJob.streamedStderr += msg.chunk;
      }
      if (typeof this.activeJob.onStream === "function") {
        this.activeJob.onStream(msg.stream, msg.chunk);
      }
      return;
    }

    if (
      (msg.type === "compile-result" || msg.type === "execute-result") &&
      this.activeJob &&
      msg.jobId === this.activeJob.jobId
    ) {
      const job = this.activeJob;
      this.activeJob = null;
      clearTimeout(job.timer);
      const errBlob = `${msg.exceptionSummary || ""} ${msg.stderr || ""} ${msg.rawOutput || ""}`.toLowerCase();
      if (
        errBlob.includes("could not allocate memory") ||
        errBlob.includes("webassembly.memory") ||
        errBlob.includes("outofmemoryerror")
      ) {
        this._terminateAndRecover("Recycled Java runtime after memory pressure.");
      } else {
        this._emit();
      }
      job.resolve(msg);
      return;
    }

    if (msg.type === "worker-error" && this.activeJob && msg.jobId === this.activeJob.jobId) {
      const job = this.activeJob;
      this.activeJob = null;
      clearTimeout(job.timer);
      const errText = String(msg.error || "").toLowerCase();
      if (errText.includes("memory") || errText.includes("webassembly")) {
        this._terminateAndRecover("Recycled Java runtime after WebAssembly memory error.");
      } else {
        this._emit();
      }
      job.reject(new Error(msg.error || "CheerpJ worker execution failed."));
    }
  }

  /**
   * Initialize CheerpJ 5.0 with Java 17 once. Safe to call repeatedly;
   * subsequent calls return the same promise or resolve immediately if ready.
   */
  async initRuntime() {
    if (this.isReady()) {
      return;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.status = "loading";
    this.progress = 5;
    this.progressMessage = "Starting CheerpJ 5.0 Java 17 worker...";
    this.errorMessage = null;
    this._emit();

    this.initPromise = new Promise((resolve, reject) => {
      this._resolveInit = resolve;
      this._rejectInit = reject;
      const worker = this._spawnWorker();
      const jobId = `init-${++this.jobCounter}`;
      worker.postMessage({ type: "init", jobId });
    }).finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  async retryInit() {
    if (this.activeJob) {
      this.terminateActiveJob("Runtime restarted by user.");
    }
    this.initPromise = null;
    this.status = "idle";
    this.errorMessage = null;
    return this.initRuntime();
  }

  /**
   * Run a compile or execute job in the initialized CheerpJ Web Worker.
   * Rejects if runtime is not ready or another job is already running.
   */
  runJob(payload, { timeoutMs = 10000, onStream = null } = {}) {
    if (!this.isReady()) {
      return Promise.reject(
        new Error("CheerpJ Java 17 runtime is not ready yet. Wait for initialization to complete.")
      );
    }
    if (this.activeJob) {
      return Promise.reject(
        new Error("Another Java compilation or execution task is already running.")
      );
    }

    const jobId = `job-${++this.jobCounter}`;
    const startedAt = performance.now();

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.activeJob || this.activeJob.jobId !== jobId) return;
        const partialStdout = this.activeJob.streamedStdout;
        const partialStderr = this.activeJob.streamedStderr;
        this.activeJob = null;
        this._terminateAndRecover(
          `Execution timed out after ${(timeoutMs / 1000).toFixed(1)}s (possible infinite loop).`
        );
        resolve({
          type: payload.type === "compile" ? "compile-result" : "execute-result",
          jobId,
          success: false,
          timedOut: true,
          aborted: false,
          exitCode: -1,
          runnerStatus: "TIME_LIMIT_EXCEEDED",
          stdout: partialStdout,
          stderr: partialStderr,
          exceptionSummary: `TimeLimitExceeded: Execution exceeded ${(timeoutMs / 1000).toFixed(1)}s limit and worker was terminated.`,
          exceptionStack: "",
          rawOutput: `Compilation/execution timed out after ${timeoutMs}ms.`,
          durationMs: Math.round(performance.now() - startedAt),
        });
      }, timeoutMs);

      this.activeJob = {
        jobId,
        resolve,
        reject,
        timer,
        onStream,
        streamedStdout: "",
        streamedStderr: "",
        startedAt,
      };
      this._emit();

      this.worker.postMessage({ ...payload, jobId });
    });
  }

  /**
   * Immediately terminate a running program (e.g., infinite loop) and re-init the worker.
   */
  terminateActiveJob(reason = "Execution stopped by user.") {
    if (!this.activeJob) {
      return false;
    }
    const job = this.activeJob;
    clearTimeout(job.timer);
    const partialStdout = job.streamedStdout;
    const partialStderr = job.streamedStderr;
    const durationMs = Math.round(performance.now() - job.startedAt);
    this.activeJob = null;

    this._terminateAndRecover(reason);

    job.resolve({
      type: "execute-result",
      jobId: job.jobId,
      success: false,
      timedOut: false,
      aborted: true,
      exitCode: -1,
      runnerStatus: "ABORTED",
      stdout: partialStdout,
      stderr: partialStderr,
      exceptionSummary: reason,
      exceptionStack: "",
      rawOutput: reason,
      durationMs,
    });
    return true;
  }

  _terminateAndRecover(reason) {
    this.activeJob = null;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.status = "terminated";
    this.progress = 0;
    this.progressMessage = `${reason} Restarting Java 17 worker...`;
    this.errorMessage = null;
    this._emit();

    // Immediately begin spinning up a clean CheerpJ 5.0 worker for subsequent runs.
    this.initRuntime().catch(() => {
      // Error state is already emitted by initRuntime
    });
  }
}

export const cheerpjRuntime =
  globalThis.__summaCheerpJRuntime ||
  (globalThis.__summaCheerpJRuntime = new CheerpJRuntimeManager());
