'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { LayoutDashboard, Map as MapIcon, Microscope, ClipboardList, Pill, Activity, Wrench, Search, Clock, Printer, PanelLeftClose, PanelLeftOpen, Presentation } from 'lucide-react';
import { HandoverPrintModal } from '@/components/HandoverPrintModal';
import { DashboardProvider, useDashboard } from '@/lib/store';
import { BedBoard } from '@/components/BedBoard';
import { WardMap } from '@/components/WardMap';
import { Queue } from '@/components/Queue';
import { MdroList } from '@/components/MdroList';
import { WardAbxPanel } from '@/components/WardAbxPanel';
import { WardDevicesPanel } from '@/components/WardDevicesPanel';
import { ToolsPanel } from '@/components/ToolsPanel';
import { PatientDetailModal } from '@/components/PatientDetailModal';
import { Modals } from '@/components/Modals';
import { Saps2CalculatorModal } from '@/components/Saps2CalculatorModal';
import { BEDS, WARD_BED_CAPACITY_NOTE, compareBeds, icuDay, isPendingCulture, todayISO, fmtDMY } from '@/lib/logic';
import { getDemoNarrative, simulateEga } from '@/lib/lisSim';
import { parseRecommendation, toggleTodoInRecommendation } from '@/lib/recParser';
import { Check } from 'lucide-react';

type NavId = 'beds' | 'map' | 'micro' | 'abx' | 'devices' | 'consegne' | 'tools';

const NAV_ITEMS: { id: NavId; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'beds', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'Piantina di reparto', icon: MapIcon },
  { id: 'micro', label: 'Microbiologia', icon: Microscope },
  { id: 'abx', label: 'Terapia & ABX', icon: Pill },
  { id: 'devices', label: 'Presidi', icon: Activity },
  { id: 'consegne', label: 'Consegne', icon: ClipboardList },
  { id: 'tools', label: 'Strumenti', icon: Wrench },
];

const Sidebar = () => {
  const { db, ui, syncStatus, setTab } = useDashboard();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem('microboard_sb_collapsed') === '1') setCollapsed(true);
    } catch {}
  }, []);

  const toggleCollapsed = () => {
    setCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem('microboard_sb_collapsed', next ? '1' : '0'); } catch {}
      return next;
    });
  };

  const occupied = db.patients.length;
  const activeNav: NavId =
    ui.tab === 'queue' || ui.tab === 'mdro'
      ? 'micro'
      : (NAV_ITEMS.some(n => n.id === ui.tab) ? (ui.tab as NavId) : 'map');

  const syncDot =
    syncStatus === 'synced' ? '#2dd4bf' : syncStatus === 'saving' ? '#f59e0b' : syncStatus === 'error' ? '#f43f5e' : '#94a3b8';
  const syncText =
    syncStatus === 'synced' ? 'Sync attivo' : syncStatus === 'saving' ? 'Salvataggio...' : syncStatus === 'error' ? 'Errore cloud' : 'Offline';

  return (
    <aside className={`app-sidebar ${collapsed ? 'collapsed' : ''}`} aria-label="Navigazione principale">
      <div className="sb-brand">
        {!collapsed ? (
          <div>
            <span className="sb-eyebrow">TERAPIA INTENSIVA</span>
            <div className="sb-logo">
              Micro<span className="sb-logo-grad">Board</span>
            </div>
          </div>
        ) : (
          <div className="sb-logo sb-logo-mini" title="MicroBoard · Terapia Intensiva">
            M<span className="sb-logo-grad">B</span>
          </div>
        )}
        <button
          type="button"
          className="sb-collapse-btn"
          onClick={toggleCollapsed}
          title={collapsed ? 'Espandi barra laterale' : 'Comprimi barra laterale'}
          aria-label={collapsed ? 'Espandi barra laterale' : 'Comprimi barra laterale'}
        >
          {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      <nav className="sb-nav">
        {NAV_ITEMS.map(item => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`sb-item ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              title={collapsed ? item.label : undefined}
              onClick={() => setTab(item.id)}
            >
              <Icon size={17} />
              {!collapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="sb-footer">
        {!collapsed ? (
          <>
            <Link href="/presentazione" className="sb-pres-link">
              <Presentation size={13} /> Presentazione progetto
            </Link>
            <div className="sb-occ" title={WARD_BED_CAPACITY_NOTE}>
              <span>Posti letto occupati</span>
              <strong>{occupied} / {BEDS}</strong>
            </div>
            <div className="sb-sync">
              <span className="sb-dot" style={{ background: syncDot }} />
              <span>{syncText}</span>
            </div>
          </>
        ) : (
          <div className="sb-footer-mini" title={`${occupied}/${BEDS} letti · ${syncText}`}>
            <Link href="/presentazione" className="sb-pres-mini" title="Presentazione progetto">
              <Presentation size={15} />
            </Link>
            <span className="sb-dot" style={{ background: syncDot }} />
            <strong>{occupied}/{BEDS}</strong>
          </div>
        )}
      </div>
    </aside>
  );
};

const MicroSection = () => {
  const { db, ui } = useDashboard();
  const [sub, setSub] = useState<'queue' | 'mdro'>(ui.tab === 'mdro' ? 'mdro' : 'queue');
  useEffect(() => {
    if (ui.tab === 'mdro') setSub('mdro');
    else if (ui.tab === 'queue') setSub('queue');
  }, [ui.tab]);
  const pend = db.samples.filter(s => isPendingCulture(s) && db.patients.some(p => p.id === s.pid)).length;

  return (
    <div>
      <div className="sub-seg-bar">
        <button type="button" className={`sub-seg-btn ${sub === 'queue' ? 'active' : ''}`} onClick={() => setSub('queue')}>
          Da validare / in corso {pend > 0 && <span className="sub-seg-count">{pend}</span>}
        </button>
        <button type="button" className={`sub-seg-btn ${sub === 'mdro' ? 'active' : ''}`} onClick={() => setSub('mdro')}>
          MDRO e isolamenti
        </button>
      </div>
      {sub === 'queue' ? <Queue /> : <MdroList />}
    </div>
  );
};

const ConsegnePlaceholder = ({ onOpenPrint }: { onOpenPrint: () => void }) => {
  const { db, setPid, updatePatient } = useDashboard();
  const [onlyPriority, setOnlyPriority] = useState(false);
  const [justMarked, setJustMarked] = useState<string | null>(null);
  const sorted = [...db.patients].sort((a, b) => compareBeds(a.bed, b.bed));

  const rows = sorted.map(p => {
    const abx = (db.antibiotics || []).filter(a => a.pid === p.id && a.status === 'active');
    const longAbx = abx.filter(a => icuDay(a.startDate) > 7);
    const demo = getDemoNarrative(p, db.antibiotics?.filter(a => a.pid === p.id) || []);
    const sbar = p.sbar || demo?.sbar || { severity: 'osservare' as const, situation: '', background: '', assessment: '', recommendation: '' };
    const sev = sbar.severity || 'osservare';
    const egas = simulateEga(p);
    const lastEga = egas[egas.length - 1];
    const pfCrit = lastEga ? lastEga.pf < 150 : false;
    const todos = parseRecommendation(sbar.recommendation || '').filter((x): x is { kind: 'todo'; checked: boolean; text: string } => x.kind === 'todo' && !x.checked);
    const updatedToday = sbar.updatedAt ? sbar.updatedAt.slice(0, 10) === todayISO : false;
    const isPriority = sev === 'instabile' || pfCrit || longAbx.length > 0 || !updatedToday;
    return { p, sbar, sev, lastEga, pfCrit, longAbx, todos, updatedToday, isPriority };
  });

  const visible = onlyPriority ? rows.filter(r => r.isPriority) : rows;
  const priorityCount = rows.filter(r => r.isPriority).length;

  const markUnchanged = (p: any, sbar: any) => {
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    updatePatient(p.id, { sbar: { ...sbar, updatedAt: stamp } });
    setJustMarked(p.id);
    setTimeout(() => setJustMarked(prev => (prev === p.id ? null : prev)), 2500);
  };

  const toggleTodo = (p: any, sbar: any, text: string) => {
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const nextRec = toggleTodoInRecommendation(sbar.recommendation || '', text);
    updatePatient(p.id, { sbar: { ...sbar, recommendation: nextRec, updatedAt: stamp } });
  };

  return (
    <div className="consegne-preview-card">
      <div className="consegne-preview-head">
        <div>
          <h2>Giro consegne</h2>
          <p className="muted">
            Conferma i letti invariati in un click, spunta i to-do aperti e apri solo le schede da modificare prima del PDF.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="quiet-seg-group">
            <button type="button" className={`quiet-seg-btn ${!onlyPriority ? 'active' : ''}`} onClick={() => setOnlyPriority(false)}>
              Tutti <span>{rows.length}</span>
            </button>
            <button type="button" className={`quiet-seg-btn ${onlyPriority ? 'active' : ''}`} onClick={() => setOnlyPriority(true)}>
              Da passare a voce <span>{priorityCount}</span>
            </button>
          </div>
          <button type="button" className="topbar-print-btn" onClick={onOpenPrint}>
            <Printer size={13} /> Stampa consegne
          </button>
        </div>
      </div>

      <div className="giro-list">
        {visible.map(({ p, sbar, sev, lastEga, pfCrit, longAbx, todos, updatedToday }) => (
          <div key={p.id} className={`giro-row ${sev === 'instabile' ? 'is-crit' : ''}`}>
            <button type="button" className="bed-chip-btn" onClick={() => setPid(p.id)}>
              L{p.bed}
            </button>
            <div className="giro-main">
              <div className="giro-top">
                <button type="button" className="giro-code-btn" onClick={() => setPid(p.id)}>
                  <strong>{p.code}</strong> <span className="muted">{p.age}{p.sex} · G{icuDay(p.admitted)}</span>
                </button>
                <span className={`giro-sev ${sev}`}>
                  {sev === 'instabile' ? 'Instabile' : sev === 'stabile' ? 'Stabile' : 'Osservare'}
                </span>
                {pfCrit && lastEga && <span className="radar-alert-pill crit">P/F {lastEga.pf}</span>}
                {longAbx.length > 0 && (
                  <span className="giro-abx-warn" title="Terapia antibiotica > 7 giorni">
                    ABX &gt; 7 gg ({longAbx.map(a => `${a.drug} G${icuDay(a.startDate)}`).join(', ')})
                  </span>
                )}
                <span className={`giro-sync-tag ${updatedToday ? 'ok' : 'stale'}`}>
                  {updatedToday ? `Agg. oggi${sbar.updatedAt ? ` ${sbar.updatedAt.slice(11, 16)}` : ''}` : 'Da confermare'}
                </span>
              </div>
              <div className="giro-dx muted">{p.summary || p.dx}</div>
              {todos.length > 0 && (
                <div className="giro-todos">
                  {todos.map((td, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="giro-todo-chip"
                      onClick={() => toggleTodo(p, sbar, td.text)}
                      title="Segna come completato"
                    >
                      ☐ {td.text}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="giro-actions">
              <button
                type="button"
                className="ov-action-btn"
                onClick={() => markUnchanged(p, sbar)}
                title="Conferma quadro invariato rispetto a ieri"
              >
                <Check size={11} /> {justMarked === p.id ? 'Confermato' : 'Invariato da ieri'}
              </button>
            </div>
          </div>
        ))}
        {visible.length === 0 && (
          <div className="radar-empty">Nessun letto prioritario da passare a voce.</div>
        )}
      </div>
    </div>
  );
};

const getShiftLabel = () => {
  const h = new Date().getHours();
  return h >= 8 && h < 20 ? 'Turno Giorno (08–20)' : 'Turno Notte (20–08)';
};

const DashboardContent = () => {
  const { db, ui, setPid } = useDashboard();
  const [quickQuery, setQuickQuery] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setQuickQuery('');
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const shiftLabel = getShiftLabel();
  const activeTab: NavId =
    ui.tab === 'queue' || ui.tab === 'mdro'
      ? 'micro'
      : (NAV_ITEMS.some(n => n.id === ui.tab) ? (ui.tab as NavId) : 'map');

  const currentLabel = NAV_ITEMS.find(n => n.id === activeTab)?.label ?? 'Piantina di reparto';
  const q = quickQuery.trim().toLowerCase();
  const matches = q
    ? db.patients.filter(p =>
        `letto ${p.bed}`.includes(q) ||
        `l${p.bed}` === q ||
        String(p.bed) === q ||
        p.code.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.dx.toLowerCase().includes(q)
      ).slice(0, 6)
    : [];

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main-col">
        <header className="app-topbar">
          <div className="topbar-left">
            <h1 className="topbar-title">{currentLabel}</h1>
          </div>
          <div className="topbar-right">
            <div className="topbar-search-wrap">
              <Search size={13} className="topbar-search-ico" />
              <input
                ref={searchInputRef}
                type="search"
                className="topbar-search"
                placeholder="Cerca letto o paziente..."
                aria-label="Cerca letto o paziente"
                value={quickQuery}
                onChange={e => setQuickQuery(e.target.value)}
              />
              {!quickQuery && <kbd className="topbar-search-kbd" aria-hidden="true">/</kbd>}
              {matches.length > 0 && (
                <div className="topbar-search-drop">
                  {matches.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      className="topbar-search-hit"
                      onClick={() => {
                        setPid(p.id);
                        setQuickQuery('');
                      }}
                    >
                      <strong>L{p.bed}</strong>
                      <span>{p.code}</span>
                      <span className="muted">{p.summary}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {activeTab !== 'consegne' && (
              <button type="button" className="topbar-print-btn" onClick={() => setPrintOpen(true)}>
                <Printer size={13} /> Stampa consegne
              </button>
            )}
            <span className="topbar-shift"><Clock size={12} /> {shiftLabel}</span>
            <span className="topbar-pill" title={WARD_BED_CAPACITY_NOTE}>
              {Math.max(0, BEDS - db.patients.length)} liberi
            </span>
            <span className="topbar-date">{fmtDMY(todayISO)}</span>
          </div>
        </header>

        <main className="app-content view-fade" id="list" key={activeTab}>
          {activeTab === 'beds' && <BedBoard />}
          {activeTab === 'map' && <WardMap />}
          {activeTab === 'micro' && <MicroSection />}
          {activeTab === 'abx' && <WardAbxPanel />}
          {activeTab === 'devices' && <WardDevicesPanel />}
          {activeTab === 'consegne' && <ConsegnePlaceholder onOpenPrint={() => setPrintOpen(true)} />}
          {activeTab === 'tools' && <ToolsPanel />}
        </main>
      </div>

      <PatientDetailModal />
      <HandoverPrintModal open={printOpen} onClose={() => setPrintOpen(false)} shiftLabel={shiftLabel} />
      <Modals />
      <Saps2CalculatorModal />
    </div>
  );
};

export default function Page() {
  return (
    <DashboardProvider>
      <DashboardContent />
    </DashboardProvider>
  );
}
