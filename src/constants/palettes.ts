/**
 * Curated classic pixel-art palette presets for the Color Palette inspector.
 */

import type { HexColor } from '../types';
import { DEFAULT_SWATCHES } from './editor';

export const PALETTE_PRESET_STORAGE_KEY = 'pixel-image-maker:palette-preset';

export interface PalettePreset {
  id: string;
  name: string;
  colors: readonly HexColor[];
}

export const PALETTE_PRESETS: readonly PalettePreset[] = [
  {
    id: 'default-32',
    name: 'Default (32)',
    colors: DEFAULT_SWATCHES,
  },
  {
    id: 'pico-8',
    name: 'PICO-8 (16)',
    colors: [
      '#000000',
      '#1d2b53',
      '#7e2553',
      '#008751',
      '#ab5236',
      '#5f574f',
      '#c2c3c7',
      '#fff1e8',
      '#ff004d',
      '#ffa300',
      '#ffec27',
      '#00e436',
      '#29adff',
      '#83769c',
      '#ff77a8',
      '#ffccaa',
    ],
  },
  {
    id: 'sweetie-16',
    name: 'Sweetie 16',
    colors: [
      '#1a1c2c',
      '#5d275d',
      '#b13e53',
      '#ef7d57',
      '#ffcd75',
      '#a7f070',
      '#38b764',
      '#257179',
      '#29366f',
      '#3b5dc9',
      '#41a6f6',
      '#73eff7',
      '#f4f4f4',
      '#94b0c2',
      '#566c86',
      '#333c57',
    ],
  },
  {
    id: 'endesga-32',
    name: 'Endesga 32',
    colors: [
      '#be4a2f',
      '#d77643',
      '#ead4aa',
      '#e4a672',
      '#b86f50',
      '#733e39',
      '#3e2731',
      '#a22633',
      '#e43b44',
      '#f77622',
      '#feae34',
      '#fee761',
      '#63c74d',
      '#3e8948',
      '#265c42',
      '#193c3e',
      '#124e89',
      '#0099db',
      '#2ce8f5',
      '#ffffff',
      '#c0cbdc',
      '#8b9bb4',
      '#5a6988',
      '#3a4466',
      '#262b44',
      '#181425',
      '#ff0044',
      '#68386c',
      '#b55088',
      '#f6757a',
      '#e8b796',
      '#c28569',
    ],
  },
  {
    id: 'nes-24',
    name: 'NES Classic (24)',
    colors: [
      '#000000',
      '#545454',
      '#a8a8a8',
      '#fcfcfc',
      '#a81000',
      '#f83800',
      '#fc7460',
      '#fce0a8',
      '#881400',
      '#e45c10',
      '#fca044',
      '#f8d878',
      '#007800',
      '#00b800',
      '#58d854',
      '#b8f8b8',
      '#005858',
      '#00a888',
      '#00e8d8',
      '#98f8f0',
      '#0000bc',
      '#0058f8',
      '#3cbcfc',
      '#6844fc',
    ],
  },
  {
    id: 'gameboy',
    name: 'Game Boy (4)',
    colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
  },
];

export const CANVAS_COLORS_PRESET_ID = 'canvas-colors' as const;
