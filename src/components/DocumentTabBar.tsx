import { useEffect, useRef, useState } from 'react';
import type { CanvasDocument } from '../types';

export interface DocumentTabBarProps {
  documents: readonly CanvasDocument[];
  activeDocumentId: string;
  onSelectDocument: (documentId: string) => void;
  onCreateDocument: () => void;
  onCloseDocument: (documentId: string) => void;
  onRenameDocument: (documentId: string, nextName: string) => void;
}

/**
 * Horizontal document tab bar positioned directly above the canvas viewport.
 * Supports switching tabs, double-clicking to rename, closing tabs, and creating new canvases.
 */
export function DocumentTabBar({
  documents,
  activeDocumentId,
  onSelectDocument,
  onCreateDocument,
  onCloseDocument,
  onRenameDocument,
}: DocumentTabBarProps) {
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState<string>('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingDocId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingDocId]);

  const startRename = (doc: CanvasDocument): void => {
    setEditingDocId(doc.id);
    setDraftName(doc.name);
  };

  const commitRename = (docId: string): void => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameDocument(docId, trimmed);
    }
    setEditingDocId(null);
  };

  const canCloseTabs = documents.length > 1;

  return (
    <div className="document-tab-bar" role="tablist" aria-label="Open Canvases">
      <div className="document-tabs-scroll">
        {documents.map((doc) => {
          const isActive = doc.id === activeDocumentId;
          const isEditing = editingDocId === doc.id;
          const { width, height, layers } = doc.history.present;

          return (
            <div
              key={doc.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              className={`document-tab ${isActive ? 'is-active' : ''}`}
              title={`${doc.name} (${width}x${height}, ${layers.length} ${layers.length === 1 ? 'layer' : 'layers'}) - Double-click to rename`}
              onClick={() => onSelectDocument(doc.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !isEditing) {
                  onSelectDocument(doc.id);
                }
              }}
            >
              {isEditing ? (
                <input
                  ref={renameInputRef}
                  type="text"
                  className="inline-rename-input"
                  value={draftName}
                  maxLength={32}
                  aria-label="Rename canvas tab"
                  onClick={(event) => event.stopPropagation()}
                  onChange={(event) => setDraftName(event.target.value)}
                  onBlur={() => commitRename(doc.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      commitRename(doc.id);
                    } else if (event.key === 'Escape') {
                      event.preventDefault();
                      setEditingDocId(null);
                    }
                  }}
                />
              ) : (
                <span
                  className="document-tab-name"
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    startRename(doc);
                  }}
                >
                  {doc.name}
                </span>
              )}

              <span className="document-tab-size">
                {width}x{height}
              </span>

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
