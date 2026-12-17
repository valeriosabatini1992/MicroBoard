'use client';
import React, { useMemo, useState } from 'react';
import {
  Wind,
  AlertTriangle,
  Pill,
  ShieldAlert,
  Calendar,
  CheckSquare,
  Activity,
  Plus,
} from 'lucide-react';
import { useDashboard } from '@/lib/store';
import { Patient, HandoverSbar } from '@/lib/types';
import { BEDS, daysSince, todayISO } from '@/lib/logic';
import { simulateEga, simulateLabs, getDemoNarrative } from '@/lib/lisSim';
import { parseRecommendation, RecLine } from '@/lib/recParser';

interface BedSummary {
  patient: Patient;
  los: number;
  severity: NonNullable<HandoverSbar['severity']>;
  situation: string;
  recLines: RecLine[];
  pf?: number;
  fio2?: number;
  lac?: number;
  pcr?: number;
  pcrTrend?: 'up' | 'down' | 'flat';
  hb?: number;
  crea?: number;
  k?: number;
  alerts: { label: string; crit?: boolean }[];
  activeAbx: { id: string; drug: string; dosage: string }[];
  activeDevices: { id: string; type: string }[];
}

const SEV_ORDER: Record<NonNullable<HandoverSbar['severity']>, number> = {
  instabile: 0,
  osservare: 1,
  stabile: 2,
};

const SEV_LABEL: Record<NonNullable<HandoverSbar['severity']>, string> = {
  instabile: 'Instabile',
  osservare: 'Da osservare',
  stabile: 'Stabile',
};

export const BedBoard = () => {
  const { db, ui, setPid } = useDashboard();
  const [todoTab, setTodoTab] = useState<'all' | 'scheduled' | 'todo'>('all');

  const occupiedSummaries = useMemo<BedSummary[]>(() => {
    const occupied = [...db.patients].sort((a, b) => Number(a.bed) - Number(b.bed));
    return occupied.map(p => {
      const abx = (db.antibiotics || []).filter(a => a.pid === p.id);
      const activeAbx = abx.filter(a => a.status === 'active');
      const activeDevices = (db.devices || []).filter(d => d.pid === p.id && !d.removalDate);
      const demo = getDemoNarrative(p, abx);

      const severity: NonNullable<HandoverSbar['severity']> =
        p.sbar?.severity || demo?.sbar.severity || 'osservare';
      const situation = p.sbar?.situation || demo?.sbar.situation || '';
      const rawRec = p.sbar?.recommendation || demo?.sbar.recommendation || '';
      const recLines = parseRecommendation(rawRec);

      const egas = simulateEga(p);
      const lastEga = egas[egas.length - 1];
      const labs = simulateLabs(p);
      const lastLab = (k: string) => {
        const arr = labs[k];
        return arr?.[arr.length - 1]?.value;
      };
      const prevLab = (k: string) => {
        const arr = labs[k];
        return arr && arr.length >= 2 ? arr[arr.length - 2].value : undefined;
      };

      const pcr = lastLab('PCR');
      const pcrPrev = prevLab('PCR');
      const pcrTrend: 'up' | 'down' | 'flat' | undefined =
        pcr !== undefined && pcrPrev !== undefined
          ? pcr > pcrPrev * 1.05
            ? 'up'
            : pcr < pcrPrev * 0.95
            ? 'down'
            : 'flat'
          : undefined;
      const hb = lastLab('HB');
      const crea = lastLab('CREA');
      const k = lastLab('K');

      const alerts: { label: string; crit?: boolean }[] = [];
      if (lastEga && lastEga.pf < 200) alerts.push({ label: `P/F ${lastEga.pf}`, crit: lastEga.pf < 120 });
      if (lastEga && lastEga.lac > 2.0) alerts.push({ label: `Lattati ${lastEga.lac.toFixed(1)}`, crit: lastEga.lac >= 4.0 });
      if (hb !== undefined && hb < 8.5) alerts.push({ label: `Hb ${hb}`, crit: hb < 7.5 });
      if (k !== undefined && (k < 3.3 || k > 5.3)) alerts.push({ label: `K⁺ ${k}`, crit: k < 2.8 || k > 6.0 });
      if (crea !== undefined && crea > 2.0) alerts.push({ label: `Crea ${crea}` });
      if (pcr !== undefined && pcr > 15) alerts.push({ label: `PCR ${pcr}` });

      return {
        patient: p,
        los: daysSince(p.admitted),
        severity,
        situation,
        recLines,
        pf: lastEga?.pf,
        fio2: lastEga?.fio2,
        lac: lastEga?.lac,
        pcr,
        pcrTrend,
        hb,
        crea,
        k,
        alerts,
        activeAbx,
        activeDevices,
      };
    });
  }, [db.patients, db.antibiotics, db.devices]);

  const freeBeds = useMemo(() => {
    const used = new Set(db.patients.map(p => Number(p.bed)));
    return Array.from({ length: BEDS }, (_, i) => i + 1).filter(n => !used.has(n));
  }, [db.patients]);

  // Box 1: Priorità cliniche (Instabili e Da osservare)
  const priorityList = useMemo(
    () =>
      [...occupiedSummaries]
        .filter(s => s.severity !== 'stabile')
        .sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || Number(a.patient.bed) - Number(b.patient.bed)),
    [occupiedSummaries]
  );
  const stableCount = occupiedSummaries.filter(s => s.severity === 'stabile').length;

  // Box 2: Eventi schedulati (Agenda TI) + To-do del turno (☐)
  const scheduledAll = useMemo(() => {
    const out: { patient: Patient; dateLabel: string; isoDate: string; time?: string; text: string }[] = [];
    for (const s of occupiedSummaries) {
      for (const r of s.recLines) {
        if (r.kind === 'scheduled') {
          out.push({ patient: s.patient, dateLabel: r.dateLabel, isoDate: r.isoDate, time: r.time, text: r.text });
        }
      }
    }
    return out.sort((a, b) => `${a.isoDate} ${a.time || '99:99'}`.localeCompare(`${b.isoDate} ${b.time || '99:99'}`));
  }, [occupiedSummaries]);

  const todosAll = useMemo(() => {
    const out: { patient: Patient; text: string }[] = [];
    for (const s of occupiedSummaries) {
      for (const r of s.recLines) {
        if (r.kind === 'todo' && !r.checked) {
          out.push({ patient: s.patient, text: r.text });
        }
      }
    }
    return out;
  }, [occupiedSummaries]);

  // Box 3: Alert clinici / Lab critici
  const alertBeds = useMemo(
    () => occupiedSummaries.filter(s => s.alerts.length > 0),
    [occupiedSummaries]
  );

  return (
    <div className="icu-dash">
      {/* FASCIA SUPERIORE: Cruscotto operativo del turno (3 pannelli) */}
      <section className="dash-radar-grid" aria-label="Cruscotto operativo del turno">
        {/* Pannello 1: Priorità cliniche */}
        <div className="radar-box">
          <div className="radar-head">
            <span className="radar-title"><Activity size={13} color="#be123c" /> Priorità reparto</span>
            <span className="muted" style={{ fontSize: '11px' }}>{stableCount} stabili</span>
          </div>
          <div className="radar-list">
            {priorityList.length > 0 ? (
              priorityList.map(s => (
                <button key={s.patient.id} type="button" className="radar-row" onClick={() => setPid(s.patient.id)}>
                  <span className="radar-bed">L{s.patient.bed}</span>
                  <span className={`radar-sev ${s.severity}`}>{SEV_LABEL[s.severity]}</span>
                  <span className="radar-txt">
                    <strong>{s.patient.code}</strong> · {s.patient.summary}
                  </span>
                </button>
              ))
            ) : (
              <div className="radar-empty">Tutti i pazienti risultano stabili.</div>
            )}
          </div>
        </div>

        {/* Pannello 2: Agenda eventi schedulati & To-do del turno */}
        <div className="radar-box">
          <div className="radar-head">
            <span className="radar-title"><CheckSquare size={13} color="#0369a1" /> Agenda & To-do reparto</span>
            <div className="lis-filter-group">
              <button type="button" className={`lis-filter-btn ${todoTab === 'all' ? 'active' : ''}`} onClick={() => setTodoTab('all')}>
                Tutti ({scheduledAll.length + todosAll.length})
              </button>
              <button type="button" className={`lis-filter-btn ${todoTab === 'scheduled' ? 'active' : ''}`} onClick={() => setTodoTab('scheduled')}>
                Agenda ({scheduledAll.length})
              </button>
              <button type="button" className={`lis-filter-btn ${todoTab === 'todo' ? 'active' : ''}`} onClick={() => setTodoTab('todo')}>
                To-do ({todosAll.length})
              </button>
            </div>
          </div>
          <div className="radar-list">
            {(todoTab === 'all' || todoTab === 'scheduled') &&
              scheduledAll.map((ev, i) => (
                <button key={`sc-${i}`} type="button" className="radar-row" onClick={() => setPid(ev.patient.id)}>
                  <span className="radar-bed">L{ev.patient.bed}</span>
                  <span className={`sbar-sched-pill ${ev.isoDate === todayISO ? 'today' : ''}`}>
                    <Calendar size={9} /> {ev.dateLabel.slice(0, 5)}{ev.time ? ` ${ev.time}` : ''}
                  </span>
                  <span className="radar-txt">{ev.text}</span>
                </button>
              ))}
            {(todoTab === 'all' || todoTab === 'todo') &&
              todosAll.map((td, i) => (
                <button key={`td-${i}`} type="button" className="radar-row" onClick={() => setPid(td.patient.id)}>
                  <span className="radar-bed">L{td.patient.bed}</span>
                  <span className="radar-box-chk">☐</span>
                  <span className="radar-txt">{td.text}</span>
                </button>
              ))}
            {scheduledAll.length === 0 && todosAll.length === 0 && (
              <div className="radar-empty">Nessun to-do o evento schedulato nelle SBAR.</div>
            )}
          </div>
        </div>

        {/* Pannello 3: Alert clinici / Lab critici odierni */}
        <div className="radar-box">
          <div className="radar-head">
            <span className="radar-title"><AlertTriangle size={13} color="#b45309" /> Alert clinici / Lab</span>
            <span className="muted" style={{ fontSize: '11px' }}>{alertBeds.length} letti</span>
          </div>
          <div className="radar-list">
            {alertBeds.length > 0 ? (
              alertBeds.map(s => (
                <button key={s.patient.id} type="button" className="radar-row" onClick={() => setPid(s.patient.id)}>
                  <span className="radar-bed">L{s.patient.bed}</span>
                  <span className="radar-alert-pills">
                    {s.alerts.map((al, i) => (
                      <span key={i} className={`radar-alert-pill ${al.crit ? 'crit' : ''}`}>{al.label}</span>
                    ))}
                  </span>
                </button>
              ))
            ) : (
              <div className="radar-empty">Nessun valore critico rilevato negli ultimi esami.</div>
            )}
          </div>
        </div>
      </section>

      {/* GRIGLIA LETTI OCCUPATI (3-4 card ampie per riga, orientate alla clinica) */}
      <section className="dash-beds-grid" aria-label="Letti occupati">
        {occupiedSummaries.map(s => {
          const p = s.patient;
          const previewActions = s.recLines.filter(r => r.kind === 'scheduled' || r.kind === 'todo').slice(0, 2);

          return (
            <button
              key={p.id}
              type="button"
              className={`dash-card sev-border-${s.severity} ${ui.pid === p.id ? 'selected' : ''}`}
              onClick={() => setPid(p.id)}
            >
              {/* Header card */}
              <div className="dc-head">
                <div className="dc-id">
                  <span className="dc-bed">L{p.bed}</span>
                  <strong className="dc-code">{p.code}</strong>
                  <span className="dc-meta">{p.age}{p.sex} · gg {s.los}</span>
                </div>
                <div className="dc-tags">
                  {p.airway && (
                    <span className={`clin-tag ${p.airway === 'TRK' ? 'trk' : 'iot'}`}>
                      <Wind size={10} /> {p.airway}
                    </span>
                  )}
                  <span className={`radar-sev ${s.severity}`}>{SEV_LABEL[s.severity]}</span>
                </div>
              </div>

              {/* Diagnosi + eventuali alert allergie/isolamento */}
              <div className="dc-dx">
                <span>{p.summary}</span>
                <div className="dc-sub-tags">
                  {p.allergies && p.allergies.toLowerCase() !== 'nessuna' && (
                    <span className="clin-tag allergy"><AlertTriangle size={9} /> All: {p.allergies}</span>
                  )}
                  {p.iso && p.iso.type.toLowerCase() !== 'standard' && (
                    <span className="clin-tag iso"><ShieldAlert size={9} /> Isol. {p.iso.type.toLowerCase()}</span>
                  )}
                </div>
              </div>

              {/* 4 Parametri chiave (P/F, Lattati, PCR, Hb/Crea) */}
              <div className="dc-kpis">
                <div className="dc-kpi">
                  <span>P/F {s.fio2 ? `(${s.fio2}%)` : ''}</span>
                  <strong className={s.pf !== undefined ? (s.pf < 150 ? 'snap-crit' : s.pf < 300 ? 'snap-warn' : 'snap-ok') : ''}>
                    {s.pf ?? '—'}
                  </strong>
                </div>
                <div className="dc-kpi">
                  <span>Lattati</span>
                  <strong className={s.lac !== undefined ? (s.lac >= 4 ? 'snap-crit' : s.lac > 2 ? 'snap-warn' : '') : ''}>
                    {s.lac !== undefined ? s.lac.toFixed(1) : '—'}
                  </strong>
                </div>
                <div className="dc-kpi">
                  <span>PCR</span>
                  <strong className={s.pcr !== undefined && s.pcr > 10 ? 'snap-warn' : ''}>
                    {s.pcr ?? '—'}{s.pcrTrend === 'up' ? ' ↑' : s.pcrTrend === 'down' ? ' ↓' : ''}
                  </strong>
                </div>
                <div className="dc-kpi">
                  <span>Hb / Crea</span>
                  <strong>
                    <span className={s.hb !== undefined && s.hb < 8.5 ? 'snap-crit' : ''}>{s.hb ?? '—'}</span>
                    <span className="muted"> / </span>
                    <span className={s.crea !== undefined && s.crea > 2 ? 'snap-warn' : ''}>{s.crea ?? '—'}</span>
                  </strong>
                </div>
              </div>

              {/* Prossime azioni / eventi schedulati dalla R */}
              {previewActions.length > 0 ? (
                <div className="dc-actions">
                  {previewActions.map((act, idx) =>
                    act.kind === 'scheduled' ? (
                      <div key={idx} className="dc-act-row">
                        <span className="sbar-sched-pill">
                          <Calendar size={9} /> {act.dateLabel.slice(0, 5)}{act.time ? ` ${act.time}` : ''}
                        </span>
                        <span className="dc-act-txt">{act.text}</span>
                      </div>
                    ) : (
                      <div key={idx} className="dc-act-row">
                        <span className="radar-box-chk">☐</span>
                        <span className="dc-act-txt">{act.text}</span>
                      </div>
                    )
                  )}
                </div>
              ) : (
                s.situation && <div className="dc-sit muted">{s.situation}</div>
              )}

              {/* Footer compatto: terapia antibiotica + presidi */}
              <div className="dc-foot">
                {s.activeAbx.length > 0 ? (
                  <span className="dc-abx" title={s.activeAbx.map(a => `${a.drug} (${a.dosage})`).join(', ')}>
                    <Pill size={10} /> <span className="dc-abx-txt">{s.activeAbx.map(a => a.drug).join(' · ')}</span>
                  </span>
                ) : (
                  <span className="muted" style={{ fontSize: '10.5px' }}>Nessun antibiotico</span>
                )}
                {s.activeDevices.length > 0 && (
                  <span className="dc-devs">{s.activeDevices.map(d => d.type).join(' · ')}</span>
                )}
              </div>
            </button>
          );
        })}
      </section>

      {/* STRISCIA COMPATTA LETTI LIBERI */}
      {freeBeds.length > 0 && (
        <section className="dash-free-bar" aria-label="Letti liberi">
          <span className="dash-free-lbl">Letti liberi ({freeBeds.length}):</span>
          <div className="dash-free-pills">
            {freeBeds.map(n => (
              <button
                key={n}
                type="button"
                className="dash-free-btn"
                onClick={() => document.dispatchEvent(new CustomEvent('open-admit-modal', { detail: { bed: n } }))}
              >
                <Plus size={11} /> Letto {n}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
