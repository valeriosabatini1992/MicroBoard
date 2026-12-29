'use client';
import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Copy, Check, RotateCcw, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { useDashboard } from '@/lib/store';
import { compareBeds, fmtDMY, icuDay } from '@/lib/logic';
import { simulateEga, simulateLabs } from '@/lib/lisSim';

interface RassLevel {
  score: string;
  term: string;
  desc: string;
  tone: 'agitated' | 'calm' | 'light' | 'deep';
}

const RASS_LEVELS: RassLevel[] = [
  { score: '+4', term: 'Combattivo', desc: 'Aperto e aggressivo, pericolo immediato per il personale.', tone: 'agitated' },
  { score: '+3', term: 'Molto agitato', desc: 'Tira o rimuove tubi/cateteri; comportamento aggressivo.', tone: 'agitated' },
  { score: '+2', term: 'Agitato', desc: 'Movimenti frequenti non finalizzati, lotta con il ventilatore.', tone: 'agitated' },
  { score: '+1', term: 'Irrequieto', desc: 'Ansioso ma movimenti non aggressivi né vigorosi.', tone: 'agitated' },
  { score: '0', term: 'Vigile e calmo', desc: 'Stato basale normale, collaborante.', tone: 'calm' },
  { score: '−1', term: 'Assonnato', desc: 'Non completamente vigile, ma risveglio sostenuto (>10 s) alla voce.', tone: 'light' },
  { score: '−2', term: 'Sedazione lieve', desc: 'Breve risveglio (<10 s) con contatto visivo alla voce.', tone: 'light' },
  { score: '−3', term: 'Sedazione moderata', desc: 'Qualche movimento alla voce, ma nessun contatto visivo.', tone: 'deep' },
  { score: '−4', term: 'Sedazione profonda', desc: 'Nessuna risposta alla voce, ma movimento allo stimolo fisico.', tone: 'deep' },
  { score: '−5', term: 'Non risvegliabile', desc: 'Nessuna risposta alla voce né allo stimolo fisico.', tone: 'deep' },
];

type SectionKey = 'neuro' | 'cv' | 'resp' | 'renal' | 'gi' | 'id' | 'heme' | 'skin';

const PillToggle = ({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (next: string) => void;
}) => (
  <div className="diaria-pills">
    {options.map(opt => (
      <button
        key={opt}
        type="button"
        className={`diaria-pill ${value === opt ? 'active' : ''}`}
        onClick={() => onChange(value === opt ? '' : opt)}
      >
        {opt}
      </button>
    ))}
  </div>
);

interface DiariaState {
  // 1. NEURO
  rassReal: string;
  rassTarget: string;
  gcsE: string;
  gcsV: string;
  gcsM: string;
  pupilsSize: string;
  pupilsSym: string;
  pupilsReact: string;
  motility: string;
  sedPropofolOn: boolean;
  sedPropofolRate: string;
  sedSufentanilOn: boolean;
  sedSufentanilRate: string;
  sedRemifentanilOn: boolean;
  sedRemifentanilRate: string;
  sedMidazolamOn: boolean;
  sedMidazolamRate: string;
  sedOther: string;
  painScore: string;
  neuroMon: string;
  // 2. CV
  rhythmHr: string;
  bp: string;
  map: string;
  crt: string;
  extremities: string;
  mottling: string;
  noraOn: boolean;
  noraRate: string;
  vasopressorsOther: string;
  lactate: string;
  pocus: string;
  // 3. RESP
  airway: string;
  airwayDetail: string;
  ventMode: string;
  fio2: string;
  peep: string;
  vt: string;
  rr: string;
  pressures: string;
  auscultation: string;
  secretions: string;
  abg: string;
  drains: string;
  // 4. RENAL / FEN
  diuresis: string;
  creaUrea: string;
  crrt: string;
  crrtBalance: string;
  balance24h: string;
  balanceCum: string;
  electrolytes: string;
  nutrition: string;
  tolerance: string;
  // 5. GI / ENDO
  abdomenShape: string;
  abdomenTension: string;
  peristalsis: string;
  iap: string;
  bowel: string;
  sng: string;
  glycemia: string;
  liverLipase: string;
  // 6. ID
  tmax: string;
  wbc: string;
  pcr: string;
  pct: string;
  cultures: string;
  abx: string;
  // 7. HEME / COAG
  hb: string;
  plt: string;
  coag: string;
  prophylaxis: string;
  // 8. SKIN & LINES
  skin: string;
  lines: string;
  skinDrains: string;
}

const EMPTY_DIARIA: DiariaState = {
  rassReal: '', rassTarget: '', gcsE: '', gcsV: '', gcsM: '',
  pupilsSize: '', pupilsSym: '', pupilsReact: '', motility: '',
  sedPropofolOn: false, sedPropofolRate: '',
  sedSufentanilOn: false, sedSufentanilRate: '',
  sedRemifentanilOn: false, sedRemifentanilRate: '',
  sedMidazolamOn: false, sedMidazolamRate: '',
  sedOther: '',
  painScore: '', neuroMon: '',
  rhythmHr: '', bp: '', map: '', crt: '', extremities: '', mottling: '',
  noraOn: false, noraRate: '', vasopressorsOther: '',
  lactate: '', pocus: '',
  airway: '', airwayDetail: '', ventMode: '', fio2: '', peep: '', vt: '', rr: '', pressures: '',
  auscultation: '', secretions: '', abg: '', drains: '',
  diuresis: '', creaUrea: '', crrt: '', crrtBalance: '', balance24h: '', balanceCum: '', electrolytes: '',
  nutrition: '', tolerance: '',
  abdomenShape: '', abdomenTension: '', peristalsis: '', iap: '', bowel: '', sng: '', glycemia: '', liverLipase: '',
  tmax: '', wbc: '', pcr: '', pct: '', cultures: '', abx: '',
  hb: '', plt: '', coag: '', prophylaxis: '',
  skin: '', lines: '', skinDrains: '',
};

const SECTIONS: { key: SectionKey; num: number; title: string; subtitle: string }[] = [
  { key: 'neuro', num: 1, title: 'NEURO', subtitle: 'SNC, dolore e sedazione' },
  { key: 'cv', num: 2, title: 'CV', subtitle: 'Emodinamica e perfusione' },
  { key: 'resp', num: 3, title: 'RESP', subtitle: 'Ventilazione e scambi gassosi' },
  { key: 'renal', num: 4, title: 'RENAL / FEN', subtitle: 'Fluidi, elettroliti e nutrizione' },
  { key: 'gi', num: 5, title: 'GI / ENDO', subtitle: 'Addome, alvo e glicemia' },
  { key: 'id', num: 6, title: 'ID', subtitle: 'Infezioni e microbiologia' },
  { key: 'heme', num: 7, title: 'HEME / COAG', subtitle: 'Emocromo e coagulazione' },
  { key: 'skin', num: 8, title: 'SKIN & LINES', subtitle: 'Cute, ferite, accessi e drenaggi' },
];

export const ToolsPanel = () => {
  const { db } = useDashboard();
  const [openSec, setOpenSec] = useState<Record<SectionKey, boolean>>({
    neuro: true, cv: false, resp: false, renal: false, gi: false, id: false, heme: false, skin: false,
  });
  const [state, setState] = useState<DiariaState>(EMPTY_DIARIA);
  const [selectedPid, setSelectedPid] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const sortedPatients = useMemo(
    () => [...db.patients].sort((a, b) => compareBeds(a.bed, b.bed)),
    [db.patients]
  );

  const setField = <K extends keyof DiariaState>(key: K, val: DiariaState[K]) => {
    setState(prev => ({ ...prev, [key]: val }));
  };

  const handlePrefillPatient = (pid: string) => {
    setSelectedPid(pid);
    if (!pid) return;
    const p = db.patients.find(x => x.id === pid);
    if (!p) return;

    const egas = simulateEga(p);
    const lastEga = egas[egas.length - 1];
    const labs = simulateLabs(p);
    const lastVal = (k: string) => labs[k]?.[labs[k].length - 1]?.value;

    const activeAbx = (db.antibiotics || [])
      .filter(a => a.pid === p.id && a.status === 'active')
      .map(a => `${a.drug} ${a.dosage} (G${icuDay(a.startDate)})`)
      .join(', ');

    const activeDevs = (db.devices || [])
      .filter(d => d.pid === p.id && !d.removalDate)
      .map(d => `${d.type} (${fmtDMY(d.insertionDate).slice(0, 5)}, G${icuDay(d.insertionDate)})`)
      .join(' | ');

    const posSamples = db.samples
      .filter(s => s.pid === p.id && s.result === 'pos' && s.org)
      .slice(0, 2)
      .map(s => `${s.org} (${s.site})`)
      .join(', ');

    const na = lastVal('NA');
    const k = lastVal('K');
    const elecParts = [na !== undefined ? `Na ${na}` : '', k !== undefined ? `K ${k}` : ''].filter(Boolean).join(', ');

    setState(prev => ({
      ...prev,
      lactate: lastEga ? `${lastEga.lac.toFixed(1)} mmol/L` : prev.lactate,
      airway: p.airway === 'IOT' ? 'ETT' : p.airway === 'TRK' ? 'Tracheo' : prev.airway,
      fio2: lastEga ? String(lastEga.fio2) : prev.fio2,
      abg: lastEga ? `pH ${lastEga.ph.toFixed(2)}, pO2 ${lastEga.po2}, pCO2 ${lastEga.pco2}, P/F ${lastEga.pf}` : prev.abg,
      creaUrea: lastVal('CREA') !== undefined ? `Cr ${lastVal('CREA')} mg/dL` : prev.creaUrea,
      electrolytes: elecParts || prev.electrolytes,
      wbc: lastVal('WBC') !== undefined ? String(lastVal('WBC')) : prev.wbc,
      pcr: lastVal('PCR') !== undefined ? String(lastVal('PCR')) : prev.pcr,
      pct: lastVal('PCT') !== undefined ? String(lastVal('PCT')) : prev.pct,
      cultures: posSamples || prev.cultures,
      abx: activeAbx || prev.abx,
      hb: lastVal('HB') !== undefined ? `${lastVal('HB')} g/dL` : prev.hb,
      plt: lastVal('PLT') !== undefined ? String(lastVal('PLT')) : prev.plt,
      coag: lastVal('INR') !== undefined ? `INR ${lastVal('INR')}` : prev.coag,
      lines: activeDevs || prev.lines,
    }));
  };

  const generatedText = useMemo(() => {
    const blocks: string[] = [];
    const selectedPt = db.patients.find(x => x.id === selectedPid);
    if (selectedPt) {
      blocks.push(`ESAME OBIETTIVO TI — Letto ${selectedPt.bed} (${selectedPt.code}, ${selectedPt.age}${selectedPt.sex}, G${icuDay(selectedPt.admitted)})`);
    } else {
      blocks.push(`ESAME OBIETTIVO TI — ${new Date().toLocaleDateString('it-IT')}`);
    }

    const pushSec = (title: string, lines: (string | null | undefined | false)[]) => {
      const clean = lines.filter((l): l is string => Boolean(l && l.trim()));
      if (clean.length > 0) {
        blocks.push(`${title}\n${clean.map(l => `- ${l}`).join('\n')}`);
      }
    };

    const gcs = [state.gcsE && `E${state.gcsE}`, state.gcsV && `V${state.gcsV}`, state.gcsM && `M${state.gcsM}`].filter(Boolean).join('');
    const sedParts = [
      state.sedPropofolOn && `Propofol 2%${state.sedPropofolRate ? ` ${state.sedPropofolRate} mL/h` : ''}`,
      state.sedSufentanilOn && `Sufentanil${state.sedSufentanilRate ? ` ${state.sedSufentanilRate} mcg/kg/h` : ''}`,
      state.sedRemifentanilOn && `Remifentanil${state.sedRemifentanilRate ? ` ${state.sedRemifentanilRate} mcg/kg/min` : ''}`,
      state.sedMidazolamOn && `Midazolam${state.sedMidazolamRate ? ` ${state.sedMidazolamRate} mg/h` : ''}`,
      state.sedOther.trim(),
    ].filter(Boolean).join(', ');
    pushSec('1. NEURO', [
      (state.rassReal || state.rassTarget || gcs) && [
        (state.rassReal || state.rassTarget) && `RASS: ${state.rassReal || '—'} (target ${state.rassTarget || '—'})`,
        gcs && `GCS: ${gcs}`,
      ].filter(Boolean).join(' | '),
      (state.pupilsSize || state.pupilsSym || state.pupilsReact || state.motility) && [
        (state.pupilsSize || state.pupilsSym || state.pupilsReact) && `Pupille: ${[state.pupilsSize && `${state.pupilsSize} mm`, state.pupilsSym, state.pupilsReact && `reag. ${state.pupilsReact}`].filter(Boolean).join(', ')}`,
        state.motility && `Motilità: ${state.motility}`,
      ].filter(Boolean).join(' | '),
      (sedParts || state.painScore) && [
        sedParts && `Sedazione/Analgesia: ${sedParts}`,
        state.painScore && `Dolore: ${state.painScore}`,
      ].filter(Boolean).join(' | '),
      state.neuroMon && `Neuro-monitoraggio: ${state.neuroMon}`,
    ]);

    const vasoParts = [
      state.noraOn && `Noradrenalina${state.noraRate ? ` ${state.noraRate} mcg/kg/min` : ''}`,
      state.vasopressorsOther.trim(),
    ].filter(Boolean).join(', ');
    pushSec('2. CV', [
      (state.rhythmHr || state.bp || state.map) && [
        state.rhythmHr && `Ritmo/FC: ${state.rhythmHr}`,
        (state.bp || state.map) && `PA: ${state.bp || '—'}${state.map ? ` (MAP ${state.map})` : ''}`,
      ].filter(Boolean).join(' | '),
      (state.crt || state.extremities || state.mottling) && `Perfusione: ${[state.crt && `CRT ${state.crt}`, state.extremities && `estremità ${state.extremities.toLowerCase()}`, state.mottling && `mottling ${state.mottling}`].filter(Boolean).join(', ')}`,
      vasoParts && `Supporto vasoattivo: ${vasoParts}`,
      (state.lactate || state.pocus) && [state.lactate && `Lattati: ${state.lactate}`, state.pocus && `Eco/POCUS: ${state.pocus}`].filter(Boolean).join(' | '),
    ]);

    pushSec('3. RESP', [
      (state.airway || state.airwayDetail) && `Via aerea: ${[state.airway, state.airwayDetail].filter(Boolean).join(' — ')}`,
      (state.ventMode || state.fio2 || state.peep || state.vt || state.rr || state.pressures) && `Ventilazione: ${[state.ventMode, state.fio2 && `FiO2 ${state.fio2}%`, state.peep && `PEEP ${state.peep}`, state.vt && `Vt ${state.vt} mL/kg`, state.rr && `FR ${state.rr}`, state.pressures].filter(Boolean).join(' | ')}`,
      (state.auscultation || state.secretions) && [state.auscultation && `Auscultazione: ${state.auscultation}`, state.secretions && `Secrezioni: ${state.secretions}`].filter(Boolean).join(' | '),
      (state.abg || state.drains) && [state.abg && `EGA: ${state.abg}`, state.drains && `Drenaggi: ${state.drains}`].filter(Boolean).join(' | '),
    ]);

    pushSec('4. RENAL / FEN', [
      (state.diuresis || state.creaUrea || state.crrt) && [
        state.diuresis && `Diuresi: ${state.diuresis}`,
        state.creaUrea && `Funz. renale: ${state.creaUrea}`,
        state.crrt && `CRRT: ${state.crrt}${state.crrtBalance ? ` (${state.crrtBalance})` : ''}`,
      ].filter(Boolean).join(' | '),
      (state.balance24h || state.balanceCum) && [state.balance24h && `Bilancio 24h: ${state.balance24h}`, state.balanceCum && `Cumulativo: ${state.balanceCum}`].filter(Boolean).join(' | '),
      state.electrolytes && `Elettroliti: ${state.electrolytes}`,
      (state.nutrition || state.tolerance) && `Nutrizione: ${[state.nutrition, state.tolerance && `tolleranza ${state.tolerance}`].filter(Boolean).join(' — ')}`,
    ]);

    pushSec('5. GI / ENDO', [
      (state.abdomenShape || state.abdomenTension || state.peristalsis || state.iap) && `Addome: ${[state.abdomenShape, state.abdomenTension, state.peristalsis && `peristalsi ${state.peristalsis}`, state.iap && `IAP ${state.iap}`].filter(Boolean).join(', ')}`,
      (state.bowel || state.sng) && [state.bowel && `Alvo: ${state.bowel}`, state.sng && `SNG: ${state.sng}`].filter(Boolean).join(' | '),
      (state.glycemia || state.liverLipase) && [state.glycemia && `Glicemia: ${state.glycemia}`, state.liverLipase && `Fegato/Lipasi: ${state.liverLipase}`].filter(Boolean).join(' | '),
    ]);

    pushSec('6. ID', [
      (state.tmax || state.wbc || state.pcr || state.pct) && [
        state.tmax && `Tmax 24h: ${state.tmax} °C`,
        state.wbc && `WBC ${state.wbc}`,
        state.pcr && `PCR ${state.pcr}`,
        state.pct && `PCT ${state.pct}`,
      ].filter(Boolean).join(' | '),
      state.cultures && `Colture: ${state.cultures}`,
      state.abx && `Terapia ABX: ${state.abx}`,
    ]);

    pushSec('7. HEME / COAG', [
      (state.hb || state.plt || state.coag) && [state.hb && `Hb: ${state.hb}`, state.plt && `PLT: ${state.plt}`, state.coag].filter(Boolean).join(' | '),
      state.prophylaxis && `Profilassi/Anticoag.: ${state.prophylaxis}`,
    ]);

    pushSec('8. SKIN & LINES', [
      state.skin && `Cute/ferite/LDP: ${state.skin}`,
      state.lines && `Accessi: ${state.lines}`,
      state.skinDrains && `Drenaggi: ${state.skinDrains}`,
    ]);

    return blocks.join('\n\n');
  }, [state, db.patients, selectedPid]);

  const sectionFilled = useMemo<Record<SectionKey, boolean>>(() => ({
    neuro: Boolean(
      state.rassReal || state.rassTarget || state.gcsE || state.gcsV || state.gcsM ||
      state.pupilsSize || state.pupilsSym || state.pupilsReact || state.motility ||
      state.sedPropofolOn || state.sedSufentanilOn || state.sedRemifentanilOn || state.sedMidazolamOn ||
      state.sedOther || state.painScore || state.neuroMon
    ),
    cv: Boolean(state.rhythmHr || state.bp || state.map || state.crt || state.extremities || state.mottling || state.noraOn || state.vasopressorsOther || state.lactate || state.pocus),
    resp: Boolean(state.airway || state.airwayDetail || state.ventMode || state.fio2 || state.peep || state.vt || state.rr || state.pressures || state.auscultation || state.secretions || state.abg || state.drains),
    renal: Boolean(state.diuresis || state.creaUrea || state.crrt || state.balance24h || state.balanceCum || state.electrolytes || state.nutrition || state.tolerance),
    gi: Boolean(state.abdomenShape || state.abdomenTension || state.peristalsis || state.iap || state.bowel || state.sng || state.glycemia || state.liverLipase),
    id: Boolean(state.tmax || state.wbc || state.pcr || state.pct || state.cultures || state.abx),
    heme: Boolean(state.hb || state.plt || state.coag || state.prophylaxis),
    skin: Boolean(state.skin || state.lines || state.skinDrains),
  }), [state]);

  const filledCount = useMemo(
    () => Object.values(sectionFilled).filter(Boolean).length,
    [sectionFilled]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  return (
    <div className="tools-stack">
      {/* Generatore guidato Diaria clinica */}
      <section className="micro-section-card diaria-shell-card">
        <div className="diaria-topbar">
          <div className="diaria-title-block">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
              <ClipboardCheck size={16} color="#0f766e" /> Generatore Diaria Clinica
            </h2>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: 12 }}>
              Esame obiettivo TI guidato per apparato: anteprima pulita pronta da copiare.
            </p>
          </div>
          <div className="diaria-controls">
            <span className="diaria-progress">{filledCount} / 8</span>
            <select
              className="diaria-pt-select"
              value={selectedPid}
              onChange={e => handlePrefillPatient(e.target.value)}
              aria-label="Precompila da paziente"
            >
              <option value="">Precompila da letto...</option>
              {sortedPatients.map(p => (
                <option key={p.id} value={p.id}>
                  L{p.bed} · {p.code} ({p.age}{p.sex})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="ov-action-btn"
              onClick={() => setOpenSec(prev => {
                const anyClosed = Object.values(prev).some(v => !v);
                return { neuro: anyClosed, cv: anyClosed, resp: anyClosed, renal: anyClosed, gi: anyClosed, id: anyClosed, heme: anyClosed, skin: anyClosed };
              })}
            >
              {Object.values(openSec).some(v => !v) ? 'Espandi tutti' : 'Comprimi tutti'}
            </button>
            <button
              type="button"
              className="ov-action-btn"
              onClick={() => { setState(EMPTY_DIARIA); setSelectedPid(''); }}
              title="Azzera tutti i campi"
            >
              <RotateCcw size={11} /> Azzera
            </button>
          </div>
        </div>

        <div className="diaria-layout">
          {/* Colonna sinistra: 8 sezioni guidate */}
          <div className="diaria-sections">
            {SECTIONS.map(sec => {
              const isOpen = openSec[sec.key];
              return (
                <div key={sec.key} className="diaria-acc">
                  <button
                    type="button"
                    className={`diaria-acc-head ${sectionFilled[sec.key] ? 'is-filled' : ''}`}
                    onClick={() => setOpenSec(prev => ({ ...prev, [sec.key]: !prev[sec.key] }))}
                  >
                    <span className="diaria-acc-num">{sec.num}</span>
                    <strong>{sec.title}</strong>
                    <span className="muted diaria-acc-sub">{sec.subtitle}</span>
                    {sectionFilled[sec.key] && (
                      <span className="diaria-filled-dot" title="Apparato compilato">
                        <Check size={11} />
                      </span>
                    )}
                    {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>

                  {isOpen && (
                    <div className="diaria-acc-body">
                      {sec.key === 'neuro' && (
                        <>
                          <div className="diaria-neuro-top">
                            <label><span className="ov-field-lbl">RASS reale</span>
                              <select value={state.rassReal} onChange={e => setField('rassReal', e.target.value)}>
                                <option value="">—</option>
                                {RASS_LEVELS.map(r => <option key={r.score} value={r.score}>{r.score} · {r.term}</option>)}
                              </select>
                            </label>
                            <label><span className="ov-field-lbl">RASS target</span>
                              <select value={state.rassTarget} onChange={e => setField('rassTarget', e.target.value)}>
                                <option value="">—</option>
                                {RASS_LEVELS.map(r => <option key={r.score} value={r.score}>{r.score} · {r.term}</option>)}
                              </select>
                            </label>
                            <div className="diaria-gcs-group">
                              <span className="ov-field-lbl">GCS (E / V / M)</span>
                              <div className="diaria-gcs-inputs">
                                <input type="text" placeholder="E" aria-label="GCS Occhi" value={state.gcsE} onChange={e => setField('gcsE', e.target.value)} />
                                <input type="text" placeholder="V" aria-label="GCS Verbale" value={state.gcsV} onChange={e => setField('gcsV', e.target.value)} />
                                <input type="text" placeholder="M" aria-label="GCS Motoria" value={state.gcsM} onChange={e => setField('gcsM', e.target.value)} />
                              </div>
                            </div>
                            <label><span className="ov-field-lbl">Pupille (mm)</span>
                              <input type="text" placeholder="es. 3/3" value={state.pupilsSize} onChange={e => setField('pupilsSize', e.target.value)} />
                            </label>
                          </div>

                          <div className="diaria-grid-2">
                            <div>
                              <span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>Simmetria pupillare</span>
                              <PillToggle options={['Isocoriche', 'Anisocoriche']} value={state.pupilsSym} onChange={v => setField('pupilsSym', v)} />
                            </div>
                            <div>
                              <span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>Reattività alla luce</span>
                              <PillToggle options={['Reagenti', 'Torpide', 'Fisse']} value={state.pupilsReact} onChange={v => setField('pupilsReact', v)} />
                            </div>
                          </div>

                          <div className="diaria-neuro-split">
                            <div>
                              <span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>Sedazione / Analgesia in corso</span>
                              <div className="diaria-checks-col">
                                <div className="diaria-check-row">
                                  <label className="diaria-check-lbl">
                                    <input type="checkbox" checked={state.sedPropofolOn} onChange={e => setField('sedPropofolOn', e.target.checked)} />
                                    <span>Propofol 2% (mL/h)</span>
                                  </label>
                                  <input
                                    type="text"
                                    className="diaria-rate-inp"
                                    placeholder="es. 10"
                                    value={state.sedPropofolRate}
                                    onChange={e => {
                                      const v = e.target.value;
                                      setState(prev => ({ ...prev, sedPropofolRate: v, sedPropofolOn: v.trim() !== '' }));
                                    }}
                                  />
                                </div>
                                <div className="diaria-check-row">
                                  <label className="diaria-check-lbl">
                                    <input type="checkbox" checked={state.sedSufentanilOn} onChange={e => setField('sedSufentanilOn', e.target.checked)} />
                                    <span>Sufentanil (mcg/kg/h)</span>
                                  </label>
                                  <input
                                    type="text"
                                    className="diaria-rate-inp"
                                    placeholder="es. 0.1"
                                    value={state.sedSufentanilRate}
                                    onChange={e => {
                                      const v = e.target.value;
                                      setState(prev => ({ ...prev, sedSufentanilRate: v, sedSufentanilOn: v.trim() !== '' }));
                                    }}
                                  />
                                </div>
                                <div className="diaria-check-row">
                                  <label className="diaria-check-lbl">
                                    <input type="checkbox" checked={state.sedRemifentanilOn} onChange={e => setField('sedRemifentanilOn', e.target.checked)} />
                                    <span>Remifentanil (mcg/kg/min)</span>
                                  </label>
                                  <input
                                    type="text"
                                    className="diaria-rate-inp"
                                    placeholder="es. 0.08"
                                    value={state.sedRemifentanilRate}
                                    onChange={e => {
                                      const v = e.target.value;
                                      setState(prev => ({ ...prev, sedRemifentanilRate: v, sedRemifentanilOn: v.trim() !== '' }));
                                    }}
                                  />
                                </div>
                                <div className="diaria-check-row">
                                  <label className="diaria-check-lbl">
                                    <input type="checkbox" checked={state.sedMidazolamOn} onChange={e => setField('sedMidazolamOn', e.target.checked)} />
                                    <span>Midazolam (mg/h)</span>
                                  </label>
                                  <input
                                    type="text"
                                    className="diaria-rate-inp"
                                    placeholder="es. 4"
                                    value={state.sedMidazolamRate}
                                    onChange={e => {
                                      const v = e.target.value;
                                      setState(prev => ({ ...prev, sedMidazolamRate: v, sedMidazolamOn: v.trim() !== '' }));
                                    }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="diaria-side-stack">
                              <label><span className="ov-field-lbl">Motilità / Focalità</span><input type="text" placeholder="es. muove i 4 arti, no deficit" value={state.motility} onChange={e => setField('motility', e.target.value)} /></label>
                              <label><span className="ov-field-lbl">Dolore (CPOT / NRS)</span><input type="text" placeholder="es. CPOT 0" value={state.painScore} onChange={e => setField('painScore', e.target.value)} /></label>
                              <label><span className="ov-field-lbl">Altra sedazione / analgesia</span><input type="text" placeholder="es. Dexmedetomidina" value={state.sedOther} onChange={e => setField('sedOther', e.target.value)} /></label>
                              <label><span className="ov-field-lbl">Neuro-mon (ICP / CPP / EVD)</span><input type="text" placeholder="opzionale" value={state.neuroMon} onChange={e => setField('neuroMon', e.target.value)} /></label>
                            </div>
                          </div>
                        </>
                      )}

                      {sec.key === 'cv' && (
                        <>
                          <div className="diaria-cv-metrics">
                            <label><span className="ov-field-lbl">Ritmo / FC</span><input type="text" placeholder="es. RS 82" value={state.rhythmHr} onChange={e => setField('rhythmHr', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">PA</span><input type="text" placeholder="es. 118/68" value={state.bp} onChange={e => setField('bp', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">MAP</span><input type="text" placeholder="es. 84" value={state.map} onChange={e => setField('map', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Mottling</span><input type="text" placeholder="es. 0" value={state.mottling} onChange={e => setField('mottling', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Lattati</span><input type="text" placeholder="es. 1.8 ↓" value={state.lactate} onChange={e => setField('lactate', e.target.value)} /></label>
                          </div>
                          <div className="diaria-grid-2">
                            <div><span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>Refill capillare (CRT)</span><PillToggle options={['< 3 s', '≥ 3 s']} value={state.crt} onChange={v => setField('crt', v)} /></div>
                            <div><span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>Estremità</span><PillToggle options={['Calde', 'Fredde', 'Marezzate']} value={state.extremities} onChange={v => setField('extremities', v)} /></div>
                          </div>
                          <div className="diaria-grid-2" style={{ alignItems: 'end' }}>
                            <div className="diaria-check-row" style={{ width: '100%', justifyContent: 'space-between' }}>
                              <label className="diaria-check-lbl" style={{ minWidth: 0 }}>
                                <input type="checkbox" checked={state.noraOn} onChange={e => setField('noraOn', e.target.checked)} />
                                <span>Noradrenalina (mcg/kg/min)</span>
                              </label>
                              <input
                                type="text"
                                className="diaria-rate-inp"
                                placeholder="es. 0.08"
                                value={state.noraRate}
                                onChange={e => {
                                  const v = e.target.value;
                                  setState(prev => ({ ...prev, noraRate: v, noraOn: v.trim() !== '' }));
                                }}
                              />
                            </div>
                            <label><span className="ov-field-lbl">Altri vasoattivi / inotropi</span><input type="text" placeholder="es. Vasopressina, Dobutamina" value={state.vasopressorsOther} onChange={e => setField('vasopressorsOther', e.target.value)} /></label>
                          </div>
                          <label><span className="ov-field-lbl">Eco / POCUS</span><input type="text" placeholder="es. FE conservata, VCI collassabile" value={state.pocus} onChange={e => setField('pocus', e.target.value)} /></label>
                        </>
                      )}

                      {sec.key === 'resp' && (
                        <>
                          <div className="diaria-grid-2" style={{ alignItems: 'end' }}>
                            <div><span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>Via aerea</span><PillToggle options={['RS', 'NIV', 'ETT', 'Tracheo']} value={state.airway} onChange={v => setField('airway', v)} /></div>
                            <label><span className="ov-field-lbl">Modalità ventilatoria</span><input type="text" placeholder="es. PCV / PSV / CPAP" value={state.ventMode} onChange={e => setField('ventMode', e.target.value)} /></label>
                          </div>
                          <div className="diaria-resp-metrics">
                            <label><span className="ov-field-lbl">FiO₂ (%)</span><input type="text" placeholder="es. 40" value={state.fio2} onChange={e => setField('fio2', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">PEEP</span><input type="text" placeholder="es. 8" value={state.peep} onChange={e => setField('peep', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Vt (mL/kg)</span><input type="text" placeholder="es. 6.2" value={state.vt} onChange={e => setField('vt', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">FR imp / reale</span><input type="text" placeholder="es. 14 / 16" value={state.rr} onChange={e => setField('rr', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Ppeak / Pplat</span><input type="text" placeholder="es. 24 / 19" value={state.pressures} onChange={e => setField('pressures', e.target.value)} /></label>
                          </div>
                          <div className="diaria-grid-2">
                            <label><span className="ov-field-lbl">Dettagli via aerea</span><input type="text" placeholder="es. Ø 8.0, 22 cm, cuffia ok" value={state.airwayDetail} onChange={e => setField('airwayDetail', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Drenaggi toracici</span><input type="text" placeholder="opzionale" value={state.drains} onChange={e => setField('drains', e.target.value)} /></label>
                          </div>
                          <div className="diaria-grid-2">
                            <label><span className="ov-field-lbl">Auscultazione</span><input type="text" placeholder="es. MV ridotto alle basi" value={state.auscultation} onChange={e => setField('auscultation', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Secrezioni</span><input type="text" placeholder="es. scarse, mucose" value={state.secretions} onChange={e => setField('secretions', e.target.value)} /></label>
                          </div>
                          <label><span className="ov-field-lbl">EGA</span><input type="text" placeholder="es. pH 7.38, pO2 85, pCO2 40, P/F 212" value={state.abg} onChange={e => setField('abg', e.target.value)} /></label>
                        </>
                      )}

                      {sec.key === 'renal' && (
                        <>
                          <div className="diaria-grid-3">
                            <label><span className="ov-field-lbl">Diuresi</span><input type="text" placeholder="es. 65 mL/h" value={state.diuresis} onChange={e => setField('diuresis', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Creatinina / Urea</span><input type="text" placeholder="es. Cr 1.4 → 1.1" value={state.creaUrea} onChange={e => setField('creaUrea', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Bilancio 24h</span><input type="text" placeholder="es. +400 mL" value={state.balance24h} onChange={e => setField('balance24h', e.target.value)} /></label>
                          </div>
                          <div className="diaria-renal-row">
                            <div><span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>CRRT</span><PillToggle options={['NO', 'SÌ']} value={state.crrt} onChange={v => setField('crrt', v)} /></div>
                            <label><span className="ov-field-lbl">Bilancio CRRT</span><input type="text" placeholder="es. −50 mL/h" value={state.crrtBalance} onChange={e => setField('crrtBalance', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Cumulativo</span><input type="text" placeholder="es. +2.1 L" value={state.balanceCum} onChange={e => setField('balanceCum', e.target.value)} /></label>
                          </div>
                          <label><span className="ov-field-lbl">Elettroliti (Na / K / Ca++ / Mg / P)</span><input type="text" placeholder="es. Na 138, K 4.1, Ca++ 1.15, Mg 2.0" value={state.electrolytes} onChange={e => setField('electrolytes', e.target.value)} /></label>
                          <div className="diaria-grid-2">
                            <label><span className="ov-field-lbl">Nutrizione</span><input type="text" placeholder="es. EN 40 mL/h" value={state.nutrition} onChange={e => setField('nutrition', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Tolleranza / Ristagno</span><input type="text" placeholder="es. buona, ristagno < 100 mL" value={state.tolerance} onChange={e => setField('tolerance', e.target.value)} /></label>
                          </div>
                        </>
                      )}

                      {sec.key === 'gi' && (
                        <>
                          <div className="diaria-grid-3">
                            <div><span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>Forma addome</span><PillToggle options={['Piano', 'Disteso']} value={state.abdomenShape} onChange={v => setField('abdomenShape', v)} /></div>
                            <div><span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>Trattabilità</span><PillToggle options={['Trattabile', 'Teso']} value={state.abdomenTension} onChange={v => setField('abdomenTension', v)} /></div>
                            <div><span className="ov-field-lbl" style={{ display: 'block', marginBottom: 4 }}>Peristalsi</span><PillToggle options={['Presente', 'Assente']} value={state.peristalsis} onChange={v => setField('peristalsis', v)} /></div>
                          </div>
                          <div className="diaria-grid-3">
                            <label><span className="ov-field-lbl">IAP (mmHg)</span><input type="text" placeholder="opzionale" value={state.iap} onChange={e => setField('iap', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Alvo</span><input type="text" placeholder="es. ev. oggi, feci formate" value={state.bowel} onChange={e => setField('bowel', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">SNG</span><input type="text" placeholder="es. per nutrizione" value={state.sng} onChange={e => setField('sng', e.target.value)} /></label>
                          </div>
                          <div className="diaria-grid-2">
                            <label><span className="ov-field-lbl">Glicemia / Insulina</span><input type="text" placeholder="es. 120–165 mg/dL, EV" value={state.glycemia} onChange={e => setField('glycemia', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Fegato / Lipasi</span><input type="text" placeholder="es. nella norma" value={state.liverLipase} onChange={e => setField('liverLipase', e.target.value)} /></label>
                          </div>
                        </>
                      )}

                      {sec.key === 'id' && (
                        <>
                          <div className="diaria-grid-4">
                            <label><span className="ov-field-lbl">Tmax 24h (°C)</span><input type="text" placeholder="es. 37.8" value={state.tmax} onChange={e => setField('tmax', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">WBC</span><input type="text" placeholder="es. 11.4" value={state.wbc} onChange={e => setField('wbc', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">PCR</span><input type="text" placeholder="es. 85" value={state.pcr} onChange={e => setField('pcr', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">PCT</span><input type="text" placeholder="es. 1.2" value={state.pct} onChange={e => setField('pct', e.target.value)} /></label>
                          </div>
                          <div className="diaria-grid-2">
                            <label><span className="ov-field-lbl">Colture (in corso / positive)</span><input type="text" placeholder="es. BAL neg, emocolture in corso" value={state.cultures} onChange={e => setField('cultures', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Terapia ABX e giornata</span><input type="text" placeholder="es. Meropenem 2g q8h (G4)" value={state.abx} onChange={e => setField('abx', e.target.value)} /></label>
                          </div>
                        </>
                      )}

                      {sec.key === 'heme' && (
                        <>
                          <div className="diaria-heme-metrics">
                            <label><span className="ov-field-lbl">Hb (g/dL)</span><input type="text" placeholder="es. 10.4" value={state.hb} onChange={e => setField('hb', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">PLT</span><input type="text" placeholder="es. 210" value={state.plt} onChange={e => setField('plt', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">INR / aPTT / Fib</span><input type="text" placeholder="es. INR 1.1, aPTT 31s" value={state.coag} onChange={e => setField('coag', e.target.value)} /></label>
                          </div>
                          <label><span className="ov-field-lbl">Profilassi / Anticoagulazione</span><input type="text" placeholder="es. LMWH / UFH / compressione pneumatica intermittente (SCD)" value={state.prophylaxis} onChange={e => setField('prophylaxis', e.target.value)} /></label>
                        </>
                      )}

                      {sec.key === 'skin' && (
                        <>
                          <div className="diaria-grid-2">
                            <label><span className="ov-field-lbl">Cute, ferite chirurgiche, LDP</span><input type="text" placeholder="es. integra, no LDP; ferita asciutta" value={state.skin} onChange={e => setField('skin', e.target.value)} /></label>
                            <label><span className="ov-field-lbl">Drenaggi (sede / qualità / quantità)</span><input type="text" placeholder="es. addominale sx sieroso, 80 mL/24h" value={state.skinDrains} onChange={e => setField('skinDrains', e.target.value)} /></label>
                          </div>
                          <label><span className="ov-field-lbl">Accessi vascolari (sede / data)</span><input type="text" placeholder="es. CVC giugulare dx (15/12), Art radiale sx (15/12)" value={state.lines} onChange={e => setField('lines', e.target.value)} /></label>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Colonna destra: anteprima pulita copiabile */}
          <div className="diaria-preview-card">
            <div className="diaria-preview-head">
              <strong style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={13} color="#0f766e" /> Anteprima diaria
              </strong>
              <button
                type="button"
                className="ov-action-btn primary"
                onClick={handleCopy}
                disabled={filledCount === 0}
              >
                {copied ? <><Check size={11} /> Copiata</> : <><Copy size={11} /> Copia testo</>}
              </button>
            </div>
            <pre className="diaria-preview-pre">
              {filledCount > 0 ? generatedText : 'Compila almeno un apparato a sinistra per generare la diaria clinica senza parentesi.'}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
};
