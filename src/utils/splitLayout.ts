/**
 * Pure layout tree helpers for multi-pane canvas splitting (up to 8 panes).
 * Supports equal-ratio horizontal/vertical splits (1:1, 1:1:1, 1:1:1:1),
 * nested layouts such as 2x2 grids and 1+2 combinations, duplicate-document
 * prevention, and drag-to-rearrange pane movement.
 * Keep this module framework-agnostic (zero React dependencies).
 */

import { MAX_SPLIT_PANES } from '../types';
import type {
  SplitDirection,
  SplitDropZone,
  SplitGroupNode,
  SplitLayout,
  SplitNode,
  SplitPaneLeaf,
} from '../types';

let nextSplitNodeCounter = 1;

function generateNodeId(prefix: 'pane' | 'split'): string {
  const id = `${prefix}-${nextSplitNodeCounter}`;
  nextSplitNodeCounter += 1;
  return id;
}

/**
 * Advances the internal split node ID counter past any IDs present in a restored
 * layout so subsequent split operations never collide with loaded IDs.
 */
export function syncSplitNodeCounterFromLayout(layout: SplitLayout | null): void {
  if (!layout) {
    return;
  }
  const visit = (node: SplitNode): void => {
    const match = /^(?:pane|split)-(\d+)$/.exec(node.id);
    if (match?.[1]) {
      const parsed = Number(match[1]);
      if (parsed >= nextSplitNodeCounter) {
        nextSplitNodeCounter = parsed + 1;
      }
    }
    if (node.type === 'split') {
      for (const child of node.children) {
        visit(child);
      }
    }
  };
  visit(layout.root);
}

function createPaneLeaf(documentId: string): SplitPaneLeaf {
  return {
    type: 'pane',
    id: generateNodeId('pane'),
    documentId,
  };
}

function zoneToDirection(zone: SplitDropZone): SplitDirection {
  return zone === 'left' || zone === 'right' ? 'horizontal' : 'vertical';
}

function isInsertBefore(zone: SplitDropZone): boolean {
  return zone === 'left' || zone === 'top';
}

/**
 * Counts the total number of leaf canvas panes in a split layout tree.
 */
export function countSplitPanes(node: SplitNode): number {
  if (node.type === 'pane') {
    return 1;
  }
  return node.children.reduce((total, child) => total + countSplitPanes(child), 0);
}

/**
 * Returns all leaf panes in visual depth-first order.
 */
export function listSplitPanes(node: SplitNode): SplitPaneLeaf[] {
  if (node.type === 'pane') {
    return [node];
  }
  const result: SplitPaneLeaf[] = [];
  for (const child of node.children) {
    result.push(...listSplitPanes(child));
  }
  return result;
}

/**
 * Collects the set of document IDs currently displayed in a split layout tree.
 */
export function listSplitDocumentIds(node: SplitNode): Set<string> {
  const ids = new Set<string>();
  for (const pane of listSplitPanes(node)) {
    ids.add(pane.documentId);
  }
  return ids;
}

/**
 * Finds a leaf pane by ID within a split tree.
 */
export function findSplitPane(node: SplitNode, paneId: string): SplitPaneLeaf | null {
  if (node.type === 'pane') {
    return node.id === paneId ? node : null;
  }
  for (const child of node.children) {
    const found = findSplitPane(child, paneId);
    if (found) {
      return found;
    }
  }
  return null;
}

/**
 * Finds the first leaf pane currently displaying `documentId`, if any.
 */
export function findPaneByDocumentId(
  node: SplitNode,
  documentId: string,
): SplitPaneLeaf | null {
  if (node.type === 'pane') {
    return node.documentId === documentId ? node : null;
  }
  for (const child of node.children) {
    const found = findPaneByDocumentId(child, documentId);
    if (found) {
      return found;
    }
  }
  return null;
}

/**
 * Normalizes a split tree by pruning empty groups, unwrapping single-child groups,
 * and flattening nested groups that share the same split direction so siblings
 * always share equal 1:1 / 1:1:1 / 1:1:1:1 proportions.
 */
function normalizeSplitNode(node: SplitNode): SplitNode | null {
  if (node.type === 'pane') {
    return node;
  }

  const normalizedChildren: SplitNode[] = [];
  for (const child of node.children) {
    const normalized = normalizeSplitNode(child);
    if (!normalized) {
      continue;
    }
    if (normalized.type === 'split' && normalized.direction === node.direction) {
      normalizedChildren.push(...normalized.children);
    } else {
      normalizedChildren.push(normalized);
    }
  }

  if (normalizedChildren.length === 0) {
    return null;
  }
  if (normalizedChildren.length === 1) {
    return normalizedChildren[0]!;
  }
  return {
    ...node,
    children: normalizedChildren,
  };
}

/**
 * Inserts a leaf pane relative to `targetPaneId` along `zone`, flattening into a
 * same-direction parent group so siblings stay equal (1:1:1, 1:1:1:1).
 */
function insertPaneRelativeToTarget(
  root: SplitNode,
  targetPaneId: string,
  paneToInsert: SplitPaneLeaf,
  zone: SplitDropZone,
): { root: SplitNode; inserted: boolean } {
  const direction = zoneToDirection(zone);
  const insertBefore = isInsertBefore(zone);
  let inserted = false;

  const walk = (node: SplitNode): SplitNode => {
    if (node.type === 'pane') {
      if (node.id !== targetPaneId) {
        return node;
      }
      inserted = true;
      return {
        type: 'split',
        id: generateNodeId('split'),
        direction,
        children: insertBefore ? [paneToInsert, node] : [node, paneToInsert],
      };
    }

    if (node.direction === direction) {
      const targetIndex = node.children.findIndex(
        (child) => child.type === 'pane' && child.id === targetPaneId,
      );
      if (targetIndex !== -1) {
        inserted = true;
        const nextChildren = [...node.children];
        const insertIndex = insertBefore ? targetIndex : targetIndex + 1;
        nextChildren.splice(insertIndex, 0, paneToInsert);
        return {
          ...node,
          children: nextChildren,
        };
      }
    }

    return {
      ...node,
      children: node.children.map(walk),
    };
  };

  const updated = walk(root);
  return {
    root: normalizeSplitNode(updated) ?? root,
    inserted,
  };
}

function prunePaneNode(node: SplitNode, paneId: string): SplitNode | null {
  if (node.type === 'pane') {
    return node.id === paneId ? null : node;
  }
  const nextChildren: SplitNode[] = [];
  for (const child of node.children) {
    const pruned = prunePaneNode(child, paneId);
    if (pruned) {
      nextChildren.push(pruned);
    }
  }
  if (nextChildren.length === 0) {
    return null;
  }
  return {
    ...node,
    children: nextChildren,
  };
}

/**
 * Creates a new 2-pane split layout from a single-canvas view.
 * Returns `null` if `baseDocumentId === droppedDocumentId` to prevent duplicates.
 */
export function createInitialSplitLayout(
  baseDocumentId: string,
  droppedDocumentId: string,
  zone: SplitDropZone,
): SplitLayout | null {
  if (baseDocumentId === droppedDocumentId) {
    return null;
  }

  const basePane = createPaneLeaf(baseDocumentId);
  const droppedPane = createPaneLeaf(droppedDocumentId);
  const direction = zoneToDirection(zone);
  const children: SplitNode[] = isInsertBefore(zone)
    ? [droppedPane, basePane]
    : [basePane, droppedPane];

  const root: SplitGroupNode = {
    type: 'split',
    id: generateNodeId('split'),
    direction,
    children,
  };

  return {
    root,
    activePaneId: droppedPane.id,
  };
}

/**
 * Updates the document assigned to a specific leaf pane and focuses that pane.
 * If another pane already displays `documentId`, focuses that existing pane instead
 * of creating a duplicate.
 */
export function assignPaneDocument(
  layout: SplitLayout,
  paneId: string,
  documentId: string,
): SplitLayout {
  const existingPane = findPaneByDocumentId(layout.root, documentId);
  if (existingPane && existingPane.id !== paneId) {
    return {
      ...layout,
      activePaneId: existingPane.id,
    };
  }

  const updateNode = (node: SplitNode): SplitNode => {
    if (node.type === 'pane') {
      return node.id === paneId ? { ...node, documentId } : node;
    }
    return {
      ...node,
      children: node.children.map(updateNode),
    };
  };

  return {
    root: updateNode(layout.root),
    activePaneId: paneId,
  };
}

/**
 * Splits a specific leaf pane along `zone` (flattening into its parent group when
 * the split axis matches for equal 1:1:1 / 1:1:1:1 layout, or nesting for 2x2 / 1+2).
 * Prevents adding a document that is already open in the split layout.
 * When `MAX_SPLIT_PANES` is reached, replaces the target pane's document instead.
 */
export function splitPaneInLayout(
  layout: SplitLayout,
  targetPaneId: string,
  droppedDocumentId: string,
  zone: SplitDropZone,
): SplitLayout {
  if (findPaneByDocumentId(layout.root, droppedDocumentId)) {
    return layout;
  }

  if (countSplitPanes(layout.root) >= MAX_SPLIT_PANES) {
    return assignPaneDocument(layout, targetPaneId, droppedDocumentId);
  }

  const newPane = createPaneLeaf(droppedDocumentId);
  const { root, inserted } = insertPaneRelativeToTarget(
    layout.root,
    targetPaneId,
    newPane,
    zone,
  );

  return {
    root,
    activePaneId: inserted ? newPane.id : layout.activePaneId,
  };
}

/**
 * Moves an existing split pane (`sourcePaneId`) to the specified edge (`zone`)
 * of another split pane (`targetPaneId`), rearranging the tree without changing
 * the total pane count (so max-capacity layouts can be freely reorganized).
 */
export function movePaneInLayout(
  layout: SplitLayout,
  sourcePaneId: string,
  targetPaneId: string,
  zone: SplitDropZone,
): SplitLayout {
  if (sourcePaneId === targetPaneId) {
    return layout;
  }

  const sourcePane = findSplitPane(layout.root, sourcePaneId);
  const targetPane = findSplitPane(layout.root, targetPaneId);
  if (!sourcePane || !targetPane) {
    return layout;
  }

  const pruned = prunePaneNode(layout.root, sourcePaneId);
  const normalizedWithoutSource = pruned ? normalizeSplitNode(pruned) : null;
  if (!normalizedWithoutSource) {
    return layout;
  }

  const { root, inserted } = insertPaneRelativeToTarget(
    normalizedWithoutSource,
    targetPaneId,
    sourcePane,
    zone,
  );

  return {
    root,
    activePaneId: inserted ? sourcePane.id : layout.activePaneId,
  };
}

/**
 * Removes a single leaf pane from the split layout.
 * Returns `layout: null` when only one pane remains (collapsing back to single view).
 */
export function removePaneFromLayout(
  layout: SplitLayout,
  paneId: string,
): { layout: SplitLayout | null; fallbackDocumentId: string | null } {
  const beforePanes = listSplitPanes(layout.root);
  const removedIndex = beforePanes.findIndex((pane) => pane.id === paneId);

  const prunedRoot = prunePaneNode(layout.root, paneId);
  const normalized = prunedRoot ? normalizeSplitNode(prunedRoot) : null;

  if (!normalized) {
    return { layout: null, fallbackDocumentId: null };
  }

  if (normalized.type === 'pane') {
    return {
      layout: null,
      fallbackDocumentId: normalized.documentId,
    };
  }

  const remainingPanes = listSplitPanes(normalized);
  const stillHasActive = remainingPanes.some((pane) => pane.id === layout.activePaneId);
  if (stillHasActive) {
    return {
      layout: { root: normalized, activePaneId: layout.activePaneId },
      fallbackDocumentId: null,
    };
  }

  const nextIndex = Math.max(0, Math.min(removedIndex, remainingPanes.length - 1));
  const nextActivePane = remainingPanes[nextIndex] ?? remainingPanes[0]!;
  return {
    layout: { root: normalized, activePaneId: nextActivePane.id },
    fallbackDocumentId: nextActivePane.documentId,
  };
}

/**
 * Removes all panes currently displaying `closedDocumentId` when a document tab is closed.
 * Returns `null` if fewer than 2 panes remain.
 */
export function removeDocumentFromLayout(
  layout: SplitLayout,
  closedDocumentId: string,
): { layout: SplitLayout | null; fallbackDocumentId: string | null } {
  const pruneDoc = (node: SplitNode): SplitNode | null => {
    if (node.type === 'pane') {
      return node.documentId === closedDocumentId ? null : node;
    }
    const nextChildren: SplitNode[] = [];
    for (const child of node.children) {
      const pruned = pruneDoc(child);
      if (pruned) {
        nextChildren.push(pruned);
      }
    }
    if (nextChildren.length === 0) {
      return null;
    }
    return {
      ...node,
      children: nextChildren,
    };
  };

  const pruned = pruneDoc(layout.root);
  const normalized = pruned ? normalizeSplitNode(pruned) : null;

  if (!normalized) {
    return { layout: null, fallbackDocumentId: null };
  }
  if (normalized.type === 'pane') {
    return { layout: null, fallbackDocumentId: normalized.documentId };
  }

  const remainingPanes = listSplitPanes(normalized);
  const activePane = remainingPanes.find((pane) => pane.id === layout.activePaneId);
  if (activePane) {
    return {
      layout: { root: normalized, activePaneId: activePane.id },
      fallbackDocumentId: null,
    };
  }

  const fallbackPane = remainingPanes[0]!;
  return {
    layout: { root: normalized, activePaneId: fallbackPane.id },
    fallbackDocumentId: fallbackPane.documentId,
  };
}

/**
 * Returns the previous or next pane in traversal order for `[` / `]` keyboard cycling.
 */
export function getAdjacentSplitPane(
  layout: SplitLayout,
  delta: -1 | 1,
): SplitPaneLeaf | null {
  const panes = listSplitPanes(layout.root);
  if (panes.length < 2) {
    return null;
  }
  const currentIndex = panes.findIndex((pane) => pane.id === layout.activePaneId);
  const safeIndex = currentIndex === -1 ? 0 : currentIndex;
  const nextIndex = (safeIndex + delta + panes.length) % panes.length;
  return panes[nextIndex] ?? null;
}
