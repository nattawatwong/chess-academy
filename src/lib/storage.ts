import { useCallback, useEffect, useState } from 'react';

const PREFIX = 'chess-academy:v1:';

export function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStore<T>(key: string, value: T) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage may be full or blocked */
  }
}

export function useStoredState<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    const fallback = typeof initial === 'function' ? (initial as () => T)() : initial;
    return readStore<T>(key, fallback);
  });
  useEffect(() => {
    writeStore(key, value);
  }, [key, value]);
  return [value, setValue] as const;
}

/** Cross-component store backed by localStorage + a window event. */
export function useSharedStore<T>(key: string, initial: T | (() => T)) {
  const getSnapshot = useCallback((): T => {
    const fallback = typeof initial === 'function' ? (initial as () => T)() : initial;
    return readStore<T>(key, fallback);
  }, [key, initial]);
  const [value, setValue] = useState<T>(getSnapshot);
  useEffect(() => {
    const eventName = `chess-academy-store:${key}`;
    const onChange = () => setValue(getSnapshot());
    window.addEventListener(eventName, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(eventName, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, [getSnapshot, key]);
  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = getSnapshot();
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
      writeStore(key, resolved);
      window.dispatchEvent(new Event(`chess-academy-store:${key}`));
      setValue(resolved);
    },
    [getSnapshot, key],
  );
  return [value, update] as const;
}
