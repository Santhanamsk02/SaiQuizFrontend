import { useCallback, useEffect, useState } from "react";
import { sqlEngine } from "../engine/sqlEngine";

/**
 * React hook managing the singleton PGlite PostgreSQL Web Worker lifecycle.
 * Lazily initializes PGlite only when enabled (i.e., when an SQL problem is opened),
 * and keeps it initialized once for the rest of the session.
 */
export function usePGlite(enabled = false) {
  const [runtime, setRuntime] = useState(() => sqlEngine.getSnapshot());

  useEffect(() => {
    const unsubscribe = sqlEngine.subscribe(setRuntime);
    if (enabled) {
      sqlEngine.initRuntime().catch(() => {
        // Error state emitted via subscription
      });
    }
    return unsubscribe;
  }, [enabled]);

  const retryInit = useCallback(() => {
    return sqlEngine.retryInit().catch(() => {});
  }, []);

  const stopExecution = useCallback(() => {
    return sqlEngine.terminateActiveJob("Query execution stopped by user.");
  }, []);

  return {
    runtime,
    isReady: runtime.status === "ready",
    isBusy: runtime.isBusy,
    retryInit,
    stopExecution,
  };
}
