import { useCallback, useRef, useState } from "react";

const LIMIT = 80;

/** Undo/redo state. Drags preview freely and are recorded as one step. */
export function useHistory<T>(initial: T | (() => T)) {
  const [value, setValue] = useState<T>(initial);
  const latest = useRef(value);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const base = useRef<T | null>(null);
  const lastCommit = useRef({ key: "", at: 0 });

  const apply = useCallback((next: T) => {
    latest.current = next;
    setValue(next);
  }, []);
  const record = useCallback((previous: T) => {
    past.current.push(previous);
    if (past.current.length > LIMIT) past.current.shift();
    future.current = [];
  }, []);

  /** `key` merges rapid edits of the same thing (typing, colour picking). */
  const commit = useCallback((next: T, key = "") => {
    const now = Date.now();
    const merge = key && key === lastCommit.current.key && now - lastCommit.current.at < 800;
    lastCommit.current = { key, at: now };
    if (!merge) record(latest.current);
    apply(next);
  }, [apply, record]);
  const begin = useCallback(() => { base.current = latest.current; return latest.current; }, []);
  const end = useCallback(() => {
    if (base.current && base.current !== latest.current) record(base.current);
    base.current = null;
    lastCommit.current.key = "";
  }, [record]);
  const step = useCallback((from: React.MutableRefObject<T[]>, to: React.MutableRefObject<T[]>) => {
    const next = from.current.pop();
    if (next === undefined) return;
    to.current.push(latest.current);
    lastCommit.current.key = "";
    apply(next);
  }, [apply]);

  return {
    value, commit, begin, preview: apply, end, base,
    undo: useCallback(() => step(past, future), [step]),
    redo: useCallback(() => step(future, past), [step]),
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  };
}
