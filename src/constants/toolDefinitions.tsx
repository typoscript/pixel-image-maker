import type { ReactNode } from 'react';
import type { DrawingTool } from '../types';

export interface ToolDefinition {
  id: DrawingTool;
  label: string;
  shortcut: string;
  tooltip: string;
  icon: ReactNode;
}

/**
 * Toolbar button metadata and inline SVG icons for all interactive drawing tools.
 */
export const TOOL_DEFINITIONS: readonly ToolDefinition[] = [
  {
    id: 'pencil',
    label: 'Pen',
    shortcut: 'B',
    tooltip: 'Pen Tool (B)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    ),
  },
  {
    id: 'eraser',
    label: 'Eraser',
    shortcut: 'E',
    tooltip: 'Eraser Tool (E)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
        <path d="M22 21H7" />
        <path d="m5 11 9 9" />
      </svg>
    ),
  },
  {
    id: 'shade',
    label: 'Shade',
    shortcut: 'S',
    tooltip: 'Shading Tool (S) - Darken or Lighten opaque pixels (Hold Alt to invert)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3v18" />
        <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'fill',
    label: 'Fill',
    shortcut: 'G',
    tooltip: 'Flood Fill Tool (G)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z" />
        <path d="m5 2 5 5" />
        <path d="M2 13h15" />
        <path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z" />
      </svg>
    ),
  },
  {
    id: 'gradient',
    label: 'Gradient',
    shortcut: 'F',
    tooltip: 'Dither Gradient Tool (F) - Drag FG to BG or Clear (Shift: snap 45 deg)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <rect x="5" y="6" width="4" height="12" fill="currentColor" stroke="none" />
        <rect x="10" y="6" width="2" height="2" fill="currentColor" stroke="none" />
        <rect x="10" y="10" width="2" height="2" fill="currentColor" stroke="none" />
        <rect x="10" y="14" width="2" height="2" fill="currentColor" stroke="none" />
        <rect x="12" y="8" width="2" height="2" fill="currentColor" stroke="none" />
        <rect x="12" y="12" width="2" height="2" fill="currentColor" stroke="none" />
        <rect x="12" y="16" width="2" height="2" fill="currentColor" stroke="none" />
        <rect x="15" y="10" width="2" height="2" fill="currentColor" stroke="none" />
        <rect x="15" y="14" width="2" height="2" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    id: 'eyedropper',
    label: 'Eyedropper',
    shortcut: 'I',
    tooltip: 'Eyedropper Tool (I)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m2 22 1-1h3l9-9" />
        <path d="M3 21v-3l9-9" />
        <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
      </svg>
    ),
  },
  {
    id: 'select',
    label: 'Select',
    shortcut: 'M',
    tooltip: 'Select & Move Tool (M) - Drag to select, drag inside or use Arrow keys to move',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3 3" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" rx="1" />
      </svg>
    ),
  },
  {
    id: 'line',
    label: 'Line',
    shortcut: 'L',
    tooltip: 'Line Tool (L) - Hold Shift to snap to 45 deg',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="5" y1="19" x2="19" y2="5" />
      </svg>
    ),
  },
  {
    id: 'rectangle',
    label: 'Rect',
    shortcut: 'R',
    tooltip: 'Rectangle Tool (R) - Hold Shift for square',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="5" width="16" height="14" rx="1" />
      </svg>
    ),
  },
  {
    id: 'ellipse',
    label: 'Ellipse',
    shortcut: 'C',
    tooltip: 'Ellipse Tool (C) - Hold Shift for circle',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <ellipse cx="12" cy="12" rx="9" ry="7" />
      </svg>
    ),
  },
];
