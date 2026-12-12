import type { DrawingTool } from '../types';

export interface ToolbarProps {
  activeTool: DrawingTool;
  showGrid: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelectTool: (tool: DrawingTool) => void;
  onToggleGrid: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onOpenExport: () => void;
}

/**
 * Primary editor toolbar for selecting drawing tools and triggering canvas actions.
 */
export function Toolbar({
  activeTool,
  showGrid,
  canUndo,
  canRedo,
  onSelectTool,
  onToggleGrid,
  onUndo,
  onRedo,
  onClear,
  onOpenExport,
}: ToolbarProps) {
  // TODO: Implement full toolbar controls and keyboard shortcut hints.
  void activeTool;
  void showGrid;
  void canUndo;
  void canRedo;
  void onSelectTool;
  void onToggleGrid;
  void onUndo;
  void onRedo;
  void onClear;
  void onOpenExport;

  return (
    <section aria-label="Editor Toolbar">
      {/* Toolbar stub */}
    </section>
  );
}
