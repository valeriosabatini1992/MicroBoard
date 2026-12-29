'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Wind,
  AlertTriangle,
  Pill,
  ShieldAlert,
  Calendar,
  CheckSquare,
  Plus,
  NotebookPen,
  Pencil,
  Check,
  X,
  Microscope,
} from 'lucide-react';
import { useDashboard } from '@/lib/store';
import { Patient, HandoverSbar } from '@/lib/types';
import { compareBeds, daysSince, icuDay, todayISO } from '@/lib/logic';
import wardLayout from '@/lib/ward-layout.json';
import { simulateEga, simulateLabs, getDemoNarrative, isLisMicroBed, simulateLisMicro } from '@/lib/lisSim';
import { parseRecommendation, RecLine, toggleTodoInRecommendation, toggleScheduledInRecommendation } from '@/lib/recParser';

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
  criticalAlerts: string[];
  recentMicro: { org: string; site: string; mdro?: string }[];
  activeAbx: { id: string; drug: string; dosage: string; days: number }[];
}

const SEV_LABEL: Record<NonNullable<HandoverSbar['severity']>, string> = {
  instabile: 'Instabile',
  osservare: 'Da osservare',
  stabile: 'Stabile',
};

const WARD_NOTES_PLACEHOLDER =
  'Dimissioni, ingressi previsti, pazienti da seguire...';

const MED_ACRONYMS = /\b(vap|hiv|tbc|dcp|kpc|cre|mrsa|vre|esbl|hsv-1|hsv|ards|ecmo|crrt|iot|trk|cvc|picc|bal|tc|rx|rm|ega|ti|ps)\b/gi;

/** Normalizza diagnosi tutte in MAIUSCOLO o tutte in minuscolo preservando gli acronimi medici */
function normalizeDx(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  const letters = s.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const isAllUpper = letters.length > 4 && letters === letters.toUpperCase();
  const isAllLower = letters.length > 4 && letters === letters.toLowerCase();
  let out = s;
  if (isAllUpper) {
    out = s.toLowerCase();
    out = out.charAt(0).toUpperCase() + out.slice(1);
    out = out.replace(MED_ACRONYMS, m => m.toUpperCase());
  } else if (isAllLower) {
    out = s.charAt(0).toUpperCase() + s.slice(1);
    out = out.replace(MED_ACRONYMS, m => m.toUpperCase());
  }
  return out;
}

export const BedBoard = () => {
  const { db, ui, setPid, setWardNotes, updatePatient } = useDashboard();
  const [todoTab, setTodoTab] = useState<'all' | 'scheduled' | 'todo'>('all');
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState(db.wardNotes || '');

  useEffect(() => {
    setNotesDraft(db.wardNotes || '');
  }, [db.wardNotes]);

  const occupiedSummaries = useMemo<BedSummary[]>(() => {
    const occupied = [...db.patients].sort((a, b) => compareBeds(a.bed, b.bed));
    return occupied.map(p => {
      const abx = (db.antibiotics || []).filter(a => a.pid === p.id);
      const activeAbx = abx
        .filter(a => a.status === 'active')
        .sort((a, b) => b.startDate.localeCompare(a.startDate))
        .map(a => ({ id: a.id, drug: a.drug, dosage: a.dosage, days: daysSince(a.startDate) + 1 }));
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
      const pct = lastLab('PCT');
      const hb = lastLab('HB');
      const plt = lastLab('PLT');
      const inr = lastLab('INR');
      const crea = lastLab('CREA');
      const na = lastLab('NA');
      const k = lastLab('K');

      // SOLO valori clinicamente CRITICI (no alterazioni lievi/moderate)
      const criticalAlerts: string[] = [];
      if (lastEga && lastEga.pf < 150) criticalAlerts.push(`P/F ${lastEga.pf}`);
      if (lastEga && lastEga.lac >= 4.0) criticalAlerts.push(`Lattati ${lastEga.lac.toFixed(1)}`);
      if (lastEga && (lastEga.ph < 7.20 || lastEga.ph > 7.60)) criticalAlerts.push(`pH ${lastEga.ph.toFixed(2)}`);
      if (hb !== undefined && hb < 7.5) criticalAlerts.push(`Hb ${hb}`);
      if (plt !== undefined && plt < 50) criticalAlerts.push(`PLT ${plt}`);
      if (k !== undefined && (k < 2.8 || k > 6.0)) criticalAlerts.push(`K⁺ ${k}`);
      if (na !== undefined && (na < 125 || na > 155)) criticalAlerts.push(`Na⁺ ${na}`);
      if (pct !== undefined && pct >= 10) criticalAlerts.push(`PCT ${pct}`);
      if (inr !== undefined && inr >= 3.0) criticalAlerts.push(`INR ${inr}`);
      if (crea !== undefined && crea >= 4.0) criticalAlerts.push(`Crea ${crea}`);

      // Novità microbiologiche delle ultime 24h (referto ricevuto oggi/ieri o prelievo ≤ 1 gg)
      const bedSamples = isLisMicroBed(p.bed) ? simulateLisMicro(p) : db.samples.filter(s => s.pid === p.id);
      const recentMicro = bedSamples
        .filter(s => {
          if (s.result !== 'pos' || !s.org) return false;
          const refDate = s.receivedAt ? s.receivedAt.slice(0, 10) : s.date;
          return daysSince(refDate) <= 1;
        })
        .map(s => ({ org: s.org, site: s.site, mdro: s.mdro || undefined }));

      return {
        patient: p,
        los: icuDay(p.admitted),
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
        criticalAlerts,
        recentMicro,
        activeAbx,
      };
    });
  }, [db.patients, db.samples, db.antibiotics]);

  const freeBeds = useMemo(() => {
    const used = new Set(db.patients.map(p => String(p.bed)));
    return wardLayout.beds
      .map(b => b.id)
      .filter(id => !used.has(id))
      .sort(compareBeds);
  }, [db.patients]);

  // Box 2: Eventi schedulati (Agenda TI) + To-do del turno (☐)
  const scheduledAll = useMemo(() => {
    const out: { patient: Patient; dateLabel: string; isoDate: string; time?: string; text: string }[] = [];
    for (const s of occupiedSummaries) {
      for (const r of s.recLines) {
        if (r.kind === 'scheduled' && !r.checked) {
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

  // Box 3: Alert critici + Novità microbiologiche ultime 24h
  const criticalBeds = useMemo(
    () => occupiedSummaries.filter(s => s.criticalAlerts.length > 0),
    [occupiedSummaries]
  );
  const microNews24h = useMemo(() => {
    const out: { patient: Patient; org: string; site: string; mdro?: string }[] = [];
    for (const s of occupiedSummaries) {
      for (const m of s.recentMicro) {
        out.push({ patient: s.patient, ...m });
      }
    }
    return out;
  }, [occupiedSummaries]);

  const saveNotes = () => {
    setWardNotes(notesDraft.trim());
    setEditingNotes(false);
  };

  const handleToggleTodo = (e: React.MouseEvent, patient: Patient, text: string) => {
    e.stopPropagation();
    const abx = (db.antibiotics || []).filter(a => a.pid === patient.id);
    const demo = getDemoNarrative(patient, abx);
    const baseSbar = patient.sbar || demo?.sbar || { situation: '', background: '', assessment: '', recommendation: '' };
    const nextRec = toggleTodoInRecommendation(baseSbar.recommendation || '', text);
    updatePatient(patient.id, {
      sbar: {
        ...baseSbar,
        recommendation: nextRec,
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      },
    });
  };

  const handleToggleScheduled = (e: React.MouseEvent, patient: Patient, dateLabel: string, text: string) => {
    e.stopPropagation();
    const abx = (db.antibiotics || []).filter(a => a.pid === patient.id);
    const demo = getDemoNarrative(patient, abx);
    const baseSbar = patient.sbar || demo?.sbar || { situation: '', background: '', assessment: '', recommendation: '' };
    const nextRec = toggleScheduledInRecommendation(baseSbar.recommendation || '', dateLabel, text);
    updatePatient(patient.id, {
      sbar: {
        ...baseSbar,
        recommendation: nextRec,
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      },
    });
  };

  return (
    <div className="icu-dash">
      {/* FASCIA SUPERIORE: 3 pannelli operativi */}
      <section className="dash-radar-grid" aria-label="Riepilogo turno">
        {/* Pannello 1: Note di reparto & Movimenti */}
        <div className="radar-box">
          <div className="radar-head">
            <span className="radar-title"><NotebookPen size={13} color="#0f766e" /> Note di reparto</span>
            {!editingNotes ? (
              <button type="button" className="ov-action-btn" onClick={() => setEditingNotes(true)}>
                <Pencil size={10} /> Modifica
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="ov-action-btn primary" onClick={saveNotes}>
                  <Check size={10} /> Salva
                </button>
                <button type="button" className="ov-action-btn" onClick={() => { setNotesDraft(db.wardNotes || ''); setEditingNotes(false); }}>
                  <X size={10} />
                </button>
              </div>
            )}
          </div>
          {!editingNotes ? (
            <div
              className={`ward-notes-view ${db.wardNotes ? '' : 'empty'}`}
              onClick={() => setEditingNotes(true)}
              title="Clicca per modificare le note di reparto"
            >
              {db.wardNotes || WARD_NOTES_PLACEHOLDER}
            </div>
          ) : (
            <textarea
              className="ward-notes-ta"
              rows={5}
              value={notesDraft}
              onChange={e => setNotesDraft(e.target.value)}
              placeholder={WARD_NOTES_PLACEHOLDER}
              autoFocus
            />
          )}
        </div>

        {/* Pannello 2: Agenda eventi schedulati & To-do del turno */}
        <div className="radar-box">
          <div className="radar-head">
            <span className="radar-title"><CheckSquare size={14} strokeWidth={2} color="#475569" /> Agenda & To-do</span>
            <div className="quiet-seg">
              <button type="button" className={`quiet-seg-btn ${todoTab === 'all' ? 'active' : ''}`} onClick={() => setTodoTab('all')}>
                Tutti <span>{scheduledAll.length + todosAll.length}</span>
              </button>
              <button type="button" className={`quiet-seg-btn ${todoTab === 'scheduled' ? 'active' : ''}`} onClick={() => setTodoTab('scheduled')}>
                Agenda <span>{scheduledAll.length}</span>
              </button>
              <button type="button" className={`quiet-seg-btn ${todoTab === 'todo' ? 'active' : ''}`} onClick={() => setTodoTab('todo')}>
                To-do <span>{todosAll.length}</span>
              </button>
            </div>
          </div>
          <div className="radar-list">
            {(todoTab === 'all' || todoTab === 'scheduled') &&
              scheduledAll.map((ev, i) => (
                <div key={`sc-${i}`} className="radar-row radar-row-todo">
                  <button
                    type="button"
                    className="radar-chk-btn"
                    title="Segna evento come eseguito"
                    aria-label={`Segna eseguito: ${ev.text}`}
                    onClick={e => handleToggleScheduled(e, ev.patient, ev.dateLabel, ev.text)}
                  >
                    ☐
                  </button>
                  <button type="button" className="radar-todo-open" onClick={() => setPid(ev.patient.id)}>
                    <span className="radar-bed">L{ev.patient.bed}</span>
                    <span className={`sbar-sched-pill ${ev.isoDate === todayISO ? 'today' : ''}`}>
                      <Calendar size={9} /> {ev.dateLabel.slice(0, 5)}{ev.time ? ` ${ev.time}` : ''}
                    </span>
                    <span className="radar-txt">{ev.text}</span>
                  </button>
                </div>
              ))}
            {(todoTab === 'all' || todoTab === 'todo') &&
              todosAll.map((td, i) => (
                <div key={`td-${i}`} className="radar-row radar-row-todo">
                  <button
                    type="button"
                    className="radar-chk-btn"
                    title="Segna come completato"
                    aria-label={`Segna completato: ${td.text}`}
                    onClick={e => handleToggleTodo(e, td.patient, td.text)}
                  >
                    ☐
                  </button>
                  <button type="button" className="radar-todo-open" onClick={() => setPid(td.patient.id)}>
                    <span className="radar-bed">L{td.patient.bed}</span>
                    <span className="radar-txt">{td.text}</span>
                  </button>
                </div>
              ))}
            {scheduledAll.length === 0 && todosAll.length === 0 && (
              <div className="radar-empty">Nessuna attività o appuntamento.</div>
            )}
          </div>
        </div>

        {/* Pannello 3: Alert critici & Novità microbiologiche 24h */}
        <div className="radar-box">
          <div className="radar-head">
            <span className="radar-title"><AlertTriangle size={13} color="#be123c" /> Alert critici & Micro 24h</span>
            <span className="muted" style={{ fontSize: '11px' }}>{criticalBeds.length + microNews24h.length} avvisi</span>
          </div>
          <div className="radar-list">
            {criticalBeds.map(s => (
              <button key={`cr-${s.patient.id}`} type="button" className="radar-row" onClick={() => setPid(s.patient.id)}>
                <span className="radar-bed">L{s.patient.bed}</span>
                <span className="radar-alert-pills">
                  {s.criticalAlerts.map((lbl, i) => (
                    <span key={i} className="radar-alert-pill crit">{lbl}</span>
                  ))}
                </span>
              </button>
            ))}
            {microNews24h.map((m, i) => (
              <button key={`mn-${i}`} type="button" className="radar-row" onClick={() => setPid(m.patient.id)}>
                <span className="radar-bed">L{m.patient.bed}</span>
                <span className="radar-micro-pill"><Microscope size={9} /> Micro 24h</span>
                <span className="radar-txt">
                  <strong>{m.org}</strong> <span className="muted">({m.site})</span>
                </span>
              </button>
            ))}
            {criticalBeds.length === 0 && microNews24h.length === 0 && (
              <div className="radar-empty">Nessun allarme o nuovo positivo (24h).</div>
            )}
          </div>
        </div>
      </section>

      {/* GRIGLIA LETTI OCCUPATI (3-4 card ampie per riga, orientate alla clinica) */}
      <section className="dash-beds-grid" aria-label="Letti occupati">
        {occupiedSummaries.map(s => {
          const p = s.patient;

          const handleToggleScheduled = (e: React.MouseEvent, patient: Patient, dateLabel: string, text: string) => {
    e.stopPropagation();
    const abx = (db.antibiotics || []).filter(a => a.pid === patient.id);
    const demo = getDemoNarrative(patient, abx);
    const baseSbar = patient.sbar || demo?.sbar || { situation: '', background: '', assessment: '', recommendation: '' };
    const nextRec = toggleScheduledInRecommendation(baseSbar.recommendation || '', dateLabel, text);
    updatePatient(patient.id, {
      sbar: {
        ...baseSbar,
        recommendation: nextRec,
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      },
    });
  };

  return (
            <button
              key={p.id}
              type="button"
              className={`dash-card quiet-card sev-${s.severity} ${ui.pid === p.id ? 'selected' : ''}`}
              onClick={() => setPid(p.id)}
            >
              {/* Header card */}
              <div className="dc-head">
                <div className="dc-id">
                  <span className={`sev-dot ${s.severity}`} title={SEV_LABEL[s.severity]} />
                  <span className="dc-bed">L{p.bed}</span>
                  <strong className="dc-code">{p.code}</strong>
                  <span className="dc-meta">{p.age}{p.sex} · G{s.los}</span>
                </div>
                <div className="dc-tags">
                  {p.airway && (
                    <span className="quiet-tag" title={`Via aerea: ${p.airway}`}>
                      <Wind size={10} /> {p.airway}
                    </span>
                  )}
                  {s.severity === 'instabile' && (
                    <span className="loud-pill crit">Instabile</span>
                  )}
                </div>
              </div>

              {/* Diagnosi + eventuali alert allergie/isolamento */}
              <div className="dc-dx">
                <span className="dc-dx-text" title={p.summary}>{normalizeDx(p.summary)}</span>
                {((p.allergies && p.allergies.toLowerCase() !== 'nessuna') || (p.iso && p.iso.type.toLowerCase() !== 'standard')) && (
                  <div className="dc-sub-tags">
                    {p.allergies && p.allergies.toLowerCase() !== 'nessuna' && (
                      <span className="loud-pill crit"><AlertTriangle size={9} /> All: {p.allergies}</span>
                    )}
                    {p.iso && p.iso.type.toLowerCase() !== 'standard' && (
                      <span className={`loud-pill iso iso-${p.iso.type.toLowerCase()}`}>
                        <ShieldAlert size={9} /> Isol. {p.iso.type.toLowerCase()}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* 4 Parametri chiave direttamente su bianco, separati da hairline */}
              <div className="dc-kpis quiet-kpis">
                <div className="dc-kpi">
                  <span>P/F {s.fio2 ? `(${s.fio2}%)` : ''}</span>
                  <strong className={s.pf !== undefined ? (s.pf < 150 ? 'snap-crit' : s.pf < 250 ? 'snap-warn' : '') : ''}>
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
                  <strong className={s.pcr !== undefined && s.pcr > 15 ? 'snap-warn' : ''}>
                    {s.pcr ?? '—'}{s.pcrTrend === 'up' ? ' ↑' : s.pcrTrend === 'down' ? ' ↓' : ''}
                  </strong>
                </div>
                <div className="dc-kpi">
                  <span>Hb / Crea</span>
                  <strong>
                    <span className={s.hb !== undefined && s.hb < 7.5 ? 'snap-crit' : ''}>{s.hb ?? '—'}</span>
                    <span className="muted"> / </span>
                    <span className={s.crea !== undefined && s.crea >= 4 ? 'snap-crit' : ''}>{s.crea ?? '—'}</span>
                  </strong>
                </div>
              </div>

              {/* Footer compatto: terapia antibiotica con giorni di terapia */}
              <div className="dc-foot">
                {s.activeAbx.length > 0 ? (
                  <span className="dc-abx full" title={s.activeAbx.map(a => `${a.drug} (${a.dosage}) · G${a.days}`).join(', ')}>
                    <Pill size={10} />
                    <span className="dc-abx-txt">
                      {s.activeAbx.map((a, idx) => (
                        <React.Fragment key={a.id}>
                          {idx > 0 && ' · '}
                          {a.drug}{' '}
                          <em className={`dc-abx-day ${a.days > 7 ? 'abx-long' : ''}`} title={a.days > 7 ? 'Terapia antibiotica > 7 giorni: valutare durata' : undefined}>
                            G{a.days}{a.days > 7 ? ' !' : ''}
                          </em>
                        </React.Fragment>
                      ))}
                    </span>
                  </span>
                ) : (
                  <span className="muted" style={{ fontSize: '10.5px' }}>Nessun antibiotico</span>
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
                onClick={() => {
                  const num = Number(n);
                  document.dispatchEvent(new CustomEvent('open-admit-modal', { detail: { bed: Number.isNaN(num) ? n : num } }));
                }}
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
