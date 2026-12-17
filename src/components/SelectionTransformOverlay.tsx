import type { PointerEvent as ReactPointerEvent } from 'react';
import { getEffectivePixelScale } from '../engine/canvasRenderer';
import { getUnclippedSelectionBounds } from '../engine/freeTransform';
import type {
  FreeTransformAlgorithm,
  PixelSelection,
  SelectionHandleId,
} from '../types';

export interface SelectionTransformOverlayProps {
  selection: PixelSelection;
  pixelScale: number;
  zoom: number;
  algorithm: FreeTransformAlgorithm;
  hudText: string | null;
  hideHandles?: boolean;
  onHandlePointerDown: (
    handle: SelectionHandleId,
    event: ReactPointerEvent<HTMLElement>,
  ) => void;
  onHandlePointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onHandlePointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onHandlePointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
}

const CORNER_HANDLES: readonly {
  id: Exclude<SelectionHandleId, 'rotate'>;
  label: string;
}[] = [
  { id: 'nw', label: 'Scale selection top-left' },
  { id: 'ne', label: 'Scale selection top-right' },
  { id: 'se', label: 'Scale selection bottom-right' },
  { id: 'sw', label: 'Scale selection bottom-left' },
];

const EDGE_HANDLES: readonly {
  id: Exclude<SelectionHandleId, 'rotate'>;
  label: string;
  axis: 'horizontal' | 'vertical';
}[] = [
  { id: 'n', label: 'Scale selection top edge', axis: 'vertical' },
  { id: 's', label: 'Scale selection bottom edge', axis: 'vertical' },
  { id: 'e', label: 'Scale selection right edge', axis: 'horizontal' },
  { id: 'w', label: 'Scale selection left edge', axis: 'horizontal' },
];

const MIN_EDGE_HANDLE_SPAN_PX = 28;

/**
 * Interactive pixel-art selection transform handles (8 scale handles + top rotation knob)
 * overlaid around the active selection's bounding box inside `.canvas-frame`.
 */
export function SelectionTransformOverlay({
  selection,
  pixelScale,
  zoom,
  algorithm,
  hudText,
  hideHandles = false,
  onHandlePointerDown,
  onHandlePointerMove,
  onHandlePointerUp,
  onHandlePointerCancel,
}: SelectionTransformOverlayProps) {
  const bounds = getUnclippedSelectionBounds(selection);
  if (!bounds) {
    return null;
  }

  const cellSize = getEffectivePixelScale({ pixelScale, zoom });
  const left = bounds.minX * cellSize;
  const top = bounds.minY * cellSize;
  const width = bounds.width * cellSize;
  const height = bounds.height * cellSize;

  const showHorizontalEdgeHandles = height >= MIN_EDGE_HANDLE_SPAN_PX;
  const showVerticalEdgeHandles = width >= MIN_EDGE_HANDLE_SPAN_PX;
  const algoLabel = algorithm === 'rotsprite' ? 'RotSprite' : 'Nearest';

  return (
    <div
      className={`selection-transform-overlay ${hudText ? 'is-transforming' : ''}`.trim()}
      style={{
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
      }}
    >
      {!hideHandles && (
        <>
          <div className="selection-rotate-stem" aria-hidden="true" />
          <button
            type="button"
            className="selection-handle selection-handle-rotate"
            aria-label="Rotate selection"
            title={`Drag to rotate (${algoLabel} · Hold Shift to snap 15°)`}
            onPointerDown={(event) => onHandlePointerDown('rotate', event)}
            onPointerMove={onHandlePointerMove}
            onPointerUp={onHandlePointerUp}
            onPointerCancel={onHandlePointerCancel}
          />

          {CORNER_HANDLES.map((handle) => (
            <button
              key={handle.id}
              type="button"
              className={`selection-handle selection-handle-${handle.id}`}
              aria-label={handle.label}
              title="Drag to scale (Shift: lock aspect · Alt: from center)"
              onPointerDown={(event) => onHandlePointerDown(handle.id, event)}
              onPointerMove={onHandlePointerMove}
              onPointerUp={onHandlePointerUp}
              onPointerCancel={onHandlePointerCancel}
            />
          ))}

          {EDGE_HANDLES.map((handle) => {
            if (handle.axis === 'horizontal' && !showHorizontalEdgeHandles) {
              return null;
            }
            if (handle.axis === 'vertical' && !showVerticalEdgeHandles) {
              return null;
            }
            return (
              <button
                key={handle.id}
                type="button"
                className={`selection-handle selection-handle-${handle.id}`}
                aria-label={handle.label}
                title="Drag to scale (Alt: from center)"
                onPointerDown={(event) => onHandlePointerDown(handle.id, event)}
                onPointerMove={onHandlePointerMove}
                onPointerUp={onHandlePointerUp}
                onPointerCancel={onHandlePointerCancel}
              />
            );
          })}
        </>
      )}

      {hudText && (
        <div className="selection-transform-hud" role="status" aria-live="polite">
          {hudText}
        </div>
      )}
    </div>
  );
}
