import { useEffect, useRef, useState } from 'react';
import type { DailyTrendPoint } from '../shared/stats';

interface TrendChartProps {
  points: DailyTrendPoint[];
  themeKey: string;
}

export function TrendChart({ points, themeKey }: TrendChartProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIndex(null);
  }, [points.length]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const draw = () => {
      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      if (width <= 0 || height <= 0) return;

      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cs = getComputedStyle(document.documentElement);
      const borderColor = cs.getPropertyValue('--border').trim() || '#e2e8f0';
      const mutedColor = cs.getPropertyValue('--muted').trim() || '#64748b';
      const fillColor = cs.getPropertyValue('--primary-fill').trim() || '#2563eb';
      const activeFillColor = cs.getPropertyValue('--rest-fill').trim() || '#10b981';

      const pad = { top: 14, right: 8, bottom: 26, left: 36 };
      const plotW = Math.max(20, width - pad.left - pad.right);
      const plotH = Math.max(20, height - pad.top - pad.bottom);

      const maxMin = Math.max(30, ...points.map((p) => p.workMinutes));
      const ySteps = 3;

      ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1;

      for (let i = 0; i <= ySteps; i += 1) {
        const y = pad.top + (plotH / ySteps) * i;
        ctx.beginPath();
        ctx.moveTo(pad.left, Math.round(y) + 0.5);
        ctx.lineTo(pad.left + plotW, Math.round(y) + 0.5);
        ctx.stroke();

        const labelVal = Math.round(maxMin * (1 - i / ySteps));
        ctx.fillStyle = mutedColor;
        ctx.textAlign = 'right';
        ctx.fillText(`${labelVal}m`, pad.left - 6, y + 4);
      }

      const slotW = plotW / Math.max(1, points.length);
      const barW = Math.max(4, Math.min(24, slotW * 0.58));
      const labelStep = points.length > 10 ? 5 : 1;

      points.forEach((pt, idx) => {
        const barH = pt.workMinutes > 0 ? Math.max(4, (pt.workMinutes / maxMin) * plotH) : 2;
        const x = pad.left + slotW * idx + (slotW - barW) / 2;
        const y = pad.top + plotH - barH;
        const isSelected = selectedIndex === idx;

        ctx.fillStyle = pt.workMinutes === 0 ? borderColor : isSelected ? activeFillColor : fillColor;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, [4, 4, 2, 2]);
        ctx.fill();

        if (idx % labelStep === 0 || idx === points.length - 1) {
          ctx.fillStyle = mutedColor;
          ctx.textAlign = 'center';
          ctx.fillText(pt.label, pad.left + slotW * idx + slotW / 2, pad.top + plotH + 17);
        }
      });
    };

    draw();

    const observer = new ResizeObserver(draw);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [points, selectedIndex, themeKey]);

  const handlePointer = (clientX: number) => {
    const wrap = wrapRef.current;
    if (!wrap || points.length === 0) return;
    const rect = wrap.getBoundingClientRect();
    const padLeft = 36;
    const padRight = 8;
    const relX = clientX - rect.left - padLeft;
    const plotW = Math.max(20, rect.width - padLeft - padRight);
    if (relX < 0 || relX > plotW) {
      setSelectedIndex(null);
      return;
    }
    const idx = Math.min(points.length - 1, Math.max(0, Math.floor((relX / plotW) * points.length)));
    setSelectedIndex(idx);
  };

  const activePoint = selectedIndex !== null ? points[selectedIndex] : null;

  return (
    <div>
      <div
        ref={wrapRef}
        className="chart-wrap"
        onMouseMove={(e) => handlePointer(e.clientX)}
        onMouseLeave={() => setSelectedIndex(null)}
        onClick={(e) => handlePointer(e.clientX)}
      >
        <canvas ref={canvasRef} />
      </div>
      {activePoint && (
        <div className="chart-tooltip tabular">
          <strong>{activePoint.dateKey}</strong>
          <span>专注 {activePoint.workMinutes} 分钟</span>
          <span>休息 {activePoint.restMinutes} 分钟</span>
          <span>{activePoint.completedSessions} 轮</span>
        </div>
      )}
    </div>
  );
}
