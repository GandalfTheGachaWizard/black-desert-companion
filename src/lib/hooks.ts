import { useEffect, useRef, useState } from "react";

/** Re-render every `ms` and return Date.now() (drives countdowns). */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export interface AsyncState<T> { data: T | undefined; loading: boolean; error: string | null; reload: (force?: boolean) => void }

/** Load async data with reload(force) support; stale results from older calls are ignored. */
export function useAsync<T>(fn: (force: boolean) => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const run = (force = false) => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    fn(force)
      .then((d) => id === seq.current && setData(d))
      .catch((e) => id === seq.current && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => id === seq.current && setLoading(false));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => run(false), deps);
  return { data, loading, error, reload: run };
}

export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
