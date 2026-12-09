import { useCallback, useEffect, useState } from "react";
import { cheerpjRuntime } from "../engine/cheerpjRuntime";

/**
 * React hook managing the singleton CheerpJ 5.0 Java 17 runtime lifecycle.
 */
export function useCheerpJ() {
  const [runtime, setRuntime] = useState(() => cheerpjRuntime.getSnapshot());

  useEffect(() => {
    const unsubscribe = cheerpjRuntime.subscribe(setRuntime);
    cheerpjRuntime.initRuntime().catch(() => {
      // Initialization failure state is emitted through subscription.
    });
    return unsubscribe;
  }, []);

  const retryInit = useCallback(() => {
    return cheerpjRuntime.retryInit().catch(() => {});
  }, []);

  const stopExecution = useCallback(() => {
    return cheerpjRuntime.terminateActiveJob("Execution stopped by user.");
  }, []);

  return {
    runtime,
    isReady: runtime.status === "ready",
    isBusy: runtime.isBusy,
    retryInit,
    stopExecution,
  };
}
