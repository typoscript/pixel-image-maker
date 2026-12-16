/**
 * SSR-safe, exception-resilient `window.localStorage` helpers shared across
 * hooks and components (zero React dependencies).
 */

/**
 * Safely reads a string value from `localStorage`.
 * Returns `null` when unavailable, missing, or blocked by storage restrictions.
 */
export function readLocalStorageItem(key: string): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Safely writes a string value to `localStorage`, ignoring quota or private-mode errors.
 */
export function writeLocalStorageItem(key: string, value: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

/**
 * Safely reads and validates a JSON-serialized value from `localStorage`.
 * Returns `fallback` when missing, malformed, or rejected by `parse`.
 */
export function readLocalStorageJson<T>(
  key: string,
  fallback: T,
  parse: (raw: unknown) => T | null,
): T {
  const raw = readLocalStorageItem(key);
  if (raw === null) {
    return fallback;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = parse(parsed);
    return validated !== null ? validated : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Safely JSON-serializes and writes a value to `localStorage`.
 */
export function writeLocalStorageJson(key: string, value: unknown): void {
  try {
    writeLocalStorageItem(key, JSON.stringify(value));
  } catch {
    // Ignore serialization or storage errors.
  }
}
