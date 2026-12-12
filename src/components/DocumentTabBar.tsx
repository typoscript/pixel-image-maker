import type { CanvasDocument } from '../types';
import { InlineEditableText } from './InlineEditableText';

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
  const canCloseTabs = documents.length > 1;

  return (
    <div className="document-tab-bar" role="tablist" aria-label="Open Canvases">
      <div className="document-tabs-scroll">
        {documents.map((doc) => {
          const isActive = doc.id === activeDocumentId;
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
