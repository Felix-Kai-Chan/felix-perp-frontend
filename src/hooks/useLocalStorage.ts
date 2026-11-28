import { useCallback, useEffect, useState } from 'react';

/**
 * Persisted state backed by localStorage.
 * Falls back to in-memory state when storage is unavailable (private mode).
 */
export function useLocalStorage<T extends string>(
  key: string,
  fallback: T,
  isValid: (value: string | null) => value is T,
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === 'undefined') return fallback;
    const stored = window.localStorage.getItem(key);
    return isValid(stored) ? stored : fallback;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage failures; the session keeps working in memory.
    }
  }, [key, value]);

  const update = useCallback((next: T) => setValue(next), []);

  return [value, update];
}
