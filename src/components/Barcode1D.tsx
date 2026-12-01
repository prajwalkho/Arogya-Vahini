import React, { useMemo } from 'react';
import { encodeCode128B } from '../utils/barcode';

interface Barcode1DProps {
  value: string;
  height?: number;
  barWidth?: number;
  showText?: boolean;
  className?: string;
}

/**
 * Renders an ISO/IEC 15417 Code 128 Set B 1D barcode as a crisp black-on-white SVG
 * with quiet zones so any 1D laser, CCD, or mobile barcode scanner can decode it reliably.
 */
export const Barcode1D: React.FC<Barcode1DProps> = ({
  value,
  height = 48,
  barWidth = 1.8,
  showText = true,
  className = '',
}) => {
  const { bars, totalWidth } = useMemo(() => {
    const modules = encodeCode128B(value);
    if (!modules) {
      return { bars: [] as Array<{ x: number; w: number }>, totalWidth: 0 };
    }

    const quietModules = 10;
    let x = quietModules;
    const rects: Array<{ x: number; w: number }> = [];

    for (let i = 0; i < modules.length; i++) {
      const width = modules[i];
      if (i % 2 === 0) {
        rects.push({ x: x * barWidth, w: width * barWidth });
      }
      x += width;
    }

    return {
      bars: rects,
      totalWidth: (x + quietModules) * barWidth,
    };
  }, [value, barWidth]);

  if (!bars.length) {
    return null;
  }

  return (
    <div className={`inline-flex flex-col items-center bg-white px-3 py-2 rounded-xl border border-slate-200 ${className}`}>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${totalWidth} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`Code 128 barcode ${value}`}
        shapeRendering="crispEdges"
        className="max-w-full block"
      >
        <rect x={0} y={0} width={totalWidth} height={height} fill="#ffffff" />
        {bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y={0} width={bar.w} height={height} fill="#000000" />
        ))}
      </svg>
      {showText && (
        <span className="mt-1 font-mono text-[11px] font-semibold tracking-[0.18em] text-slate-800 select-all">
          {value}
        </span>
      )}
    </div>
  );
};
