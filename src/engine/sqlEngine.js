/**
 * sqlEngine.js — Reusable Browser-Side PostgreSQL Execution Service (PGlite WASM)
 *
 * Responsibilities:
 * 1. Initialize PGlite inside an isolated ES Module Web Worker (once per session).
 * 2. Create database schemas and insert problem seed data.
 * 3. Execute user SQL locally in the browser (never sent to FastAPI).
 * 4. Capture returned rows (rowMode: 'array'), column metadata, notices, and errors.
 * 5. Run isolated multi-test-case evaluations with sqlResultComparator.js.
 * 6. Terminate runaway queries cleanly via worker.terminate() and auto-recover.
 */

import {
  compareMultipleResultSets,
  compareSqlResult,
} from "./sqlResultComparator.js";
import {
  createPGliteInstance,
  executeSqlOnDb,
  inspectDatabaseOnDb,
  seedDatabase,
} from "./pgliteCore.js";

class SqlEngineManager {
  constructor() {
    this.worker = null;
    this.status = "idle"; // idle | loading | ready | error | terminated
    this.progress = 0;
    this.progressMessage = "PostgreSQL (PGlite) runtime not initialized.";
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

    const worker = new Worker(new URL("../workers/sqlWorker.js", import.meta.url), {
      type: "module",
    });

    worker.onmessage = (event) => this._handleWorkerMessage(event.data);
    worker.onerror = (event) => {
      const message = event?.message || "Unexpected PGlite Web Worker error.";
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
      this.progressMessage = msg.message || "Loading PostgreSQL WebAssembly...";
      this._emit();
      return;
    }

    if (msg.type === "init-success") {
      this.status = "ready";
      this.progress = 100;
      this.progressMessage = "PostgreSQL 17 Ready (Client-Side PGlite WASM)";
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
      this.errorMessage = msg.error || "Failed to initialize PGlite PostgreSQL runtime.";
      this.progressMessage = this.errorMessage;
      this._emit();
      if (this._rejectInit) {
        this._rejectInit(new Error(this.errorMessage));
        this._resolveInit = null;
        this._rejectInit = null;
      }
      return;
    }

    if (msg.type === "run-tests-progress" && this.activeJob && msg.jobId === this.activeJob.jobId) {
      if (typeof this.activeJob.onProgress === "function") {
        this.activeJob.onProgress({
          phase: "running",
          current: msg.current,
          total: msg.total,
          message: `Evaluating ${msg.label || `Dataset ${msg.current}`} (${msg.current}/${msg.total})...`,
        });
      }
      return;
    }

    if (
      (msg.type === "init-problem-result" ||
        msg.type === "inspect-db-result" ||
        msg.type === "execute-query-result" ||
        msg.type === "run-tests-result") &&
      this.activeJob &&
      msg.jobId === this.activeJob.jobId
    ) {
      const job = this.activeJob;
      this.activeJob = null;
      clearTimeout(job.timer);
      this._emit();
      job.resolve(msg);
      return;
    }

    if (msg.type === "worker-error" && this.activeJob && msg.jobId === this.activeJob.jobId) {
      const job = this.activeJob;
      this.activeJob = null;
      clearTimeout(job.timer);
      this._emit();
      job.reject(new Error(msg.error || "PGlite worker execution failed."));
    }
  }

  /**
   * Initialize PGlite Web Worker once per session.
   */
  async initRuntime() {
    if (this.isReady()) return;
    if (this.initPromise) return this.initPromise;

    this.status = "loading";
    this.progress = 10;
    this.progressMessage = "Starting PGlite PostgreSQL worker...";
    this.errorMessage = null;
    this._emit();

    this.initPromise = new Promise((resolve, reject) => {
      this._resolveInit = resolve;
      this._rejectInit = reject;
      const worker = this._spawnWorker();
      const jobId = `sql-init-${++this.jobCounter}`;
      worker.postMessage({ type: "init", jobId });
    }).finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  async retryInit() {
    if (this.activeJob) {
      this.terminateActiveJob("PostgreSQL runtime restarted by user.");
    }
    this.initPromise = null;
    this.status = "idle";
    this.errorMessage = null;
    return this.initRuntime();
  }

  _runWorkerJob(payload, { timeoutMs = 8000, onProgress = null } = {}) {
    if (!this.isReady()) {
      return Promise.reject(
        new Error("PGlite runtime is not ready yet. Wait for initialization to complete.")
      );
    }
    if (this.activeJob) {
      return Promise.reject(new Error("Another PostgreSQL query is already executing."));
    }

    const jobId = `sql-job-${++this.jobCounter}`;
    const startedAt = performance.now();

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.activeJob || this.activeJob.jobId !== jobId) return;
        this.activeJob = null;
        this._terminateAndRecover(
          `Query timed out after ${(timeoutMs / 1000).toFixed(1)}s.`
        );
        resolve({
          type: `${payload.type}-result`,
          jobId,
          timedOut: true,
          aborted: false,
          durationMs: Math.round(performance.now() - startedAt),
          errorMessage: `Time Limit Exceeded: Query exceeded ${(timeoutMs / 1000).toFixed(
            1
          )}s limit and the PostgreSQL worker was terminated.`,
        });
      }, timeoutMs);

      this.activeJob = { jobId, resolve, reject, timer, startedAt, onProgress };
      this._emit();
      this.worker.postMessage({ ...payload, jobId });
    });
  }

  terminateActiveJob(reason = "Query stopped by user.") {
    if (!this.activeJob) return false;
    const job = this.activeJob;
    clearTimeout(job.timer);
    const durationMs = Math.round(performance.now() - job.startedAt);
    this.activeJob = null;

    this._terminateAndRecover(reason);
    job.resolve({
      type: "aborted",
      jobId: job.jobId,
      timedOut: false,
      aborted: true,
      durationMs,
      errorMessage: reason,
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
    this.progressMessage = `${reason} Restarting PostgreSQL worker...`;
    this.errorMessage = null;
    this._emit();

    this.initRuntime().catch(() => {
      // Error emitted via initRuntime
    });
  }

  /**
   * Initialize schema and seed data for the active problem session and return live table inspection.
   */
  async initProblemSession({ schemaSql = "", seedSql = "", maxRowsPerTable = 200 } = {}) {
    await this.initRuntime();
    const res = await this._runWorkerJob(
      {
        type: "init-problem",
        schemaSql,
        seedSql,
        maxRowsPerTable,
      },
      { timeoutMs: 12000 }
    );
    if (res.timedOut || res.aborted) {
      throw new Error(res.errorMessage || "Problem schema initialization aborted.");
    }
    return {
      inspection: res.inspection,
      durationMs: res.durationMs,
    };
  }

  /**
   * Inspect live tables, columns, keys, relationships, and records in the active session DB.
   */
  async inspectDatabase(maxRowsPerTable = 200) {
    await this.initRuntime();
    const res = await this._runWorkerJob(
      {
        type: "inspect-db",
        maxRowsPerTable,
      },
      { timeoutMs: 8000 }
    );
    if (res.timedOut || res.aborted) {
      throw new Error(res.errorMessage || "Database inspection aborted.");
    }
    return res.inspection;
  }

  /**
   * Execute a single SQL query (either on an isolated runner DB or the interactive session DB).
   */
  async executeQuery({
    sql,
    schemaSql = "",
    seedSql = "",
    verificationQuery = null,
    onSessionDb = false,
    refreshInspection = false,
    timeoutMs = 8000,
  }) {
    await this.initRuntime();
    const res = await this._runWorkerJob(
      {
        type: "execute-query",
        sql,
        schemaSql,
        seedSql,
        verificationQuery,
        onSessionDb,
        refreshInspection,
      },
      { timeoutMs }
    );

    if (res.timedOut || res.aborted) {
      return {
        overallStatus: res.timedOut ? "Time Limit Exceeded" : "Stopped",
        success: false,
        timedOut: Boolean(res.timedOut),
        aborted: Boolean(res.aborted),
        resultSets: [],
        tabularResultSets: [],
        rows: [],
        fields: [],
        notices: [],
        messages: [],
        error: {
          message: res.errorMessage,
          code: res.timedOut ? "57014" : "ABORTED",
          severity: "ERROR",
        },
        totalDurationMs: res.durationMs || 0,
        inspection: null,
      };
    }

    const execResult = res.result;
    const verificationResult = res.verificationResult;
    const displayResult =
      verificationResult && verificationResult.success ? verificationResult : execResult;

    return {
      overallStatus: execResult.success
        ? verificationResult && !verificationResult.success
          ? "Runtime Error"
          : "Executed"
        : "Runtime Error",
      success: execResult.success && (!verificationResult || verificationResult.success),
      timedOut: false,
      aborted: false,
      resultSets: displayResult.resultSets,
      tabularResultSets: displayResult.tabularResultSets,
      rows: displayResult.rows,
      fields: displayResult.fields,
      command: displayResult.command,
      rowCount: displayResult.rowCount,
      affectedRows: displayResult.affectedRows,
      notices: execResult.notices || [],
      messages: [
        ...(execResult.messages || []),
        ...(verificationResult?.messages || []).map((m) => `[Verify] ${m}`),
      ],
      error: execResult.error || verificationResult?.error || null,
      totalDurationMs: execResult.durationMs + (verificationResult?.durationMs || 0),
      inspection: res.inspection || null,
    };
  }

  /**
   * Run user SQL across one or more isolated test cases (optionally comparing against admin's referenceSql).
   */
  async runTestCases({
    sql,
    referenceSql = "",
    schemaSql = "",
    verificationQuery = null,
    testCases = [],
    defaultOrderSensitive = false,
    timeoutMs = 15000,
    onProgress = null,
  }) {
    await this.initRuntime();
    const res = await this._runWorkerJob(
      {
        type: "run-tests",
        sql,
        referenceSql,
        schemaSql,
        verificationQuery,
        testCases,
        defaultOrderSensitive,
      },
      { timeoutMs, onProgress }
    );

    if (res.timedOut || res.aborted) {
      return {
        overallStatus: res.timedOut ? "Time Limit Exceeded" : "Stopped",
        passedCount: 0,
        totalCount: testCases.length,
        testResults: [],
        primaryResult: null,
        error: {
          message: res.errorMessage,
          code: res.timedOut ? "57014" : "ABORTED",
          severity: "ERROR",
        },
        notices: [],
        messages: [res.errorMessage],
        totalDurationMs: res.durationMs || 0,
      };
    }

    return evaluateTestOutcomes({
      outcomes: res.outcomes || [],
      testCases,
      defaultOrderSensitive,
      totalDurationMs: res.totalDurationMs || 0,
    });
  }
}

/**
 * Shared test outcome evaluator using sqlResultComparator (works for both Worker & Node tests).
 */
export function evaluateTestOutcomes({
  outcomes,
  testCases,
  defaultOrderSensitive = false,
  totalDurationMs = 0,
}) {
  const testResults = [];
  let passedCount = 0;
  let firstError = null;
  let sawRuntimeError = false;
  const allNotices = [];
  const allMessages = [];

  for (let i = 0; i < outcomes.length; i++) {
    const outcome = outcomes[i];
    const tc = testCases[i] || {};
    const execResult = outcome.execResult;
    const verificationResult = outcome.verificationResult;

    if (execResult?.notices?.length) {
      allNotices.push(...execResult.notices);
    }
    if (execResult?.messages?.length) {
      allMessages.push(`[${tc.label || `Case ${i + 1}`}] ${execResult.messages.join("; ")}`);
    }

    const effectiveExpected = outcome.referenceExpected || tc.expected || null;
    const effectiveExpectedSets = outcome.referenceExpectedSets || tc.expectedResultSets || null;
    const effectiveVerif = tc.verificationQuery || outcome.verificationQuery || verificationResult !== null;

    if (!execResult?.success) {
      sawRuntimeError = true;
      if (!firstError) firstError = execResult?.error || { message: "SQL execution error." };
      testResults.push({
        id: tc.id || `case-${i + 1}`,
        index: i + 1,
        label: tc.label || `Case ${i + 1}`,
        is_sample: tc.is_sample !== false,
        passed: false,
        status: "Runtime Error",
        reason: execResult?.error?.message || "SQL Runtime Error",
        error: execResult?.error || null,
        actual: null,
        expected: effectiveExpected,
        durationMs: outcome.durationMs ?? execResult?.durationMs ?? 0,
        seedSql: tc.seedSql ?? tc.seed_sql ?? "",
      });
      continue;
    }

    if (effectiveVerif && verificationResult && !verificationResult.success) {
      sawRuntimeError = true;
      if (!firstError) firstError = verificationResult.error;
      testResults.push({
        id: tc.id || `case-${i + 1}`,
        index: i + 1,
        label: tc.label || `Case ${i + 1}`,
        is_sample: tc.is_sample !== false,
        passed: false,
        status: "Runtime Error",
        reason: `Verification query failed: ${verificationResult.error?.message}`,
        error: verificationResult.error,
        actual: null,
        expected: effectiveExpected,
        durationMs: outcome.durationMs ?? 0,
        seedSql: tc.seedSql ?? tc.seed_sql ?? "",
      });
      continue;
    }

    const evalSource =
      effectiveVerif && verificationResult ? verificationResult : execResult;

    let comparison;
    if (Array.isArray(effectiveExpectedSets) && effectiveExpectedSets.length > 0) {
      comparison = compareMultipleResultSets(
        evalSource.resultSets || [],
        effectiveExpectedSets,
        { orderSensitive: effectiveExpected?.orderSensitive ?? defaultOrderSensitive }
      );
    } else if (effectiveExpected) {
      const actualPrimary = {
        fields: evalSource.fields || [],
        rows: evalSource.rows || [],
      };
      comparison = compareSqlResult(actualPrimary, effectiveExpected, {
        orderSensitive:
          tc.orderSensitive !== undefined
            ? tc.orderSensitive
            : effectiveExpected.orderSensitive !== undefined
            ? effectiveExpected.orderSensitive
            : defaultOrderSensitive,
      });
    } else {
      comparison = {
        passed: true,
        reason: "Executed successfully.",
        mismatchDetail: null,
      };
    }

    if (comparison.passed) passedCount++;

    testResults.push({
      id: tc.id || `case-${i + 1}`,
      index: i + 1,
      label: tc.label || `Case ${i + 1}`,
      is_sample: tc.is_sample !== false,
      passed: comparison.passed,
      status: comparison.passed ? "Accepted" : "Wrong Answer",
      reason: comparison.reason,
      mismatchDetail: comparison.mismatchDetail || null,
      diff: comparison.diff || null,
      error: null,
      actual: {
        fields: evalSource.fields || [],
        rows: evalSource.rows || [],
        resultSets: evalSource.resultSets || [],
      },
      expected: effectiveExpected,
      expectedResultSets: effectiveExpectedSets,
      durationMs: outcome.durationMs ?? execResult.durationMs ?? 0,
      seedSql: tc.seedSql ?? tc.seed_sql ?? "",
    });
  }

  let overallStatus = "Accepted";
  if (testCases.length === 0) {
    overallStatus = sawRuntimeError ? "Runtime Error" : "Executed";
  } else if (sawRuntimeError && passedCount === 0) {
    overallStatus = "Runtime Error";
  } else if (passedCount === testCases.length) {
    overallStatus = "Accepted";
  } else if (sawRuntimeError) {
    overallStatus = "Runtime Error";
  } else {
    overallStatus = "Wrong Answer";
  }

  return {
    overallStatus,
    passedCount,
    totalCount: testCases.length,
    testResults,
    primaryResult: testResults[0]?.actual || null,
    error: firstError,
    notices: allNotices,
    messages: allMessages,
    totalDurationMs,
  };
}

/**
 * Direct in-process PGlite session helper (for Node/automated verification without Web Workers).
 */
export async function createDirectSqlEngine() {
  const db = await createPGliteInstance();
  return {
    async initProblemSession({ schemaSql = "", seedSql = "", maxRowsPerTable = 200 } = {}) {
      await seedDatabase(db, schemaSql, seedSql);
      return inspectDatabaseOnDb(db, maxRowsPerTable);
    },
    async executeQuery({ sql, schemaSql = "", seedSql = "", verificationQuery = null }) {
      if (schemaSql || seedSql) {
        await seedDatabase(db, schemaSql, seedSql);
      }
      const execResult = await executeSqlOnDb(db, sql);
      let verificationResult = null;
      if (execResult.success && verificationQuery) {
        verificationResult = await executeSqlOnDb(db, verificationQuery);
      }
      return { execResult, verificationResult };
    },
    async runTestCases({ sql, referenceSql = "", schemaSql = "", verificationQuery = null, testCases = [], defaultOrderSensitive = false }) {
      const startedAt = performance.now();
      const outcomes = [];
      const refTrimmed = String(referenceSql || "").trim();
      for (const tc of testCases) {
        const tcStart = performance.now();
        const effSchema = tc.schemaSql !== undefined ? tc.schemaSql : schemaSql;
        const effSeed = tc.seedSql !== undefined ? tc.seedSql : tc.seed_sql !== undefined ? tc.seed_sql : "";
        const effVerif = tc.verificationQuery ?? verificationQuery ?? null;

        let referenceExpected = tc.expected || null;
        let referenceExpectedSets = tc.expectedResultSets || null;
        if (refTrimmed && !referenceExpected && !referenceExpectedSets) {
          await seedDatabase(db, effSchema, effSeed);
          const refExec = await executeSqlOnDb(db, refTrimmed);
          let refVerif = null;
          if (refExec.success && effVerif) {
            refVerif = await executeSqlOnDb(db, effVerif);
          }
          const refSource = effVerif && refVerif ? refVerif : refExec;
          if (refExec.success && (!refVerif || refVerif.success)) {
            if ((refSource.tabularResultSets || []).length > 1) {
              referenceExpectedSets = refSource.tabularResultSets.map((rs) => ({
                columns: (rs.fields || []).map((f) => f.name),
                fields: rs.fields || [],
                rows: rs.rows || [],
                orderSensitive: tc.orderSensitive ?? defaultOrderSensitive,
              }));
              referenceExpected = referenceExpectedSets[referenceExpectedSets.length - 1];
            } else {
              referenceExpected = {
                columns: (refSource.fields || []).map((f) => f.name),
                fields: refSource.fields || [],
                rows: refSource.rows || [],
                orderSensitive: tc.orderSensitive ?? defaultOrderSensitive,
              };
            }
          }
        }

        await seedDatabase(db, effSchema, effSeed);
        const execResult = await executeSqlOnDb(db, sql);
        let verificationResult = null;
        if (execResult.success && effVerif) {
          verificationResult = await executeSqlOnDb(db, effVerif);
        }
        outcomes.push({
          id: tc.id,
          label: tc.label,
          referenceExpected,
          referenceExpectedSets,
          execResult,
          verificationResult,
          durationMs: Math.round(performance.now() - tcStart),
        });
      }
      return evaluateTestOutcomes({
        outcomes,
        testCases,
        defaultOrderSensitive,
        totalDurationMs: Math.round(performance.now() - startedAt),
      });
    },
    async close() {
      await db.close();
    },
  };
}

export const sqlEngine =
  globalThis.__summaSqlEngine || (globalThis.__summaSqlEngine = new SqlEngineManager());
