/**
 * RunStore - run state kept outside React, one entry per key.
 *
 * A run belongs to a conversation or workflow, not to the page that started
 * it: leaving the page must not lose the run, and another page must never
 * show its output.
 */

import { useCallback, useSyncExternalStore } from "react";

const NOTIFY_INTERVAL_MS = 30;

export class RunStore<S> {
  private states = new Map<string, S>();
  private listeners = new Set<() => void>();
  private timer: number | undefined;

  private readonly initial: S;

  constructor(initial: S) {
    this.initial = initial;
  }

  get(key: string): S {
    return this.states.get(key) ?? this.initial;
  }

  /** Update one entry. Streamed tokens arrive faster than the screen needs,
   *  so listeners hear about them in batches unless `now` is set. */
  update(key: string, change: (state: S) => S, { now = false } = {}): void {
    this.states.set(key, change(this.get(key)));
    if (now) {
      this.notify();
    } else if (this.timer === undefined) {
      this.timer = window.setTimeout(this.notify, NOTIFY_INTERVAL_MS);
    }
  }

  private notify = (): void => {
    window.clearTimeout(this.timer);
    this.timer = undefined;
    this.listeners.forEach((listener) => listener());
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}

/** Current state for `key`; re-renders when it changes. */
export function useRunState<S>(store: RunStore<S>, key: string): S {
  const getSnapshot = useCallback(() => store.get(key), [store, key]);
  return useSyncExternalStore(store.subscribe, getSnapshot);
}
