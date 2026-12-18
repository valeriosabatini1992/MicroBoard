'use client';
import React, { useMemo, useState } from 'react';
import { Patient } from '@/lib/types';
import { simulateEga, EgaSample, LabParam } from '@/lib/lisSim';
import { fmtDMY, todayISO } from '@/lib/logic';
import { Sparkline } from './LabResultsPanel';

type DayRange = 'today' | '2d' | '3d' | '7d' | 'all';

interface EgaRowDef {
  key: keyof Pick<EgaSample, 'fio2' | 'pf' | 'ph' | 'pco2' | 'po2' | 'hco3' | 'be' | 'lac' | 'k' | 'glu' | 'hb'>;
  label: string;
  unit: string;
  ref: string;
  low: number;
  high: number;
  dec: number;
  critLow?: number;
  critHigh?: number;
  isPf?: boolean;
  noSpark?: boolean;
  fmt?: (v: number) => string;
}

const EGA_ROWS: EgaRowDef[] = [
  { key: 'fio2', label: 'FiO₂', unit: '%', ref: '21', low: 21, high: 100, dec: 0, noSpark: true, fmt: v => `${v}%` },
  { key: 'pf', label: 'P/F', unit: 'mmHg', ref: '≥ 300', low: 300, high: 500, dec: 0, isPf: true },
  { key: 'ph', label: 'pH', unit: '', ref: '7.35–7.45', low: 7.35, high: 7.45, dec: 2, critLow: 7.20, critHigh: 7.60, fmt: v => v.toFixed(2) },
  { key: 'pco2', label: 'pCO₂', unit: 'mmHg', ref: '35–45', low: 35, high: 45, dec: 1, critLow: 25, critHigh: 65, fmt: v => v.toFixed(1) },
  { key: 'po2', label: 'pO₂', unit: 'mmHg', ref: '80–120', low: 80, high: 120, dec: 0, critLow: 60 },
  { key: 'hco3', label: 'HCO₃⁻', unit: 'mmol/L', ref: '22–26', low: 22, high: 26, dec: 1, critLow: 15, critHigh: 34, fmt: v => v.toFixed(1) },
  { key: 'be', label: 'BE', unit: 'mmol/L', ref: '-2 / +2', low: -2, high: 2, dec: 1, critLow: -8, critHigh: 8, fmt: v => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)) },
  { key: 'lac', label: 'Lattati', unit: 'mmol/L', ref: '0.5–2.0', low: 0.5, high: 2.0, dec: 1, critHigh: 4.0, fmt: v => v.toFixed(1) },
  { key: 'k', label: 'K⁺', unit: 'mmol/L', ref: '3.5–5.1', low: 3.5, high: 5.1, dec: 1, critLow: 2.8, critHigh: 6.0, fmt: v => v.toFixed(1) },
  { key: 'glu', label: 'Glicemia', unit: 'mg/dL', ref: '70–140', low: 70, high: 140, dec: 0, critLow: 55, critHigh: 250 },
  { key: 'hb', label: 'Hb', unit: 'g/dL', ref: '12–16', low: 12, high: 16, dec: 1, critLow: 7.0, fmt: v => v.toFixed(1) },
];

const shortDate = (d: string) => fmtDMY(d).slice(0, 5);

const cellClass = (row: EgaRowDef, v: number) => {
  if (row.key === 'fio2') return '';
  if (row.isPf) {
    return v < 100 ? 'ega-crit' : v < 200 ? 'ega-high' : v < 300 ? 'ega-warn' : 'ega-ok';
  }
  if ((row.critLow !== undefined && v <= row.critLow) || (row.critHigh !== undefined && v >= row.critHigh)) return 'ega-crit';
  if (v > row.high) return 'ega-warn';
  if (v < row.low) return 'ega-low';
  return '';
};

const EgaDelta = ({ row, samples }: { row: EgaRowDef; samples: EgaSample[] }) => {
  if (samples.length < 2 || row.key === 'fio2') return <span className="muted">–</span>;
  const a = samples[samples.length - 2][row.key];
  const b = samples[samples.length - 1][row.key];
  const diff = b - a;
  if (Math.abs(diff) < (row.dec === 2 ? 0.02 : row.dec === 1 ? 0.2 : 3)) {
    return <span className="muted">→ stabile</span>;
  }
  let better: boolean;
  if (row.isPf) {
    better = b > a;
  } else {
    const mid = (row.low + row.high) / 2;
    better = Math.abs(b - mid) < Math.abs(a - mid);
  }
  return (
    <span style={{ color: better ? '#15803d' : '#be123c', fontWeight: 600 }}>
      {diff > 0 ? '▲' : '▼'} {diff > 0 ? '+' : ''}{diff.toFixed(row.dec)}
    </span>
  );
};

/** Grafico P/F espandibile con proporzioni 1:1 fisse (zero deformazioni) e bande ARDS */
const PfBigChart = ({ samples }: { samples: EgaSample[] }) => {
  if (!samples.length) return null;
  const w = Math.max(640, samples.length * 46);
  const h = 175;
  const padL = 36;
  const padR = 24;
  const padT = 16;
  const padB = 26;

  const vals = samples.map(s => s.pf);
  const lo = Math.min(50, ...vals) - 15;
  const hi = Math.max(360, ...vals) + 25;

  const x = (i: number) =>
    padL + (samples.length === 1 ? (w - padL - padR) / 2 : (i * (w - padL - padR)) / (samples.length - 1));
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (h - padT - padB);
  const d = samples.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.pf).toFixed(1)}`).join(' ');
  const step = Math.max(1, Math.ceil(samples.length / 10));

  return (
    <svg width={w} height={h} style={{ display: 'block' }} aria-label="Trend P/F">
      <rect x={padL} width={w - padL - padR} y={padT} height={Math.max(0, y(300) - padT)} fill="#f0fdf4" />
      <rect x={padL} width={w - padL - padR} y={y(300)} height={Math.max(0, y(200) - y(300))} fill="#fffbeb" />
      <rect x={padL} width={w - padL - padR} y={y(200)} height={Math.max(0, y(100) - y(200))} fill="#fff7ed" />
      <rect x={padL} width={w - padL - padR} y={y(100)} height={Math.max(0, h - padB - y(100))} fill="#fff1f2" />
      {[300, 200, 100].map(th => (
        <g key={th}>
          <line x1={padL} x2={w - padR} y1={y(th)} y2={y(th)} stroke="#cbd5e1" strokeDasharray="3,3" strokeWidth={1} />
          <text x={padL - 5} y={y(th) + 3.5} fontSize={10} textAnchor="end" fill="#64748b">{th}</text>
        </g>
      ))}
      <path d={d} fill="none" stroke="#0f172a" strokeWidth={2} />
      {samples.map((s, i) => {
        const cx = x(i);
        const cy = y(s.pf);
        const fill = s.pf < 100 ? '#be123c' : s.pf < 200 ? '#ea580c' : s.pf < 300 ? '#d97706' : '#16a34a';
        const showLbl = i === samples.length - 1 || i % step === 0;
        return (
          <g key={s.id}>
            <circle cx={cx} cy={cy} r={i === samples.length - 1 ? 4 : 3} fill={fill}>
              <title>{`${fmtDMY(s.date)} ${s.time} · P/F ${s.pf} (FiO₂ ${s.fio2}%)`}</title>
            </circle>
            {showLbl && (
              <>
                <text x={cx} y={cy - 7} fontSize={9.5} textAnchor="middle" fontWeight={i === samples.length - 1 ? 700 : 500} fill="#0f172a">
                  {s.pf}
                </text>
                <text x={cx} y={h - 6} fontSize={9.5} textAnchor="middle" fill="#64748b">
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
  const [range, setRange] = useState<DayRange>('2d');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const uniqueDatesDesc = useMemo(
    () => Array.from(new Set(allSamples.map(s => s.date))).sort((a, b) => b.localeCompare(a)),
    [allSamples]
  );

  // Giorni dal più recente a SINISTRA al più vecchio a destra
  const visibleDates = useMemo(() => {
    if (range === 'today') return uniqueDatesDesc.slice(0, 1);
    if (range === '2d') return uniqueDatesDesc.slice(0, 2);
    if (range === '3d') return uniqueDatesDesc.slice(0, 3);
    if (range === '7d') return uniqueDatesDesc.slice(0, 7);
    return uniqueDatesDesc;
  }, [uniqueDatesDesc, range]);

  const samples = useMemo(
    () => allSamples.filter(s => visibleDates.includes(s.date)),
    [allSamples, visibleDates]
  );

  // Anche dentro ogni giorno: orario più recente a SINISTRA
  const dayGroups = useMemo(
    () =>
      visibleDates.map(d => ({
        date: d,
        label: d === todayISO ? `Oggi (${shortDate(d)})` : shortDate(d),
        cols: samples.filter(s => s.date === d).reverse(),
      })),
    [visibleDates, samples]
  );

  const latestId = allSamples[allSamples.length - 1]?.id;
  const totalCols = dayGroups.reduce((acc, g) => acc + g.cols.length, 0) + 4;

  return (
    <div>
      <div className="exam-table-bar compact" style={{ flexWrap: 'wrap', gap: 6 }}>
        <span style={{ fontWeight: 700, fontSize: '12.5px' }}>
          Emogasanalisi ({samples.length}/{allSamples.length}) <span className="lis-badge">EGA · sim.</span>
          <span className="muted" style={{ fontWeight: 400, fontSize: '11px', marginLeft: 8 }}>
            Clicca su P/F (o un parametro) per aprire il grafico trend
          </span>
        </span>
        <div className="lis-filter-group">
          {([
            ['today', 'Oggi'],
            ['2d', '2 giorni'],
            ['3d', '3 giorni'],
            ['7d', '7 giorni'],
            ['all', 'Tutto'],
          ] as const).map(([k, lbl]) => (
            <button key={k} type="button" className={`lis-filter-btn ${range === k ? 'active' : ''}`} onClick={() => setRange(k)}>
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="lab-scroll">
        <table className="lab-table compact ega-matrix">
          <thead>
            <tr>
              <th rowSpan={2} className="lab-sticky">Parametro</th>
              <th rowSpan={2}>Rif.</th>
              {dayGroups.map((g, gi) => (
                <th
                  key={g.date}
                  colSpan={g.cols.length}
                  className={`ega-day-th ${gi > 0 ? 'ega-day-sep' : ''}`}
                >
                  {g.label}
                </th>
              ))}
              <th rowSpan={2}>Δ vs prec.</th>
              <th rowSpan={2}>Trend</th>
            </tr>
            <tr>
              {dayGroups.map((g, gi) =>
                g.cols.map((s, si) => (
                  <th
                    key={s.id}
                    className={`ega-time-th ${s.id === latestId ? 'lab-last' : ''} ${gi > 0 && si === 0 ? 'ega-day-sep' : ''}`}
                  >
                    {s.time}
                  </th>
                ))
              )}
            </tr>
          </thead>
          <tbody>
            {EGA_ROWS.map(row => {
              const synthParam: LabParam = {
                code: row.key,
                name: row.label,
                unit: row.unit,
                low: row.low,
                high: row.high,
                base: row.low,
                vol: 0,
                dec: row.dec,
                critLow: row.critLow,
                critHigh: row.critHigh,
              };
              const pts = allSamples.map(s => ({ date: s.date, value: s[row.key] }));
              const canExpand = !row.noSpark;
              const isOpen = expandedKey === row.key;

              return (
                <React.Fragment key={row.key}>
                  <tr
                    className={canExpand ? 'lab-row' : ''}
                    onClick={() => canExpand && setExpandedKey(isOpen ? null : row.key)}
                    title={canExpand ? `Clicca per il grafico trend di ${row.label}` : undefined}
                  >
                    <td className="lab-sticky">
                      <strong>{row.label}</strong> {row.unit && <span className="muted">{row.unit}</span>}
                    </td>
                    <td className="muted" style={{ whiteSpace: 'nowrap' }}>{row.ref}</td>
                    {dayGroups.map((g, gi) =>
                      g.cols.map((s, si) => {
                        const v = s[row.key];
                        const cls = cellClass(row, v);
                        return (
                          <td
                            key={s.id}
                            className={`${s.id === latestId ? 'lab-last' : ''} ${gi > 0 && si === 0 ? 'ega-day-sep' : ''}`}
                          >
                            <span className={`ega-val ${cls}`}>{row.fmt ? row.fmt(v) : v}</span>
                          </td>
                        );
                      })
                    )}
                    <td style={{ whiteSpace: 'nowrap', fontSize: '11px' }}>
                      <EgaDelta row={row} samples={allSamples} />
                    </td>
                    <td>
                      {!row.noSpark && <Sparkline prm={synthParam} pts={pts} w={95} h={20} />}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="lab-expanded">
                      <td colSpan={totalCols}>
                        <div style={{ overflowX: 'auto' }}>
                          {row.isPf ? (
                            <PfBigChart samples={allSamples} />
                          ) : (
                            <Sparkline prm={synthParam} pts={pts} w={Math.max(640, pts.length * 46)} h={170} big />
                          )}
                        </div>
                        <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                          {row.isPf
                            ? 'P/F (PaO₂/FiO₂) · fasce cliniche: verde ≥ 300 · ambra 200–299 · arancio 100–199 · rosso < 100 (ARDS severo)'
                            : `${row.label} (${row.unit || 'adimensionale'}) · banda verde = intervallo ${row.ref}`}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
