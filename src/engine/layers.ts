/**
 * Pure TypeScript multi-layer stack management and compositing engine.
 * Supports creating, duplicating, deleting, renaming, reordering, toggling visibility,
 * adjusting opacity, resizing, merging, and Porter-Duff compositing of pixel layers.
 */

import { LAYER_BLEND_MODES } from '../types';
import type {
  GridDimensions,
  Layer,
  LayerBlendMode,
  LayerStack,
  PixelBuffer,
  ResizeAnchor,
} from '../types';
import { compositeLayerList, compositeLayers } from './layerCompositor';
import {
  arePixelBuffersEqual,
  clampGridSize,
  clearPixelBuffer,
  clonePixelBuffer,
  createPixelBuffer,
  cropPixelBuffer,
  resizePixelBuffer,
} from './pixelBuffer';
import type { CropRect } from './pixelBuffer';

export {
  blendChannelValue,
  compositeLayerList,
  compositeLayerListWithAlpha,
  compositeLayers,
} from './layerCompositor';
export type { CompositedLayerSurface } from './layerCompositor';

let nextLayerCounter = 1;

function generateLayerId(): string {
  const id = `layer-${nextLayerCounter}`;
  nextLayerCounter += 1;
  return id;
}

function clampOpacity(opacity: number): number {
  if (!Number.isFinite(opacity)) {
    return 1;
  }
  return Math.max(0, Math.min(1, Math.round(opacity * 100) / 100));
}

function updateLayerById(
  stack: LayerStack,
  layerId: string,
  updater: (layer: Layer) => Layer,
): LayerStack {
  let changed = false;
  const nextLayers = stack.layers.map((layer) => {
    if (layer.id !== layerId) {
      return layer;
    }
    const updated = updater(layer);
    if (updated !== layer) {
      changed = true;
    }
    return updated;
  });

  return changed ? { ...stack, layers: nextLayers } : stack;
}

function generateNextLayerName(layers: readonly Layer[]): string {
  const existingNames = new Set(layers.map((layer) => layer.name.trim().toLowerCase()));
  let number = layers.length + 1;
  while (existingNames.has(`layer ${number}`)) {
    number += 1;
  }
  return `Layer ${number}`;
}

/**
 * Creates a single transparent (or pre-filled) layer with the given dimensions.
 */
export function createLayer(
  width: number,
  height: number,
  name: string = 'Layer 1',
  buffer?: PixelBuffer,
  id?: string,
): Layer {
  const clampedWidth = clampGridSize(width);
  const clampedHeight = clampGridSize(height);
  const layerBuffer = buffer
    ? buffer.width === clampedWidth && buffer.height === clampedHeight
      ? clonePixelBuffer(buffer)
      : resizePixelBuffer(buffer, { width: clampedWidth, height: clampedHeight })
    : createPixelBuffer(clampedWidth, clampedHeight, null);

  return {
    id: id ?? generateLayerId(),
    name: name.trim() || 'Layer',
    visible: true,
    alphaLock: false,
    opacity: 1,
    blendMode: 'normal',
    buffer: layerBuffer,
  };
}

/**
 * Initializes a `LayerStack` with a single layer of the requested dimensions.
 */
export function createLayerStack(
  width: number,
  height: number,
  initialLayerName: string = 'Layer 1',
  initialBuffer?: PixelBuffer,
): LayerStack {
  const clampedWidth = clampGridSize(width);
  const clampedHeight = clampGridSize(height);
  const baseLayer = createLayer(clampedWidth, clampedHeight, initialLayerName, initialBuffer);

  return {
    width: clampedWidth,
    height: clampedHeight,
    layers: [baseLayer],
    activeLayerId: baseLayer.id,
  };
}

/**
 * Deeply clones a single `Layer`.
 */
export function cloneLayer(layer: Layer): Layer {
  return {
    id: layer.id,
    name: layer.name,
    visible: layer.visible,
    alphaLock: layer.alphaLock,
    opacity: layer.opacity,
    blendMode: layer.blendMode,
    buffer: clonePixelBuffer(layer.buffer),
  };
}

/**
 * Deeply clones a `LayerStack` snapshot.
 */
export function cloneLayerStack(stack: LayerStack): LayerStack {
  return {
    width: stack.width,
    height: stack.height,
    layers: stack.layers.map(cloneLayer),
    activeLayerId: stack.activeLayerId,
  };
}

/**
 * Checks whether two `LayerStack` snapshots are identical.
 */
export function areLayerStacksEqual(a: LayerStack, b: LayerStack): boolean {
  if (a === b) {
    return true;
  }
  if (
    a.width !== b.width ||
    a.height !== b.height ||
    a.activeLayerId !== b.activeLayerId ||
    a.layers.length !== b.layers.length
  ) {
    return false;
  }

  for (let i = 0; i < a.layers.length; i += 1) {
    const layerA = a.layers[i];
    const layerB = b.layers[i];
    if (!layerA || !layerB) {
      return false;
    }
    if (
      layerA.id !== layerB.id ||
      layerA.name !== layerB.name ||
      layerA.visible !== layerB.visible ||
      layerA.alphaLock !== layerB.alphaLock ||
      layerA.opacity !== layerB.opacity ||
      layerA.blendMode !== layerB.blendMode ||
      !arePixelBuffersEqual(layerA.buffer, layerB.buffer)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Returns the index of the currently active layer (falling back to the top layer).
 */
export function getActiveLayerIndex(stack: LayerStack): number {
  const index = stack.layers.findIndex((layer) => layer.id === stack.activeLayerId);
  return index >= 0 ? index : Math.max(0, stack.layers.length - 1);
}

/**
 * Returns the currently active `Layer`.
 */
export function getActiveLayer(stack: LayerStack): Layer {
  const index = getActiveLayerIndex(stack);
  const layer = stack.layers[index];
  if (!layer) {
    throw new Error('Layer stack cannot be empty.');
  }
  return layer;
}

/**
 * Replaces the pixel buffer of the active layer while structurally sharing all other layers.
 */
export function updateActiveLayerBuffer(
  stack: LayerStack,
  nextBuffer: PixelBuffer,
): LayerStack {
  const activeIndex = getActiveLayerIndex(stack);
  const current = stack.layers[activeIndex];
  if (!current || arePixelBuffersEqual(current.buffer, nextBuffer)) {
    return stack;
  }

  const nextLayers = stack.layers.map((layer, index) =>
    index === activeIndex ? { ...layer, buffer: clonePixelBuffer(nextBuffer) } : layer,
  );

  return {
    ...stack,
    layers: nextLayers,
  };
}

/**
 * Clears all pixels on the active layer back to transparent (`null`).
 */
export function clearActiveLayer(stack: LayerStack): LayerStack {
  const active = getActiveLayer(stack);
  return updateActiveLayerBuffer(stack, clearPixelBuffer(active.buffer));
}

/**
 * Adds a new layer directly above the active layer and selects it.
 */
export function addLayer(
  stack: LayerStack,
  name?: string,
  initialBuffer?: PixelBuffer,
): LayerStack {
  const activeIndex = getActiveLayerIndex(stack);
  const layerName = name?.trim() || generateNextLayerName(stack.layers);
  const nextLayer = createLayer(stack.width, stack.height, layerName, initialBuffer);

  const nextLayers = [
    ...stack.layers.slice(0, activeIndex + 1),
    nextLayer,
    ...stack.layers.slice(activeIndex + 1),
  ];

  return {
    ...stack,
    layers: nextLayers,
    activeLayerId: nextLayer.id,
  };
}

/**
 * Duplicates a layer directly above the source layer and selects the copy.
 */
export function duplicateLayer(stack: LayerStack, layerId: string): LayerStack {
  const index = stack.layers.findIndex((layer) => layer.id === layerId);
  if (index < 0) {
    return stack;
  }

  const source = stack.layers[index];
  if (!source) {
    return stack;
  }

  const copy: Layer = {
    id: generateLayerId(),
    name: `${source.name} Copy`,
    visible: source.visible,
    alphaLock: source.alphaLock,
    opacity: source.opacity,
    blendMode: source.blendMode,
    buffer: clonePixelBuffer(source.buffer),
  };

  const nextLayers = [
    ...stack.layers.slice(0, index + 1),
    copy,
    ...stack.layers.slice(index + 1),
  ];

  return {
    ...stack,
    layers: nextLayers,
    activeLayerId: copy.id,
  };
}

/**
 * Deletes a layer by ID. Always preserves at least one layer in the stack.
 */
export function deleteLayer(stack: LayerStack, layerId: string): LayerStack {
  if (stack.layers.length <= 1) {
    return stack;
  }

  const index = stack.layers.findIndex((layer) => layer.id === layerId);
  if (index < 0) {
    return stack;
  }

  const nextLayers = stack.layers.filter((layer) => layer.id !== layerId);
  let nextActiveId = stack.activeLayerId;

  if (stack.activeLayerId === layerId) {
    const fallbackIndex = Math.min(index, nextLayers.length - 1);
    nextActiveId = nextLayers[fallbackIndex]?.id ?? nextLayers[0]?.id ?? '';
  }

  return {
    ...stack,
    layers: nextLayers,
    activeLayerId: nextActiveId,
  };
}

/**
 * Selects a layer by ID as the active drawing layer.
 */
export function selectLayer(stack: LayerStack, layerId: string): LayerStack {
  if (
    stack.activeLayerId === layerId ||
    !stack.layers.some((layer) => layer.id === layerId)
  ) {
    return stack;
  }
  return {
    ...stack,
    activeLayerId: layerId,
  };
}

/**
 * Renames a layer by ID.
 */
export function renameLayer(
  stack: LayerStack,
  layerId: string,
  nextName: string,
): LayerStack {
  const trimmed = nextName.trim();
  if (!trimmed) {
    return stack;
  }
  return updateLayerById(stack, layerId, (layer) =>
    layer.name === trimmed ? layer : { ...layer, name: trimmed },
  );
}

/**
 * Sets a layer's visibility flag.
 */
export function setLayerVisibility(
  stack: LayerStack,
  layerId: string,
  visible: boolean,
): LayerStack {
  return updateLayerById(stack, layerId, (layer) =>
    layer.visible === visible ? layer : { ...layer, visible },
  );
}

/**
 * Sets a layer's alpha-lock flag (protecting transparent pixels from edits).
 */
export function setLayerAlphaLock(
  stack: LayerStack,
  layerId: string,
  alphaLock: boolean,
): LayerStack {
  return updateLayerById(stack, layerId, (layer) =>
    layer.alphaLock === alphaLock ? layer : { ...layer, alphaLock },
  );
}

/**
 * Toggles Photoshop-style Solo visibility (`Alt+Click` on eye icon):
 * - If `layerId` is already the sole visible layer, makes all layers visible.
 * - Otherwise hides every layer except `layerId` (and ensures `layerId` is visible).
 */
export function soloLayerVisibility(stack: LayerStack, layerId: string): LayerStack {
  const target = stack.layers.find((layer) => layer.id === layerId);
  if (!target) {
    return stack;
  }

  if (stack.layers.length <= 1) {
    return target.visible ? stack : setLayerVisibility(stack, layerId, true);
  }

  const isAlreadySolo =
    target.visible &&
    stack.layers.every((layer) => layer.id === layerId || !layer.visible);

  const nextLayers = stack.layers.map((layer) => {
    const nextVisible = isAlreadySolo ? true : layer.id === layerId;
    return layer.visible === nextVisible ? layer : { ...layer, visible: nextVisible };
  });

  return {
    ...stack,
    layers: nextLayers,
  };
}

/**
 * Sets a layer's opacity (`0..1`).
 */
export function setLayerOpacity(
  stack: LayerStack,
  layerId: string,
  opacity: number,
): LayerStack {
  const clamped = clampOpacity(opacity);
  return updateLayerById(stack, layerId, (layer) =>
    layer.opacity === clamped ? layer : { ...layer, opacity: clamped },
  );
}

/**
 * Updates the blend mode (`normal`, `multiply`, `screen`, `overlay`, `add`) of a layer.
 */
export function setLayerBlendMode(
  stack: LayerStack,
  layerId: string,
  blendMode: LayerBlendMode,
): LayerStack {
  if (!LAYER_BLEND_MODES.includes(blendMode)) {
    return stack;
  }
  return updateLayerById(stack, layerId, (layer) =>
    layer.blendMode === blendMode ? layer : { ...layer, blendMode },
  );
}

/**
 * Moves a layer one step up (toward the top of the stack) or down (toward the bottom).
 */
export function moveLayer(
  stack: LayerStack,
  layerId: string,
  direction: 'up' | 'down',
): LayerStack {
  const index = stack.layers.findIndex((layer) => layer.id === layerId);
  if (index < 0) {
    return stack;
  }

  const targetIndex = direction === 'up' ? index + 1 : index - 1;
  if (targetIndex < 0 || targetIndex >= stack.layers.length) {
    return stack;
  }

  const nextLayers = [...stack.layers];
  const movingLayer = nextLayers[index];
  const swappedLayer = nextLayers[targetIndex];
  if (!movingLayer || !swappedLayer) {
    return stack;
  }

  nextLayers[index] = swappedLayer;
  nextLayers[targetIndex] = movingLayer;

  return {
    ...stack,
    layers: nextLayers,
  };
}

/**
 * Reorders `sourceLayerId` directly `above` (higher z-order) or `below` (lower z-order)
 * `targetLayerId` within `stack.layers` (where index `0` is bottom and `length - 1` is top).
 */
export function reorderLayer(
  stack: LayerStack,
  sourceLayerId: string,
  targetLayerId: string,
  position: 'above' | 'below',
): LayerStack {
  if (sourceLayerId === targetLayerId) {
    return stack;
  }

  const sourceIndex = stack.layers.findIndex((layer) => layer.id === sourceLayerId);
  const targetIndex = stack.layers.findIndex((layer) => layer.id === targetLayerId);
  if (sourceIndex < 0 || targetIndex < 0) {
    return stack;
  }

  const movingLayer = stack.layers[sourceIndex];
  if (!movingLayer) {
    return stack;
  }

  const remaining = stack.layers.filter((_, index) => index !== sourceIndex);
  const adjustedTargetIndex =
    sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;
  const insertIndex =
    position === 'above' ? adjustedTargetIndex + 1 : adjustedTargetIndex;

  if (insertIndex === sourceIndex) {
    return stack;
  }

  const nextLayers = [
    ...remaining.slice(0, insertIndex),
    movingLayer,
    ...remaining.slice(insertIndex),
  ];

  return {
    ...stack,
    layers: nextLayers,
  };
}

/**
 * Resizes every layer in the stack to the requested dimensions while preserving pixel data.
 */
export function resizeLayerStack(
  stack: LayerStack,
  dimensions: GridDimensions,
  anchor: ResizeAnchor = 'top-left',
): LayerStack {
  const nextWidth = clampGridSize(dimensions.width);
  const nextHeight = clampGridSize(dimensions.height);

  if (nextWidth === stack.width && nextHeight === stack.height) {
    return stack;
  }

  return {
    ...stack,
    width: nextWidth,
    height: nextHeight,
    layers: stack.layers.map((layer) => ({
      ...layer,
      buffer: resizePixelBuffer(
        layer.buffer,
        { width: nextWidth, height: nextHeight },
        anchor,
      ),
    })),
  };
}

/**
 * Crops every layer in `stack` to the specified integer rectangle, enforcing supported
 * grid bounds (`8x8`–`100x100`).
 */
export function cropLayerStack(stack: LayerStack, rect: CropRect): LayerStack {
  const nextWidth = clampGridSize(Math.max(1, Math.trunc(rect.width)));
  const nextHeight = clampGridSize(Math.max(1, Math.trunc(rect.height)));

  if (
    Math.trunc(rect.x) === 0 &&
    Math.trunc(rect.y) === 0 &&
    nextWidth === stack.width &&
    nextHeight === stack.height
  ) {
    return stack;
  }

  return {
    ...stack,
    width: nextWidth,
    height: nextHeight,
    layers: stack.layers.map((layer) => ({
      ...layer,
      buffer: cropPixelBuffer(layer.buffer, rect),
    })),
  };
}

/**
 * Merges a layer into the layer directly beneath it (`index - 1`) and selects the merged layer.
 */
export function mergeLayerDown(stack: LayerStack, layerId: string): LayerStack {
  const index = stack.layers.findIndex((layer) => layer.id === layerId);
  if (index <= 0) {
    return stack;
  }

  const lower = stack.layers[index - 1];
  const upper = stack.layers[index];
  if (!lower || !upper) {
    return stack;
  }

  const mergedBuffer = compositeLayerList([lower, upper], stack.width, stack.height);
  const mergedLayer: Layer = {
    id: lower.id,
    name: lower.name,
    visible: true,
    alphaLock: lower.alphaLock,
    opacity: 1,
    blendMode: lower.blendMode,
    buffer: mergedBuffer,
  };

  const nextLayers = [
    ...stack.layers.slice(0, index - 1),
    mergedLayer,
    ...stack.layers.slice(index + 1),
  ];

  return {
    ...stack,
    layers: nextLayers,
    activeLayerId: mergedLayer.id,
  };
}

/**
 * Flattens all visible layers into a single opaque layer.
 */
export function flattenVisibleLayers(stack: LayerStack): LayerStack {
  if (stack.layers.length <= 1) {
    return stack;
  }

  const mergedBuffer = compositeLayers(stack);
  const flattened = createLayer(stack.width, stack.height, 'Merged', mergedBuffer);

  return {
    ...stack,
    layers: [flattened],
    activeLayerId: flattened.id,
  };
}
