import { useState } from 'react';
import type { DragEvent } from 'react';
import type { CanvasDocument } from '../types';
import { InlineEditableText } from './InlineEditableText';
import { CopyIcon } from './icons';

export const TAB_DRAG_MIME = 'application/x-pixel-image-maker-tab';

export interface DocumentTabBarProps {
  documents: readonly CanvasDocument[];
  activeDocumentId: string;
  onSelectDocument: (documentId: string) => void;
  onCreateDocument: () => void;
  onDuplicateDocument: (documentId: string) => void;
  onCloseDocument: (documentId: string) => void;
  onRenameDocument: (documentId: string, nextName: string) => void;
  onReorderDocuments: (
    sourceDocumentId: string,
    targetDocumentId: string,
    position: 'before' | 'after',
  ) => void;
  onTabDragStart?: (documentId: string) => void;
  onTabDragEnd?: () => void;
}

interface DropIndicator {
  docId: string;
  position: 'before' | 'after';
}

/**
 * Horizontal document tab bar positioned directly above the canvas viewport.
 * Supports switching tabs, double-clicking to rename, drag-and-drop reordering,
 * closing tabs, and creating new canvases.
 */
export function DocumentTabBar({
  documents,
  activeDocumentId,
  onSelectDocument,
  onCreateDocument,
  onDuplicateDocument,
  onCloseDocument,
  onRenameDocument,
  onReorderDocuments,
  onTabDragStart,
  onTabDragEnd,
}: DocumentTabBarProps) {
  const [draggedDocId, setDraggedDocId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);

  const canCloseTabs = documents.length > 1;

  const clearDragState = (): void => {
    setDraggedDocId(null);
    setDropIndicator(null);
    onTabDragEnd?.();
  };

  const handleDragStart = (
    event: DragEvent<HTMLDivElement>,
    docId: string,
  ): void => {
    if (
      event.target instanceof HTMLElement &&
      event.target.closest('input, button')
    ) {
      event.preventDefault();
      return;
    }

    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(TAB_DRAG_MIME, docId);
    event.dataTransfer.setData('text/plain', docId);
    setDraggedDocId(docId);
    onTabDragStart?.(docId);
  };

  const handleDragOver = (
    event: DragEvent<HTMLDivElement>,
    targetDocId: string,
  ): void => {
    if (!draggedDocId || draggedDocId === targetDocId) {
      if (dropIndicator?.docId === targetDocId) {
        setDropIndicator(null);
      }
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';

    const rect = event.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      event.clientX < rect.left + rect.width / 2 ? 'before' : 'after';

    if (
      dropIndicator?.docId !== targetDocId ||
      dropIndicator.position !== position
    ) {
      setDropIndicator({ docId: targetDocId, position });
    }
  };

  const handleDrop = (
    event: DragEvent<HTMLDivElement>,
    targetDocId: string,
  ): void => {
    event.preventDefault();
    const sourceId = draggedDocId ?? event.dataTransfer.getData('text/plain');
    if (sourceId && sourceId !== targetDocId) {
      const rect = event.currentTarget.getBoundingClientRect();
      const position: 'before' | 'after' =
        event.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
      onReorderDocuments(sourceId, targetDocId, position);
    }
    clearDragState();
  };

  return (
    <div className="document-tab-bar" role="tablist" aria-label="Open Canvases">
      <div
        className="document-tabs-scroll"
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDropIndicator(null);
          }
        }}
      >
        {documents.map((doc) => {
          const isActive = doc.id === activeDocumentId;
          const isDragging = doc.id === draggedDocId;
          const isDropBefore =
            dropIndicator?.docId === doc.id && dropIndicator.position === 'before';
          const isDropAfter =
            dropIndicator?.docId === doc.id && dropIndicator.position === 'after';
          const { width, height, layers } = doc.history.present;

          const tabClassName = [
            'document-tab',
            isActive ? 'is-active' : '',
            isDragging ? 'is-dragging' : '',
            isDropBefore ? 'is-drop-before' : '',
            isDropAfter ? 'is-drop-after' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={doc.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              draggable
              className={tabClassName}
              title={`${doc.name} (${width}x${height}, ${layers.length} ${layers.length === 1 ? 'layer' : 'layers'}) - Double-click to rename · Drag to reorder or drop on canvas edge to split`}
              onClick={() => onSelectDocument(doc.id)}
              onDragStart={(event) => handleDragStart(event, doc.id)}
              onDragOver={(event) => handleDragOver(event, doc.id)}
              onDrop={(event) => handleDrop(event, doc.id)}
              onDragEnd={clearDragState}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && event.target === event.currentTarget) {
                  onSelectDocument(doc.id);
                }
              }}
            >
              <InlineEditableText
                value={doc.name}
                maxLength={32}
                className="document-tab-name"
                inputAriaLabel="Rename canvas tab"
                onCommit={(nextName) => onRenameDocument(doc.id, nextName)}
              />

              <span className="document-tab-size">
                {width}x{height}
              </span>

              <div className="document-tab-actions">
                <button
                  type="button"
                  className="document-tab-duplicate"
                  aria-label={`Duplicate ${doc.name}`}
                  title={`Duplicate ${doc.name} (${isActive ? 'Alt+D · ' : ''}clones all layers into a new tab)`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDuplicateDocument(doc.id);
                  }}
                >
                  <CopyIcon size={11} />
                </button>

                {canCloseTabs && (
                  <button
                    type="button"
                    className="document-tab-close"
                    aria-label={`Close ${doc.name}`}
                    title={`Close ${doc.name}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onCloseDocument(doc.id);
                    }}
                  >
                    x
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className="document-tab-add"
        aria-label="New Canvas Tab"
        title="Create New Canvas Tab (Alt+N) · Switch tabs with [ and ]"
        onClick={onCreateDocument}
      >
        + New
      </button>
    </div>
  );
}
