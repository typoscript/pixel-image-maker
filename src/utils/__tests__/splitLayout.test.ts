import { describe, expect, it } from 'vitest';
import { MAX_SPLIT_PANES } from '../../types';
import {
  assignPaneDocument,
  countSplitPanes,
  createInitialSplitLayout,
  listSplitDocumentIds,
  listSplitPanes,
  movePaneInLayout,
  removeDocumentFromLayout,
  removePaneFromLayout,
  splitPaneInLayout,
} from '../splitLayout';

describe('splitLayout', () => {
  it('creates splits, blocks duplicate documents, caps at MAX_SPLIT_PANES, and normalizes on close', () => {
    // Rejects splitting with the same document
    expect(createInitialSplitLayout('doc-1', 'doc-1', 'right')).toBeNull();

    let layout = createInitialSplitLayout('doc-1', 'doc-2', 'right')!;
    expect(countSplitPanes(layout.root)).toBe(2);

    // Rejects adding a duplicate document
    const firstPaneId = listSplitPanes(layout.root)[0]!.id;
    expect(splitPaneInLayout(layout, firstPaneId, 'doc-2', 'bottom')).toBe(layout);

    // Adds up to MAX_SPLIT_PANES unique panes
    for (let i = 3; i <= MAX_SPLIT_PANES + 2; i += 1) {
      const targetPane = listSplitPanes(layout.root)[0]!;
      layout = splitPaneInLayout(
        layout,
        targetPane.id,
        `doc-${i}`,
        i % 2 === 0 ? 'bottom' : 'right',
      );
    }
    expect(countSplitPanes(layout.root)).toBe(MAX_SPLIT_PANES);
    expect(listSplitDocumentIds(layout.root).size).toBe(MAX_SPLIT_PANES);

    // Reassigning a pane to another pane's document swaps them cleanly without duplicates
    const panesBeforeSwap = listSplitPanes(layout.root);
    const swapped = assignPaneDocument(
      layout,
      panesBeforeSwap[0]!.id,
      panesBeforeSwap[1]!.documentId,
    );
    expect(listSplitDocumentIds(swapped.root).size).toBe(MAX_SPLIT_PANES);

    // Closing back down to 1 pane exits split mode (returns layout: null)
    const collapsed = createInitialSplitLayout('doc-1', 'doc-2', 'left')!;
    const paneToClose = listSplitPanes(collapsed.root)[0]!.id;
    expect(removePaneFromLayout(collapsed, paneToClose).layout).toBeNull();
    expect(removeDocumentFromLayout(collapsed, 'doc-1')).toEqual({
      layout: null,
      fallbackDocumentId: 'doc-2',
    });
  });

  it('rearranges existing panes via movePaneInLayout without losing panes', () => {
    const base = createInitialSplitLayout('doc-1', 'doc-2', 'right')!;
    const panes = listSplitPanes(base.root);
    const threePanes = splitPaneInLayout(base, panes[1]!.id, 'doc-3', 'right');
    expect(countSplitPanes(threePanes.root)).toBe(3);

    const [p1, , p3] = listSplitPanes(threePanes.root);
    const moved = movePaneInLayout(threePanes, p3!.id, p1!.id, 'top');
    expect(countSplitPanes(moved.root)).toBe(3);
    expect(listSplitDocumentIds(moved.root)).toEqual(new Set(['doc-1', 'doc-2', 'doc-3']));
  });
});
