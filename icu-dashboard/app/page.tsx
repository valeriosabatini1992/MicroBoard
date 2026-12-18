'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { LayoutDashboard, Map as MapIcon, Microscope, ClipboardList, Search, Clock, Printer, PanelLeftClose, PanelLeftOpen, Presentation } from 'lucide-react';
import { HandoverPrintModal } from '@/components/HandoverPrintModal';
import { DashboardProvider, useDashboard } from '@/lib/store';
import { BedBoard } from '@/components/BedBoard';
import { WardMap } from '@/components/WardMap';
import { Queue } from '@/components/Queue';
import { MdroList } from '@/components/MdroList';
import { PatientDetailModal } from '@/components/PatientDetailModal';
import { Modals } from '@/components/Modals';
import { Saps2CalculatorModal } from '@/components/Saps2CalculatorModal';
import { BEDS, isPendingCulture, todayISO, fmtDMY } from '@/lib/logic';

type NavId = 'beds' | 'map' | 'micro' | 'consegne';

const NAV_ITEMS: { id: NavId; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'beds', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'Piantina di reparto', icon: MapIcon },
  { id: 'micro', label: 'Microbiologia', icon: Microscope },
  { id: 'consegne', label: 'Consegne', icon: ClipboardList },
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
    syncStatus === 'synced' ? 'Online · Sync attivo' : syncStatus === 'saving' ? 'Salvataggio...' : syncStatus === 'error' ? 'Errore cloud' : 'Offline';

  return (
    <aside className={`app-sidebar ${collapsed ? 'collapsed' : ''}`} aria-label="Navigazione principale">
      <div className="sb-brand">
        {!collapsed ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/icons/icon.svg"
              alt="MicroBoard"
              width={32}
              height={32}
              style={{ borderRadius: 8, flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.3)' }}
            />
            <div>
              <span className="sb-eyebrow">TERAPIA INTENSIVA</span>
              <div className="sb-logo">
                Micro<span className="sb-logo-grad">Board</span>
              </div>
            </div>
          </div>
        ) : (
          <img
            src="/icons/icon.svg"
            alt="MicroBoard"
            title="MicroBoard · Terapia Intensiva"
            width={30}
            height={30}
            style={{ borderRadius: 7, flexShrink: 0 }}
          />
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
            <div className="sb-occ">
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
  const { db } = useDashboard();
  const [sub, setSub] = useState<'queue' | 'mdro'>('queue');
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
  const { db, setPid } = useDashboard();
  const sorted = [...db.patients].sort((a, b) => Number(a.bed) - Number(b.bed));

  return (
    <div className="consegne-preview-card">
      <div className="consegne-preview-head">
        <div>
          <h2>Consegne di turno</h2>
          <p className="muted">
            Clicca un letto per aggiornare Anamnesi e SBAR, oppure prepara il PDF A4 (2 letti per foglio) per le consegne verbali.
          </p>
        </div>
        <button type="button" className="topbar-print-btn" onClick={onOpenPrint}>
          <Printer size={13} /> Stampa consegne
        </button>
      </div>
      <div className="consegne-bed-strip">
        {sorted.map(p => (
          <button key={p.id} type="button" className="consegne-bed-pill" onClick={() => setPid(p.id)}>
            <strong>Letto {p.bed}</strong>
            <span>{p.code}</span>
            <span className="muted">{p.summary}</span>
          </button>
        ))}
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
                type="search"
                className="topbar-search"
                placeholder="Cerca letto o paziente..."
                value={quickQuery}
                onChange={e => setQuickQuery(e.target.value)}
              />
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
            <button type="button" className="topbar-print-btn" onClick={() => setPrintOpen(true)}>
              <Printer size={13} /> Stampa consegne
            </button>
            <span className="topbar-shift"><Clock size={12} /> {shiftLabel}</span>
            <span className="topbar-pill">{db.patients.length}/{BEDS} letti</span>
            <span className="topbar-date">{fmtDMY(todayISO)}</span>
          </div>
        </header>

        <main className="app-content" id="list">
          {activeTab === 'beds' && <BedBoard />}
          {activeTab === 'map' && <WardMap />}
          {activeTab === 'micro' && <MicroSection />}
          {activeTab === 'consegne' && <ConsegnePlaceholder onOpenPrint={() => setPrintOpen(true)} />}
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
