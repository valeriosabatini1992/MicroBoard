'use client';
import React, { useMemo, useState } from 'react';
import { Patient } from '@/lib/types';
import { simulateEga, EgaSample } from '@/lib/lisSim';
import { fmtDMY, todayISO } from '@/lib/logic';

type MetricKey = 'pf' | 'lac' | 'ph' | 'pco2' | 'be' | 'hco3' | 'po2';
type DayRange = 'today' | '3d' | '7d' | 'all';

interface MetricMeta {
  key: MetricKey;
  label: string;
  unit: string;
  low: number;
  high: number;
  dec: number;
}

const METRICS: MetricMeta[] = [
  { key: 'pf', label: 'P/F', unit: 'mmHg', low: 300, high: 500, dec: 0 },
  { key: 'lac', label: 'Lattati', unit: 'mmol/L', low: 0.5, high: 2.0, dec: 1 },
  { key: 'ph', label: 'pH', unit: '', low: 7.35, high: 7.45, dec: 2 },
  { key: 'pco2', label: 'pCO₂', unit: 'mmHg', low: 35, high: 45, dec: 1 },
  { key: 'be', label: 'BE', unit: 'mmol/L', low: -2, high: 2, dec: 1 },
  { key: 'hco3', label: 'HCO₃⁻', unit: 'mmol/L', low: 22, high: 26, dec: 1 },
  { key: 'po2', label: 'pO₂', unit: 'mmHg', low: 80, high: 100, dec: 0 },
];

const shortDate = (d: string) => fmtDMY(d).slice(0, 5);

const pfClass = (pf: number) =>
  pf < 100 ? 'ega-crit' : pf < 200 ? 'ega-high' : pf < 300 ? 'ega-warn' : 'ega-ok';

const pfLabel = (pf: number) =>
  pf < 100 ? 'ARDS severo (<100)' : pf < 200 ? 'Moderato (100–199)' : pf < 300 ? 'Lieve (200–299)' : 'Normale (≥300)';

const valClass = (v: number, lo: number, hi: number, critLo?: number, critHi?: number) => {
  if ((critLo !== undefined && v <= critLo) || (critHi !== undefined && v >= critHi)) return 'ega-crit';
  if (v > hi) return 'ega-warn';
  if (v < lo) return 'ega-low';
  return '';
};

const EgaTrendChart = ({ samples, metric }: { samples: EgaSample[]; metric: MetricMeta }) => {
  if (!samples.length) return null;
  const W = 780;
  const H = 118;
  const padL = 36;
  const padR = 18;
  const padT = 12;
  const padB = 20;

  const vals = samples.map(s => s[metric.key]);
  const isPf = metric.key === 'pf';
  const minRaw = isPf ? Math.min(60, ...vals) : Math.min(metric.low, ...vals);
  const maxRaw = isPf ? Math.max(360, ...vals) : Math.max(metric.high, ...vals);
  const pad = (maxRaw - minRaw) * 0.1 || 1;
  const lo = minRaw - pad;
  const hi = maxRaw + pad;

  const x = (i: number) =>
    padL + (samples.length === 1 ? (W - padL - padR) / 2 : (i * (W - padL - padR)) / (samples.length - 1));
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);

  const pathD = samples.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s[metric.key]).toFixed(1)}`).join(' ');

  // Etichette asse X: mostra cambio giorno (max ~8 etichette)
  const labelStep = Math.max(1, Math.ceil(samples.length / 8));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ega-trend-svg" preserveAspectRatio="none">
      {isPf ? (
        <>
          <rect x={padL} width={W - padL - padR} y={padT} height={Math.max(0, y(300) - padT)} fill="#f0fdf4" />
          <rect x={padL} width={W - padL - padR} y={y(300)} height={Math.max(0, y(200) - y(300))} fill="#fffbeb" />
          <rect x={padL} width={W - padL - padR} y={y(200)} height={Math.max(0, y(100) - y(200))} fill="#fff7ed" />
          <rect x={padL} width={W - padL - padR} y={y(100)} height={Math.max(0, H - padB - y(100))} fill="#fff1f2" />
          {[300, 200, 100].map(th => (
            <g key={th}>
              <line x1={padL} x2={W - padR} y1={y(th)} y2={y(th)} stroke="#cbd5e1" strokeDasharray="3,3" strokeWidth={0.8} />
              <text x={padL - 4} y={y(th) + 3} fontSize={9.5} textAnchor="end" fill="#64748b">{th}</text>
            </g>
          ))}
        </>
      ) : (
        <>
          <rect
            x={padL}
            width={W - padL - padR}
            y={y(metric.high)}
            height={Math.max(2, y(metric.low) - y(metric.high))}
            fill="#dcfce7"
          />
          <text x={padL - 4} y={y(metric.high) + 3} fontSize={9.5} textAnchor="end" fill="#64748b">{metric.high}</text>
          {y(metric.low) - y(metric.high) > 11 && (
            <text x={padL - 4} y={y(metric.low) + 3} fontSize={9.5} textAnchor="end" fill="#64748b">{metric.low}</text>
          )}
        </>
      )}

      <path d={pathD} fill="none" stroke="#0f172a" strokeWidth={1.8} />

      {samples.map((s, i) => {
        const v = s[metric.key];
        const cx = x(i);
        const cy = y(v);
        const fill = isPf
          ? v < 100 ? '#be123c' : v < 200 ? '#ea580c' : v < 300 ? '#d97706' : '#16a34a'
          : v > metric.high ? '#d97706' : v < metric.low ? '#2563eb' : '#16a34a';
        const showLabel = i === samples.length - 1 || i % labelStep === 0;
        return (
          <g key={s.id}>
            <circle cx={cx} cy={cy} r={i === samples.length - 1 ? 3.8 : 2.5} fill={fill}>
              <title>{`${fmtDMY(s.date)} ${s.time} · ${metric.label}: ${v}${metric.unit ? ' ' + metric.unit : ''} (FiO₂ ${s.fio2}%)`}</title>
            </circle>
            {showLabel && (
              <>
                <text x={cx} y={cy - 5} fontSize={9} textAnchor="middle" fontWeight={i === samples.length - 1 ? 700 : 500} fill="#0f172a">
                  {v}
                </text>
                <text x={cx} y={H - 4} fontSize={9} textAnchor="middle" fill="#64748b">
                  {shortDate(s.date)} {s.time.slice(0, 2)}h
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export const EgaPanel = ({ patient }: { patient: Patient }) => {
  const allSamples = useMemo(() => simulateEga(patient), [patient]);
  const [range, setRange] = useState<DayRange>('today');
  const [metricKey, setMetricKey] = useState<MetricKey>('pf');
  const [showTrend, setShowTrend] = useState(true);

  const uniqueDatesDesc = useMemo(
    () => Array.from(new Set(allSamples.map(s => s.date))).sort((a, b) => b.localeCompare(a)),
    [allSamples]
  );

  const visibleDates = useMemo(() => {
    if (range === 'today') return uniqueDatesDesc.slice(0, 1);
    if (range === '3d') return uniqueDatesDesc.slice(0, 3);
    if (range === '7d') return uniqueDatesDesc.slice(0, 7);
    return uniqueDatesDesc;
  }, [uniqueDatesDesc, range]);

  const tableSamples = useMemo(
    () => allSamples.filter(s => visibleDates.includes(s.date)),
    [allSamples, visibleDates]
  );

  // Per il trend: se l'utente guarda la tabella di oggi, il grafico mostra comunque gli ultimi 7 giorni per apprezzare il trend!
  const trendDates = range === 'today' ? uniqueDatesDesc.slice(0, 7) : visibleDates;
  const trendSamples = useMemo(
    () => allSamples.filter(s => trendDates.includes(s.date)),
    [allSamples, trendDates]
  );

  const metric = METRICS.find(m => m.key === metricKey) || METRICS[0];
  const latest = allSamples[allSamples.length - 1];
  const prev = allSamples.length >= 2 ? allSamples[allSamples.length - 2] : null;
  const diff = latest && prev ? Number((latest[metric.key] - prev[metric.key]).toFixed(metric.dec)) : null;

  const dayLabel = (d: string) => {
    if (d === todayISO) return `Oggi · ${fmtDMY(d)}`;
    if (uniqueDatesDesc[1] === d) return `Ieri · ${fmtDMY(d)}`;
    return fmtDMY(d);
  };

  return (
    <div>
      <div className="exam-table-bar compact" style={{ flexWrap: 'wrap', gap: 6 }}>
        <span style={{ fontWeight: 700, fontSize: '12.5px' }}>
          Emogasanalisi ({tableSamples.length}/{allSamples.length}) <span className="lis-badge">EGA · sim.</span>
        </span>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '11.5px', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}>
            <input type="checkbox" checked={showTrend} onChange={e => setShowTrend(e.target.checked)} />
            Trend grafico
          </label>
          <div className="lis-filter-group">
            {([
              ['today', 'Oggi'],
              ['3d', '3 giorni'],
              ['7d', '7 giorni'],
              ['all', 'Tutto'],
            ] as const).map(([k, lbl]) => (
              <button key={k} type="button" className={`lis-filter-btn ${range === k ? 'active' : ''}`} onClick={() => setRange(k)}>
                {lbl}
              </button>
            ))}
          </div>
        </span>
      </div>

      {showTrend && latest && (
        <div className="ega-trend-box">
          <div className="ega-trend-head">
            <div className="lis-filter-group">
              {METRICS.map(m => (
                <button
                  key={m.key}
                  type="button"
                  className={`lis-filter-btn ${metricKey === m.key ? 'active' : ''}`}
                  onClick={() => setMetricKey(m.key)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="ega-trend-summary">
              <span>
                Ultimo <strong>{metric.label}</strong>: <strong>{latest[metric.key]}{metric.unit ? ` ${metric.unit}` : ''}</strong>
              </span>
              {metric.key === 'pf' && (
                <span className={`ega-badge ${pfClass(latest.pf)}`}>{pfLabel(latest.pf)}</span>
              )}
              {diff !== null && (
                <span className="muted" style={{ fontSize: '11px' }}>
                  ({diff > 0 ? '+' : ''}{diff} vs prec.)
                </span>
              )}
              <span className="muted" style={{ fontSize: '10.5px' }}>
                · {range === 'today' ? 'andamento ultimi 7 gg' : `andamento ${trendDates.length} gg`}
              </span>
            </div>
          </div>
          <EgaTrendChart samples={trendSamples} metric={metric} />
        </div>
      )}

      <div className="lab-scroll">
        <table className="lab-table compact">
          <thead>
            <tr>
              <th>Ora</th>
              <th>Tipo</th>
              <th>FiO₂</th>
              <th>P/F</th>
              <th>pH</th>
              <th>pCO₂</th>
              <th>pO₂</th>
              <th>HCO₃⁻</th>
              <th>BE</th>
              <th>Lattati</th>
              <th>K⁺</th>
              <th>Glic.</th>
              <th>Hb</th>
            </tr>
          </thead>
          <tbody>
            {visibleDates.map(d => {
              const rows = tableSamples.filter(s => s.date === d).reverse(); // più recente in alto
              return (
                <React.Fragment key={d}>
                  <tr className="lab-group">
                    <td colSpan={13}>{dayLabel(d)} ({rows.length} EGA)</td>
                  </tr>
                  {rows.map(s => {
                    const isLatest = s.id === latest?.id;
                    return (
                      <tr key={s.id} className={isLatest ? 'ega-row-latest' : ''}>
                        <td className="font-mono" style={{ fontWeight: isLatest ? 700 : 500 }}>
                          {s.time}{isLatest && <span className="ega-latest-dot" title="Ultimo EGA" />}
                        </td>
                        <td className="muted">{s.type}</td>
                        <td>{s.fio2}%</td>
                        <td><span className={`ega-val ${pfClass(s.pf)}`}>{s.pf}</span></td>
                        <td><span className={`ega-val ${valClass(s.ph, 7.35, 7.45, 7.20, 7.60)}`}>{s.ph.toFixed(2)}</span></td>
                        <td><span className={`ega-val ${valClass(s.pco2, 35, 45, 25, 65)}`}>{s.pco2.toFixed(1)}</span></td>
                        <td><span className={`ega-val ${valClass(s.po2, 80, 120, 60)}`}>{s.po2}</span></td>
                        <td><span className={`ega-val ${valClass(s.hco3, 22, 26, 15, 34)}`}>{s.hco3.toFixed(1)}</span></td>
                        <td><span className={`ega-val ${valClass(s.be, -2, 2, -8, 8)}`}>{s.be > 0 ? `+${s.be.toFixed(1)}` : s.be.toFixed(1)}</span></td>
                        <td><span className={`ega-val ${valClass(s.lac, 0.5, 2.0, undefined, 4.0)}`}>{s.lac.toFixed(1)}</span></td>
                        <td><span className={`ega-val ${valClass(s.k, 3.5, 5.1, 2.8, 6.0)}`}>{s.k.toFixed(1)}</span></td>
                        <td><span className={`ega-val ${valClass(s.glu, 70, 140, 55, 250)}`}>{s.glu}</span></td>
                        <td><span className={`ega-val ${valClass(s.hb, 12, 16, 7)}`}>{s.hb.toFixed(1)}</span></td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
