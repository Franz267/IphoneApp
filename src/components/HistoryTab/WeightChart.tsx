import React, { useMemo, useState } from 'react';
import { WeightRecord } from '../../types';
import { localDateStr, parseLocalDate, shiftLocalDate } from '../../utils/date';
import { formatKg, formatShortDate, formatSignedKg } from '../../utils/workoutHelpers';
import { haptic } from '../../utils/platform';

const W = 320;
const H = 150;
const PAD = { left: 36, right: 12, top: 14, bottom: 24 };

// Andamento del peso negli ultimi 90 giorni. I punti stanno alla distanza vera
// tra le date: due pesate vicine non sembrano lontane un mese.
export const WeightChart: React.FC<{ records: WeightRecord[] }> = ({ records }) => {
  const points = useMemo(() => {
    const from = shiftLocalDate(localDateStr(), -90);
    return records.filter((r) => r.date >= from);
  }, [records]);
  const [selected, setSelected] = useState<number | null>(null);

  if (points.length < 2) return null;

  const times = points.map((p) => parseLocalDate(p.date).getTime());
  const values = points.map((p) => p.weightKg);
  const t0 = times[0];
  const tSpan = times[times.length - 1] - t0 || 1;
  // Almeno 2 kg di scala, altrimenti 200 g sembrano una montagna
  const mid = (Math.min(...values) + Math.max(...values)) / 2;
  const half = Math.max(1, ((Math.max(...values) - Math.min(...values)) / 2) * 1.2);
  const min = mid - half;
  const max = mid + half;

  const x = (i: number) => PAD.left + ((times[i] - t0) / tSpan) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom);
  const path = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  const last = points.length - 1;
  const sel = selected !== null && selected <= last ? selected : last;
  const diff = Math.round((values[sel] - values[0]) * 10) / 10;

  // Tocco: il punto più vicino al dito
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
    if (best !== sel) haptic(5);
    setSelected(best);
  };

  return (
    <div className="p-3.5 ios-glass-card rounded-2xl">
      <div className="flex items-baseline justify-between mb-1 px-1">
        <div>
          <div className="text-[11px] text-slate-400">{formatShortDate(points[sel].date)}</div>
          <div className="text-lg font-black font-mono text-white">{formatKg(values[sel])} kg</div>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-slate-400">dal {formatShortDate(points[0].date)}</div>
          <div className="text-sm font-black font-mono text-slate-200">
            {diff === 0 ? 'uguale' : formatSignedKg(diff)}
          </div>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto select-none"
        style={{ touchAction: 'pan-y' }}
        role="img"
        aria-label={`Peso negli ultimi 90 giorni, ${points.length} pesate`}
        onPointerDown={pick}
        onPointerMove={pick}
      >
        {[min, mid, max].map((g) => (
          <g key={g}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(g)} y2={y(g)} stroke="rgb(51 65 85 / 0.5)" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(g) + 3.5} textAnchor="end" fontSize={10} fill="rgb(148 163 184)" fontFamily="ui-monospace, monospace">
              {formatKg(Math.round(g * 10) / 10)}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 6} fontSize={10} fill="rgb(148 163 184)">{formatShortDate(points[0].date)}</text>
        <text x={W - PAD.right} y={H - 6} textAnchor="end" fontSize={10} fill="rgb(148 163 184)">
          {formatShortDate(points[last].date)}
        </text>
        <line x1={x(sel)} x2={x(sel)} y1={PAD.top} y2={H - PAD.bottom} stroke="rgb(148 163 184 / 0.35)" strokeDasharray="3 3" />
        <path d={path} fill="none" stroke="rgb(52 211 153)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.length <= 20 && values.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={3} fill="rgb(15 23 42)" stroke="rgb(52 211 153)" strokeWidth={2} />
        ))}
        <circle cx={x(sel)} cy={y(values[sel])} r={5.5} fill="rgb(52 211 153)" />
      </svg>
    </div>
  );
};
