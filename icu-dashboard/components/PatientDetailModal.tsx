'use client';
import React, { useEffect, useState } from 'react';
import { useDashboard } from '@/lib/store';
import { BEDS, compareBeds, fmt, fmtDMY, daysSince, icuDay, isPendingCulture, todayISO, CLASSIC_DEVICES, ORGS, calculateSaps2Mortality, PCR_RESISTANCE_GENES, getMdroForGenes, COMMON_ALLERGIES, isCommensal } from '@/lib/logic';
import { CatType, Sample, AntibioticTherapy, PatientDevice } from '@/lib/types';
import { Chip } from './DashboardComponents';
import { Pencil, Trash2, Pill, History, Clock, RotateCcw, Calculator, Plus, FileDown, MoreHorizontal } from 'lucide-react';
import { generatePatientPdfReport } from '@/lib/pdfReport';
import { LabResultsPanel } from './LabResultsPanel';
import { EgaPanel } from './EgaPanel';
import { RadiologyPanel } from './RadiologyPanel';
import { LisMicroPanel } from './LisMicroPanel';
import { SpecialExamsPanel } from './SpecialExamsPanel';
import { PatientOverviewTab } from './PatientOverviewTab';
import { isLisMicroBed, simulateLisMicro, simulateLabs, simulateEga, simulateInfectiousLab, simulateRadiology, flagOf, LAB_PANELS } from '@/lib/lisSim';

const SHORT_CAT: Record<string, string> = {
  sig: 'Infezione',
  col: 'Col.',
  con: 'Contaminante',
  pend: 'In corso',
};

export const PatientDetailModal = () => {
  const { 
    db, 
    ui, 
    setPid, 
    setConfirmFree, 
    startIsolation, 
    stopIsolation, 
    freeBed,
    deletePatient,
    updatePatient,
    confirmSample, 
    reopenSample,
    updateSample,
    deleteSample,
    updateAntibiotic,
    deleteAntibiotic,
    addDevice,
    deleteDevice
  } = useDashboard();

  const [expandedSampleId, setExpandedSampleId] = useState<string | null>(null);
  const [editingSampleId, setEditingSampleId] = useState<string | null>(null);
  const [quickOrg, setQuickOrg] = useState('');
  const [quickMdro, setQuickMdro] = useState('');
  const [quickGenes, setQuickGenes] = useState<string[]>([]);
  const [confirmDeletePatient, setConfirmDeletePatient] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [showAbxHistory, setShowAbxHistory] = useState(false);
  const [examTab, setExamTab] = useState<'overview' | 'lab' | 'micro' | 'rad'>('overview');
  const [labSubTab, setLabSubTab] = useState<'blood' | 'ega' | 'infect'>('blood');
  const [seenTabs, setSeenTabs] = useState<Record<string, { blood?: string; ega?: string; infect?: string; micro?: string; rad?: string }>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      return JSON.parse(localStorage.getItem('microboard_seen_tabs_v1') || '{}');
    } catch {
      return {};
    }
  });

  const markTabSeen = (pid: string, which: 'blood' | 'ega' | 'infect' | 'micro' | 'rad', sig: string) => {
    if (!sig) return;
    setSeenTabs(prev => {
      if (prev[pid]?.[which] === sig) return prev;
      const next = { ...prev, [pid]: { ...(prev[pid] || {}), [which]: sig } };
      try { localStorage.setItem('microboard_seen_tabs_v1', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  useEffect(() => {
    setExamTab('overview');
    setLabSubTab('blood');
    setMoreMenuOpen(false);
  }, [ui.pid]);

  const handleJumpFromOverview = (target: 'lab' | 'ega' | 'infect' | 'micro' | 'rad') => {
    if (target === 'ega') {
      setExamTab('lab');
      setLabSubTab('ega');
    } else if (target === 'infect') {
      setExamTab('lab');
      setLabSubTab('infect');
    } else if (target === 'lab') {
      setExamTab('lab');
      setLabSubTab('blood');
    } else {
      setExamTab(target);
    }
  };

  // Device Management State
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [selectedDevicePreset, setSelectedDevicePreset] = useState('');
  const [customDeviceName, setCustomDeviceName] = useState('');
  const [deviceDate, setDeviceDate] = useState(todayISO);

  // Allergies & Inline Safety Confirmations State
  const [isEditingAllergies, setIsEditingAllergies] = useState(false);
  const [allergyInput, setAllergyInput] = useState('');
  const [confirmRemoveAllergy, setConfirmRemoveAllergy] = useState(false);
  const [confirmStopIso, setConfirmStopIso] = useState(false);
  const [confirmDeleteDevId, setConfirmDeleteDevId] = useState<string | null>(null);

  // Reset inline confirmations when switching patient
  useEffect(() => {
    setConfirmRemoveAllergy(false);
    setConfirmStopIso(false);
    setConfirmDeleteDevId(null);
    setIsEditingAllergies(false);
  }, [ui.pid]);

  // Layered Escape + Alt+Arrow quick bed navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!ui.pid) return;
      if (e.key === 'Escape') {
        if (isEditingAllergies) { setIsEditingAllergies(false); return; }
        if (moreMenuOpen) { setMoreMenuOpen(false); return; }
        if (confirmRemoveAllergy) { setConfirmRemoveAllergy(false); return; }
        if (confirmStopIso) { setConfirmStopIso(false); return; }
        if (confirmDeleteDevId) { setConfirmDeleteDevId(null); return; }
        setPid(null);
        setConfirmFree(null);
        setConfirmDeletePatient(false);
        return;
      }
      if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        const ordered = [...db.patients].sort((a, b) => compareBeds(a.bed, b.bed));
        const idx = ordered.findIndex(p => p.id === ui.pid);
        if (idx === -1 || ordered.length < 2) return;
        const nextIdx = e.key === 'ArrowRight'
          ? (idx + 1) % ordered.length
          : (idx - 1 + ordered.length) % ordered.length;
        setPid(ordered[nextIdx].id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [ui.pid, db.patients, isEditingAllergies, moreMenuOpen, confirmRemoveAllergy, confirmStopIso, confirmDeleteDevId, setPid, setConfirmFree]);

  if (!ui.pid) return null;

  const currentPatient = db.patients.find(x => x.id === ui.pid);
  const ss = currentPatient ? db.samples.filter(s => s.pid === currentPatient.id).sort((a, b) => b.date.localeCompare(a.date)) : [];
  
  // Antibiotics for current patient
  const patientAbx = currentPatient ? (db.antibiotics || []).filter(a => a.pid === currentPatient.id) : [];
  const activeAbx = patientAbx.filter(a => a.status === 'active').sort((a, b) => b.startDate.localeCompare(a.startDate));
  const pastAbx = patientAbx.filter(a => a.status !== 'active').sort((a, b) => (b.endDate || b.startDate).localeCompare(a.endDate || a.startDate));

  // Devices for current patient
  const patientDevices = currentPatient 
    ? (db.devices || []).filter(d => d.pid === currentPatient.id && !d.removalDate).sort((a, b) => b.insertionDate.localeCompare(a.insertionDate))
    : [];

  const handleAddDevice = () => {
    if (!currentPatient) return;
    const finalType = (customDeviceName.trim() || selectedDevicePreset).trim();
    if (!finalType) {
      alert('Seleziona o digita il tipo di dispositivo (es. CVC, Art, CV).');
      return;
    }
    addDevice({
      pid: currentPatient.id,
      type: finalType,
      insertionDate: deviceDate || todayISO,
    });
    setCustomDeviceName('');
    setSelectedDevicePreset('');
    setShowAddDevice(false);
  };

  const handleDownloadPdfReport = () => {
    if (!currentPatient) return;
    generatePatientPdfReport(currentPatient, ss, patientAbx, patientDevices, db.operator);
  };

  const isPos = (s: Sample) => s.result === 'pos';
  const isMdro = (s: Sample) => isPos(s) && Boolean(s.mdro);
  const needsIso = currentPatient && !currentPatient.iso && ss.some(isMdro);

  const getEffectiveCat = (s: Sample): CatType | 'pend' => {
    return s.status === 'confirmed' ? (s.cat as CatType) : 'pend';
  };

  const fmtShortDate = (s: string) => {
    if (!s) return '';
    const parts = s.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}`;
    return s;
  };

  const handleQuickReferta = (sid: string) => {
    setEditingSampleId(sid);
    setQuickOrg('');
    setQuickMdro('');
    setQuickGenes([]);
  };

  const handleSavePositive = (sid: string) => {
    const s = ss.find(item => item.id === sid);
    const hasGenes = quickGenes.length > 0;
    if (!quickOrg.trim() && !hasGenes) {
      alert('Inserisci il nome del germe isolato o seleziona almeno un gene di resistenza PCR.');
      return;
    }
    const finalOrg = quickOrg.trim() || (quickGenes.length === 1 ? `Gene PCR: ${quickGenes[0]}` : `Geni PCR: ${quickGenes.join(', ')}`);
    const finalMdro = quickMdro || (hasGenes ? getMdroForGenes(quickGenes) : '');
    const isSurv = s?.site === 'Tampone rettale' || s?.site === 'Tampone nasale';

    updateSample(sid, {
      result: 'pos',
      org: finalOrg,
      mdro: finalMdro,
      resistanceGenes: hasGenes ? quickGenes : undefined,
      test: (hasGenes && (!s?.test || s.test === 'Colturale')) ? 'PCR/biologia molecolare' : (s?.test || 'Colturale'),
      status: 'confirmed',
      cat: isSurv ? 'col' : 'sig',
      at: new Date().toISOString().slice(0, 10),
    });
    setEditingSampleId(null);
    setQuickGenes([]);
  };

  const handleSaveNegative = (sid: string) => {
    updateSample(sid, {
      result: 'neg',
      label: 'Coltura negativa (nessun germe patogeno)',
      status: 'confirmed',
      at: new Date().toISOString().slice(0, 10),
    });
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className="modal-backdrop" 
        onClick={() => { setPid(null); setConfirmFree(null); setConfirmDeletePatient(false); }}
        aria-hidden="true"
      />

      {/* Centered Large Modal Dialog */}
      <div 
        className="patient-modal-dialog" 
        role="dialog" 
        aria-modal="true" 
        aria-labelledby="modal-patient-title"
      >
        {/* Left Column: Rapid Bed Selector (Desktop) */}
        <aside className="bed-quick-nav desktop-only" aria-label="Elenco rapido letti">
          <div className="bed-nav-header">
            <h3>Letti T.I.</h3>
            <span className="muted" style={{ fontSize: '12px' }}>12 Letti</span>
          </div>
          <div className="bed-nav-list">
            {Array.from({ length: BEDS }, (_, i) => i + 1).map(bedNum => {
              const p = db.patients.find(x => x.bed === bedNum);
              const isSelected = currentPatient && currentPatient.bed === bedNum;
              
              if (!p) {
                return (
                  <button
                    key={`nav-bed-${bedNum}`}
                    type="button"
                    className="bed-nav-item free"
                    onClick={() => {
                      document.dispatchEvent(new CustomEvent('open-admit-modal', { detail: { bed: bedNum } }));
                    }}
                    title={`Letto ${bedNum} libero - Clicca per assegnare`}
                  >
                    <div className="nav-bed-num">L{bedNum}</div>
                    <div className="nav-bed-info">
                      <span className="nav-bed-status muted">Libero</span>
                    </div>
                  </button>
                );
              }

              const pSamples = db.samples.filter(s => s.pid === p.id && s.result === 'pos');
              const hasSig = pSamples.some(s => getEffectiveCat(s) === 'sig');
              const hasCol = pSamples.some(s => getEffectiveCat(s) === 'col');
              const hasPend = db.samples.some(s => s.pid === p.id && (isPendingCulture(s) || getEffectiveCat(s) === 'pend'));
              const hasMdro = pSamples.some(isMdro);

              const dotColor = hasSig ? 'var(--sig)' : hasCol ? 'var(--col-b)' : hasPend ? 'var(--pend)' : 'var(--line-strong)';

              return (
                <button
                  key={`nav-bed-${bedNum}`}
                  type="button"
                  className={`bed-nav-item ${isSelected ? 'active' : ''}`}
                  onClick={() => { setPid(p.id); setConfirmFree(null); setConfirmDeletePatient(false); }}
                  aria-current={isSelected ? 'true' : undefined}
                >
                  <div className="nav-bed-num">
                    L{bedNum}
                    <span 
                      className="nav-status-dot" 
                      style={{ background: dotColor }} 
                      title={hasSig ? 'Infezione attiva' : hasCol ? 'Colonizzazione' : hasPend ? 'Esami in corso' : 'Stabile'} 
                    />
                  </div>
                  <div className="nav-bed-info">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span className="nav-bed-code">{p.code}</span>
                      {p.isDemo && <span className="mini-badge" style={{ fontSize: '8.5px', background: '#EEF2F6', color: '#475569' }}>DEMO</span>}
                    </div>
                    <span className="nav-bed-summary muted">{p.summary}</span>
                  </div>
                  <div className="nav-bed-badges">
                    {p.airway && (
                      <span 
                        className="mini-badge" 
                        style={{ 
                          fontSize: '8.5px', 
                          fontWeight: 700,
                          background: p.airway === 'TRK' ? '#f0fdf4' : '#eff6ff', 
                          color: p.airway === 'TRK' ? '#15803d' : '#1d4ed8', 
                          border: p.airway === 'TRK' ? '1px solid #bbf7d0' : '1px solid #bfdbfe' 
                        }} 
                        title={`Via aerea: ${p.airway}`}
                      >
                        {p.airway}
                      </span>
                    )}
                    {p.allergies && p.allergies.toLowerCase() !== 'nessuna' && (
                      <span 
                        className="mini-badge" 
                        style={{ 
                          fontSize: '8.5px', 
                          fontWeight: 700, 
                          background: '#fef2f2', 
                          color: '#b91c1c', 
                          border: '1px solid #fecaca' 
                        }} 
                        title={`Allergie note: ${p.allergies}`}
                      >
                        ALL
                      </span>
                    )}
                    {hasMdro && <span className="mini-badge mdro" title="MDRO">M</span>}
                    {p.iso && <span className="mini-badge iso" title={`Isolamento ${p.iso.type}`}>I</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Area: Patient Content */}
        <section className="patient-modal-main">
          {currentPatient ? (
            <>
              {/* Ultra-Compact Top Bar */}
              <div className="p-modal-header">
                <div className="p-modal-header-left">
                  <div className="p-hdr-row">
                    <div className="p-hdr-demo-group">
                      <h2 id="modal-patient-title" className="p-modal-title">
                        Letto {currentPatient.bed}
                      </h2>
                      <span className="p-header-badge">{currentPatient.code}</span>
                      <span className="muted p-patient-meta">
                        {currentPatient.age}a {currentPatient.sex} · Ricoverato {fmtShortDate(currentPatient.admitted)} (G{daysSince(currentPatient.admitted) + 1})
                      </span>
                    </div>
                    <span className="p-hdr-sep" aria-hidden="true" />
                    <div className="p-hdr-clin-group">

                    {/* Via aerea (IOT / TRK) */}
                    <div 
                      className="p-header-airway-container"
                      style={{ 
                        display: 'inline-flex', 
                        alignItems: 'center', 
                        gap: '4px', 
                        background: '#F8FAFC', 
                        padding: '2px 7px', 
                        borderRadius: '6px', 
                        border: '1px solid var(--line)' 
                      }}
                    >
                      <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--muted)', marginRight: '2px' }}>Via aerea:</span>
                      <button
                        type="button"
                        onClick={() => updatePatient(currentPatient.id, { airway: currentPatient.airway === 'IOT' ? null : 'IOT' })}
                        style={{
                          padding: '1px 6px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: currentPatient.airway === 'IOT' ? 700 : 500,
                          border: currentPatient.airway === 'IOT' ? '1.5px solid #0284C7' : '1px solid var(--line-strong)',
                          background: currentPatient.airway === 'IOT' ? '#E0F2FE' : '#FFFFFF',
                          color: currentPatient.airway === 'IOT' ? '#0369A1' : 'var(--ink)',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                        title="Intubazione Oro-Tracheale (IOT). Clicca per attivare/disattivare."
                      >
                        {currentPatient.airway === 'IOT' ? '✓ IOT' : 'IOT'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updatePatient(currentPatient.id, { airway: currentPatient.airway === 'TRK' ? null : 'TRK' })}
                        style={{
                          padding: '1px 6px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: currentPatient.airway === 'TRK' ? 700 : 500,
                          border: currentPatient.airway === 'TRK' ? '1.5px solid #0F766E' : '1px solid var(--line-strong)',
                          background: currentPatient.airway === 'TRK' ? '#CCFBF1' : '#FFFFFF',
                          color: currentPatient.airway === 'TRK' ? '#0F766E' : 'var(--ink)',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                        title="Tracheostomizzato (TRK). Clicca per attivare/disattivare."
                      >
                        {currentPatient.airway === 'TRK' ? '✓ TRK' : 'TRK'}
                      </button>
                    </div>

                    {/* Score di gravità SAPS II */}
                    {typeof currentPatient.saps2 === 'number' ? (
                      <button
                        type="button"
                        className="p-header-saps-chip"
                        onClick={() => {
                          document.dispatchEvent(new CustomEvent('open-saps-calculator', { 
                            detail: { patientId: currentPatient.id, currentScore: currentPatient.saps2, age: currentPatient.age } 
                          }));
                        }}
                        title={`SAPS II: ${currentPatient.saps2} punti (Mortalità ospedaliera stimata: ~${calculateSaps2Mortality(currentPatient.saps2)}%). Clicca per ricalcolare.`}
                      >
                        <span className="saps-label">SAPS II</span>
                        <span className="saps-score">{currentPatient.saps2}</span>
                        <span className="saps-mort">({calculateSaps2Mortality(currentPatient.saps2)}% mort.)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="p-btn-add-saps"
                        onClick={() => {
                          document.dispatchEvent(new CustomEvent('open-saps-calculator', { 
                            detail: { patientId: currentPatient.id, age: currentPatient.age } 
                          }));
                        }}
                        title="Calcola SAPS II"
                      >
                        <Calculator size={11.5} style={{ marginRight: '3px' }} />
                        + SAPS II
                      </button>
                    )}

                    {/* Sezione Allergie Paziente */}
                    <div className="p-header-allergy-container" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                      {currentPatient.allergies && currentPatient.allergies.toLowerCase() !== 'nessuna' ? (
                        <div 
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: 700,
                            background: '#fef2f2',
                            color: '#b91c1c',
                            border: '1.5px solid #f87171',
                            cursor: 'pointer'
                          }}
                          onClick={() => {
                            setAllergyInput(currentPatient.allergies || '');
                            setIsEditingAllergies(true);
                          }}
                          title="Allergie note registrate. Clicca per modificare."
                        >
                          <span>Allergie: {currentPatient.allergies}</span>
                          {confirmRemoveAllergy ? (
                            <span className="inline-confirm-chip" onClick={e => e.stopPropagation()}>
                              <button
                                type="button"
                                className="inline-confirm-yes"
                                onClick={() => {
                                  updatePatient(currentPatient.id, { allergies: null });
                                  setConfirmRemoveAllergy(false);
                                }}
                              >
                                Rimuovi
                              </button>
                              <button
                                type="button"
                                className="inline-confirm-no"
                                onClick={() => setConfirmRemoveAllergy(false)}
                              >
                                Annulla
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontSize: '11px', color: '#b91c1c', marginLeft: '2px' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmRemoveAllergy(true);
                              }}
                              title="Rimuovi allergie"
                              aria-label="Rimuovi allergie"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ) : currentPatient.allergies?.toLowerCase() === 'nessuna' ? (
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '2px 6px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            background: '#f8fafc',
                            color: '#64748b',
                            border: '1px solid var(--line)',
                            cursor: 'pointer'
                          }}
                          onClick={() => {
                            setAllergyInput(currentPatient.allergies || '');
                            setIsEditingAllergies(true);
                          }}
                          title="Modifica allergie"
                        >
                          <span>Nessuna allergia nota</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn small"
                          style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '4px', borderColor: 'var(--line-strong)', color: '#b91c1c' }}
                          onClick={() => {
                            setAllergyInput('');
                            setIsEditingAllergies(true);
                          }}
                          title="Aggiungi allergie"
                        >
                          + Allergia
                        </button>
                      )}

                      {/* Quick Popover per modifica rapida allergie */}
                      {isEditingAllergies && (
                        <div 
                          style={{
                            position: 'absolute',
                            top: '100%',
                            left: 0,
                            marginTop: '6px',
                            zIndex: 100,
                            background: '#ffffff',
                            border: '1px solid var(--line-strong)',
                            borderRadius: '8px',
                            boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                            padding: '12px',
                            minWidth: '320px',
                            maxWidth: '420px'
                          }}
                          onClick={e => e.stopPropagation()}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <strong style={{ fontSize: '12.5px', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              ⚠️ Registra Allergie
                            </strong>
                            <button 
                              type="button" 
                              onClick={() => setIsEditingAllergies(false)}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '14px', color: 'var(--sub)' }}
                            >
                              ✕
                            </button>
                          </div>

                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '8px' }}>
                            {COMMON_ALLERGIES.map(all => {
                              const isSelected = allergyInput.toLowerCase().includes(all.toLowerCase());
                              return (
                                <button
                                  key={all}
                                  type="button"
                                  onClick={() => {
                                    if (all === 'Nessuna allergia nota (NKA)') {
                                      setAllergyInput('Nessuna');
                                      return;
                                    }
                                    const currentList = allergyInput ? allergyInput.split(',').map(s => s.trim()).filter(Boolean) : [];
                                    if (currentList.includes('Nessuna')) {
                                      setAllergyInput(all);
                                    } else if (currentList.includes(all)) {
                                      setAllergyInput(currentList.filter(x => x !== all).join(', '));
                                    } else {
                                      setAllergyInput([...currentList, all].join(', '));
                                    }
                                  }}
                                  style={{
                                    fontSize: '10.5px',
                                    padding: '2px 6px',
                                    borderRadius: '12px',
                                    border: isSelected ? '1px solid #dc2626' : '1px solid var(--line)',
                                    background: isSelected ? '#fee2e2' : '#f8fafc',
                                    color: isSelected ? '#991b1b' : 'var(--text-main)',
                                    fontWeight: isSelected ? 700 : 500,
                                    cursor: 'pointer'
                                  }}
                                >
                                  {all}
                                </button>
                              );
                            })}
                          </div>

                          <input
                            type="text"
                            placeholder="es. Penicilline, Cefalosporine (anafilassi)"
                            value={allergyInput}
                            onChange={e => setAllergyInput(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px 8px',
                              fontSize: '12px',
                              borderRadius: '4px',
                              border: '1px solid var(--line-strong)',
                              marginBottom: '8px',
                              boxSizing: 'border-box'
                            }}
                            autoFocus
                          />

                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn small"
                              onClick={() => {
                                updatePatient(currentPatient.id, { allergies: null });
                                setIsEditingAllergies(false);
                              }}
                              style={{ fontSize: '11px', padding: '2px 8px' }}
                            >
                              Rimuovi
                            </button>
                            <button
                              type="button"
                              className="btn small"
                              onClick={() => setIsEditingAllergies(false)}
                              style={{ fontSize: '11px', padding: '2px 8px' }}
                            >
                              Annulla
                            </button>
                            <button
                              type="button"
                              className="btn small primary"
                              onClick={() => {
                                updatePatient(currentPatient.id, { allergies: allergyInput.trim() || null });
                                setIsEditingAllergies(false);
                              }}
                              style={{ fontSize: '11px', padding: '2px 10px', background: '#dc2626', borderColor: '#dc2626' }}
                            >
                              Salva
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    </div>
                  </div>
                </div>

                <div className="p-modal-header-actions">
                  {!isLisMicroBed(currentPatient.bed) && (
                    <button 
                      type="button" 
                      className="btn small primary p-btn-add"
                      onClick={() => {
                        document.dispatchEvent(new CustomEvent('open-sample-modal', { detail: { pid: currentPatient.id } }));
                      }}
                      title="Nuovo esame microbiologico"
                    >
                      + Esame
                    </button>
                  )}

                  <button 
                    type="button" 
                    className="btn small primary p-btn-add"
                    style={{ background: '#0F172A', borderColor: '#0F172A' }}
                    onClick={() => {
                      document.dispatchEvent(new CustomEvent('open-abx-modal', { detail: { pid: currentPatient.id } }));
                    }}
                    title="Nuova terapia antibiotica"
                  >
                    + Antibiotico
                  </button>

                  {/* Menu azioni secondarie (⋯): Report PDF, Modifica, Elimina */}
                  <div className="p-more-wrap">
                    <button
                      type="button"
                      className="p-more-btn"
                      onClick={() => { setMoreMenuOpen(v => !v); setConfirmDeletePatient(false); }}
                      aria-expanded={moreMenuOpen}
                      aria-label="Altre azioni paziente"
                      title="Report PDF, Modifica anagrafica, Elimina"
                    >
                      <MoreHorizontal size={16} />
                    </button>

                    {moreMenuOpen && (
                      <div className="p-more-menu" role="menu">
                        <button
                          type="button"
                          className="p-more-item"
                          onClick={() => { setMoreMenuOpen(false); handleDownloadPdfReport(); }}
                        >
                          <FileDown size={13} /> Scarica Report PDF
                        </button>
                        <button
                          type="button"
                          className="p-more-item"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            document.dispatchEvent(new CustomEvent('open-edit-patient-modal', { detail: { patient: currentPatient } }));
                          }}
                        >
                          <Pencil size={13} /> Modifica anagrafica
                        </button>
                        <div className="p-more-sep" />
                        {confirmDeletePatient ? (
                          <div className="p-more-confirm">
                            <span>Liberare il letto?</span>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button
                                type="button"
                                className="lis-mini-btn sig"
                                onClick={() => {
                                  deletePatient(currentPatient.id);
                                  setConfirmDeletePatient(false);
                                  setMoreMenuOpen(false);
                                }}
                              >
                                Conferma
                              </button>
                              <button
                                type="button"
                                className="lis-mini-btn"
                                onClick={() => setConfirmDeletePatient(false)}
                              >
                                Annulla
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="p-more-item danger"
                            onClick={() => setConfirmDeletePatient(true)}
                          >
                            <Trash2 size={13} /> Libera letto
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <button 
                    type="button" 
                    className="btn-close-modal" 
                    onClick={() => { setPid(null); setConfirmFree(null); setConfirmDeletePatient(false); setMoreMenuOpen(false); }}
                    aria-label="Chiudi finestra"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Compact Diagnosis & Isolation Strip */}
              <div className="p-modal-summary-bar">
                <div className="p-summary-text">
                  <strong>{currentPatient.summary}</strong>
                  {currentPatient.dx && <span className="muted"> — {currentPatient.dx}</span>}
                </div>

                <div className="p-summary-tags">
                  {needsIso && (
                    <button
                      type="button"
                      className="mini-badge-alert"
                      onClick={() => startIsolation(currentPatient.id, 'Contatto')}
                    >
                      MDRO senza isolamento
                    </button>
                  )}
                  {currentPatient.iso ? (
                    <span className={`mini-badge-iso iso-${currentPatient.iso.type.toLowerCase()}`} title={currentPatient.iso.reason}>
                      Isol. {currentPatient.iso.type.toLowerCase()} (G{icuDay(currentPatient.iso.since)})
                      {confirmStopIso ? (
                        <span className="inline-confirm-chip">
                          <button
                            type="button"
                            className="inline-confirm-yes"
                            onClick={() => { stopIsolation(currentPatient.id); setConfirmStopIso(false); }}
                          >
                            Revoca
                          </button>
                          <button
                            type="button"
                            className="inline-confirm-no"
                            onClick={() => setConfirmStopIso(false)}
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn-iso-revoke"
                          onClick={() => setConfirmStopIso(true)}
                          title="Revoca isolamento"
                          aria-label="Revoca isolamento"
                        >
                          ✕
                        </button>
                      )}
                    </span>
                  ) : (
                    <div className="desktop-only" style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                      <span className="muted" style={{ fontSize: '11.5px' }}>Isolamento:</span>
                      {['Contatto', 'Droplet', 'Respiratorio', 'Standard'].map(t => (
                        <button key={t} type="button" className="btn small" style={{ fontSize: '11px', padding: '1px 5px' }} onClick={() => startIsolation(currentPatient.id, t)}>{t}</button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* STRIP DISPOSITIVI INVASIVI (DEVICE) - ULTRA COMPATTO */}
              <div className="p-modal-devices-bar">
                <div className="p-devices-left">
                  <span className="p-devices-title">Device in situ:</span>
                  {patientDevices.length === 0 ? (
                    <span className="muted p-devices-empty">Nessuno</span>
                  ) : (
                    <div className="p-devices-chips">
                      {patientDevices.map(d => (
                        <span 
                          key={d.id} 
                          className="device-chip" 
                          title={`Posizionato il ${fmtDMY(d.insertionDate)} (${daysSince(d.insertionDate) + 1} giorni fa)`}
                        >
                          <span className="device-type">{d.type}</span>
                          <span className="device-date">{fmtShortDate(d.insertionDate)}</span>
                          <span className="device-days">(G{icuDay(d.insertionDate)})</span>
                          {confirmDeleteDevId === d.id ? (
                            <span className="inline-confirm-chip">
                              <button
                                type="button"
                                className="inline-confirm-yes"
                                onClick={() => { deleteDevice(d.id); setConfirmDeleteDevId(null); }}
                              >
                                OK
                              </button>
                              <button
                                type="button"
                                className="inline-confirm-no"
                                onClick={() => setConfirmDeleteDevId(null)}
                              >
                                No
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn-dev-del"
                              onClick={() => setConfirmDeleteDevId(d.id)}
                              title={`Rimuovi dispositivo ${d.type}`}
                              aria-label={`Rimuovi dispositivo ${d.type}`}
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-devices-right">
                  <button
                    type="button"
                    className="btn small p-btn-add-device"
                    onClick={() => {
                      setShowAddDevice(prev => !prev);
                      setDeviceDate(todayISO);
                      setSelectedDevicePreset('');
                      setCustomDeviceName('');
                    }}
                    title="Aggiungi dispositivo invasivo (CVC, Art, CV, PICC, Midline o personalizzato)"
                  >
                    + Device
                  </button>
                </div>
              </div>

              {/* Form Rapido Aggiunta Device (Inline Popover) */}
              {showAddDevice && (
                <div className="p-device-add-panel">
                  <div className="p-device-presets">
                    <span className="muted" style={{ fontSize: '11px', fontWeight: 600 }}>Classici:</span>
                    {CLASSIC_DEVICES.map(preset => (
                      <button
                        key={preset}
                        type="button"
                        className={`device-preset-btn ${selectedDevicePreset === preset ? 'active' : ''}`}
                        onClick={() => {
                          setSelectedDevicePreset(preset);
                          setCustomDeviceName(preset);
                        }}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <div className="p-device-inputs-row">
                    <input
                      type="text"
                      placeholder="Oppure inserisci dispositivo..."
                      value={customDeviceName}
                      onChange={e => {
                        setCustomDeviceName(e.target.value);
                        if (!CLASSIC_DEVICES.includes(e.target.value as any)) {
                          setSelectedDevicePreset('');
                        }
                      }}
                      className="device-text-input"
                      autoFocus
                    />
                    <label className="device-date-label">
                      Data posiz.:
                      <input
                        type="date"
                        value={deviceDate}
                        onChange={e => setDeviceDate(e.target.value)}
                        className="device-date-input"
                      />
                    </label>
                    <button
                      type="button"
                      className="btn small primary"
                      onClick={handleAddDevice}
                      style={{ padding: '3px 10px', fontSize: '11.5px', fontWeight: 700 }}
                    >
                      Aggiungi
                    </button>
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        setShowAddDevice(false);
                        setCustomDeviceName('');
                        setSelectedDevicePreset('');
                      }}
                      style={{ padding: '3px 8px', fontSize: '11.5px' }}
                    >
                      Annulla
                    </button>
                  </div>
                </div>
              )}

              {/* SEZIONE TERAPIA ANTIBIOTICA (IN CORSO & STORICO) */}
              <div className="p-modal-abx-section">
                <div className="p-abx-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Pill size={16} color="#0F766E" />
                    <span style={{ fontWeight: 700, fontSize: '13.5px', color: 'var(--ink)' }}>Terapia Antibiotica</span>
                    <span className="abx-badge-count active">
                      {activeAbx.length} in corso
                    </span>
                    {pastAbx.length > 0 && (
                      <span className="abx-badge-count history">
                        {pastAbx.length} nello storico
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn small"
                      style={{ fontSize: '11.5px', padding: '3px 8px', borderColor: '#0F766E', color: '#0F766E', fontWeight: 600 }}
                      onClick={() => {
                        document.dispatchEvent(new CustomEvent('open-abx-modal', { detail: { pid: currentPatient.id } }));
                      }}
                    >
                      + Aggiungi Antibiotico
                    </button>
                  </div>
                </div>

                {/* Blocco 1: Terapia in corso */}
                <div className="abx-block-active">
                  <div className="abx-block-label">TERAPIA IN CORSO</div>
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
                                <span className="abx-days-text">
                                  🟢 In corso da {days} {days === 1 ? 'giorno' : 'giorni'} (dal {fmtDMY(a.startDate)})
                                </span>
                                {a.indication && <span className="abx-focus-text">• Focus: <em>{a.indication}</em></span>}
                              </div>
                              {a.note && <div className="abx-note-text muted">{a.note}</div>}
                            </div>
                            <div className="abx-card-actions">
                              <button
                                type="button"
                                className="btn small"
                                style={{ fontSize: '11px', padding: '2px 7px', color: '#B45309', borderColor: '#F59E0B', background: '#FFFBEB' }}
                                onClick={() => {
                                  document.dispatchEvent(new CustomEvent('open-stop-abx-modal', { detail: { antibiotic: a } }));
                                }}
                                title="Concludi o sospendi questa terapia"
                              >
                                Sospendi
                              </button>
                              <button
                                type="button"
                                className="btn-icon"
                                onClick={() => {
                                  document.dispatchEvent(new CustomEvent('open-abx-modal', { detail: { pid: currentPatient.id, antibiotic: a } }));
                                }}
                                title="Modifica terapia antibiotica"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="btn-icon danger"
                                onClick={() => {
                                  if (confirm(`Eliminare definitivamente la terapia ${a.drug}?`)) {
                                    deleteAntibiotic(a.id);
                                  }
                                }}
                                title="Elimina terapia (cestino)"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="abx-empty-box">
                      Nessuna terapia antibiotica attualmente in corso.
                    </div>
                  )}
                </div>

                {/* Blocco 2: Storico terapie già eseguite */}
                <div className="abx-block-history">
                  <div 
                    className="abx-block-label history-toggle"
                    onClick={() => setShowAbxHistory(!showAbxHistory)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <History size={13} />
                      <span>STORICO TERAPIE GIÀ ESEGUITE ({pastAbx.length})</span>
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--muted)', fontWeight: 600 }}>
                      {showAbxHistory ? '▲ Nascondi' : '▼ Mostra storico'}
                    </span>
                  </div>

                  {showAbxHistory && (
                    pastAbx.length > 0 ? (
                      <div className="abx-cards-grid history">
                        {pastAbx.map(a => {
                          const startD = a.startDate;
                          const endD = a.endDate || a.startDate;
                          const durationDays = Math.max(1, Math.round((new Date(endD + 'T12:00:00').getTime() - new Date(startD + 'T12:00:00').getTime()) / 864e5) + 1);
                          return (
                            <div key={a.id} className="abx-card history">
                              <div className="abx-card-main">
                                <div className="abx-card-title">
                                  <strong style={{ color: '#475569' }}>{a.drug}</strong>
                                  <span className="abx-dosage muted">{a.dosage}</span>
                                  <span className="abx-route-pill muted">{a.route || 'EV'}</span>
                                  <span className="badge" style={{ background: '#E2E8F0', color: '#475569', fontSize: '9.5px', padding: '1px 5px' }}>Conclusa</span>
                                </div>
                                <div className="abx-meta-line muted">
                                  <span>
                                    {fmtDMY(a.startDate)} → {fmtDMY(a.endDate || '')} (durata: {durationDays} gg)
                                  </span>
                                  {a.indication && <span>• {a.indication}</span>}
                                </div>
                                {a.stopReason && (
                                  <div className="abx-stop-reason-line">
                                    <span style={{ fontWeight: 600, color: '#475569' }}>Esito / Sospensione:</span> {a.stopReason}
                                  </div>
                                )}
                                {a.note && <div className="abx-note-text muted">{a.note}</div>}
                              </div>
                              <div className="abx-card-actions">
                                <button
                                  type="button"
                                  className="btn small"
                                  style={{ fontSize: '10.5px', padding: '2px 6px', display: 'flex', alignItems: 'center', gap: '3px' }}
                                  onClick={() => {
                                    updateAntibiotic(a.id, { status: 'active', endDate: null, stopReason: undefined });
                                  }}
                                  title="Riattiva questa terapia"
                                >
                                  <RotateCcw size={11} />
                                  Riattiva
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon"
                                  onClick={() => {
                                    document.dispatchEvent(new CustomEvent('open-abx-modal', { detail: { pid: currentPatient.id, antibiotic: a } }));
                                  }}
                                  title="Modifica terapia storica"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon danger"
                                  onClick={() => {
                                    if (confirm(`Eliminare definitivamente dallo storico la terapia ${a.drug}?`)) {
                                      deleteAntibiotic(a.id);
                                    }
                                  }}
                                  title="Elimina dallo storico (cestino)"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="abx-empty-box muted" style={{ fontSize: '12px' }}>
                        Nessuna terapia antibiotica precedente in archivio per questo ricovero.
                      </div>
                    )
                  )}
                </div>
              </div>

              {/* Main Body: 4 Tab principali uniformi con indicatori di anomalia */}
              <div className="p-modal-body">
                {(() => {
                  // Calcolo LED "da visionare" (si spengono appena il clinico apre la tab/sotto-tab)
                  const labs = simulateLabs(currentPatient);
                  let rawBloodLevel: 'crit' | 'warn' | null = null;
                  let latestBloodDate = '';
                  for (const panel of LAB_PANELS) {
                    for (const prm of panel.params) {
                      const pts = labs[prm.code];
                      if (!pts?.length) continue;
                      const last = pts[pts.length - 1];
                      if (last.date > latestBloodDate) latestBloodDate = last.date;
                      const f = flagOf(prm, last.value);
                      if (f === 'HH' || f === 'LL') rawBloodLevel = 'crit';
                      else if (f !== 'N' && rawBloodLevel !== 'crit') rawBloodLevel = 'warn';
                    }
                  }
                  const bloodSig = rawBloodLevel ? `${latestBloodDate}:${rawBloodLevel}` : '';
                  const bloodLevel: 'crit' | 'warn' | null =
                    bloodSig && seenTabs[currentPatient.id]?.blood !== bloodSig ? rawBloodLevel : null;

                  const egas = simulateEga(currentPatient);
                  const lastEga = egas[egas.length - 1];
                  let rawEgaLevel: 'crit' | 'warn' | null = null;
                  if (lastEga) {
                    if (lastEga.pf < 150 || lastEga.lac >= 4 || lastEga.ph < 7.20 || lastEga.ph > 7.60) rawEgaLevel = 'crit';
                    else if (lastEga.pf < 300 || lastEga.lac > 2 || lastEga.ph < 7.35 || lastEga.ph > 7.45) rawEgaLevel = 'warn';
                  }
                  const egaSig = lastEga && rawEgaLevel ? `${lastEga.datetime}:${rawEgaLevel}` : '';
                  const egaLevel: 'crit' | 'warn' | null =
                    egaSig && seenTabs[currentPatient.id]?.ega !== egaSig ? rawEgaLevel : null;

                  const infLabs = simulateInfectiousLab(currentPatient);
                  const recentInfPos = infLabs.filter(r => r.interp === 'pos' && daysSince(r.date) <= 3);
                  const infSig = recentInfPos.map(r => `${r.id}:${r.date}`).sort().join('|');
                  const infUnseen = Boolean(infSig) && seenTabs[currentPatient.id]?.infect !== infSig;
                  const infectLevel: 'crit' | 'warn' | null = infUnseen ? 'warn' : null;

                  const labLevel: 'crit' | 'warn' | null =
                    bloodLevel === 'crit' || egaLevel === 'crit'
                      ? 'crit'
                      : bloodLevel === 'warn' || egaLevel === 'warn' || infectLevel === 'warn'
                      ? 'warn'
                      : null;

                  const microSamples = isLisMicroBed(currentPatient.bed) ? simulateLisMicro(currentPatient) : ss;
                  const recentMicroPos = microSamples.filter(s => {
                    if (s.result !== 'pos') return false;
                    const refDate = s.receivedAt ? s.receivedAt.slice(0, 10) : s.date;
                    return daysSince(refDate) <= 3;
                  });
                  const microSig = recentMicroPos.map(s => `${s.id}:${s.date}`).sort().join('|');
                  const microUnseen = Boolean(microSig) && seenTabs[currentPatient.id]?.micro !== microSig;
                  const microLevel: 'crit' | 'warn' | null = microUnseen
                    ? (recentMicroPos.some(s => Boolean(s.mdro) || s.cat === 'sig') ? 'crit' : 'warn')
                    : null;

                  const radReports = simulateRadiology(currentPatient);
                  const recentRad = radReports.filter(r => r.status === 'refertato' && daysSince(r.date) <= 2);
                  const radSig = recentRad.map(r => `${r.id}:${r.date}`).sort().join('|');
                  const radLevel: 'crit' | 'warn' | null =
                    radSig && seenTabs[currentPatient.id]?.rad !== radSig ? 'warn' : null;

                  const tabAnom: Record<'overview' | 'lab' | 'micro' | 'rad', 'crit' | 'warn' | null> = {
                    overview: null,
                    lab: labLevel,
                    micro: microLevel,
                    rad: radLevel,
                  };

                  return (
                    <>
                      <div className="exam-tabs" role="tablist">
                        {([
                          ['overview', 'Riepilogo'],
                          ['lab', 'Laboratorio'],
                          ['micro', 'Microbiologia'],
                          ['rad', 'Radiologia'],
                        ] as const).map(([k, label]) => {
                          const anom = tabAnom[k];
                          return (
                            <button
                              key={k}
                              type="button"
                              role="tab"
                              aria-selected={examTab === k}
                              className={`exam-tab ${examTab === k ? 'active' : ''}`}
                              onClick={() => {
                                setExamTab(k);
                                if (k === 'lab') {
                                  if (labSubTab === 'blood' && bloodSig) markTabSeen(currentPatient.id, 'blood', bloodSig);
                                  if (labSubTab === 'ega' && egaSig) markTabSeen(currentPatient.id, 'ega', egaSig);
                                  if (labSubTab === 'infect' && infSig) markTabSeen(currentPatient.id, 'infect', infSig);
                                }
                                if (k === 'micro' && microSig) markTabSeen(currentPatient.id, 'micro', microSig);
                                if (k === 'rad' && radSig) markTabSeen(currentPatient.id, 'rad', radSig);
                              }}
                              title={
                                anom === 'crit'
                                  ? `${label}: presenti valori critici o MDRO`
                                  : anom === 'warn'
                                  ? `${label}: presenti valori fuori range o esami in attesa`
                                  : label
                              }
                            >
                              <span>{label}</span>
                              {anom && <span className={`tab-anom-dot ${anom}`} aria-label={anom === 'crit' ? 'Critico' : 'Attenzione'} />}
                            </button>
                          );
                        })}
                      </div>

                      {examTab === 'lab' && (
                        <div className="lab-subtabs" role="tablist" aria-label="Sottosezioni Laboratorio">
                          {([
                            ['blood', 'Ematochimici', 'Esami ematici di routine, TDM e pannelli mirati', bloodLevel],
                            ['ega', 'Emogasanalisi (EGA)', 'Emogasanalisi arteriosa / venosa giornaliera e storico P/F', egaLevel],
                            ['infect', 'Infettivologia Lab', 'Marcatori fungini, sierologia, virologia e antigeni urinari', infectLevel],
                          ] as const).map(([sk, slabel, tip, sanom]) => (
                            <button
                              key={sk}
                              type="button"
                              role="tab"
                              aria-selected={labSubTab === sk}
                              className={`lab-subtab ${labSubTab === sk ? 'active' : ''}`}
                              onClick={() => {
                                setLabSubTab(sk);
                                if (sk === 'blood' && bloodSig) markTabSeen(currentPatient.id, 'blood', bloodSig);
                                if (sk === 'ega' && egaSig) markTabSeen(currentPatient.id, 'ega', egaSig);
                                if (sk === 'infect' && infSig) markTabSeen(currentPatient.id, 'infect', infSig);
                              }}
                              title={tip}
                            >
                              <span>{slabel}</span>
                              {sanom && <span className={`tab-anom-dot ${sanom}`} />}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}

                <div key={examTab === 'lab' ? `lab-${labSubTab}` : examTab} className="tab-fade-in">
                {examTab === 'overview' && (
                  <PatientOverviewTab
                    patient={currentPatient}
                    samples={ss}
                    antibiotics={patientAbx}
                    devices={patientDevices}
                    onUpdatePatient={updatePatient}
                    onDeleteAntibiotic={deleteAntibiotic}
                    onAddDevice={addDevice}
                    onDeleteDevice={deleteDevice}
                    onJumpTab={handleJumpFromOverview}
                  />
                )}
                {examTab === 'lab' && labSubTab === 'blood' && <LabResultsPanel patient={currentPatient} antibiotics={patientAbx} />}
                {examTab === 'lab' && labSubTab === 'ega' && <EgaPanel patient={currentPatient} />}
                {examTab === 'lab' && labSubTab === 'infect' && <SpecialExamsPanel patient={currentPatient} />}
                {examTab === 'rad' && <RadiologyPanel patient={currentPatient} />}
                {examTab === 'micro' && isLisMicroBed(currentPatient.bed) && <LisMicroPanel patient={currentPatient} />}
                {examTab === 'micro' && !isLisMicroBed(currentPatient.bed) && (<>
                <div className="exam-table-bar">
                  <span style={{ fontWeight: 700, fontSize: '13px' }}>
                    Referti microbiologici ({ss.length}) <span className="lis-badge">LIS · simulazione</span>
                  </span>
                  <span className="muted" style={{ fontSize: '11.5px' }}>
                    {ss.filter(s => getEffectiveCat(s) === 'sig').length} Infezioni • Tocca per dettagli
                  </span>
                </div>

                {ss.length > 0 ? (
                  <div className="dense-exam-container">
                    {/* Header Row (Desktop only) */}
                    <div className="dense-row-header desktop-only">
                      <div className="d-col d-date">DATA</div>
                      <div className="d-col d-site">SITO</div>
                      <div className="d-col d-test">ESAME</div>
                      <div className="d-col d-result">MICRORGANISMO / ESITO</div>
                      <div className="d-col d-cat">INTERPRETAZIONE</div>
                      <div className="d-col d-act">AZIONI</div>
                    </div>

                    {/* Exam List */}
                    <div className="dense-row-list">
                      {ss.map(s => {
                        const isPending = s.result === 'pending';
                        const isNegative = s.result === 'neg';
                        const isPositive = s.result === 'pos';
                        const effectiveCat = getEffectiveCat(s);
                        const isExpanded = expandedSampleId === s.id;
                        const isEditingThis = editingSampleId === s.id;

                        const rowClass = isPositive 
                          ? `dense-row ${effectiveCat}` 
                          : isNegative 
                          ? 'dense-row neg' 
                          : 'dense-row pend';

                        return (
                          <div key={s.id} className="dense-item-wrapper">
                            <div 
                              className={rowClass}
                              onClick={() => setExpandedSampleId(isExpanded ? null : s.id)}
                            >
                              {/* Date */}
                              <div className="d-col d-date font-mono">
                                <span className="desktop-only">{fmtDMY(s.date)}</span>
                                <span className="mobile-only">{fmtShortDate(s.date)}</span>
                              </div>

                              {/* Site */}
                              <div className="d-col d-site">
                                <span className="site-pill-dense" title={s.site === 'Sangue' && s.bloodDrawSite ? `${s.site} (${s.bloodDrawSite})` : s.site}>
                                  {s.site === 'Sangue' && s.bloodDrawSite ? `${s.site} (${s.bloodDrawSite})` : s.site}
                                </span>
                              </div>

                              {/* Test (Desktop) */}
                              <div className="d-col d-test desktop-only muted" title={s.test}>
                                {s.test}
                              </div>

                              {/* Result / Organism */}
                              <div className="d-col d-result">
                                {isPositive && (
                                  <div className="d-res-content">
                                    <strong className={`d-org-text ${effectiveCat === 'sig' ? 'sig' : ''}`}>
                                      {s.org}
                                    </strong>
                                    {s.resistanceGenes && s.resistanceGenes.length > 0 && (
                                      <span 
                                        className="badge mini-tag" 
                                        style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca', fontWeight: 600, fontSize: '10.5px' }}
                                        title={`Geni rilevati alla PCR: ${s.resistanceGenes.join(', ')}`}
                                      >
                                        PCR: {s.resistanceGenes.join(', ')}
                                      </span>
                                    )}
                                    {s.mdro && <span className="badge mdro mini-tag">{s.mdro}</span>}
                                    {s.setsTot && <span className="mini-tag muted desktop-only">{s.setsPos}/{s.setsTot} set</span>}
                                    {s.cfu && <span className="mini-tag muted desktop-only">{s.cfu >= 1000 ? `10^${Math.round(Math.log10(s.cfu))}` : s.cfu} UFC</span>}
                                    {s.isCompleteBloodCulture && <span className="mini-tag muted desktop-only" style={{ background: '#EFF6FF', color: '#1D4ED8' }}>Emocoltura compl.</span>}
                                  </div>
                                )}

                                {isNegative && (
                                  <div className="d-res-content">
                                    <span className="badge-neg">Negativo</span>
                                    <span className="muted d-label-text">{s.label || 'Nessun germe'}</span>
                                  </div>
                                )}

                                {isPending && (
                                  <div className="d-res-content">
                                    <span className="badge-pend">⏳ In corso</span>
                                    <span className="muted d-label-text">{s.label || 'Attesa referto'}</span>
                                  </div>
                                )}
                              </div>

                              {/* Category / Chip */}
                              <div className="d-col d-cat">
                                {isPositive ? (
                                  <>
                                    <span className="desktop-only"><Chip cat={effectiveCat === 'pend' ? 'sig' : effectiveCat} /></span>
                                    <span className={`chip ${effectiveCat === 'pend' ? 'sig' : effectiveCat} mini-chip mobile-only`}>
                                      {SHORT_CAT[effectiveCat] || SHORT_CAT.sig}
                                    </span>
                                  </>
                                ) : isPending ? (
                                  <span className="chip pend mini-chip">In corso</span>
                                ) : (
                                  <span className="chip col mini-chip" style={{ background: '#F1F5F9', color: '#475569', borderColor: '#CBD5E1' }}>Negativo</span>
                                )}
                              </div>

                              {/* Actions / Dropdown & Edit / Delete Buttons */}
                              <div className="d-col d-act" onClick={e => e.stopPropagation()}>
                                <div className="d-act-inner">
                                  {isPositive && (
                                    <select 
                                      className="quick-cat-select"
                                      value={s.status === 'confirmed' ? s.cat! : (s.proposal?.cat || 'sig')}
                                      onChange={(e) => confirmSample(s.id, e.target.value as CatType)}
                                      title="Modifica classificazione clinica"
                                    >
                                      <option value="sig">🔴 Infezione</option>
                                      <option value="col">🟡 Colonizz.</option>
                                      {(isCommensal(s.org) || s.cat === 'con' || s.proposal?.cat === 'con') && (
                                        <option value="con">⚪ Contaminante</option>
                                      )}
                                    </select>
                                  )}

                                  {isPending && (
                                    <div style={{ display: 'flex', gap: '3px' }}>
                                      <button 
                                        type="button" 
                                        className="btn small" 
                                        style={{ fontSize: '10px', padding: '1px 4px', color: 'var(--sig)', borderColor: 'var(--sig)' }}
                                        onClick={() => handleQuickReferta(s.id)}
                                        title="Registra germe isolato"
                                      >
                                        + Pos
                                      </button>
                                      <button 
                                        type="button" 
                                        className="btn small" 
                                        style={{ fontSize: '10px', padding: '1px 4px' }}
                                        onClick={() => handleSaveNegative(s.id)}
                                        title="Registra come negativo"
                                      >
                                        Neg
                                      </button>
                                    </div>
                                  )}

                                  {/* Tasto Modifica Esame */}
                                  <button
                                    type="button"
                                    className="btn-icon"
                                    onClick={() => {
                                      document.dispatchEvent(new CustomEvent('open-edit-sample-modal', { detail: { sample: s } }));
                                    }}
                                    title="Modifica esame microbiologico"
                                  >
                                    <Pencil size={13} />
                                  </button>

                                  {/* Tasto Cestino / Cancella Esame */}
                                  <button
                                    type="button"
                                    className="btn-icon danger"
                                    onClick={() => {
                                      if (confirm(`Eliminare l'esame del ${fmtDMY(s.date)} (${s.test} - ${s.org || s.label || s.site})?`)) {
                                        deleteSample(s.id);
                                      }
                                    }}
                                    title="Elimina esame (cestino)"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>

                              {/* Expand Chevron Icon */}
                              <div className="d-expand-icon mobile-only">
                                {isExpanded ? '▲' : '▼'}
                              </div>
                            </div>

                            {/* Expandable Details Drawer (Mobile & Desktop) */}
                            {isExpanded && (
                              <div className="dense-expanded-drawer">
                                <div className="drawer-grid">
                                  {isPositive && (
                                    <>
                                      {s.site === 'Sangue' && (
                                        <div className="drawer-item">
                                          <strong>Sito di prelievo:</strong> <span>{s.bloodDrawSite || 'CVP/CVC'}</span>
                                          {s.isCompleteBloodCulture && (
                                            <span style={{ marginLeft: '6px', color: '#1D4ED8', fontWeight: 600 }}>
                                              • Emocoltura completa (1 set aerobi/anaerobi da CVP + 1 set aerobi/anaerobi da CVC)
                                            </span>
                                          )}
                                        </div>
                                      )}
                                      {(s.setsTot || s.cfu) && (
                                        <div className="drawer-item">
                                          <strong>Dettagli prelievo:</strong>{' '}
                                          {s.setsTot && `${s.setsPos}/${s.setsTot} set positivi `}
                                          {s.cfu && `• ${s.cfu} UFC`}
                                        </div>
                                      )}
                                      <div className="drawer-item-cat">
                                        <strong>Classificazione:</strong>
                                        <div className="drawer-cat-buttons">
                                          {((isCommensal(s.org) || s.cat === 'con' || s.proposal?.cat === 'con' ? ['sig', 'col', 'con'] : ['sig', 'col']) as CatType[]).map(c => (
                                            <button
                                              key={c}
                                              type="button"
                                              className={`btn small ${s.cat === c ? 'primary' : ''}`}
                                              style={{ fontSize: '12px', padding: '3px 8px' }}
                                              onClick={() => confirmSample(s.id, c)}
                                            >
                                              {SHORT_CAT[c]}
                                            </button>
                                          ))}
                                          {s.status === 'confirmed' && (
                                            <button
                                              type="button"
                                              className="btn small"
                                              style={{ fontSize: '12px', padding: '3px 8px', color: 'var(--muted)' }}
                                              onClick={() => reopenSample(s.id)}
                                            >
                                              Riapri
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </>
                                  )}

                                  {isPending && (
                                    <div className="drawer-item">
                                      <span>Esame in corso dal {fmtDMY(s.date)} ({daysSince(s.date)} gg fa).</span>
                                      <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                                        <button type="button" className="btn small primary" onClick={() => handleQuickReferta(s.id)}>
                                          + Inserisci Positività (Germe)
                                        </button>
                                        <button type="button" className="btn small" onClick={() => handleSaveNegative(s.id)}>
                                          ✓ Segna Negativo
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {isNegative && (
                                    <div className="drawer-item muted">
                                      Esito negativo refertato il {fmtDMY(s.date)}. Nessuna crescita microbica.
                                    </div>
                                  )}

                                  {/* Mobile-friendly Full Edit / Delete Bar */}
                                  <div className="drawer-actions-row">
                                    <button 
                                      type="button" 
                                      className="btn small"
                                      onClick={() => {
                                        document.dispatchEvent(new CustomEvent('open-edit-sample-modal', { detail: { sample: s } }));
                                      }}
                                    >
                                      <Pencil size={12} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                                      Modifica tutti i dati esame
                                    </button>
                                    <button 
                                      type="button" 
                                      className="btn small danger"
                                      onClick={() => {
                                        if (confirm(`Eliminare definitivamente l'esame del ${fmtDMY(s.date)} (${s.test} - ${s.org || s.label || s.site})?`)) {
                                          deleteSample(s.id);
                                        }
                                      }}
                                    >
                                      <Trash2 size={12} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                                      Elimina esame (Cestino)
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Quick Editor for Positives */}
                            {isEditingThis && (
                              <div className="inline-quick-edit" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '6px' }}>
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  <span style={{ fontWeight: 600, fontSize: '12.5px' }}>Referta positività:</span>
                                  <input 
                                    type="text" 
                                    placeholder={quickGenes.length > 0 ? "Nome germe (opzionale se selezionati geni)" : "Nome germe (es. K. pneumoniae)"}
                                    value={quickOrg}
                                    onChange={e => setQuickOrg(e.target.value)}
                                    list="patient-modal-orgs"
                                    style={{ padding: '3px 7px', fontSize: '12.5px', borderRadius: '4px', border: '1px solid var(--line-strong)', flex: 1 }}
                                  />
                                  <datalist id="patient-modal-orgs">
                                    {ORGS.map(o => (
                                      <option key={o} value={o} />
                                    ))}
                                  </datalist>
                                  <select 
                                    value={quickMdro} 
                                    onChange={e => setQuickMdro(e.target.value)}
                                    style={{ padding: '3px 5px', fontSize: '12px', borderRadius: '4px', border: '1px solid var(--line-strong)' }}
                                  >
                                    <option value="">No MDRO</option>
                                    <option value="MRSA">MRSA</option>
                                    <option value="VRE">VRE</option>
                                    <option value="ESBL">ESBL</option>
                                    <option value="CRE">CRE</option>
                                    <option value="Pseudomonas CR">Pseudomonas CR</option>
                                    <option value="Acinetobacter CR">Acinetobacter CR</option>
                                  </select>
                                  <button type="button" className="btn small primary" style={{ fontSize: '12px', padding: '3px 8px' }} onClick={() => handleSavePositive(s.id)}>Salva</button>
                                  <button type="button" className="btn small" style={{ fontSize: '12px', padding: '3px 8px' }} onClick={() => setEditingSampleId(null)}>Annulla</button>
                                </div>

                                {s.site === 'Tampone rettale' && (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center', background: '#F8FAFC', padding: '4px 6px', borderRadius: '4px' }}>
                                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--sub)', marginRight: '4px' }}>Rilevamento geni PCR:</span>
                                    {PCR_RESISTANCE_GENES.map(gene => {
                                      const isSel = quickGenes.includes(gene);
                                      return (
                                        <button
                                          key={gene}
                                          type="button"
                                          onClick={() => {
                                            const next = isSel ? quickGenes.filter(g => g !== gene) : [...quickGenes, gene];
                                            setQuickGenes(next);
                                            if (!isSel && !quickMdro) {
                                              setQuickMdro(getMdroForGenes(next));
                                            }
                                          }}
                                          style={{
                                            fontSize: '11px',
                                            padding: '1px 6px',
                                            borderRadius: '10px',
                                            border: isSel ? '1.5px solid #dc2626' : '1px solid var(--line-strong)',
                                            background: isSel ? '#fee2e2' : '#ffffff',
                                            color: isSel ? '#991b1b' : 'inherit',
                                            fontWeight: isSel ? 700 : 500,
                                            cursor: 'pointer'
                                          }}
                                        >
                                          {isSel ? `✓ ${gene}` : gene}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="empty" style={{ padding: '24px', textAlign: 'center' }}>
                    Nessun esame registrato per questo letto.
                  </div>
                )}
                </>)}
                </div>
              </div>
            </>
          ) : (
            <div className="empty" style={{ margin: 'auto' }}>
              Seleziona un letto per visualizzare la scheda.
            </div>
          )}
        </section>
      </div>
    </>
  );
};
