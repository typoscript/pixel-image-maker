import type { ExportOptions, PixelBuffer } from '../types';

export interface ExportModalProps {
  isOpen: boolean;
  buffer: PixelBuffer;
  onClose: () => void;
  onExport: (options: ExportOptions) => void;
}

/**
 * Modal dialog for configuring and downloading PNG or SVG exports.
 */
export function ExportModal({ isOpen, buffer, onClose, onExport }: ExportModalProps) {
  // TODO: Implement format selector (PNG/SVG), scale options, background toggle, and download trigger.
  void buffer;
  void onClose;
  void onExport;

  if (!isOpen) {
    return null;
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Export Artwork">
      {/* ExportModal stub */}
    </div>
  );
}
