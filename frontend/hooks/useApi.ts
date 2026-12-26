"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type State<T> = { key: string; data: T | null; error: string | null };

/** Minimal fetch-state hook: data, error, loading and reload. Refetches when deps change. */
export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<State<T>>({ key: "", data: null, error: null });
  const [nonce, setNonce] = useState(0);
  const key = `${JSON.stringify(deps)}#${nonce}`;
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  useEffect(() => {
    let alive = true;
    fnRef.current().then(
      (data) => alive && setState({ key, data, error: null }),
      (e: Error) => alive && setState((s) => ({ key, data: s.data, error: e.message || "Request failed" })),
    );
    return () => {
      alive = false;
    };
  }, [key]);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((data: T) => setState((s) => ({ ...s, data })), []);
  return { data: state.data, error: state.key === key ? state.error : null, loading: state.key !== key, reload, setData };
}
