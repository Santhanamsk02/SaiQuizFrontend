/**
 * Lightweight publish/subscribe event bus for Singaari.
 * Allows the Java compiler, SQL editor, practice pages, MCQ, Friendly Match,
 * tour, focus timer, and goal tracker to emit events without importing React context.
 */
const listeners = new Map();
const anyListeners = new Set();

export function onSingaariEvent(eventName, handler) {
  if (!eventName || typeof handler !== "function") return () => {};
  if (!listeners.has(eventName)) {
    listeners.set(eventName, new Set());
  }
  const set = listeners.get(eventName);
  set.add(handler);
  return () => {
    set.delete(handler);
    if (set.size === 0) listeners.delete(eventName);
  };
}

export function onAnySingaariEvent(handler) {
  if (typeof handler !== "function") return () => {};
  anyListeners.add(handler);
  return () => {
    anyListeners.delete(handler);
  };
}

export function emitSingaariEvent(eventName, payload = {}) {
  if (!eventName) return;
  const set = listeners.get(eventName);
  if (set) {
    for (const fn of [...set]) {
      try {
        fn(payload, eventName);
      } catch {
        // Keep bus isolated from listener errors
      }
    }
  }
  for (const fn of [...anyListeners]) {
    try {
      fn(eventName, payload);
    } catch {
      // Keep bus isolated from listener errors
    }
  }
}

export function clearSingaariBus() {
  listeners.clear();
  anyListeners.clear();
}

export const singaariBus = {
  on: onSingaariEvent,
  onAny: onAnySingaariEvent,
  emit: emitSingaariEvent,
  clear: clearSingaariBus,
};

export default singaariBus;
