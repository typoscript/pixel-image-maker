/**
 * Pure TypeScript `.pim.json` project serialization, runtime validation/sanitization,
 * and file download helpers (zero React dependencies).
 */

import { DEFAULT_ZOOM_INDEX, ZOOM_STEPS } from '../constants/editor';
import { normalizeHexColor } from '../engine/colorUtils';
import { triggerBlobDownload } from '../engine/exporters';
import { createLayerHistoryState } from '../engine/history';
import {
  LAYER_BLEND_MODES,
  MAX_FRAME_DURATION_MS,
  MAX_GRID_SIZE,
  MAX_SPLIT_PANES,
  MIN_FRAME_DURATION_MS,
  MIN_GRID_SIZE,
} from '../types';
import type {
  CanvasDocument,
  Layer,
  LayerBlendMode,
  LayerStack,
  PixelColor,
  SplitDirection,
  SplitLayout,
  SplitNode,
} from '../types';

export const PROJECT_FILE_FORMAT = 'pixel-image-maker-project' as const;
export const PROJECT_FILE_VERSION = 1 as const;
export const PROJECT_FILE_EXTENSION = '.pim.json';

export interface SerializedLayer {
  id: string;
  name: string;
  visible: boolean;
  alphaLock?: boolean;
  opacity: number;
  blendMode?: LayerBlendMode;
  pixels: PixelColor[];
}

export interface SerializedDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  activeLayerId: string;
  zoomIndex: number;
  frameDurationMs?: number;
  layers: SerializedLayer[];
}

export interface PixelProjectFile {
  format: typeof PROJECT_FILE_FORMAT;
  version: typeof PROJECT_FILE_VERSION;
  savedAt: string;
  activeDocumentId: string;
  documents: SerializedDocument[];
  splitLayout: SplitLayout | null;
}

export interface RestoredProjectData {
  documents: CanvasDocument[];
  activeDocumentId: string;
  splitLayout: SplitLayout | null;
  savedAt: string;
}

export type ParseProjectResult =
  | { ok: true; data: RestoredProjectData }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidGridDimension(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_GRID_SIZE &&
    value <= MAX_GRID_SIZE
  );
}

function clampOpacity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }
  return Math.max(0, Math.min(1, value));
}

function parseLayerBlendMode(value: unknown): LayerBlendMode {
  if (
    typeof value === 'string' &&
    (LAYER_BLEND_MODES as readonly string[]).includes(value)
  ) {
    return value as LayerBlendMode;
  }
  return 'normal';
}

function clampZoomIndex(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_ZOOM_INDEX;
  }
  return Math.max(0, Math.min(ZOOM_STEPS.length - 1, Math.round(value)));
}

function parseOptionalFrameDurationMs(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }
  return Math.max(
    MIN_FRAME_DURATION_MS,
    Math.min(MAX_FRAME_DURATION_MS, Math.round(value)),
  );
}

function sanitizeSplitNode(
  raw: unknown,
  validDocIds: ReadonlySet<string>,
  seenDocIds: Set<string>,
  seenPaneIds: Set<string>,
  paneCounter: { count: number },
): SplitNode | null {
  if (!isRecord(raw) || typeof raw.type !== 'string' || typeof raw.id !== 'string') {
    return null;
  }

  if (raw.type === 'pane') {
    if (paneCounter.count >= MAX_SPLIT_PANES) {
      return null;
    }
    const documentId = typeof raw.documentId === 'string' ? raw.documentId : '';
    if (!validDocIds.has(documentId) || seenDocIds.has(documentId)) {
      return null;
    }
    const paneId = raw.id.trim();
    if (!paneId || seenPaneIds.has(paneId)) {
      return null;
    }
    seenDocIds.add(documentId);
    seenPaneIds.add(paneId);
    paneCounter.count += 1;
    return {
      type: 'pane',
      id: paneId,
      documentId,
    };
  }

  if (raw.type === 'split') {
    const direction: SplitDirection | null =
      raw.direction === 'horizontal' || raw.direction === 'vertical'
        ? raw.direction
        : null;
    if (!direction || !Array.isArray(raw.children)) {
      return null;
    }

    const sanitizedChildren: SplitNode[] = [];
    for (const child of raw.children) {
      const sanitized = sanitizeSplitNode(
        child,
        validDocIds,
        seenDocIds,
        seenPaneIds,
        paneCounter,
      );
      if (!sanitized) {
        continue;
      }
      if (sanitized.type === 'split' && sanitized.direction === direction) {
        sanitizedChildren.push(...sanitized.children);
      } else {
        sanitizedChildren.push(sanitized);
      }
    }

    if (sanitizedChildren.length === 0) {
      return null;
    }
    if (sanitizedChildren.length === 1) {
      return sanitizedChildren[0]!;
    }
    return {
      type: 'split',
      id: raw.id.trim() || `split-${paneCounter.count}`,
      direction,
      children: sanitizedChildren,
    };
  }

  return null;
}

function sanitizeSplitLayout(
  raw: unknown,
  validDocIds: ReadonlySet<string>,
): SplitLayout | null {
  if (!isRecord(raw)) {
    return null;
  }
  const seenDocIds = new Set<string>();
  const seenPaneIds = new Set<string>();
  const paneCounter = { count: 0 };

  const root = sanitizeSplitNode(
    raw.root,
    validDocIds,
    seenDocIds,
    seenPaneIds,
    paneCounter,
  );
  if (!root || root.type === 'pane' || paneCounter.count < 2) {
    return null;
  }

  const rawActivePaneId =
    typeof raw.activePaneId === 'string' ? raw.activePaneId : '';
  const activePaneId = seenPaneIds.has(rawActivePaneId)
    ? rawActivePaneId
    : Array.from(seenPaneIds)[0]!;

  return {
    root,
    activePaneId,
  };
}

/**
 * Serializes the current workspace documents and split layout into a portable
 * versioned `PixelProjectFile` object.
 */
export function serializeWorkspaceToProject(
  documents: readonly CanvasDocument[],
  activeDocumentId: string,
  splitLayout: SplitLayout | null,
): PixelProjectFile {
  const serializedDocs: SerializedDocument[] = documents.map((doc) => {
    const stack = doc.history.present;
    return {
      id: doc.id,
      name: doc.name,
      width: stack.width,
      height: stack.height,
      activeLayerId: stack.activeLayerId,
      zoomIndex: doc.zoomIndex,
      ...(doc.frameDurationMs !== undefined
        ? { frameDurationMs: doc.frameDurationMs }
        : {}),
      layers: stack.layers.map((layer) => ({
        id: layer.id,
        name: layer.name,
        visible: layer.visible,
        alphaLock: layer.alphaLock,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        pixels: [...layer.buffer.pixels],
      })),
    };
  });

  return {
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    savedAt: new Date().toISOString(),
    activeDocumentId,
    documents: serializedDocs,
    splitLayout,
  };
}

/**
 * Validates and converts an unknown parsed JSON payload into live `CanvasDocument`
 * instances and an optional sanitized `SplitLayout`.
 */
export function parseProjectData(raw: unknown): ParseProjectResult {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Project file must contain a JSON object.' };
  }
  if (raw.format !== PROJECT_FILE_FORMAT) {
    return {
      ok: false,
      error: 'Unsupported file format. Please select a valid .pim.json project file.',
    };
  }
  if (raw.version !== PROJECT_FILE_VERSION) {
    return {
      ok: false,
      error: `Unsupported project version (${String(raw.version)}).`,
    };
  }
  if (!Array.isArray(raw.documents) || raw.documents.length === 0) {
    return { ok: false, error: 'Project file contains no canvas documents.' };
  }

  const restoredDocs: CanvasDocument[] = [];
  const usedDocIds = new Set<string>();

  for (let docIdx = 0; docIdx < raw.documents.length; docIdx += 1) {
    const rawDoc = raw.documents[docIdx];
    if (!isRecord(rawDoc)) {
      return { ok: false, error: `Document #${docIdx + 1} is invalid.` };
    }

    if (!isValidGridDimension(rawDoc.width) || !isValidGridDimension(rawDoc.height)) {
      return {
        ok: false,
        error: `Document #${docIdx + 1} has invalid grid dimensions (must be ${MIN_GRID_SIZE}-${MAX_GRID_SIZE}).`,
      };
    }

    const width = rawDoc.width;
    const height = rawDoc.height;
    const expectedPixelCount = width * height;

    if (!Array.isArray(rawDoc.layers) || rawDoc.layers.length === 0) {
      return { ok: false, error: `Document #${docIdx + 1} has no layers.` };
    }

    const rawId =
      typeof rawDoc.id === 'string' && rawDoc.id.trim()
        ? rawDoc.id.trim()
        : `doc-${docIdx + 1}`;
    const docId = usedDocIds.has(rawId) ? `doc-${docIdx + 1}-${usedDocIds.size + 1}` : rawId;
    usedDocIds.add(docId);

    const docName =
      typeof rawDoc.name === 'string' && rawDoc.name.trim()
        ? rawDoc.name.trim()
        : `Canvas ${docIdx + 1}`;

    const restoredLayers: Layer[] = [];
    const usedLayerIds = new Set<string>();

    for (let layerIdx = 0; layerIdx < rawDoc.layers.length; layerIdx += 1) {
      const rawLayer = rawDoc.layers[layerIdx];
      if (!isRecord(rawLayer) || !Array.isArray(rawLayer.pixels)) {
        return {
          ok: false,
          error: `Layer #${layerIdx + 1} in "${docName}" is invalid.`,
        };
      }
      if (rawLayer.pixels.length !== expectedPixelCount) {
        return {
          ok: false,
          error: `Layer #${layerIdx + 1} in "${docName}" pixel length does not match ${width}x${height}.`,
        };
      }

      const sanitizedPixels: PixelColor[] = new Array<PixelColor>(expectedPixelCount);
      for (let i = 0; i < expectedPixelCount; i += 1) {
        const cell = rawLayer.pixels[i];
        if (cell === null || cell === undefined) {
          sanitizedPixels[i] = null;
        } else if (typeof cell === 'string') {
          const normalized = normalizeHexColor(cell);
          sanitizedPixels[i] = normalized;
        } else {
          sanitizedPixels[i] = null;
        }
      }

      const rawLayerId =
        typeof rawLayer.id === 'string' && rawLayer.id.trim()
          ? rawLayer.id.trim()
          : `layer-${layerIdx + 1}`;
      const layerId = usedLayerIds.has(rawLayerId)
        ? `layer-${layerIdx + 1}-${usedLayerIds.size + 1}`
        : rawLayerId;
      usedLayerIds.add(layerId);

      const layerName =
        typeof rawLayer.name === 'string' && rawLayer.name.trim()
          ? rawLayer.name.trim()
          : `Layer ${layerIdx + 1}`;

      restoredLayers.push({
        id: layerId,
        name: layerName,
        visible: typeof rawLayer.visible === 'boolean' ? rawLayer.visible : true,
        alphaLock: typeof rawLayer.alphaLock === 'boolean' ? rawLayer.alphaLock : false,
        opacity: clampOpacity(rawLayer.opacity),
        blendMode: parseLayerBlendMode(rawLayer.blendMode),
        buffer: {
          width,
          height,
          pixels: sanitizedPixels,
        },
      });
    }

    const rawActiveLayerId =
      typeof rawDoc.activeLayerId === 'string' ? rawDoc.activeLayerId : '';
    const activeLayerId = usedLayerIds.has(rawActiveLayerId)
      ? rawActiveLayerId
      : restoredLayers[restoredLayers.length - 1]!.id;

    const stack: LayerStack = {
      width,
      height,
      layers: restoredLayers,
      activeLayerId,
    };

    const frameDurationMs = parseOptionalFrameDurationMs(rawDoc.frameDurationMs);
    restoredDocs.push({
      id: docId,
      name: docName,
      history: createLayerHistoryState(stack),
      zoomIndex: clampZoomIndex(rawDoc.zoomIndex),
      ...(frameDurationMs !== undefined ? { frameDurationMs } : {}),
    });
  }

  const rawActiveDocId =
    typeof raw.activeDocumentId === 'string' ? raw.activeDocumentId : '';
  const activeDocumentId = usedDocIds.has(rawActiveDocId)
    ? rawActiveDocId
    : restoredDocs[0]!.id;

  const splitLayout = sanitizeSplitLayout(raw.splitLayout, usedDocIds);
  const savedAt =
    typeof raw.savedAt === 'string' ? raw.savedAt : new Date().toISOString();

  return {
    ok: true,
    data: {
      documents: restoredDocs,
      activeDocumentId,
      splitLayout,
      savedAt,
    },
  };
}

/**
 * Parses and validates a raw `.pim.json` text string.
 */
export function parseProjectJson(jsonText: string): ParseProjectResult {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    return parseProjectData(parsed);
  } catch {
    return {
      ok: false,
      error: 'Failed to parse project file. The file is not valid JSON.',
    };
  }
}

/**
 * Downloads a serialized `PixelProjectFile` as `<name>.pim.json`.
 */
export function downloadProjectFile(
  project: PixelProjectFile,
  baseFilename: string = 'pixel-project',
): void {
  const cleaned =
    baseFilename
      .trim()
      .replace(/\.pim\.json$/i, '')
      .replace(/\.json$/i, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'pixel-project';
  const filename = `${cleaned}${PROJECT_FILE_EXTENSION}`;
  const blob = new Blob([JSON.stringify(project, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerBlobDownload(blob, filename);
}
