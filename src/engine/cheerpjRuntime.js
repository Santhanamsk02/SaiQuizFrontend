/**
 * CheerpJ 5.0 Parallel Worker Pool Runtime Manager.
 *
 * Manages a pool of isolated Web Workers hosting CheerpJ 5.0 (OpenJDK 17 Wasm):
 * - Worker 0 initializes immediately so coding workspaces unlock right away.
 * - Worker 1 (and Worker 2 on >=8-core/8GB systems) warm in the background using browser cache.
 * - Executes Student + Reference code OR sharded test-case batches concurrently across CPU cores.
 * - Prefers workers with matching in-memory compiled bytecode hashes for 0ms re-compiles.
 * - Safely terminates/recycles individual runaway or OOM workers without affecting healthy siblings.
 */

const WORKER_URL = "/workers/cheerpjWorker.js";

function computeDesiredPoolSize() {
  if (typeof navigator === "undefined") return 1;
  const cores = navigator.hardwareConcurrency || 2;
  const memGb = navigator.deviceMemory || 4;
  // Boot Worker 0 alone first, then lazily warm 1 spare worker only on capable machines
  // so large test suites shard across real CPU cores without startup thrashing.
  if (cores >= 4 && memGb >= 4) return 2;
  return 1;
}

class CheerpJRuntimeManager {
  constructor() {
    this.poolSize = computeDesiredPoolSize();
    this.slots = []; // Array of slot objects
    this.status = "idle"; // idle | loading | ready | error | terminated
    this.progress = 0;
    this.progressMessage = "Java 17 runtime not initialized.";
    this.errorMessage = null;
    this.initPromise = null;
    this.jobCounter = 0;
    this.listeners = new Set();
    this._warmingSpares = false;
    this._waitQueue = [];
    this._acquireLock = Promise.resolve();
    this._attachVisibilityRecovery();
  }

  _attachVisibilityRecovery() {
    if (typeof document === "undefined" || this._visListenerAttached) return;
    this._visListenerAttached = true;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return;
      // When the student returns to the tab, gently finish any deferred compiler warmup
      // or spare worker boot without ever restarting an already-healthy JVM.
      const slot0 = this.slots[0];
      if (slot0 && slot0.status === "ready" && slot0.worker && !slot0.activeJob && !slot0._compilerWarmed) {
        slot0._compilerWarmed = true;
        this._dispatchOnSlot(
          slot0,
          { type: "warm-compiler" },
          { timeoutMs: 90000, background: true }
        ).catch(() => {});
      }
      if (this.isReady()) {
        this._warmSpareWorkersSequentially();
      }
    });
  }

  /**
   * Low-priority idle prewarm used on student portal landing pages so Java 17
   * is already loaded by the time a student opens a coding challenge.
   */
  prewarmWhenIdle(delayMs = 1200) {
    if (this.isReady() || this.initPromise || this._prewarmScheduled) return;
    this._prewarmScheduled = true;
    const kick = () => {
      this._prewarmScheduled = false;
      if (!this.isReady() && !this.initPromise) {
        this.initRuntime().catch(() => {});
      }
    };
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(kick, { timeout: delayMs });
    } else if (typeof window !== "undefined") {
      window.setTimeout(kick, delayMs);
    }
  }

  _ensureSlot(index) {
    if (!this.slots[index]) {
      this.slots[index] = {
        index,
        worker: null,
        status: "idle", // idle | loading | ready | error
        initPromise: null,
        activeJob: null,
        knownHashes: new Set(),
      };
    }
    return this.slots[index];
  }

  getReadyWorkerCount() {
    return this.slots.filter((s) => s && s.status === "ready" && s.worker).length;
  }

  getIdleReadySlots({ preferSpare = false } = {}) {
    const readyIdle = this.slots.filter(
      (s) => s && s.status === "ready" && s.worker && !s.activeJob && !s._reserved
    );
    if (preferSpare) {
      return [...readyIdle].sort((a, b) => b.index - a.index);
    }
    return [...readyIdle].sort((a, b) => a.index - b.index);
  }

  getSnapshot() {
    const foregroundBusy = this.slots.some(
      (s) => s && s.activeJob && !s.activeJob.background
    );
    return {
      status: this.status,
      progress: this.progress,
      progressMessage: this.progressMessage,
      errorMessage: this.errorMessage,
      isBusy: foregroundBusy,
      readyWorkers: this.getReadyWorkerCount(),
      poolSize: this.poolSize,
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
    return this.getReadyWorkerCount() > 0;
  }

  isBusy() {
    return this.slots.some((s) => s && s.activeJob && !s.activeJob.background);
  }

  _spawnSlotWorker(slot) {
    if (slot.worker) {
      slot.worker.terminate();
      slot.worker = null;
    }
    slot.knownHashes.clear();

    const worker = new Worker(WORKER_URL);
    worker.onmessage = (event) => this._handleSlotMessage(slot, event.data);
    worker.onerror = (event) => {
      const message = event?.message || "Unexpected CheerpJ Web Worker error.";
      if (slot.activeJob) {
        const job = slot.activeJob;
        slot.activeJob = null;
        job.cancelTimer?.();
        job.reject(new Error(message));
      }
      slot.status = "error";
      if (slot.index === 0 && this.getReadyWorkerCount() === 0) {
        this.status = "error";
        this.errorMessage = message;
        this.progressMessage = message;
      }
      this._emit();
    };
    slot.worker = worker;
    return worker;
  }

  _handleSlotMessage(slot, msg) {
    if (!msg || !msg.type) return;

    if (msg.type === "init-progress") {
      if (slot.index === 0 && this.status !== "ready") {
        this.status = "loading";
        this.progress = typeof msg.progress === "number" ? msg.progress : this.progress;
        this.progressMessage = msg.message || "Loading Java 17 runtime...";
        this._emit();
      }
      return;
    }

    if (msg.type === "init-success") {
      slot.status = "ready";
      if (slot.index === 0 || this.status !== "ready") {
        this.status = "ready";
        this.progress = 100;
        const nReady = this.getReadyWorkerCount();
        this.progressMessage =
          nReady > 1
            ? `Java 17 OpenJDK ready (${nReady} parallel threads)`
            : "Java 17 OpenJDK ready (Client-Side CheerpJ 5.0)";
        this.errorMessage = null;
      } else {
        const nReady = this.getReadyWorkerCount();
        this.progressMessage = `Java 17 OpenJDK ready (${nReady} parallel threads)`;
      }
      this._emit();
      if (slot._resolveInit) {
        slot._resolveInit();
        slot._resolveInit = null;
        slot._rejectInit = null;
      }
      // Silently warm javac + StandardJavaFileManager in the background right after this worker is ready.
      // Uses a generous visibility-aware timeout that never recycles a healthy worker.
      if (!slot.activeJob && !slot._compilerWarmed && (typeof document === "undefined" || !document.hidden)) {
        slot._compilerWarmed = true;
        this._dispatchOnSlot(
          slot,
          { type: "warm-compiler" },
          { timeoutMs: 90000, background: true }
        ).catch(() => {});
      }
      return;
    }

    if (msg.type === "init-error") {
      slot.status = "error";
      const errMsg = msg.error || "Failed to initialize CheerpJ 5.0 Java 17 runtime.";
      if (slot.index === 0 && this.getReadyWorkerCount() === 0) {
        this.status = "error";
        this.errorMessage = errMsg;
        this.progressMessage = errMsg;
      }
      this._emit();
      if (slot._rejectInit) {
        slot._rejectInit(new Error(errMsg));
        slot._resolveInit = null;
        slot._rejectInit = null;
      }
      return;
    }

    const active = slot.activeJob;
    if (msg.type === "stream" && active && msg.jobId === active.jobId) {
      if (msg.stream === "stdout") {
        active.streamedStdout += msg.chunk;
      } else if (msg.stream === "stderr") {
        active.streamedStderr += msg.chunk;
      }
      if (typeof active.onStream === "function") {
        active.onStream(msg.stream, msg.chunk);
      }
      return;
    }

    if (
      (msg.type === "compile-result" ||
        msg.type === "execute-result" ||
        msg.type === "compile-execute-result" ||
        msg.type === "warm-result") &&
      active &&
      msg.jobId === active.jobId
    ) {
      slot.activeJob = null;
      active.cancelTimer?.();

      if (active.buildHash && (msg.success || msg.compileSuccess)) {
        slot.knownHashes.add(active.buildHash);
      }

      const errBlob = `${msg.exceptionSummary || ""} ${msg.stderr || ""} ${msg.rawOutput || ""}`.toLowerCase();
      if (
        errBlob.includes("could not allocate memory") ||
        errBlob.includes("webassembly.memory") ||
        errBlob.includes("outofmemoryerror")
      ) {
        this._recycleSlot(slot, "Recycled Java worker after memory pressure.");
      } else {
        this._emit();
      }
      active.resolve(msg);
      return;
    }

    if (msg.type === "worker-error" && active && msg.jobId === active.jobId) {
      slot.activeJob = null;
      active.cancelTimer?.();
      const errText = String(msg.error || "").toLowerCase();
      if (errText.includes("memory") || errText.includes("webassembly")) {
        this._recycleSlot(slot, "Recycled Java worker after WebAssembly memory error.");
      } else {
        this._emit();
      }
      active.reject(new Error(msg.error || "CheerpJ worker execution failed."));
    }
  }

  _initSlot(index) {
    const slot = this._ensureSlot(index);
    if (slot.status === "ready" && slot.worker) {
      return Promise.resolve();
    }
    if (slot.initPromise) {
      return slot.initPromise;
    }

    slot.status = "loading";
    slot.initPromise = new Promise((resolve, reject) => {
      slot._resolveInit = resolve;
      slot._rejectInit = reject;
      const worker = this._spawnSlotWorker(slot);
      const jobId = `init-s${index}-${++this.jobCounter}`;
      worker.postMessage({ type: "init", jobId });
    }).finally(() => {
      slot.initPromise = null;
    });

    return slot.initPromise;
  }

  async _waitUntilForegroundIdle() {
    while (this.isBusy() || (typeof document !== "undefined" && document.hidden)) {
      await new Promise((res) => setTimeout(res, 700));
    }
  }

  async _warmSpareWorkersSequentially() {
    if (this._warmingSpares || this.poolSize <= 1) return;
    this._warmingSpares = true;
    try {
      // Wait briefly so Worker 0's compiler warmup and any immediate student Run finish uncontended.
      await new Promise((res) => setTimeout(res, 2500));
      for (let idx = 1; idx < this.poolSize; idx++) {
        await this._waitUntilForegroundIdle();
        await this._initSlot(idx).catch(() => {});
      }
    } finally {
      this._warmingSpares = false;
    }
  }

  /**
   * Initialize primary Java 17 worker immediately, then warm spare workers in background.
   */
  async initRuntime() {
    if (this.isReady()) {
      this._warmSpareWorkersSequentially();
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

    this.initPromise = this._initSlot(0)
      .then(() => {
        this._warmSpareWorkersSequentially();
      })
      .finally(() => {
        this.initPromise = null;
      });

    return this.initPromise;
  }

  async retryInit() {
    this.terminateActiveJob("Runtime restarted by user.");
    for (const slot of this.slots) {
      if (slot?.worker) {
        slot.worker.terminate();
        slot.worker = null;
      }
      if (slot) {
        slot.status = "idle";
        slot.initPromise = null;
        slot.knownHashes.clear();
      }
    }
    this.initPromise = null;
    this.status = "idle";
    this.errorMessage = null;
    return this.initRuntime();
  }

  _pickSlot(payload, { preferSpare = false } = {}) {
    const idleReady = this.getIdleReadySlots({ preferSpare });
    if (idleReady.length === 0) return null;

    if (payload?.buildHash) {
      const cachedSlot = idleReady.find((s) => s.knownHashes.has(payload.buildHash));
      if (cachedSlot) return cachedSlot;
    }
    return idleReady[0];
  }

  _dispatchOnSlot(slot, payload, { timeoutMs = 10000, onStream = null, background = false } = {}) {
    slot._reserved = false;
    const jobId = `job-s${slot.index}-${++this.jobCounter}`;
    const startedAt = performance.now();
    const isWarmup = payload?.type === "warm-compiler";

    const donePromise = new Promise((resolve, reject) => {
      // Visibility-aware timeout: pause the countdown whenever the browser tab is hidden
      // so Chrome background tab throttling never falsely kills or reloads a healthy JVM.
      let activeElapsedMs = 0;
      let lastTickAt = performance.now();
      let cancelled = false;

      const tickTimer = setInterval(() => {
        if (cancelled) return;
        const now = performance.now();
        const delta = Math.max(0, Math.min(2000, now - lastTickAt));
        lastTickAt = now;

        const tabHidden = typeof document !== "undefined" && document.hidden;
        if (tabHidden) {
          return;
        }
        activeElapsedMs += delta;
        if (activeElapsedMs < timeoutMs) {
          return;
        }

        cancelled = true;
        clearInterval(tickTimer);
        if (!slot.activeJob || slot.activeJob.jobId !== jobId) return;

        // Background compiler warmup should never terminate/reload a healthy JVM.
        if (isWarmup) {
          slot.activeJob = null;
          this._emit();
          resolve({
            type: "warm-result",
            jobId,
            status: "DEFERRED",
            durationMs: Math.round(performance.now() - startedAt),
          });
          return;
        }

        const partialStdout = slot.activeJob.streamedStdout;
        const partialStderr = slot.activeJob.streamedStderr;
        slot.activeJob = null;
        this._recycleSlot(
          slot,
          `Execution timed out after ${(timeoutMs / 1000).toFixed(1)}s (possible infinite loop).`
        );
        resolve({
          type:
            payload.type === "compile"
              ? "compile-result"
              : payload.type === "compile-and-execute"
              ? "compile-execute-result"
              : "execute-result",
          jobId,
          success: false,
          compileSuccess: true,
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
      }, 500);

      const cancelTimer = () => {
        cancelled = true;
        clearInterval(tickTimer);
      };

      slot.activeJob = {
        jobId,
        resolve,
        reject,
        cancelTimer,
        onStream,
        background,
        buildHash: payload.buildHash || "",
        streamedStdout: "",
        streamedStderr: "",
        startedAt,
        donePromise: null,
      };
      this._emit();

      slot.worker.postMessage({ ...payload, jobId });
    });

    if (slot.activeJob && slot.activeJob.jobId === jobId) {
      slot.activeJob.donePromise = donePromise;
    }
    return donePromise;
  }

  _abortWaiters(reason) {
    while (this._waitQueue.length > 0) {
      const rejectWaiter = this._waitQueue.shift();
      try {
        rejectWaiter(new Error(reason));
      } catch {
        // ignore
      }
    }
  }

  async _waitForIdleSlot(payload, { preferSpare = false } = {}) {
    // Serialize slot acquisition FIFO so concurrent/rapid foreground callers wait cleanly
    // rather than colliding or failing with "All Java execution threads are currently busy."
    let releaseLock;
    const prevLock = this._acquireLock;
    this._acquireLock = new Promise((res) => {
      releaseLock = res;
    });

    let cancelReject = null;
    const abortPromise = new Promise((_, rej) => {
      cancelReject = rej;
      this._waitQueue.push(rej);
    });

    try {
      await Promise.race([prevLock, abortPromise]);

      while (true) {
        if (this.status === "error" && this.getReadyWorkerCount() === 0 && !this.initPromise) {
          throw new Error(this.errorMessage || "CheerpJ Java 17 runtime is in an error state.");
        }

        const slot = this._pickSlot(payload, { preferSpare });
        if (slot) {
          slot._reserved = true;
          return slot;
        }

        // Gather promises for currently active jobs (both background precomputes and foreground jobs)
        // plus any slot currently rebooting/initializing after an OOM/timeout recycle.
        const waiters = [];
        for (const s of this.slots) {
          if (!s) continue;
          if (s.status === "ready" && s.worker && s.activeJob?.donePromise) {
            waiters.push(s.activeJob.donePromise.catch(() => {}));
          } else if (s.initPromise) {
            waiters.push(s.initPromise.catch(() => {}));
          }
        }
        if (this.initPromise) {
          waiters.push(this.initPromise.catch(() => {}));
        }

        if (waiters.length === 0) {
          return null;
        }

        await Promise.race([Promise.race(waiters), abortPromise]);
      }
    } finally {
      if (cancelReject) {
        const idx = this._waitQueue.indexOf(cancelReject);
        if (idx !== -1) this._waitQueue.splice(idx, 1);
      }
      releaseLock?.();
    }
  }

  /**
   * Run a job on any idle ready worker (waits cleanly if another job or background task is active).
   */
  async runJob(payload, { timeoutMs = 15000, onStream = null, background = false } = {}) {
    if (background) {
      if (!this.isReady()) return null;
      const slot = this._pickSlot(payload, { preferSpare: true });
      if (!slot) return null;
      return this._dispatchOnSlot(slot, payload, { timeoutMs, onStream, background: true });
    }

    if (!this.isReady() && !this.initPromise && this.status !== "terminated") {
      throw new Error(
        "CheerpJ Java 17 runtime is not ready yet. Wait for initialization to complete."
      );
    }

    const slot = await this._waitForIdleSlot(payload, { preferSpare: false });
    if (!slot) {
      throw new Error("Java execution worker is temporarily unavailable. Please retry.");
    }

    try {
      return this._dispatchOnSlot(slot, payload, { timeoutMs, onStream, background: false });
    } catch (err) {
      slot._reserved = false;
      throw err;
    }
  }

  /**
   * Run a background precomputation task using a spare idle worker if ready, else any idle worker.
   */
  runBackgroundSpareJob(payload, { timeoutMs = 20000 } = {}) {
    if (!this.isReady()) return Promise.resolve(null);
    const slot = this._pickSlot(payload, { preferSpare: true });
    if (!slot) return Promise.resolve(null);
    return this._dispatchOnSlot(slot, payload, { timeoutMs, background: true }).catch(
      () => null
    );
  }

  /**
   * Execute an array of job payloads in parallel across all idle ready workers,
   * automatically falling back to sequential execution if fewer workers are free.
   */
  async runParallelJobs(jobSpecs, { timeoutMs = 15000 } = {}) {
    if (!Array.isArray(jobSpecs) || jobSpecs.length === 0) return [];

    if (!this.isReady() && !this.initPromise && this.status !== "terminated") {
      throw new Error("CheerpJ Java 17 runtime is not ready yet.");
    }

    let idleSlots = this.getIdleReadySlots({ preferSpare: false });
    if (idleSlots.length === 0) {
      const firstSlot = await this._waitForIdleSlot(jobSpecs[0]?.payload, { preferSpare: false });
      const extraIdle = this.getIdleReadySlots({ preferSpare: false });
      idleSlots = firstSlot ? [firstSlot, ...extraIdle.filter((s) => s !== firstSlot)] : extraIdle;
    } else {
      idleSlots.forEach((s) => {
        s._reserved = true;
      });
    }
    if (idleSlots.length === 0) {
      throw new Error("Java execution worker is temporarily unavailable. Please retry.");
    }

    const activeRunSlots = idleSlots.slice(0, jobSpecs.length);
    idleSlots.slice(jobSpecs.length).forEach((s) => {
      s._reserved = false;
    });

    const results = new Array(jobSpecs.length);
    let cursor = 0;

    const runners = activeRunSlots.map(async (slot) => {
      try {
        while (cursor < jobSpecs.length) {
          const myIdx = cursor++;
          if (myIdx >= jobSpecs.length) break;
          const spec = jobSpecs[myIdx];
          results[myIdx] = await this._dispatchOnSlot(slot, spec.payload, {
            timeoutMs: spec.timeoutMs ?? timeoutMs,
            onStream: spec.onStream ?? null,
            background: false,
          });
        }
      } finally {
        slot._reserved = false;
      }
    });

    await Promise.all(runners);
    return results;
  }

  /**
   * Immediately terminate all running foreground programs and recycle those workers.
   */
  terminateActiveJob(reason = "Execution stopped by user.") {
    this._abortWaiters(reason);
    let terminatedAny = false;
    for (const slot of this.slots) {
      if (!slot?.activeJob || slot.activeJob.background) continue;
      terminatedAny = true;
      const job = slot.activeJob;
      job.cancelTimer?.();
      const partialStdout = job.streamedStdout;
      const partialStderr = job.streamedStderr;
      const durationMs = Math.round(performance.now() - job.startedAt);
      slot.activeJob = null;

      this._recycleSlot(slot, reason);

      job.resolve({
        type: "execute-result",
        jobId: job.jobId,
        success: false,
        compileSuccess: false,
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
    }
    return terminatedAny;
  }

  _recycleSlot(slot, reason) {
    slot._reserved = false;
    slot.activeJob?.cancelTimer?.();
    slot.activeJob = null;
    if (slot.worker) {
      slot.worker.terminate();
      slot.worker = null;
    }
    slot.status = "idle";
    slot.knownHashes.clear();
    slot._compilerWarmed = false;

    if (this.getReadyWorkerCount() === 0) {
      this.status = "terminated";
      this.progress = 0;
      this.progressMessage = `${reason} Restarting Java 17 worker...`;
      this.errorMessage = null;
    }
    this._emit();

    this._initSlot(slot.index).catch(() => {});
  }
}

export const cheerpjRuntime =
  globalThis.__summaCheerpJRuntime ||
  (globalThis.__summaCheerpJRuntime = new CheerpJRuntimeManager());
