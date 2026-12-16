import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readLocalStorageItem,
  readLocalStorageJson,
  writeLocalStorageItem,
  writeLocalStorageJson,
} from '../localStorage';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('localStorage helpers', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads and writes plain string values safely', () => {
    expect(readLocalStorageItem('theme')).toBeNull();
    writeLocalStorageItem('theme', 'light');
    expect(readLocalStorageItem('theme')).toBe('light');
  });

  it('reads, validates, and writes JSON payloads with fallback handling', () => {
    const parseNumbers = (raw: unknown): number[] | null =>
      Array.isArray(raw) && raw.every((item) => typeof item === 'number')
        ? raw
        : null;

    expect(readLocalStorageJson('nums', [1, 2], parseNumbers)).toEqual([1, 2]);

    writeLocalStorageJson('nums', [10, 20, 30]);
    expect(readLocalStorageJson('nums', [1, 2], parseNumbers)).toEqual([10, 20, 30]);

    writeLocalStorageItem('nums', '{not valid json');
    expect(readLocalStorageJson('nums', [1, 2], parseNumbers)).toEqual([1, 2]);

    writeLocalStorageJson('nums', ['bad']);
    expect(readLocalStorageJson('nums', [1, 2], parseNumbers)).toEqual([1, 2]);
  });

  it('degrades gracefully when localStorage throws or window is unavailable', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem() {
          throw new Error('blocked');
        },
        setItem() {
          throw new Error('quota');
        },
      },
    });

    expect(readLocalStorageItem('key')).toBeNull();
    expect(() => writeLocalStorageItem('key', 'val')).not.toThrow();
    expect(readLocalStorageJson('key', 'fallback', () => 'ok')).toBe('fallback');
    expect(() => writeLocalStorageJson('key', { a: 1 })).not.toThrow();

    vi.stubGlobal('window', undefined);
    expect(readLocalStorageItem('key')).toBeNull();
    expect(() => writeLocalStorageItem('key', 'val')).not.toThrow();
  });
});
