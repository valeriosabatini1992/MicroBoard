'use client';
import React, { useMemo, useState } from 'react';
import { Patient } from '@/lib/types';
import { LAB_PANELS, LabParam, LabPoint, simulateLabs, flagOf, Flag } from '@/lib/lisSim';
import { fmtDMY } from '@/lib/logic';

const FLAG_STYLE: Record<Flag, React.CSSProperties> = {
  N: {},
  H: { color: '#b45309', fontWeight: 700 },
  L: { color: '#1d4ed8', fontWeight: 700 },
  HH: { color: '#fff', background: '#be123c', fontWeight: 700, borderRadius: 4, padding: '0 4px' },
  LL: { color: '#fff', background: '#be123c', fontWeight: 700, borderRadius: 4, padding: '0 4px' },
};
const FLAG_TXT: Record<Flag, string> = { N: '', H: '↑', L: '↓', HH: '↑↑', LL: '↓↓' };
const shortDate = (d: string) => fmtDMY(d).slice(0, 5);

/** Mini-grafico con banda dei valori di riferimento */
export const Sparkline = ({ prm, pts, w = 120, h = 30, big = false }: { prm: LabParam; pts: LabPoint[]; w?: number; h?: number; big?: boolean }) => {
  if (pts.length === 0) return null;
  const vals = pts.map(p => p.value);
  const min = Math.min(...vals, prm.low);
  const max = Math.max(...vals, prm.high);
  const pad = (max - min) * 0.1 || 1;
  const lo = min - pad, hi = max + pad;
  const padX = big ? 30 : 4, padB = big ? 18 : 3, padT = big ? 8 : 3;
  const padR = big ? 22 : 6;
  const x = (i: number) => padX + (pts.length === 1 ? (w - padX - padR) / 2 : (i * (w - padX - padR)) / (pts.length - 1));
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (h - padT - padB);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  return (
    <svg width={w} height={h} style={{ display: 'block' }} aria-hidden>
      <rect x={padX} width={w - padX - 2} y={y(prm.high)} height={Math.max(1, y(prm.low) - y(prm.high))} fill="#dcfce7" />
      <path d={d} fill="none" stroke="#334155" strokeWidth={big ? 2 : 1.4} />
      {pts.map((p, i) => {
        const f = flagOf(prm, p.value);
        const isLast = i === pts.length - 1;
        if (!big && !isLast) return null;
        return <circle key={i} cx={x(i)} cy={y(p.value)} r={big ? 3.5 : 2.6} fill={f === 'N' ? '#16a34a' : f.length === 2 ? '#be123c' : '#d97706'} />;
      })}
      {big && (
        <>
          <text x={2} y={y(prm.high) + 4} fontSize={10} fill="#64748b">{prm.high}</text>
          {y(prm.low) - y(prm.high) > 12 && <text x={2} y={y(prm.low) + 4} fontSize={10} fill="#64748b">{prm.low}</text>}
          {pts.map((p, i) => (i % Math.ceil(pts.length / 8) === 0 || i === pts.length - 1) && (
            <text key={'t' + i} x={x(i)} y={h - 4} fontSize={10} textAnchor="middle" fill="#64748b">{shortDate(p.date)}</text>
          ))}
          {pts.map((p, i) => (
            <text key={'v' + i} x={x(i)} y={y(p.value) - 6} fontSize={9.5} textAnchor="middle" fill="#0f172a">{p.value}</text>
          ))}
        </>
      )}
    </svg>
  );
};

const Delta = ({ prm, pts }: { prm: LabParam; pts: LabPoint[] }) => {
  if (pts.length < 2) return <span className="muted">–</span>;
  const a = pts[pts.length - 2].value, b = pts[pts.length - 1].value;
  const diff = b - a;
  const pct = a !== 0 ? (diff / Math.abs(a)) * 100 : 0;
  if (Math.abs(pct) < 3) return <span className="muted" title="Stabile (<3%)">→ stabile</span>;
  // colore: verde se si avvicina al range, rosso se si allontana
  const mid = (prm.low + prm.high) / 2;
  const better = Math.abs(b - mid) < Math.abs(a - mid);
  const color = better ? '#15803d' : '#be123c';
  return (
    <span style={{ color, fontWeight: 600 }} title={`Precedente ${a} → attuale ${b}`}>
      {diff > 0 ? '▲' : '▼'} {diff > 0 ? '+' : ''}{diff.toFixed(prm.dec)} ({pct > 0 ? '+' : ''}{pct.toFixed(0)}%)
    </span>
  );
};

export const LabResultsPanel = ({ patient }: { patient: Patient }) => {
  const series = useMemo(() => simulateLabs(patient), [patient]);
  const [nCols, setNCols] = useState(5);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [onlyAbn, setOnlyAbn] = useState(false);

  const allDates = series['PCR']?.map(p => p.date) ?? [];
  const dates = allDates.slice(-nCols);
  const lastDate = allDates[allDates.length - 1];

  return (
    <div>
      <div className="exam-table-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontWeight: 700, fontSize: '13px' }}>
          Esami ematochimici <span className="lis-badge">LIS · simulazione</span>
        </span>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '11.5px' }}>
          <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <input type="checkbox" checked={onlyAbn} onChange={e => setOnlyAbn(e.target.checked)} /> Solo alterati
          </label>
          <select value={nCols} onChange={e => setNCols(Number(e.target.value))} style={{ fontSize: '11.5px' }}>
            <option value={3}>Ultimi 3 prelievi</option>
            <option value={5}>Ultimi 5 prelievi</option>
            <option value={7}>Ultimi 7 prelievi</option>
            <option value={99}>Tutto il ricovero</option>
          </select>
        </span>
      </div>

      <div className="lab-scroll">
        <table className="lab-table">
          <thead>
            <tr>
              <th className="lab-sticky">Esame</th>
              <th>Rif.</th>
              {dates.map(d => <th key={d} className={d === lastDate ? 'lab-last' : ''}>{shortDate(d)}</th>)}
              <th>Δ vs prec.</th>
              <th>Trend</th>
            </tr>
          </thead>
          <tbody>
            {LAB_PANELS.map(panel => {
              const rows = panel.params.filter(prm => {
                const pts = series[prm.code] || [];
                return !onlyAbn || (pts.length && flagOf(prm, pts[pts.length - 1].value) !== 'N');
              });
              if (!rows.length) return null;
              return (
                <React.Fragment key={panel.id}>
                  <tr className="lab-group"><td colSpan={dates.length + 4}>{panel.name}</td></tr>
                  {rows.map(prm => {
                    const pts = series[prm.code] || [];
                    const byDate = new Map(pts.map(p => [p.date, p.value]));
                    const isOpen = expanded === prm.code;
                    return (
                      <React.Fragment key={prm.code}>
                        <tr className="lab-row" onClick={() => setExpanded(isOpen ? null : prm.code)} title="Clicca per il grafico completo">
                          <td className="lab-sticky"><strong>{prm.name}</strong> <span className="muted">{prm.unit}</span></td>
                          <td className="muted" style={{ whiteSpace: 'nowrap' }}>{prm.low}–{prm.high}</td>
                          {dates.map(d => {
                            const v = byDate.get(d);
                            if (v === undefined) return <td key={d} className="muted">·</td>;
                            const f = flagOf(prm, v);
                            return (
                              <td key={d} className={d === lastDate ? 'lab-last' : ''}>
                                <span style={FLAG_STYLE[f]}>{v}{FLAG_TXT[f] && <sup> {FLAG_TXT[f]}</sup>}</span>
                              </td>
                            );
                          })}
                          <td style={{ whiteSpace: 'nowrap', fontSize: '11.5px' }}><Delta prm={prm} pts={pts} /></td>
                          <td><Sparkline prm={prm} pts={pts} /></td>
                        </tr>
                        {isOpen && (
                          <tr className="lab-expanded">
                            <td colSpan={dates.length + 4}>
                              <div style={{ overflowX: 'auto' }}>
                                <Sparkline prm={prm} pts={pts} w={Math.max(640, pts.length * 56)} h={180} big />
                              </div>
                              <div className="muted" style={{ fontSize: 11 }}>
                                {prm.name} ({prm.unit || 'adimensionale'}) · banda verde = intervallo di riferimento {prm.low}–{prm.high}
                                {prm.critLow !== undefined && ` · critico ≤ ${prm.critLow}`}{prm.critHigh !== undefined && ` · critico ≥ ${prm.critHigh}`}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="muted" style={{ fontSize: 11, padding: '6px 2px' }}>
        Legenda: <span style={FLAG_STYLE.H}>↑ alto</span> · <span style={FLAG_STYLE.L}>↓ basso</span> · <span style={FLAG_STYLE.HH}>critico</span> · Δ <span style={{ color: '#15803d' }}>verde</span> = verso il range, <span style={{ color: '#be123c' }}>rosso</span> = si allontana. Dati simulati in attesa del collegamento LIS.
      </div>
    </div>
  );
};
