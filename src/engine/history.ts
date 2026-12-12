/**
 * Pure TypeScript immutable undo/redo history management for both `PixelBuffer`
 * and multi-layer `LayerStack` snapshots.
 */

import type {
  HistoryStack,
  HistoryState,
  LayerHistoryState,
  LayerStack,
  PixelBuffer,
} from '../types';
import { areLayerStacksEqual, cloneLayerStack } from './layers';
import { arePixelBuffersEqual, clonePixelBuffer } from './pixelBuffer';

/** Default maximum number of undo snapshots retained in memory. */
export const DEFAULT_MAX_HISTORY_ENTRIES = 50;

function normalizeMaxEntries(maxEntries: number): number {
  if (!Number.isFinite(maxEntries)) {
    return DEFAULT_MAX_HISTORY_ENTRIES;
  }
  return Math.max(1, Math.floor(maxEntries));
}

function createGenericHistory<T>(
  initial: T,
  clone: (value: T) => T,
  maxEntries: number,
): HistoryStack<T> {
  return {
    past: [],
    present: clone(initial),
    future: [],
    maxEntries: normalizeMaxEntries(maxEntries),
  };
}

function pushGenericHistory<T>(
  state: HistoryStack<T>,
  next: T,
  clone: (value: T) => T,
  isEqual: (a: T, b: T) => boolean,
): HistoryStack<T> {
  if (isEqual(state.present, next)) {
    return state;
  }

  const maxEntries = normalizeMaxEntries(state.maxEntries);
  const appendedPast = [...state.past, clone(state.present)];
  const trimmedPast =
    appendedPast.length > maxEntries
      ? appendedPast.slice(appendedPast.length - maxEntries)
      : appendedPast;

  return {
    past: trimmedPast,
    present: clone(next),
    future: [],
    maxEntries,
  };
}

function undoGenericHistory<T>(
  state: HistoryStack<T>,
  clone: (value: T) => T,
): HistoryStack<T> {
  if (state.past.length === 0) {
    return state;
  }

  const maxEntries = normalizeMaxEntries(state.maxEntries);
  const previous = state.past[state.past.length - 1];
  if (!previous) {
    return state;
  }

  const nextPast = state.past.slice(0, -1);
  const nextFuture = [clone(state.present), ...state.future].slice(0, maxEntries);

  return {
    past: nextPast,
    present: clone(previous),
    future: nextFuture,
    maxEntries,
  };
}

function redoGenericHistory<T>(
  state: HistoryStack<T>,
  clone: (value: T) => T,
): HistoryStack<T> {
  if (state.future.length === 0) {
    return state;
  }

  const maxEntries = normalizeMaxEntries(state.maxEntries);
  const next = state.future[0];
  if (!next) {
    return state;
  }

  const appendedPast = [...state.past, clone(state.present)];
  const nextPast =
    appendedPast.length > maxEntries
      ? appendedPast.slice(appendedPast.length - maxEntries)
      : appendedPast;
  const nextFuture = state.future.slice(1);

  return {
    past: nextPast,
    present: clone(next),
    future: nextFuture,
    maxEntries,
  };
}

// --- Single PixelBuffer History ---

export function createHistoryState(
  initialBuffer: PixelBuffer,
  maxEntries: number = DEFAULT_MAX_HISTORY_ENTRIES,
): HistoryState {
  return createGenericHistory(initialBuffer, clonePixelBuffer, maxEntries);
}

export function pushHistorySnapshot(
  state: HistoryState,
  nextBuffer: PixelBuffer,
): HistoryState {
  return pushGenericHistory(state, nextBuffer, clonePixelBuffer, arePixelBuffersEqual);
}

export function undoHistory(state: HistoryState): HistoryState {
  return undoGenericHistory(state, clonePixelBuffer);
}

export function redoHistory(state: HistoryState): HistoryState {
  return redoGenericHistory(state, clonePixelBuffer);
}

export function resetHistory(
  state: HistoryState,
  nextBuffer: PixelBuffer = state.present,
): HistoryState {
  return createHistoryState(nextBuffer, state.maxEntries);
}

// --- Multi-Layer Stack History ---

export function createLayerHistoryState(
  initialStack: LayerStack,
  maxEntries: number = DEFAULT_MAX_HISTORY_ENTRIES,
): LayerHistoryState {
  return createGenericHistory(initialStack, cloneLayerStack, maxEntries);
}

export function pushLayerHistorySnapshot(
  state: LayerHistoryState,
  nextStack: LayerStack,
): LayerHistoryState {
  return pushGenericHistory(state, nextStack, cloneLayerStack, areLayerStacksEqual);
}

export function undoLayerHistory(state: LayerHistoryState): LayerHistoryState {
  return undoGenericHistory(state, cloneLayerStack);
}

export function redoLayerHistory(state: LayerHistoryState): LayerHistoryState {
  return redoGenericHistory(state, cloneLayerStack);
}

/**
 * Returns whether an undo operation can be performed on any history stack.
 */
export function canUndo<T>(state: HistoryStack<T>): boolean {
  return state.past.length > 0;
}

/**
 * Returns whether a redo operation can be performed on any history stack.
 */
export function canRedo<T>(state: HistoryStack<T>): boolean {
  return state.future.length > 0;
}
