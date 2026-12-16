import { useEffect, useState } from 'react';
import { hexToHsl, hslToHex } from '../../engine/colorUtils';
import type { HslColor } from '../../engine/colorUtils';
import type { HexColor } from '../../types';

export interface HslSlidersSectionProps {
  activeColor: HexColor;
  onSelectColor: (color: HexColor) => void;
}

/**
 * Live Hue, Saturation, and Lightness color sliders with dynamic gradient tracks.
 */
export function HslSlidersSection({
  activeColor,
  onSelectColor,
}: HslSlidersSectionProps) {
  const [hsl, setHsl] = useState<HslColor>(() => hexToHsl(activeColor));

  useEffect(() => {
    setHsl((prev) => {
      // Preserve user's hue/saturation slider position when hex matches current HSL
      // (prevents hue jumping to 0 when dragging Lightness to 0% or 100%).
      if (hslToHex(prev.h, prev.s, prev.l) === activeColor.toLowerCase()) {
        return prev;
      }
      const next = hexToHsl(activeColor);
      return {
        h: next.s === 0 ? prev.h : next.h,
        s: next.l === 0 || next.l === 100 ? prev.s : next.s,
        l: next.l,
      };
    });
  }, [activeColor]);

  const handleHslSliderChange = (channel: 'h' | 's' | 'l', value: number): void => {
    const nextHsl: HslColor = {
      ...hsl,
      [channel]: value,
    };
    setHsl(nextHsl);
    onSelectColor(hslToHex(nextHsl.h, nextHsl.s, nextHsl.l));
  };

  return (
    <div className="hsl-sliders-box" aria-label="HSL Color Sliders">
      <label className="hsl-slider-row">
        <span className="hsl-slider-label">H</span>
        <input
          type="range"
          className="hsl-range hsl-range-hue"
          min={0}
          max={359}
          step={1}
          value={hsl.h}
          aria-label="Hue"
          onChange={(event) => handleHslSliderChange('h', Number(event.target.value))}
        />
        <span className="hsl-slider-value">{hsl.h}°</span>
      </label>

      <label className="hsl-slider-row">
        <span className="hsl-slider-label">S</span>
        <input
          type="range"
          className="hsl-range"
          min={0}
          max={100}
          step={1}
          value={hsl.s}
          aria-label="Saturation"
          style={{
            background: `linear-gradient(to right, hsl(${hsl.h}, 0%, ${hsl.l}%), hsl(${hsl.h}, 100%, ${hsl.l}%))`,
          }}
          onChange={(event) => handleHslSliderChange('s', Number(event.target.value))}
        />
        <span className="hsl-slider-value">{hsl.s}%</span>
      </label>

      <label className="hsl-slider-row">
        <span className="hsl-slider-label">L</span>
        <input
          type="range"
          className="hsl-range"
          min={0}
          max={100}
          step={1}
          value={hsl.l}
          aria-label="Lightness"
          style={{
            background: `linear-gradient(to right, #000000, hsl(${hsl.h}, ${hsl.s}%, 50%), #ffffff)`,
          }}
          onChange={(event) => handleHslSliderChange('l', Number(event.target.value))}
        />
        <span className="hsl-slider-value">{hsl.l}%</span>
      </label>
    </div>
  );
}
