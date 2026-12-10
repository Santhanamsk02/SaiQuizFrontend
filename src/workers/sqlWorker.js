/**
 * Dedicated ES Module Web Worker hosting PGlite (PostgreSQL WebAssembly).
 *
 * Isolates all WASM PostgreSQL execution off the main React UI thread and allows
 * immediate termination via worker.terminate() on runaway queries.
 */

import {
  createPGliteInstance,
  executeSqlOnDb,
  inspectDatabaseOnDb,
  normalizePgError,
  seedDatabase,
} from "../engine/pgliteCore.js";

let sessionDb = null;
let runnerDb = null;

async function ensureSessionDb() {
  if (!sessionDb) {
    sessionDb = await createPGliteInstance();
  }
  return sessionDb;
}

async function ensureRunnerDb() {
  if (!runnerDb) {
    const base = await ensureSessionDb();
    runnerDb =
      typeof base.clone === "function" ? await base.clone() : await createPGliteInstance();
  }
  return runnerDb;
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg || !msg.type) return;

  const { type, jobId } = msg;

  try {
    if (type === "init") {
      self.postMessage({
        type: "init-progress",
        jobId,
        progress: 25,
        message: "Loading PostgreSQL WebAssembly (PGlite)...",
      });
      await ensureSessionDb();
      self.postMessage({
        type: "init-progress",
        jobId,
        progress: 80,
        message: "Preparing isolated test runner database...",
      });
      await ensureRunnerDb();
      self.postMessage({
        type: "init-success",
        jobId,
      });
      return;
    }

    if (type === "init-problem") {
      const startedAt = performance.now();
      const db = await ensureSessionDb();
      await seedDatabase(db, msg.schemaSql || "", msg.seedSql || "");
      const inspection = await inspectDatabaseOnDb(db, msg.maxRowsPerTable || 200);
      self.postMessage({
        type: "init-problem-result",
        jobId,
        success: true,
        inspection,
        durationMs: Math.round(performance.now() - startedAt),
      });
      return;
    }

    if (type === "inspect-db") {
      const db = await ensureSessionDb();
      const inspection = await inspectDatabaseOnDb(db, msg.maxRowsPerTable || 200);
      self.postMessage({
        type: "inspect-db-result",
        jobId,
        success: true,
        inspection,
      });
      return;
    }

    if (type === "execute-query") {
      const db = msg.onSessionDb ? await ensureSessionDb() : await ensureRunnerDb();
      if (!msg.onSessionDb) {
        await seedDatabase(db, msg.schemaSql || "", msg.seedSql || "");
      }
      const result = await executeSqlOnDb(db, msg.sql || "");
      let verificationResult = null;
      if (result.success && msg.verificationQuery) {
        verificationResult = await executeSqlOnDb(db, msg.verificationQuery);
      }
      let inspection = null;
      if (msg.onSessionDb && msg.refreshInspection) {
        try {
          inspection = await inspectDatabaseOnDb(db, msg.maxRowsPerTable || 200);
        } catch {
          // Non-fatal if inspection fails
        }
      }
      self.postMessage({
        type: "execute-query-result",
        jobId,
        result,
        verificationResult,
        inspection,
      });
      return;
    }

    if (type === "run-tests") {
      const db = await ensureRunnerDb();
      const totalStartedAt = performance.now();
      const testCases = Array.isArray(msg.testCases) ? msg.testCases : [];
      const referenceSql = typeof msg.referenceSql === "string" ? msg.referenceSql.trim() : "";
      const outcomes = [];

      for (let idx = 0; idx < testCases.length; idx++) {
        const tc = testCases[idx];
        const tcStartedAt = performance.now();
        const schemaSql = tc.schemaSql !== undefined ? tc.schemaSql : msg.schemaSql || "";
        const seedSql = tc.seedSql !== undefined ? tc.seedSql : tc.seed_sql !== undefined ? tc.seed_sql : msg.seedSql || "";
        const verifQuery = tc.verificationQuery ?? msg.verificationQuery ?? null;

        self.postMessage({
          type: "run-tests-progress",
          jobId,
          current: idx + 1,
          total: testCases.length,
          label: tc.label || `Dataset ${idx + 1}`,
        });

        let referenceExpected = tc.expected || null;
        let referenceExpectedSets = tc.expectedResultSets || null;
        let referenceError = null;

        // If admin provided a reference SQL query and no static expected output overrides it,
        // execute the reference SQL on an isolated seeded DB to compute expected output client-side.
        if (referenceSql && !referenceExpected && !referenceExpectedSets) {
          try {
            await seedDatabase(db, schemaSql, seedSql);
            const refExec = await executeSqlOnDb(db, referenceSql);
            let refVerif = null;
            if (refExec.success && verifQuery) {
              refVerif = await executeSqlOnDb(db, verifQuery);
            }
            const refSource = verifQuery && refVerif ? refVerif : refExec;
            if (!refExec.success) {
              referenceError = refExec.error || { message: "Reference SQL query failed." };
            } else if (refVerif && !refVerif.success) {
              referenceError = refVerif.error || { message: "Reference verification query failed." };
            } else if ((refSource.tabularResultSets || []).length > 1) {
              referenceExpectedSets = refSource.tabularResultSets.map((rs) => ({
                columns: (rs.fields || []).map((f) => f.name),
                fields: rs.fields || [],
                rows: rs.rows || [],
                orderSensitive: tc.orderSensitive ?? msg.defaultOrderSensitive ?? false,
              }));
              referenceExpected = referenceExpectedSets[referenceExpectedSets.length - 1];
            } else {
              referenceExpected = {
                columns: (refSource.fields || []).map((f) => f.name),
                fields: refSource.fields || [],
                rows: refSource.rows || [],
                orderSensitive: tc.orderSensitive ?? msg.defaultOrderSensitive ?? false,
              };
            }
          } catch (refSeedErr) {
            referenceError = normalizePgError(refSeedErr, `${schemaSql}\n${seedSql}`);
          }
        }

        if (referenceError) {
          outcomes.push({
            id: tc.id,
            label: tc.label,
            referenceError,
            referenceExpected: null,
            referenceExpectedSets: null,
            execResult: {
              success: false,
              resultSets: [],
              tabularResultSets: [],
              rows: [],
              fields: [],
              notices: [],
              messages: [],
              durationMs: Math.round(performance.now() - tcStartedAt),
              error: {
                ...referenceError,
                message: `Reference Query Error: ${referenceError.message}`,
              },
            },
            verificationResult: null,
            durationMs: Math.round(performance.now() - tcStartedAt),
          });
          continue;
        }

        try {
          await seedDatabase(db, schemaSql, seedSql);
        } catch (seedErr) {
          outcomes.push({
            id: tc.id,
            label: tc.label,
            referenceExpected,
            referenceExpectedSets,
            execResult: {
              success: false,
              resultSets: [],
              tabularResultSets: [],
              rows: [],
              fields: [],
              notices: [],
              messages: [],
              durationMs: Math.round(performance.now() - tcStartedAt),
              error: normalizePgError(seedErr, `${schemaSql}\n${seedSql}`),
            },
            verificationResult: null,
            durationMs: Math.round(performance.now() - tcStartedAt),
          });
          continue;
        }

        const execResult = await executeSqlOnDb(db, msg.sql || "");
        let verificationResult = null;
        if (execResult.success && verifQuery) {
          verificationResult = await executeSqlOnDb(db, verifQuery);
        }

        outcomes.push({
          id: tc.id,
          label: tc.label,
          referenceExpected,
          referenceExpectedSets,
          execResult,
          verificationResult,
          durationMs: Math.round(performance.now() - tcStartedAt),
        });
      }

      self.postMessage({
        type: "run-tests-result",
        jobId,
        outcomes,
        totalDurationMs: Math.round(performance.now() - totalStartedAt),
      });
      return;
    }
  } catch (err) {
    const normalized = normalizePgError(err, msg.sql || "");
    if (type === "init") {
      self.postMessage({
        type: "init-error",
        jobId,
        error: normalized.message,
      });
    } else {
      self.postMessage({
        type: "worker-error",
        jobId,
        error: normalized.message,
        errorDetail: normalized,
      });
    }
  }
};
