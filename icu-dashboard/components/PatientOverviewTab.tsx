'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2, Plus, Check, X, Pill, History, CalendarClock, RotateCcw, Calendar, LogIn, Microscope, Scan, ShieldAlert, Flag, Thermometer, Wind, Scissors, Droplets, HeartPulse, Mic, MicOff, Sparkles } from 'lucide-react';
import { Patient, Sample, AntibioticTherapy, PatientDevice, HandoverSbar, ManualEventIcon } from '@/lib/types';
import { fmtDMY, daysSince, icuDay, todayISO, CLASSIC_DEVICES } from '@/lib/logic';
import { simulateEga, simulateLabs, simulateRadiology, getDemoNarrative } from '@/lib/lisSim';
import { buildPatientTimeline, TimelineCategory } from '@/lib/timeline';
import { parseRecommendation, isoToDmyShort, toggleTodoInRecommendation, toggleScheduledInRecommendation } from '@/lib/recParser';

type JumpTabKey = 'lab' | 'ega' | 'infect' | 'micro' | 'rad';

interface Props {
  patient: Patient;
  samples: Sample[];
  antibiotics: AntibioticTherapy[];
  devices: PatientDevice[];
  onUpdatePatient: (pid: string, patch: Partial<Patient>) => void;
  onDeleteAntibiotic: (id: string) => void;
  onAddDevice: (d: Omit<PatientDevice, 'id'>) => void;
  onDeleteDevice: (id: string) => void;
  onJumpTab: (tab: JumpTabKey) => void;
}

const MANUAL_ICONS: { key: ManualEventIcon; label: string; Icon: React.ComponentType<{ size?: number }>; cls?: string }[] = [
  { key: 'flag', label: 'Evento clinico', Icon: Flag },
  { key: 'fever', label: 'Febbre / Picco febbrile', Icon: Thermometer, cls: 'tl-ico-warn' },
  { key: 'airway', label: 'Via aerea / Ventilazione', Icon: Wind },
  { key: 'surgery', label: 'Chirurgia / Procedura', Icon: Scissors },
  { key: 'crrt', label: 'CRRT / Bilancio', Icon: Droplets },
  { key: 'heart', label: 'Emodinamica / Cuore', Icon: HeartPulse, cls: 'tl-ico-warn' },
  { key: 'img', label: 'Imaging / TC / Eco', Icon: Scan },
  { key: 'micro', label: 'Microbiologia', Icon: Microscope, cls: 'tl-ico-warn' },
  { key: 'abx', label: 'Terapia / Farmaco', Icon: Pill },
];

const EVENT_PRESETS: { label: string; icon: ManualEventIcon }[] = [
  { label: 'Picco febbrile > 38.5 °C', icon: 'fever' },
  { label: 'Tracheostomia', icon: 'airway' },
  { label: 'Estubazione', icon: 'airway' },
  { label: 'Re-IOT', icon: 'airway' },
  { label: 'Avvio CRRT', icon: 'crrt' },
  { label: 'Broncoscopia', icon: 'img' },
  { label: 'Intervento chirurgico', icon: 'surgery' },
];

const CAT_ICON: Record<TimelineCategory, { Icon: React.ComponentType<{ size?: number }>; label: string; cls: string }> = {
  admit: { Icon: LogIn, label: 'Ingresso in TI', cls: 'tl-ico-neutral' },
  micro: { Icon: Microscope, label: 'Microbiologia / Coltura', cls: 'tl-ico-warn' },
  abx: { Icon: Pill, label: 'Terapia antibiotica', cls: 'tl-ico-neutral' },
  device: { Icon: Flag, label: 'Presidio', cls: 'tl-ico-neutral' },
  iso: { Icon: ShieldAlert, label: 'Isolamento', cls: 'tl-ico-warn' },
  img: { Icon: Scan, label: 'Radiologia / Imaging', cls: 'tl-ico-neutral' },
  manual: { Icon: Flag, label: 'Evento clinico', cls: 'tl-ico-neutral' },
};

const SEV_META: Record<NonNullable<HandoverSbar['severity']>, { label: string; cls: string }> = {
  stabile: { label: 'Stabile', cls: 'sev-ok' },
  osservare: { label: 'Da osservare', cls: 'sev-warn' },
  instabile: { label: 'Instabile', cls: 'sev-crit' },
};

export const PatientOverviewTab = ({
  patient,
  samples,
  antibiotics,
  devices,
  onUpdatePatient,
  onDeleteAntibiotic,
  onAddDevice,
  onDeleteDevice,
  onJumpTab,
}: Props) => {
  const demoNarrative = useMemo(() => getDemoNarrative(patient, antibiotics), [patient, antibiotics]);
  const effectivePmhx = patient.pmhx || demoNarrative?.pmhx || '';
  const effectiveHpi = patient.hpi || demoNarrative?.hpi || '';
  const effectiveSbar: HandoverSbar = useMemo(
    () => ({
      severity: patient.sbar?.severity || demoNarrative?.sbar.severity || 'osservare',
      situation: patient.sbar?.situation || demoNarrative?.sbar.situation || '',
      background: patient.sbar?.background || demoNarrative?.sbar.background || '',
      assessment: patient.sbar?.assessment || demoNarrative?.sbar.assessment || '',
      recommendation: patient.sbar?.recommendation || demoNarrative?.sbar.recommendation || '',
      updatedAt: patient.sbar?.updatedAt || demoNarrative?.sbar.updatedAt,
    }),
    [patient.sbar, demoNarrative]
  );

  // Anamnesi inline state
  const [editingHx, setEditingHx] = useState(false);
  const [pmhxDraft, setPmhxDraft] = useState(effectivePmhx);
  const [hpiDraft, setHpiDraft] = useState(effectiveHpi);

  // SBAR inline state
  const [editingSbar, setEditingSbar] = useState(false);
  const [sbarDraft, setSbarDraft] = useState<HandoverSbar>(effectiveSbar);
  const recTextareaRef = React.useRef<HTMLTextAreaElement>(null);
  const [showSchedForm, setShowSchedForm] = useState(false);
  const [schedDate, setSchedDate] = useState(todayISO);
  const [schedTime, setSchedTime] = useState('');
  const [schedText, setSchedText] = useState('');

  const insertAtRecCursor = (snippet: string) => {
    const el = recTextareaRef.current;
    const cur = sbarDraft.recommendation || '';
    const start = el ? (el.selectionStart ?? cur.length) : cur.length;
    const end = el ? (el.selectionEnd ?? start) : start;
    const next = cur.slice(0, start) + snippet + cur.slice(end);
    const caret = start + snippet.length;
    setSbarDraft(prev => ({ ...prev, recommendation: next }));
    setTimeout(() => {
      const target = recTextareaRef.current;
      if (target) {
        target.focus();
        target.setSelectionRange(caret, caret);
      }
    }, 0);
  };

  const handleInsertCheckbox = () => {
    insertAtRecCursor('☐ ');
  };

  const handleInsertScheduled = () => {
    if (!schedDate || !schedText.trim()) return;
    const dmy = isoToDmyShort(schedDate);
    const cur = sbarDraft.recommendation || '';
    const el = recTextareaRef.current;
    const pos = el ? (el.selectionStart ?? cur.length) : cur.length;
    const needsLeadNl = pos > 0 && cur[pos - 1] !== '\n';
    const line = `${needsLeadNl ? '\n' : ''}📅 ${dmy}${schedTime ? ` ${schedTime}` : ''} ${schedText.trim()}`;
    insertAtRecCursor(line);
    setSchedText('');
    setSchedTime('');
    setShowSchedForm(false);
  };

  // Presidi & Storico ABX & Evento manuale
  const [showAbxHistory, setShowAbxHistory] = useState(false);
  const [showAddDev, setShowAddDev] = useState(false);
  const [devType, setDevType] = useState('');
  const [devDate, setDevDate] = useState(todayISO);
  const [showAddEv, setShowAddEv] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayISO);
  const [evIcon, setEvIcon] = useState<ManualEventIcon>('flag');
  const [editingEvId, setEditingEvId] = useState<string | null>(null);
  const [onlyTodayTimeline, setOnlyTodayTimeline] = useState(false);
  const [editEvDate, setEditEvDate] = useState('');
  const [editEvTitle, setEditEvTitle] = useState('');
  const [editEvDetail, setEditEvDetail] = useState('');
  const [editEvIcon, setEditEvIcon] = useState<ManualEventIcon>('flag');
  const [confirmDelAbxId, setConfirmDelAbxId] = useState<string | null>(null);
  const [confirmDelDevId, setConfirmDelDevId] = useState<string | null>(null);
  const [sbarAutoPreview, setSbarAutoPreview] = useState<HandoverSbar | null>(null);
  const [unchangedSavedAt, setUnchangedSavedAt] = useState<string | null>(null);
  const [listeningField, setListeningField] = useState<keyof HandoverSbar | null>(null);
  const speechRef = React.useRef<any>(null);
  const draftKey = `microboard_sbar_draft_${patient.id}`;

  // Sync drafts when switching patient (preserving unsaved SBAR drafts in sessionStorage)
  useEffect(() => {
    setPmhxDraft(effectivePmhx);
    setHpiDraft(effectiveHpi);
    try {
      const savedDraft = sessionStorage.getItem(`microboard_sbar_draft_${patient.id}`);
      if (savedDraft) {
        setSbarDraft(JSON.parse(savedDraft));
        setEditingSbar(true);
      } else {
        setSbarDraft(effectiveSbar);
        setEditingSbar(false);
      }
    } catch {
      setSbarDraft(effectiveSbar);
      setEditingSbar(false);
    }
    setEditingHx(false);
    setShowAddDev(false);
    setShowAddEv(false);
    setEditingEvId(null);
    setConfirmDelAbxId(null);
    setConfirmDelDevId(null);
  }, [patient.id, effectivePmhx, effectiveHpi, effectiveSbar]);

  // Autosave SBAR draft while editing
  useEffect(() => {
    if (!editingSbar) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(sbarDraft));
    } catch {}
  }, [editingSbar, sbarDraft, draftKey]);

  const activeAbx = useMemo(
    () => antibiotics.filter(a => a.status === 'active').sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [antibiotics]
  );
  const pastAbx = useMemo(
    () => antibiotics.filter(a => a.status !== 'active').sort((a, b) => (b.endDate || b.startDate).localeCompare(a.endDate || a.startDate)),
    [antibiotics]
  );
  const activeDevices = useMemo(
    () => devices.filter(d => !d.removalDate).sort((a, b) => b.insertionDate.localeCompare(a.insertionDate)),
    [devices]
  );

  const timeline = useMemo(
    () => buildPatientTimeline(patient, samples, antibiotics, devices),
    [patient, samples, antibiotics, devices]
  );

  const egas = useMemo(() => simulateEga(patient), [patient]);
  const lastEga = egas[egas.length - 1];
  const prevEga = egas.length >= 2 ? egas[egas.length - 2] : undefined;
  const labs = useMemo(() => simulateLabs(patient), [patient]);
  const lastLab = (k: string) => {
    const arr = labs[k];
    return arr?.[arr.length - 1]?.value;
  };
  const prevLab = (k: string) => {
    const arr = labs[k];
    return arr && arr.length >= 2 ? arr[arr.length - 2].value : undefined;
  };
  const trendArrow = (cur?: number, prev?: number, minDelta = 0.05) => {
    if (cur === undefined || prev === undefined) return '';
    if (cur - prev > minDelta) return ' ↑';
    if (prev - cur > minDelta) return ' ↓';
    return '';
  };
  const pcr = lastLab('PCR');
  const pcrPrev = prevLab('PCR');
  const wbc = lastLab('WBC');
  const wbcPrev = prevLab('WBC');
  const hb = lastLab('HB');
  const hbPrev = prevLab('HB');
  const crea = lastLab('CREA');
  const creaPrev = prevLab('CREA');

  const saveHx = () => {
    onUpdatePatient(patient.id, { pmhx: pmhxDraft.trim(), hpi: hpiDraft.trim() });
    setEditingHx(false);
  };

  const saveSbar = () => {
    onUpdatePatient(patient.id, {
      sbar: {
        ...sbarDraft,
        situation: sbarDraft.situation?.trim() || '',
        background: sbarDraft.background?.trim() || '',
        assessment: sbarDraft.assessment?.trim() || '',
        recommendation: sbarDraft.recommendation?.trim() || '',
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      },
    });
    try { sessionStorage.removeItem(draftKey); } catch {}
    setEditingSbar(false);
  };

  const setSeverity = (sev: NonNullable<HandoverSbar['severity']>) => {
    const next: HandoverSbar = { ...effectiveSbar, severity: sev, updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ') };
    setSbarDraft(prev => ({ ...prev, severity: sev }));
    onUpdatePatient(patient.id, { sbar: next });
  };

  const handleMarkUnchanged = () => {
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    onUpdatePatient(patient.id, {
      sbar: { ...effectiveSbar, updatedAt: stamp },
    });
    setUnchangedSavedAt(stamp.slice(11));
    setTimeout(() => setUnchangedSavedAt(null), 3500);
  };

  const handleGenerateSbarPreview = () => {
    const day = icuDay(patient.admitted);
    const abxTxt = activeAbx.length > 0
      ? activeAbx.map(a => `${a.drug} (G${icuDay(a.startDate)})`).join(', ')
      : 'nessuna terapia antibiotica attiva';
    const respTxt = lastEga
      ? `P/F ${lastEga.pf} (FiO2 ${lastEga.fio2}%), Lac ${lastEga.lac.toFixed(1)}, pH ${lastEga.ph.toFixed(2)}`
      : 'EGA non disponibile';
    const labBits = [
      pcr !== undefined ? `PCR ${pcr}` : null,
      wbc !== undefined ? `WBC ${wbc}` : null,
      hb !== undefined ? `Hb ${hb}` : null,
      crea !== undefined ? `Crea ${crea}` : null,
    ].filter(Boolean).join(', ');
    const recentPos = samples
      .filter(s => s.result === 'pos' && s.org)
      .slice(0, 2)
      .map(s => `${s.org} (${s.site})`)
      .join('; ');
    const recentRad = simulateRadiology(patient)
      .filter(r => r.status === 'refertato')
      .slice(0, 2)
      .map(r => `${r.exam} (${fmtDMY(r.date).slice(0, 5)}): ${r.summary}`)
      .join('; ');
    const generated: HandoverSbar = {
      ...effectiveSbar,
      situation: `Letto ${patient.bed} (${patient.code}), ${patient.age}${patient.sex}, G${day} di TI${patient.airway ? ` (${patient.airway})` : ''}. ${patient.summary || patient.dx || ''}`.trim(),
      background: [
        patient.dx || patient.summary,
        recentPos ? `Microbiologia: ${recentPos}` : '',
        recentRad ? `Imaging recente: ${recentRad}` : '',
      ].filter(Boolean).join('. '),
      assessment: `Resp/EGA: ${respTxt}.${labBits ? ` Lab: ${labBits}.` : ''} Terapia: ${abxTxt}.`,
      recommendation: effectiveSbar.recommendation || '☐ Rivalutare bilancio e scambi gassosi al prossimo controllo.',
      updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    setSbarAutoPreview(generated);
  };

  const handleApplySbarPreview = () => {
    if (!sbarAutoPreview) return;
    onUpdatePatient(patient.id, { sbar: sbarAutoPreview });
    setSbarDraft(sbarAutoPreview);
    try { sessionStorage.removeItem(draftKey); } catch {}
    setSbarAutoPreview(null);
    setEditingSbar(false);
  };

  const handleToggleRecTodo = (todoText: string) => {
    const nextRec = toggleTodoInRecommendation(effectiveSbar.recommendation || '', todoText);
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    onUpdatePatient(patient.id, {
      sbar: { ...effectiveSbar, recommendation: nextRec, updatedAt: stamp },
    });
  };

  const handleToggleRecScheduled = (dateLabel: string, text: string) => {
    const nextRec = toggleScheduledInRecommendation(effectiveSbar.recommendation || '', dateLabel, text);
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    onUpdatePatient(patient.id, {
      sbar: { ...effectiveSbar, recommendation: nextRec, updatedAt: stamp },
    });
  };

  const handleToggleDictation = (field: 'situation' | 'background' | 'assessment' | 'recommendation') => {
    if (listeningField === field && speechRef.current) {
      speechRef.current.stop();
      setListeningField(null);
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      alert('Dettatura vocale non supportata da questo browser.');
      return;
    }
    if (speechRef.current) {
      try { speechRef.current.stop(); } catch {}
    }
    const rec = new SR();
    rec.lang = 'it-IT';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (event: any) => {
      const text = event.results?.[0]?.[0]?.transcript?.trim();
      if (text) {
        setSbarDraft(prev => {
          const cur = (prev[field] || '').trim();
          return { ...prev, [field]: cur ? `${cur} ${text}` : text };
        });
      }
    };
    rec.onerror = () => setListeningField(null);
    rec.onend = () => setListeningField(null);
    speechRef.current = rec;
    setListeningField(field);
    rec.start();
  };

  const handleAddDeviceSubmit = () => {
    if (!devType.trim()) return;
    onAddDevice({ pid: patient.id, type: devType.trim(), insertionDate: devDate });
    setDevType('');
    setDevDate(todayISO);
    setShowAddDev(false);
  };

  const handleAddEventSubmit = () => {
    if (!evTitle.trim()) return;
    const next = [
      ...(patient.clinicalEvents || []),
      { id: `ev-${Date.now()}`, date: evDate, title: evTitle.trim(), kind: 'clin' as const, icon: evIcon },
    ];
    onUpdatePatient(patient.id, { clinicalEvents: next });
    setEvTitle('');
    setEvDate(todayISO);
    setEvIcon('flag');
    setShowAddEv(false);
  };

  const handleDeleteTimelineEvent = (evId: string, manualId?: string) => {
    if (manualId) {
      const next = (patient.clinicalEvents || []).filter(e => e.id !== manualId);
      onUpdatePatient(patient.id, { clinicalEvents: next });
    } else {
      const hidden = Array.from(new Set([...(patient.timelineHiddenIds || []), evId]));
      onUpdatePatient(patient.id, { timelineHiddenIds: hidden });
    }
    if (editingEvId === evId) setEditingEvId(null);
  };

  const handleStartEditEvent = (ev: { id: string; date: string; title: string; detail?: string; icon?: ManualEventIcon }) => {
    setEditingEvId(ev.id);
    setEditEvDate(ev.date);
    setEditEvTitle(ev.title);
    setEditEvDetail(ev.detail || '');
    setEditEvIcon(ev.icon || 'flag');
  };

  const handleSaveEditEvent = (evId: string, manualId?: string) => {
    if (!editEvTitle.trim()) return;
    if (manualId) {
      const next = (patient.clinicalEvents || []).map(e =>
        e.id === manualId ? { ...e, date: editEvDate, title: editEvTitle.trim(), icon: editEvIcon } : e
      );
      onUpdatePatient(patient.id, { clinicalEvents: next });
    } else {
      const overrides = {
        ...(patient.timelineOverrides || {}),
        [evId]: { date: editEvDate, title: editEvTitle.trim(), detail: editEvDetail.trim() },
      };
      onUpdatePatient(patient.id, { timelineOverrides: overrides });
    }
    setEditingEvId(null);
  };

  const handleRestoreHiddenEvents = () => {
    onUpdatePatient(patient.id, { timelineHiddenIds: [] });
  };

  const hiddenCount = (patient.timelineHiddenIds || []).length;

  const curSev = effectiveSbar.severity || 'osservare';

  return (
    <div className="ov-grid">
      {/* COLONNA SINISTRA: Anamnesi + Consegna SBAR */}
      <div className="ov-col">
        {/* Card Anamnesi (PMHx & Prossima) */}
        <section className="ov-card">
          <div className="ov-card-head">
            <h3>Anamnesi</h3>
            {!editingHx ? (
              <button type="button" className="ov-action-btn" onClick={() => setEditingHx(true)}>
                <Pencil size={11} /> Modifica
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="ov-action-btn primary" onClick={saveHx}>
                  <Check size={11} /> Salva
                </button>
                <button type="button" className="ov-action-btn" onClick={() => { setPmhxDraft(effectivePmhx); setHpiDraft(effectiveHpi); setEditingHx(false); }}>
                  <X size={11} />
                </button>
              </div>
            )}
          </div>

          {!editingHx ? (
            <div className="ov-hx-view">
              <div className="ov-hx-block">
                <span className="ov-field-lbl">Remota</span>
                <p className={effectivePmhx ? '' : 'muted'}>
                  {effectivePmhx || 'Nessuna anamnesi remota inserita. Clicca "Modifica" per aggiungere comorbilità e terapia domiciliare.'}
                </p>
              </div>
              <div className="ov-hx-block">
                <span className="ov-field-lbl">Prossima / Motivo ricovero</span>
                <p className={effectiveHpi || patient.dx ? '' : 'muted'}>
                  {effectiveHpi || [patient.summary, patient.dx].filter(Boolean).join(' — ') || 'Non specificato.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="ov-form">
              <label>
                <span className="ov-field-lbl">Remota</span>
                <textarea
                  rows={2}
                  value={pmhxDraft}
                  onChange={e => setPmhxDraft(e.target.value)}
                  placeholder="Es. Ipertensione arteriosa, BPCO GOLD II, DM tipo 2 in terapia con metformina, FA parossistica in DOAC..."
                />
              </label>
              <label>
                <span className="ov-field-lbl">Prossima / Motivo ricovero</span>
                <textarea
                  rows={2}
                  value={hpiDraft}
                  onChange={e => setHpiDraft(e.target.value)}
                  placeholder="Es. Accesso in PS per insufficienza respiratoria ipossiemica, trasferito in TI per IOT e ventilazione protettiva..."
                />
              </label>
            </div>
          )}
        </section>

        {/* Card Consegna SBAR */}
        <section className="ov-card">
          <div className="ov-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3>Consegna SBAR</h3>
              <div className="ov-sev-group" role="group" aria-label="Stato clinico">
                {(['stabile', 'osservare', 'instabile'] as const).map(k => (
                  <button
                    key={k}
                    type="button"
                    className={`ov-sev-btn ${SEV_META[k].cls} ${curSev === k ? 'active' : ''}`}
                    onClick={() => setSeverity(k)}
                  >
                    {SEV_META[k].label}
                  </button>
                ))}
              </div>
            </div>
            {!editingSbar ? (
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="ov-action-btn"
                  onClick={handleMarkUnchanged}
                  title="Conferma che il quadro è invariato rispetto a ieri (aggiorna ora consegna)"
                >
                  <Check size={11} /> {unchangedSavedAt ? `Confermato ${unchangedSavedAt}` : 'Invariato da ieri'}
                </button>
                <button
                  type="button"
                  className="ov-action-btn"
                  onClick={handleGenerateSbarPreview}
                  title="Genera un'anteprima automatica dai dati clinici (chiede conferma prima di sovrascrivere)"
                >
                  <Sparkles size={11} /> Bozza auto
                </button>
                <button type="button" className="ov-action-btn" onClick={() => setEditingSbar(true)}>
                  <Pencil size={11} /> Modifica
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="ov-action-btn primary" onClick={saveSbar}>
                  <Check size={11} /> Salva
                </button>
                <button type="button" className="ov-action-btn" onClick={() => { setSbarDraft(effectiveSbar); try { sessionStorage.removeItem(draftKey); } catch {} setEditingSbar(false); }}>
                  <X size={11} />
                </button>
              </div>
            )}
          </div>

          {sbarAutoPreview && (
            <div className="sbar-preview-box" role="region" aria-label="Anteprima bozza SBAR automatica">
              <div className="sbar-preview-head">
                <strong>Anteprima bozza SBAR (non ancora salvata)</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="ov-action-btn primary" onClick={handleApplySbarPreview}>
                    <Check size={11} /> Conferma e sostituisci
                  </button>
                  <button type="button" className="ov-action-btn" onClick={() => setSbarAutoPreview(null)}>
                    Annulla
                  </button>
                </div>
              </div>
              <div className="sbar-preview-grid">
                <div><span>S:</span> {sbarAutoPreview.situation}</div>
                <div><span>B:</span> {sbarAutoPreview.background}</div>
                <div><span>A:</span> {sbarAutoPreview.assessment}</div>
                <div><span>R:</span> {sbarAutoPreview.recommendation}</div>
              </div>
            </div>
          )}

          <div className="sbar-grid">
            {([
              ['situation', 'S', 'Situazione', 'Quadro generale sintetico: chi è il paziente, giornata di TI, motivo ricovero e stato globale oggi...'],
              ['background', 'B', 'Background', 'Contesto clinico e decorso essenziale fino a oggi (senza ripetere la lista antibiotici)...'],
              ['assessment', 'A', 'Assessment', 'Valutazione clinica per apparati (Neuro, Resp, Emo, Renale/Bilancio, Infettivo/Febbre)...'],
              ['recommendation', 'R', 'Recommendation', 'Piano operativo del turno e "se succede X → fai Y". Usa "+ ☐" sotto per aggiungere voci spuntabili...'],
            ] as const).map(([key, letter, title, placeholder]) => (
              <div key={key} className="sbar-row">
                <div className="sbar-letter sbar-neutral">{letter}</div>
                <div className="sbar-content">
                  <span className="ov-field-lbl">{title}</span>
                  {!editingSbar ? (
                    key === 'recommendation' && effectiveSbar.recommendation ? (() => {
                      const parsed = parseRecommendation(effectiveSbar.recommendation);
                      const todos = parsed.filter((x): x is Extract<typeof x, { kind: 'todo' }> => x.kind === 'todo');
                      const scheds = parsed.filter((x): x is Extract<typeof x, { kind: 'scheduled' }> => x.kind === 'scheduled');
                      const plains = parsed.filter((x): x is Extract<typeof x, { kind: 'plain' }> => x.kind === 'plain');
                      return (
                        <div className="sbar-rec-structured">
                          {todos.length > 0 && (
                            <ul className="sbar-todo-list">
                              {todos.map((item, i) => (
                                <li key={`t-${i}`} className={`sbar-check-line ${item.checked ? 'is-done' : ''}`}>
                                  <button
                                    type="button"
                                    className="sbar-check-btn"
                                    onClick={() => handleToggleRecTodo(item.text)}
                                    title={item.checked ? 'Segna da fare' : 'Segna completato'}
                                    aria-label={`${item.checked ? 'Riapri' : 'Completa'}: ${item.text}`}
                                  >
                                    {item.checked ? '☑' : '☐'}
                                  </button>
                                  <span>{item.text}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {scheds.length > 0 && (
                            <div className="sbar-sched-list">
                              {scheds.map((item, i) => (
                                <div key={`s-${i}`} className={`sbar-sched-line ${item.checked ? 'is-done' : ''}`}>
                                  <button
                                    type="button"
                                    className="sbar-check-btn"
                                    onClick={() => handleToggleRecScheduled(item.dateLabel, item.text)}
                                    title={item.checked ? 'Segna da fare' : 'Segna eseguito'}
                                    aria-label={`${item.checked ? 'Riapri' : 'Completa'}: ${item.text}`}
                                  >
                                    {item.checked ? '☑' : '☐'}
                                  </button>
                                  <span className="sbar-sched-pill">
                                    <Calendar size={10} /> {item.dateLabel}{item.time ? ` ${item.time}` : ''}
                                  </span>
                                  <span>{item.text}</span>
                                </div>
                              ))}
                            </div>
                          )}
                          {plains.length > 0 && (
                            <div className="sbar-notes-list">
                              {plains.map((item, i) => (
                                <p key={`p-${i}`}>{item.text}</p>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })() : (
                      <p className={effectiveSbar[key] ? '' : 'muted'}>
                        {effectiveSbar[key] || placeholder}
                      </p>
                    )
                  ) : (
                    <>
                      <div className="sbar-ta-wrap">
                        <textarea
                          ref={key === 'recommendation' ? recTextareaRef : undefined}
                          rows={key === 'recommendation' ? 4 : 2}
                          value={sbarDraft[key] || ''}
                          onChange={e => setSbarDraft(prev => ({ ...prev, [key]: e.target.value }))}
                          placeholder={placeholder}
                        />
                        <button
                          type="button"
                          className={`sbar-mic-btn ${listeningField === key ? 'listening' : ''}`}
                          onClick={() => handleToggleDictation(key)}
                          title={listeningField === key ? 'Ferma dettatura' : 'Dettatura vocale (it-IT)'}
                          aria-label={listeningField === key ? `Ferma dettatura ${title}` : `Detta ${title} a voce`}
                        >
                          {listeningField === key ? <MicOff size={13} /> : <Mic size={13} />}
                        </button>
                      </div>
                      {key === 'recommendation' && (
                        <>
                          <div className="sbar-rec-tools">
                            <button
                              type="button"
                              className="ov-action-btn"
                              onMouseDown={e => e.preventDefault()}
                              onClick={handleInsertCheckbox}
                              title="Inserisce ☐ alla posizione del cursore"
                            >
                              <Plus size={11} /> ☐ Voce spuntabile
                            </button>
                            <button
                              type="button"
                              className="ov-action-btn"
                              onMouseDown={e => e.preventDefault()}
                              onClick={() => setShowSchedForm(v => !v)}
                              title="Inserisce un evento calendarizzato con data e orario opzionale"
                            >
                              <Calendar size={11} /> + Evento schedulato
                            </button>
                          </div>
                          {showSchedForm && (
                            <div className="sbar-sched-form">
                              <input type="date" value={schedDate} onChange={e => setSchedDate(e.target.value)} />
                              <input type="time" value={schedTime} onChange={e => setSchedTime(e.target.value)} title="Orario (opzionale)" />
                              <input
                                type="text"
                                placeholder="Es. TC encefalo, EEG, Consulenza..."
                                value={schedText}
                                onChange={e => setSchedText(e.target.value)}
                                style={{ flex: 1, minWidth: 140 }}
                              />
                              <button type="button" className="ov-action-btn primary" onClick={handleInsertScheduled}>
                                Inserisci
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {effectiveSbar.updatedAt && (
            <div className="muted" style={{ fontSize: '10.5px', marginTop: 6, textAlign: 'right' }}>
              Ultimo aggiornamento SBAR: {effectiveSbar.updatedAt}{!patient.sbar?.updatedAt && demoNarrative ? ' · simulazione DEMO' : ''}
            </div>
          )}
        </section>
      </div>

      {/* COLONNA DESTRA: Valori chiave + Terapia + Presidi + Timeline */}
      <div className="ov-col">
        {/* Card Valori chiave */}
        <section className="ov-card">
          <div className="ov-card-head">
            <h3>Valori chiave (ultimi)</h3>
            <span className="muted" style={{ fontSize: '10.5px' }}>Clicca per aprire la tab</span>
          </div>
          <div className="ov-kpi-grid">
            {lastEga && (() => {
              const pfSev = lastEga.pf < 150 ? 'crit' : lastEga.pf < 300 ? 'warn' : 'ok';
              const lacSev = lastEga.lac >= 4 ? 'crit' : lastEga.lac > 2 ? 'warn' : 'ok';
              const phSev = lastEga.ph < 7.20 || lastEga.ph > 7.60 ? 'crit' : lastEga.ph < 7.35 || lastEga.ph > 7.45 ? 'warn' : 'ok';
              return (
                <>
                  <button type="button" className={`ov-kpi sev-${pfSev}`} onClick={() => onJumpTab('ega')} title="Emogasanalisi (EGA): rapporto PaO₂/FiO₂">
                    <span className="ov-kpi-k">P/F</span>
                    <strong className={`kpi-val-${pfSev}`}>{lastEga.pf}{trendArrow(lastEga.pf, prevEga?.pf, 10)}</strong>
                    <span className="ov-kpi-u">FiO₂ {lastEga.fio2}%</span>
                  </button>
                  <button type="button" className={`ov-kpi sev-${lacSev}`} onClick={() => onJumpTab('ega')} title="Emogasanalisi (EGA): lattati arteriosi">
                    <span className="ov-kpi-k">Lattati</span>
                    <strong className={`kpi-val-${lacSev}`}>{lastEga.lac.toFixed(1)}{trendArrow(lastEga.lac, prevEga?.lac, 0.2)}</strong>
                    <span className="ov-kpi-u">mmol/L</span>
                  </button>
                  <button type="button" className={`ov-kpi sev-${phSev}`} onClick={() => onJumpTab('ega')} title="Emogasanalisi (EGA): pH">
                    <span className="ov-kpi-k">pH</span>
                    <strong className={`kpi-val-${phSev}`}>{lastEga.ph.toFixed(2)}{trendArrow(lastEga.ph, prevEga?.ph, 0.02)}</strong>
                    <span className="ov-kpi-u">EGA {lastEga.time}</span>
                  </button>
                </>
              );
            })()}
            {pcr !== undefined && (() => {
              const sev = pcr > 15 ? 'warn' : pcr > 0.5 ? 'warn' : 'ok';
              return (
                <button type="button" className={`ov-kpi sev-${sev}`} onClick={() => onJumpTab('lab')} title="Vai a Laboratorio → Ematochimici">
                  <span className="ov-kpi-k">PCR</span>
                  <strong className={`kpi-val-${sev}`}>{pcr}{trendArrow(pcr, pcrPrev, 0.5)}</strong>
                  <span className="ov-kpi-u">mg/dL</span>
                </button>
              );
            })()}
            {wbc !== undefined && (() => {
              const sev = wbc < 1 || wbc >= 30 ? 'crit' : wbc > 10 || wbc < 4 ? 'warn' : 'ok';
              return (
                <button type="button" className={`ov-kpi sev-${sev}`} onClick={() => onJumpTab('lab')} title="Vai a Laboratorio → Ematochimici">
                  <span className="ov-kpi-k">WBC</span>
                  <strong className={`kpi-val-${sev}`}>{wbc}{trendArrow(wbc, wbcPrev, 0.4)}</strong>
                  <span className="ov-kpi-u">10³/µL</span>
                </button>
              );
            })()}
            {hb !== undefined && (() => {
              const sev = hb < 7.5 ? 'crit' : hb < 12 ? 'warn' : 'ok';
              return (
                <button type="button" className={`ov-kpi sev-${sev}`} onClick={() => onJumpTab('lab')} title="Vai a Laboratorio → Ematochimici">
                  <span className="ov-kpi-k">Hb</span>
                  <strong className={`kpi-val-${sev}`}>{hb}{trendArrow(hb, hbPrev, 0.3)}</strong>
                  <span className="ov-kpi-u">g/dL</span>
                </button>
              );
            })()}
            {crea !== undefined && (() => {
              const sev = crea >= 4 ? 'crit' : crea > 1.2 ? 'warn' : 'ok';
              return (
                <button type="button" className={`ov-kpi sev-${sev}`} onClick={() => onJumpTab('lab')} title="Vai a Laboratorio → Ematochimici">
                  <span className="ov-kpi-k">Crea</span>
                  <strong className={`kpi-val-${sev}`}>{crea}{trendArrow(crea, creaPrev, 0.1)}</strong>
                  <span className="ov-kpi-u">mg/dL</span>
                </button>
              );
            })()}
          </div>
        </section>

        {/* Card Terapia Antibiotica + Presidi */}
        <section className="ov-card">
          <div className="ov-card-head">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Pill size={13} color="#475569" /> Terapia antibiotica ({activeAbx.length})
            </h3>
            <div style={{ display: 'flex', gap: 5 }}>
              {pastAbx.length > 0 && (
                <button type="button" className="ov-action-btn" onClick={() => setShowAbxHistory(v => !v)}>
                  <History size={11} /> Storico ({pastAbx.length})
                </button>
              )}
              <button
                type="button"
                className="ov-action-btn primary"
                onClick={() => document.dispatchEvent(new CustomEvent('open-abx-modal', { detail: { pid: patient.id } }))}
              >
                <Plus size={11} /> Farmaco
              </button>
            </div>
          </div>

          {activeAbx.length > 0 ? (
            <div className="abx-cards-grid">
              {activeAbx.map(a => {
                const days = daysSince(a.startDate) + 1;
                return (
                  <div key={a.id} className="abx-card active">
                    <div className="abx-card-main">
                      <div className="abx-card-title">
                        <strong className="abx-drug-name">{a.drug}</strong>
                        <span className="abx-dosage">{a.dosage}</span>
                        <span className="abx-route-pill">{a.route || 'EV'}</span>
                      </div>
                      <div className="abx-meta-line">
                        <span className="abx-days-text">G{days}</span>
                        {a.indication && <span className="abx-focus-text">· {a.indication}</span>}
                      </div>
                    </div>
                    <div className="abx-card-actions">
                      <button
                        type="button"
                        className="lis-mini-btn"
                        onClick={() => document.dispatchEvent(new CustomEvent('open-stop-abx-modal', { detail: { antibiotic: a } }))}
                      >
                        Sospendi
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => document.dispatchEvent(new CustomEvent('open-abx-modal', { detail: { pid: patient.id, antibiotic: a } }))}
                        title="Modifica"
                      >
                        <Pencil size={12} />
                      </button>
                      {confirmDelAbxId === a.id ? (
                        <span className="inline-confirm-chip">
                          <button
                            type="button"
                            className="inline-confirm-yes"
                            onClick={() => { onDeleteAntibiotic(a.id); setConfirmDelAbxId(null); }}
                          >
                            Elimina
                          </button>
                          <button
                            type="button"
                            className="inline-confirm-no"
                            onClick={() => setConfirmDelAbxId(null)}
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn-icon danger"
                          onClick={() => setConfirmDelAbxId(a.id)}
                          title="Elimina"
                          aria-label={`Elimina ${a.drug}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="muted" style={{ fontSize: '12px', padding: '4px 0' }}>Nessuna terapia antibiotica attiva.</div>
          )}

          {showAbxHistory && pastAbx.length > 0 && (
            <div className="abx-cards-grid" style={{ marginTop: 6 }}>
              {pastAbx.map(a => (
                <div key={a.id} className="abx-card history">
                  <div className="abx-card-main">
                    <strong className="abx-drug-name" style={{ textDecoration: 'line-through', color: '#64748b' }}>{a.drug}</strong>
                    <span className="muted" style={{ fontSize: '11px' }}>
                      {fmtDMY(a.startDate)} → {a.endDate ? fmtDMY(a.endDate) : '?'}
                      {a.stopReason ? ` · ${a.stopReason}` : ''}
                    </span>
                  </div>
                  <div className="abx-card-actions">
                    {confirmDelAbxId === a.id ? (
                      <span className="inline-confirm-chip">
                        <button
                          type="button"
                          className="inline-confirm-yes"
                          onClick={() => { onDeleteAntibiotic(a.id); setConfirmDelAbxId(null); }}
                        >
                          Elimina
                        </button>
                        <button
                          type="button"
                          className="inline-confirm-no"
                          onClick={() => setConfirmDelAbxId(null)}
                        >
                          No
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn-icon danger"
                        onClick={() => setConfirmDelAbxId(a.id)}
                        title="Elimina dallo storico"
                        aria-label={`Elimina ${a.drug} dallo storico`}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Presidi in situ */}
          <div className="ov-devices-sub">
            <div className="ov-card-head" style={{ marginBottom: 4 }}>
              <span className="ov-field-lbl">Presidi in situ ({activeDevices.length})</span>
              <button type="button" className="ov-action-btn" onClick={() => setShowAddDev(v => !v)}>
                <Plus size={11} /> Presidio
              </button>
            </div>
            <div className="ov-dev-pills">
              {activeDevices.map(d => (
                <span key={d.id} className="ov-dev-pill">
                  <strong>{d.type}</strong>
                  <span className="muted">{fmtDMY(d.insertionDate).slice(0, 5)} (G{daysSince(d.insertionDate) + 1})</span>
                  {confirmDelDevId === d.id ? (
                    <span className="inline-confirm-chip">
                      <button
                        type="button"
                        className="inline-confirm-yes"
                        onClick={() => { onDeleteDevice(d.id); setConfirmDelDevId(null); }}
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        className="inline-confirm-no"
                        onClick={() => setConfirmDelDevId(null)}
                      >
                        No
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="ov-dev-x"
                      onClick={() => setConfirmDelDevId(d.id)}
                      title="Rimuovi presidio"
                      aria-label={`Rimuovi presidio ${d.type}`}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
              {activeDevices.length === 0 && <span className="muted" style={{ fontSize: '11.5px' }}>Nessun presidio registrato.</span>}
            </div>
            {showAddDev && (
              <div className="ov-inline-add">
                <select value={devType} onChange={e => setDevType(e.target.value)}>
                  <option value="">Seleziona presidio...</option>
                  {CLASSIC_DEVICES.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
                <input type="date" value={devDate} onChange={e => setDevDate(e.target.value)} />
                <button type="button" className="ov-action-btn primary" onClick={handleAddDeviceSubmit}>Aggiungi</button>
              </div>
            )}
          </div>
        </section>

        {/* Card Timeline eventi rilevanti */}
        <section className="ov-card">
          <div className="ov-card-head">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <CalendarClock size={13} color="#475569" /> Timeline eventi rilevanti ({onlyTodayTimeline ? timeline.filter(ev => ev.date === todayISO).length : timeline.length})
            </h3>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`ov-action-btn ${onlyTodayTimeline ? 'primary' : ''}`}
                onClick={() => setOnlyTodayTimeline(v => !v)}
                title="Filtra solo gli eventi registrati oggi"
              >
                Solo oggi
              </button>
              {hiddenCount > 0 && (
                <button type="button" className="ov-action-btn" onClick={handleRestoreHiddenEvents} title="Ripristina eventi nascosti">
                  <RotateCcw size={11} /> Ripristina ({hiddenCount})
                </button>
              )}
              <button type="button" className="ov-action-btn" onClick={() => setShowAddEv(v => !v)}>
                <Plus size={11} /> Evento
              </button>
            </div>
          </div>

          {showAddEv && (
            <div className="tl-add-box">
              <div className="tl-presets">
                {EVENT_PRESETS.map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    className="tl-preset-chip"
                    onClick={() => { setEvTitle(preset.label); setEvIcon(preset.icon); }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="tl-icon-picker" role="radiogroup" aria-label="Simbolo evento">
                <span className="muted" style={{ fontSize: '10.5px', marginRight: 2 }}>Simbolo:</span>
                {MANUAL_ICONS.map(ic => {
                  const Ic = ic.Icon;
                  return (
                    <button
                      key={ic.key}
                      type="button"
                      className={`tl-pick-btn ${evIcon === ic.key ? 'active' : ''}`}
                      onClick={() => setEvIcon(ic.key)}
                      title={ic.label}
                    >
                      <Ic size={12} />
                    </button>
                  );
                })}
              </div>
              <div className="ov-inline-add">
                <input type="date" value={evDate} onChange={e => setEvDate(e.target.value)} />
                <input
                  type="text"
                  placeholder="Descrizione evento (es. Picco febbrile 38.8 °C → emocolture)..."
                  value={evTitle}
                  onChange={e => setEvTitle(e.target.value)}
                  style={{ flex: 1 }}
                />
                <button type="button" className="ov-action-btn primary" onClick={handleAddEventSubmit}>Aggiungi</button>
              </div>
            </div>
          )}

          <div className="tl-list">
            {(onlyTodayTimeline ? timeline.filter(ev => ev.date === todayISO) : timeline).slice(0, 16).map(ev => {
              const isEditing = editingEvId === ev.id;
              if (isEditing) {
                return (
                  <div key={ev.id} className="tl-edit-row">
                    {ev.manualId && (
                      <div className="tl-icon-picker" style={{ width: '100%' }}>
                        {MANUAL_ICONS.map(ic => {
                          const Ic = ic.Icon;
                          return (
                            <button
                              key={ic.key}
                              type="button"
                              className={`tl-pick-btn ${editEvIcon === ic.key ? 'active' : ''}`}
                              onClick={() => setEditEvIcon(ic.key)}
                              title={ic.label}
                            >
                              <Ic size={12} />
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <input type="date" value={editEvDate} onChange={e => setEditEvDate(e.target.value)} />
                    <input
                      type="text"
                      value={editEvTitle}
                      onChange={e => setEditEvTitle(e.target.value)}
                      placeholder="Titolo evento"
                      style={{ flex: 1 }}
                    />
                    {!ev.manualId && (
                      <input
                        type="text"
                        value={editEvDetail}
                        onChange={e => setEditEvDetail(e.target.value)}
                        placeholder="Dettaglio (opz.)"
                        style={{ width: 130 }}
                      />
                    )}
                    <button type="button" className="ov-action-btn primary" onClick={() => handleSaveEditEvent(ev.id, ev.manualId)} title="Salva">
                      <Check size={11} />
                    </button>
                    <button type="button" className="ov-action-btn" onClick={() => setEditingEvId(null)} title="Annulla">
                      <X size={11} />
                    </button>
                  </div>
                );
              }
              const manualMeta = ev.icon ? MANUAL_ICONS.find(x => x.key === ev.icon) : undefined;
              const catMeta = manualMeta
                ? { Icon: manualMeta.Icon, label: manualMeta.label, cls: manualMeta.cls || 'tl-ico-neutral' }
                : (CAT_ICON[ev.category] || CAT_ICON.manual);
              const CatIcon = catMeta.Icon;
              return (
                <div key={ev.id} className="tl-item">
                  <span className="tl-date font-mono">{fmtDMY(ev.date).slice(0, 5)}</span>
                  <span className={`tl-cat-ico ${catMeta.cls}`} title={catMeta.label}>
                    <CatIcon size={12} />
                  </span>
                  <div className="tl-body">
                    <strong className={ev.major ? 'tl-major' : ''}>{ev.title}</strong>
                    {ev.detail && <span className="muted"> — {ev.detail}</span>}
                  </div>
                  <div className="tl-actions">
                    <button
                      type="button"
                      className="tl-ico-btn"
                      onClick={() => handleStartEditEvent(ev)}
                      title="Modifica evento"
                    >
                      <Pencil size={11} />
                    </button>
                    <button
                      type="button"
                      className="tl-ico-btn danger"
                      onClick={() => handleDeleteTimelineEvent(ev.id, ev.manualId)}
                      title={ev.manualId ? 'Elimina evento' : 'Nascondi dalla timeline'}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
