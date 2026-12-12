import { useState } from 'react';
import { ExportModal } from './components/ExportModal';
import { PalettePanel } from './components/PalettePanel';
import { PixelCanvas } from './components/PixelCanvas';
import { SizeSelector } from './components/SizeSelector';
import { Toolbar } from './components/Toolbar';
import { createHistoryState, canRedo, canUndo } from './engine/history';
import { createPixelBuffer } from './engine/pixelBuffer';
import type { DrawingTool, ExportOptions, GridDimensions, HexColor } from './types';

const DEFAULT_SWATCHES: readonly HexColor[] = [
  '#000000',
  '#ffffff',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#3b82f6',
  '#a855f7',
];

export function App() {
  const [history] = useState(() => createHistoryState(createPixelBuffer(16, 16)));
  const [activeTool, setActiveTool] = useState<DrawingTool>('pencil');
  const [activeColor, setActiveColor] = useState<HexColor>('#000000');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);

  const handleChangeDimensions = (_dimensions: GridDimensions): void => {
    // TODO: Wire dimension change to pixel buffer resizing and history tracking.
  };

  const handleExport = (_options: ExportOptions): void => {
    // TODO: Wire export dialog submission to PNG/SVG exporters.
  };

  return (
    <main>
      <header>
        <h1>Pixel Image Maker</h1>
      </header>
      <Toolbar
        activeTool={activeTool}
        showGrid={showGrid}
        canUndo={canUndo(history)}
        canRedo={canRedo(history)}
        onSelectTool={setActiveTool}
        onToggleGrid={() => setShowGrid((prev) => !prev)}
        onUndo={() => undefined}
        onRedo={() => undefined}
        onClear={() => undefined}
        onOpenExport={() => setIsExportOpen(true)}
      />
      <SizeSelector
        dimensions={{ width: history.present.width, height: history.present.height }}
        onChangeDimensions={handleChangeDimensions}
      />
      <PalettePanel
        activeColor={activeColor}
        swatches={DEFAULT_SWATCHES}
        onSelectColor={setActiveColor}
      />
      <PixelCanvas
        buffer={history.present}
        activeTool={activeTool}
        activeColor={activeColor}
        showGrid={showGrid}
        pixelScale={20}
      />
      <ExportModal
        isOpen={isExportOpen}
        buffer={history.present}
        onClose={() => setIsExportOpen(false)}
        onExport={handleExport}
      />
    </main>
  );
}

export default App;
