'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BedDouble,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  FlaskConical,
  GitBranch,
  Info,
  Layers,
  Maximize2,
  Menu,
  Microscope,
  Pill,
  Printer,
  Radio,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  Users,
  Wind,
  X,
} from 'lucide-react';
import './presentazione.css';

interface LightboxState {
  src: string;
  alt: string;
  caption: string;
}

const PROBLEMS = [
  {
    beforeTitle: 'Informazioni distribuite tra diversi applicativi',
    beforeDesc:
      'Consultare laboratorio, radiologia e note cliniche richiede passaggi continui tra software distinti (es. WLAB, RIS Elephant) a ogni giro letti.',
    afterTitle: 'Un unico cruscotto clinico per posto letto',
    afterDesc:
      'Quadro clinico, laboratorio cumulativo, emogasanalisi, microbiologia, radiologia e consegna SBAR riuniti nella stessa scheda.',
  },
  {
    beforeTitle: 'Referti microbiologici difficili da consultare',
    beforeDesc:
      'Griglie cartacee e trascrizioni manuali rendono complessa la lettura dei referti e rischiano di nascondere isolati rilevanti o resistenze.',
    afterTitle: 'Microbiologia strutturata e validazione clinica',
    afterDesc:
      'Elenco compatto su singola riga, emocolture da VP e CVC distinte, filtri rapidi, validazione infezione/colonizzazione e suggerimento contaminanti.',
  },
  {
    beforeTitle: 'EGA e risultati di laboratorio dispersi',
    beforeDesc:
      'Scontrini termici dell’emogasanalisi spillati ai fogli di reparto, facilmente smarriti a inizio turno, senza visione immediata dell’andamento.',
    afterTitle: 'EGA seriali e trend di laboratorio integrati',
    afterDesc:
      'Tabella EGA giornaliera con P/F calcolato e grafico di andamento cliccabile, affiancata agli esami ematochimici cumulativi con sparkline.',
  },
  {
    beforeTitle: 'Consegne su documenti Word non strutturati',
    beforeDesc:
      'File di testo modificati con copia-incolla portano a impaginazioni instabili, dati duplicati e fogli poco leggibili durante il passaggio di turno.',
    afterTitle: 'Consegna SBAR e stampa A4 standardizzata',
    afterDesc:
      'Struttura SBAR ordinata, attività spuntabili e agenda integrata, con esportazione PDF A4 impaginata a due pazienti per foglio.',
  },
  {
    beforeTitle: 'Difficoltà di aggiornamento simultaneo',
    beforeDesc:
      'I documenti condivisi su rete locale consentono la modifica a un solo operatore alla volta, bloccando gli altri in modalità «Sola lettura».',
    afterTitle: 'Aggiornamento condiviso in tempo reale',
    afterDesc:
      'Più postazioni di reparto possono consultare e aggiornare contemporaneamente le schede e le note di reparto senza blocchi di file.',
  },
];

const PATIENT_TABS = [
  {
    id: 'riepilogo',
    label: 'Riepilogo & SBAR',
    icon: ClipboardList,
    url: 'microboard / letto-3 / riepilogo',
    src: '/presentazione/scheda-riepilogo.png',
    alt: 'Scheda paziente MicroBoard — Riepilogo, Anamnesi, Consegna SBAR, Valori chiave, Terapia antibiotica e Timeline',
    caption:
      'Copertina clinica del posto letto: anamnesi remota e prossima, consegna SBAR, valori chiave evidenziati, terapie in corso e timeline.',
  },
  {
    id: 'lab',
    label: 'Laboratorio & Trend',
    icon: FlaskConical,
    url: 'microboard / letto-3 / laboratorio / ematochimici',
    src: '/presentazione/scheda-lab.png',
    alt: 'Scheda paziente MicroBoard — Tabella cumulativa esami ematochimici con valori recenti a sinistra e trend sparkline',
    caption:
      'Esami ematochimici cumulativi con il prelievo più recente a sinistra, variazione rispetto al precedente, sparkline e filtri rapidi (Routine, TDM, Pannelli).',
  },
  {
    id: 'ega',
    label: 'Emogasanalisi (EGA)',
    icon: Wind,
    url: 'microboard / letto-3 / laboratorio / ega',
    src: '/presentazione/scheda-ega.png',
    alt: 'Scheda paziente MicroBoard — Emogasanalisi giornaliera con grafico andamento P/F a fasce cliniche',
    caption:
      'Emogasanalisi seriali organizzate per giorno e orario, con grafico interattivo dell’andamento P/F su fasce cliniche.',
  },
  {
    id: 'micro',
    label: 'Microbiologia',
    icon: Microscope,
    url: 'microboard / letto-3 / microbiologia',
    src: '/presentazione/scheda-micro.png',
    alt: 'Scheda paziente MicroBoard — Referti microbiologici con emocolture VP e CVC distinte e validazione clinica',
    caption:
      'Referti microbiologici in vista compatta con distinzione tra emocolture da VP e da CVC, stato di incubazione e validazione clinica assistita.',
  },
] as const;

export default function PresentazionePage() {
  const [activePatientTab, setActivePatientTab] = useState<string>('riepilogo');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  const currentTab = PATIENT_TABS.find((t) => t.id === activePatientTab) ?? PATIENT_TABS[0];

  const openLightbox = (src: string, alt: string, caption: string) => {
    setLightbox({ src, alt, caption });
  };

  return (
    <div className="lp-root">
      {/* Sticky Navbar */}
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Link href="/presentazione" className="lp-brand" style={{ alignItems: 'center' }}>
            <img
              src="/icons/icon.svg"
              alt="MicroBoard"
              width={30}
              height={30}
              style={{ borderRadius: 7, flexShrink: 0 }}
            />
            <span className="lp-logo">
              Micro<span className="lp-logo-grad">Board</span>
            </span>
            <span className="lp-brand-tag">Terapia Intensiva</span>
          </Link>

          <nav className="lp-nav-links" aria-label="Navigazione sezioni">
            <a href="#problema" className="lp-nav-link">Il problema</a>
            <a href="#dashboard" className="lp-nav-link">Dashboard</a>
            <a href="#scheda-paziente" className="lp-nav-link">Scheda paziente</a>
            <a href="#consegne" className="lp-nav-link">Consegne</a>
            <a href="#collaborazione" className="lp-nav-link">Collaborazione</a>
            <a href="#integrazione" className="lp-nav-link">Integrazione</a>
          </nav>

          <div className="lp-nav-actions">
            <Link href="/" className="lp-btn primary sm">
              Esplora MicroBoard <ArrowRight size={14} />
            </Link>
            <button
              type="button"
              className="lp-menu-toggle"
              aria-label="Apri menu di navigazione"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        <div className={`lp-mobile-drawer ${mobileMenuOpen ? 'open' : ''}`}>
          <a href="#problema" onClick={() => setMobileMenuOpen(false)}>Il problema</a>
          <a href="#dashboard" onClick={() => setMobileMenuOpen(false)}>Dashboard di reparto</a>
          <a href="#scheda-paziente" onClick={() => setMobileMenuOpen(false)}>Scheda paziente</a>
          <a href="#consegne" onClick={() => setMobileMenuOpen(false)}>Consegne cliniche</a>
          <a href="#collaborazione" onClick={() => setMobileMenuOpen(false)}>Collaborazione</a>
          <a href="#integrazione" onClick={() => setMobileMenuOpen(false)}>Integrazione ospedaliera</a>
        </div>
      </header>

      {/* 1. HERO SECTION (Dark Navy) */}
      <section className="lp-hero">
        <div className="lp-hero-inner">
          <span className="lp-hero-badge">
            <Stethoscope size={13} /> Piattaforma digitale per la Terapia Intensiva · Versione dimostrativa
          </span>

          <h1>Tutte le informazioni cliniche. Un unico punto di accesso.</h1>

          <p className="lp-hero-sub">
            MicroBoard è la piattaforma digitale progettata per organizzare il lavoro quotidiano in
            Terapia Intensiva: gestione del reparto, informazioni cliniche, microbiologia e consegne.
          </p>

          <div className="lp-hero-cta">
            <Link href="/" className="lp-btn primary lg">
              Esplora MicroBoard <ArrowRight size={16} />
            </Link>
            <a href="#dashboard" className="lp-btn ghost-dark lg">
              Scopri le funzionalità
            </a>
          </div>

          <div className="lp-hero-meta">
            <span><BedDouble size={14} /> Panoramica posti letto</span>
            <span><Microscope size={14} /> Laboratorio, EGA e Microbiologia</span>
            <span><Printer size={14} /> Consegne SBAR e stampa A4 (2 letti/foglio)</span>
          </div>

          <div className="lp-hero-showcase">
            <div className="lp-browser">
              <div className="lp-browser-bar">
                <div className="lp-browser-dots" aria-hidden="true">
                  <span /><span /><span />
                </div>
                <span className="lp-browser-url">microboard / dashboard · Dati demo sintetici</span>
                <button
                  type="button"
                  className="lp-zoom-btn"
                  onClick={() =>
                    openLightbox(
                      '/presentazione/dashboard.png',
                      'Screenshot reale della Dashboard di reparto MicroBoard',
                      'Dashboard di reparto MicroBoard (dati dimostrativi sintetici): note di reparto, agenda e to-do, alert critici e panoramica posti letto.'
                    )
                  }
                >
                  <Maximize2 size={12} /> Ingrandisci
                </button>
              </div>
              <div
                className="lp-browser-img-wrap"
                onClick={() =>
                  openLightbox(
                    '/presentazione/dashboard.png',
                    'Screenshot reale della Dashboard di reparto MicroBoard',
                    'Dashboard di reparto MicroBoard (dati dimostrativi sintetici): note di reparto, agenda e to-do, alert critici e panoramica posti letto.'
                  )
                }
              >
                <img
                  src="/presentazione/dashboard.png"
                  alt="Dashboard di reparto MicroBoard con panoramica letti, note, agenda e alert critici"
                />
              </div>
              <div className="lp-shot-caption">
                <span>Schermata reale dell&apos;applicazione demo — tutti i casi clinici mostrati sono sintetici.</span>
                <span>Clicca per ingrandire</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. IL PROBLEMA (Light) */}
      <section className="lp-band-light">
        <div id="problema" className="lp-container">
          <div className="lp-sec-head">
            <span className="lp-kicker">Il contesto operativo</span>
            <h2>Dalla gestione frammentata a un flusso clinico ordinato</h2>
            <p>
              In Terapia Intensiva le informazioni essenziali per il giro letti e il cambio turno sono
              spesso disperse tra applicativi separati, fogli cartacei e documenti locali.
            </p>
          </div>

          <div className="lp-problem-grid">
            {PROBLEMS.map((item, index) => (
              <div key={index} className="lp-compare-card">
                <div className="lp-compare-side before">
                  <span className="lp-tag-pill before">
                    <X size={11} /> Prima
                  </span>
                  <h3>{item.beforeTitle}</h3>
                  <p>{item.beforeDesc}</p>
                </div>

                <div className="lp-compare-mid" aria-hidden="true">
                  <ArrowRight size={18} />
                </div>

                <div className="lp-compare-side after">
                  <span className="lp-tag-pill after">
                    <Check size={11} /> Con MicroBoard
                  </span>
                  <h3>{item.afterTitle}</h3>
                  <p>{item.afterDesc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. DASHBOARD DI REPARTO (Dark Navy) */}
      <section className="lp-band-dark">
        <div id="dashboard" className="lp-container">
          <div className="lp-sec-head">
            <span className="lp-kicker">Dashboard di reparto</span>
            <h2>Visione sintetica di tutti i posti letto e delle priorità del turno</h2>
            <p>
              Una schermata di coordinamento pensata per preparare il giro letti: riunisce le
              informazioni cliniche e organizzative essenziali senza sovraccaricare l&apos;interfaccia.
            </p>
          </div>

          <div className="lp-split">
            <div className="lp-browser">
              <div className="lp-browser-bar">
                <div className="lp-browser-dots" aria-hidden="true">
                  <span /><span /><span />
                </div>
                <span className="lp-browser-url">microboard / dashboard</span>
                <button
                  type="button"
                  className="lp-zoom-btn"
                  onClick={() =>
                    openLightbox(
                      '/presentazione/dashboard.png',
                      'Dashboard di reparto MicroBoard',
                      'Panoramica dei posti letto con diagnosi, giornate di degenza, indicatori disponibili, isolamenti, terapie e pannelli operativi.'
                    )
                  }
                >
                  <Maximize2 size={12} /> Ingrandisci
                </button>
              </div>
              <div
                className="lp-browser-img-wrap"
                onClick={() =>
                  openLightbox(
                    '/presentazione/dashboard.png',
                    'Dashboard di reparto MicroBoard',
                    'Panoramica dei posti letto con diagnosi, giornate di degenza, indicatori disponibili, isolamenti, terapie e pannelli operativi.'
                  )
                }
              >
                <img
                  src="/presentazione/dashboard.png"
                  alt="Dashboard di reparto MicroBoard"
                  loading="lazy"
                />
              </div>
            </div>

            <div>
              <div className="lp-feature-list">
                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><BedDouble size={15} /></span>
                  <div>
                    <h4>Posti letto, diagnosi e giornate di degenza</h4>
                    <p>Elenco ordinato di letti occupati e liberi, diagnosi principale, giornate di ricovero (es. G12) e stato clinico.</p>
                  </div>
                </div>

                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><Activity size={15} /></span>
                  <div>
                    <h4>Indicatori laboratoristici e respiratori disponibili</h4>
                    <p>Sintesi immediata degli ultimi valori disponibili di P/F, lattati, PCR ed emoglobina/creatinina.</p>
                  </div>
                </div>

                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><ShieldAlert size={15} /></span>
                  <div>
                    <h4>Allergie, isolamenti e terapie antibiotiche</h4>
                    <p>Badge sobri per allergie note e isolamenti in corso, con elenco degli antibiotici attivi e relativi giorni di trattamento.</p>
                  </div>
                </div>

                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><CalendarClock size={15} /></span>
                  <div>
                    <h4>Note di reparto, Agenda e To-do</h4>
                    <p>Spazio condiviso per dimissioni previste e ingressi attesi, affiancato alle attività e agli esami programmati di tutti i letti.</p>
                  </div>
                </div>

                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><AlertTriangle size={15} /></span>
                  <div>
                    <h4>Alert clinici critici e aggiornamenti microbiologici 24h</h4>
                    <p>Evidenza dedicata esclusivamente ai valori critici e alle novità microbiologiche delle ultime 24 ore.</p>
                  </div>
                </div>
              </div>

              <div className="lp-clarify-note">
                <Info size={16} />
                <span>
                  La dashboard è uno strumento di sintesi clinico-organizzativa e consultazione dei
                  dati registrati: <strong>non sostituisce i sistemi di monitoraggio multiparametrico</strong> al letto del paziente.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. SCHEDA PAZIENTE (White) */}
      <section className="lp-band-white">
        <div id="scheda-paziente" className="lp-container">
          <div className="lp-sec-head">
            <span className="lp-kicker">Scheda paziente</span>
            <h2>Ricostruire rapidamente la storia clinica in un&apos;unica vista</h2>
            <p>
              Ogni posto letto apre una cartella organizzata per sezioni coerenti — Riepilogo,
              Laboratorio (con EGA e Infettivologia Lab), Microbiologia e Radiologia — con
              indicatori per segnalare i nuovi referti ancora da consultare.
            </p>
          </div>

          <div className="lp-tabs-bar" role="tablist" aria-label="Sezioni della scheda paziente">
            {PATIENT_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.id === currentTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`lp-tab-btn ${isActive ? 'active' : ''}`}
                  onClick={() => setActivePatientTab(tab.id)}
                >
                  <Icon size={15} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="lp-patient-grid">
            <div className="lp-browser">
              <div className="lp-browser-bar">
                <div className="lp-browser-dots" aria-hidden="true">
                  <span /><span /><span />
                </div>
                <span className="lp-browser-url">{currentTab.url}</span>
                <button
                  type="button"
                  className="lp-zoom-btn"
                  onClick={() => openLightbox(currentTab.src, currentTab.alt, currentTab.caption)}
                >
                  <Maximize2 size={12} /> Ingrandisci
                </button>
              </div>
              <div
                className="lp-browser-img-wrap"
                onClick={() => openLightbox(currentTab.src, currentTab.alt, currentTab.caption)}
              >
                <img src={currentTab.src} alt={currentTab.alt} loading="lazy" />
              </div>
              <div className="lp-shot-caption">
                <span>{currentTab.caption}</span>
              </div>
            </div>

            <div className="lp-patient-highlights">
              <div className="lp-light-card">
                <span className="lp-light-ico"><FileText size={15} /></span>
                <div>
                  <h4>Anamnesi e quadro clinico</h4>
                  <p>Anamnesi remota e prossima modificabili, via aerea, SAPS II, allergie e consegna SBAR sempre in primo piano.</p>
                </div>
              </div>

              <div className="lp-light-card">
                <span className="lp-light-ico"><FlaskConical size={15} /></span>
                <div>
                  <h4>Laboratorio cumulativo e trend</h4>
                  <p>Prelievi più recenti a sinistra, variazione rispetto al controllo precedente, sparkline, ricerca esami, TDM e marcatori infettivologici.</p>
                </div>
              </div>

              <div className="lp-light-card">
                <span className="lp-light-ico"><Wind size={15} /></span>
                <div>
                  <h4>EGA e storico</h4>
                  <p>Emogasanalisi giornaliere per orario con P/F calcolato e grafico di andamento espandibile per valutare la risposta respiratoria.</p>
                </div>
              </div>

              <div className="lp-light-card">
                <span className="lp-light-ico"><Microscope size={15} /></span>
                <div>
                  <h4>Microbiologia, colture e resistenze</h4>
                  <p>Emocolture da vena periferica e da catetere distinte, antibiogramma, profili di resistenza e validazione clinica.</p>
                </div>
              </div>

              <div className="lp-light-card">
                <span className="lp-light-ico"><Radio size={15} /></span>
                <div>
                  <h4>Referti radiologici</h4>
                  <p>Sezione dedicata agli esami RX, TC ed ECO con sintesi compatta e apertura del referto integrale (in demo con dati simulati).</p>
                </div>
              </div>

              <div className="lp-light-card">
                <span className="lp-light-ico"><Pill size={15} /></span>
                <div>
                  <h4>Terapie, presidi e Timeline clinica</h4>
                  <p>Antibiotici attivi con giornate di terapia, storico terapie, presidi in situ e timeline cronologica degli eventi rilevanti.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lp-value-callout">
            <Clock size={18} />
            <div>
              <strong>Vantaggio clinico al cambio turno:</strong> invece di ricostruire la storia del
              paziente aprendo più finestre e sfogliando referti sparsi, il medico entrante individua
              in pochi secondi l&apos;andamento respiratorio, infettivologico e terapeutico dell&apos;intero ricovero.
            </div>
          </div>
        </div>
      </section>

      {/* 5. CONSEGNE CLINICHE (Dark Navy) */}
      <section className="lp-band-dark">
        <div id="consegne" className="lp-container">
          <div className="lp-sec-head">
            <span className="lp-kicker">Consegne cliniche e stampa A4</span>
            <h2>Dal dato clinico al foglio di consegna pronto per il giro letti</h2>
            <p>
              Selezionando i posti letto desiderati, MicroBoard genera un&apos;anteprima stampabile in
              formato A4 con due pazienti per foglio, pensata per guidare il passaggio di consegne verbali.
            </p>
          </div>

          <div className="lp-split reverse">
            <div>
              <div className="lp-feature-list">
                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><ClipboardList size={15} /></span>
                  <div>
                    <h4>Struttura SBAR ordinata</h4>
                    <p>Situazione, Background, Assessment e Recommendation chiaramente separati per una comunicazione clinica uniforme.</p>
                  </div>
                </div>

                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><Pill size={15} /></span>
                  <div>
                    <h4>Terapie, presidi e microbiologia</h4>
                    <p>Riepilogo automatico degli antibiotici in corso con giornate di terapia, presidi in situ e positività o colture in incubazione.</p>
                  </div>
                </div>

                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><Layers size={15} /></span>
                  <div>
                    <h4>Timeline verticale degli eventi</h4>
                    <p>Cronologia sintetica dei passaggi principali (ingresso, terapie, isolamenti, esami chiave) ordinata verticalmente.</p>
                  </div>
                </div>

                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><CalendarClock size={15} /></span>
                  <div>
                    <h4>Agenda e attività da completare</h4>
                    <p>Le azioni spuntabili (☐) e gli appuntamenti programmati con data e ora vengono riportati in modo leggibile sul foglio.</p>
                  </div>
                </div>

                <div className="lp-feature-item">
                  <span className="lp-feature-ico"><Printer size={15} /></span>
                  <div>
                    <h4>Stampa A4 a due pazienti per foglio</h4>
                    <p>Layout impaginato senza intestazioni automatiche del browser e con righe dedicate agli appunti manoscritti del turno.</p>
                  </div>
                </div>
              </div>

              <div className="lp-pdf-badges">
                <span className="lp-dark-pill"><Check size={13} /> Turno Giorno 08–20 / Notte 20–08</span>
                <span className="lp-dark-pill"><Check size={13} /> 2 letti per foglio A4</span>
              </div>
            </div>

            <div className="lp-browser">
              <div className="lp-browser-bar">
                <div className="lp-browser-dots" aria-hidden="true">
                  <span /><span /><span />
                </div>
                <span className="lp-browser-url">microboard / anteprima-consegne-a4</span>
                <button
                  type="button"
                  className="lp-zoom-btn"
                  onClick={() =>
                    openLightbox(
                      '/presentazione/stampa-pdf.png',
                      'Anteprima reale del PDF A4 generato da MicroBoard',
                      'Anteprima reale del foglio A4 generato da MicroBoard: due pazienti per pagina con SBAR, valori chiave, terapie, microbiologia e timeline verticale.'
                    )
                  }
                >
                  <Maximize2 size={12} /> Ingrandisci
                </button>
              </div>
              <div
                className="lp-browser-img-wrap"
                onClick={() =>
                  openLightbox(
                    '/presentazione/stampa-pdf.png',
                    'Anteprima reale del PDF A4 generato da MicroBoard',
                    'Anteprima reale del foglio A4 generato da MicroBoard: due pazienti per pagina con SBAR, valori chiave, terapie, microbiologia e timeline verticale.'
                  )
                }
              >
                <img
                  src="/presentazione/stampa-pdf.png"
                  alt="Anteprima reale del documento A4 Consegne Terapia Intensiva a due letti per foglio"
                  loading="lazy"
                />
              </div>
              <div className="lp-shot-caption">
                <span>Anteprima reale generata dal modulo Stampa Consegne — 2 letti per foglio A4.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. COLLABORAZIONE (Light) */}
      <section className="lp-band-light">
        <div id="collaborazione" className="lp-container">
          <div className="lp-sec-head">
            <span className="lp-kicker">Collaborazione di reparto</span>
            <h2>Aggiornamenti condivisi tra postazioni senza blocchi di file</h2>
            <p>
              Nell&apos;implementazione attuale, MicroBoard sincronizza lo stato del reparto tra le
              sessioni aperte, superando il limite dei documenti Word bloccati in sola lettura.
            </p>
          </div>

          <div className="lp-collab-grid">
            <article className="lp-collab-card">
              <span className="lp-collab-ico"><Users size={18} /></span>
              <h3>Accesso simultaneo</h3>
              <p>
                Più medici del turno possono tenere aperta la dashboard nello stesso momento da
                postazioni diverse, consultando schede, agenda e note senza impedire la modifica ai colleghi.
              </p>
            </article>

            <article className="lp-collab-card">
              <span className="lp-collab-ico"><RefreshCw size={18} /></span>
              <h3>Sincronizzazione in tempo reale</h3>
              <p>
                Le modifiche a consegne SBAR, note di reparto, terapie antibiotiche, presidi,
                timeline e validazioni microbiologiche si aggiornano in tempo reale sulle schermate
                collegate, con salvataggio di fallback in cache locale.
              </p>
            </article>

            <article className="lp-collab-card">
              <span className="lp-collab-ico"><ClipboardList size={18} /></span>
              <h3>Un&apos;unica vista di turno coerente</h3>
              <p>
                Agenda, attività da completare e stato clinico dei posti letto restano allineati tra
                la dashboard, la scheda del singolo paziente e il foglio A4 generato per il passaggio di turno.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 7. INTEGRAZIONE OSPEDALIERA (Dark Navy) */}
      <section className="lp-band-dark">
        <div id="integrazione" className="lp-container">
          <div className="lp-sec-head">
            <span className="lp-kicker">Stato del progetto e integrazione</span>
            <h2>Trasparenza su ciò che è operativo oggi e sugli sviluppi futuri</h2>
            <p>
              Questa sezione distingue in modo chiaro le funzionalità già presenti nella versione
              dimostrativa dalle integrazioni da progettare con i sistemi informativi aziendali.
            </p>
          </div>

          <div className="lp-integ-grid">
            {/* A. Attualmente disponibile */}
            <div className="lp-integ-col available">
              <span className="lp-status-chip available">
                <CheckCircle2 size={13} /> A. Attualmente disponibile
              </span>
              <h3>Funzionalità operative nella demo</h3>
              <ul className="lp-integ-list">
                <li>
                  <Check size={15} />
                  <span>Dashboard di reparto con gestione posti letto, note condivise, agenda/to-do e alert critici.</span>
                </li>
                <li>
                  <Check size={15} />
                  <span>Scheda paziente completa con anamnesi, consegna SBAR, terapie antibiotiche, presidi e timeline modificabile.</span>
                </li>
                <li>
                  <Check size={15} />
                  <span>Visualizzazione di laboratorio cumulativo, EGA con trend P/F, microbiologia e radiologia basata su <strong>dati simulati</strong> a scopo dimostrativo.</span>
                </li>
                <li>
                  <Check size={15} />
                  <span>Generazione e anteprima di stampa consegne in formato A4 a due pazienti per foglio.</span>
                </li>
                <li>
                  <Check size={15} />
                  <span>Sincronizzazione condivisa in tempo reale tra dispositivi sul dataset dimostrativo anonimo.</span>
                </li>
              </ul>
            </div>

            {/* B. Integrazioni previste / in sviluppo */}
            <div className="lp-integ-col planned">
              <span className="lp-status-chip planned">
                <GitBranch size={13} /> B. Previsto o in fase di sviluppo
              </span>
              <h3>Possibili integrazioni con i flussi ospedalieri</h3>
              <ul className="lp-integ-list">
                <li>
                  <ArrowRight size={15} />
                  <span><strong>Collegamento con il LIS aziendale</strong> (es. WLAB) per acquisire esami ematochimici, TDM e referti microbiologici attraverso flussi aziendali concordati (es. standard HL7).</span>
                </li>
                <li>
                  <ArrowRight size={15} />
                  <span><strong>Collegamento con il RIS</strong> (es. RIS Elephant) per importare e consultare i referti radiologici direttamente nella scheda paziente.</span>
                </li>
                <li>
                  <ArrowRight size={15} />
                  <span><strong>Acquisizione dagli emogasanalizzatori</strong> di reparto per popolare automaticamente lo storico EGA e il trend P/F.</span>
                </li>
                <li>
                  <ArrowRight size={15} />
                  <span><strong>Integrazione infrastrutturale e autenticazione aziendale</strong> da definire con Ingegneria Clinica, Sistemi Informativi e Direzione Sanitaria prima di qualsiasi uso con dati reali.</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="lp-integ-banner">
            <Info size={20} />
            <div>
              <h4>Strumento integrativo, non sostitutivo</h4>
              <p>
                MicroBoard è concepito come piattaforma di supporto organizzativo e consultazione
                integrata a fianco degli applicativi ospedalieri esistenti (LIS, RIS, cartella
                clinica ufficiale). Le integrazioni con i sistemi aziendali non sono attive in questa
                versione dimostrativa, che utilizza esclusivamente dati sintetici.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 8. SEZIONE FINALE (White) */}
      <section className="lp-band-white">
        <div className="lp-container">
          <div className="lp-final-card">
            <div className="lp-final-copy">
              <h2>Una nuova organizzazione del lavoro in Terapia Intensiva.</h2>
              <p>
                Esplora liberamente la demo interattiva con i 10 casi clinici simulati per valutare
                l&apos;usabilità sul giro letti, la leggibilità della scheda paziente e il formato di
                stampa delle consegne, in vista di una possibile sperimentazione condivisa nel reparto.
              </p>
            </div>

            <div className="lp-final-actions">
              <Link href="/" className="lp-btn primary lg">
                Esplora MicroBoard <ArrowRight size={16} />
              </Link>
              <a href="#integrazione" className="lp-btn ghost-dark lg">
                Dettagli integrazione
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer essenziale */}
      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="lp-footer-brand">
            <img
              src="/icons/icon.svg"
              alt="MicroBoard"
              width={22}
              height={22}
              style={{ borderRadius: 5, flexShrink: 0 }}
            />
            <span>MicroBoard</span>
            <span style={{ color: '#94a3b8', fontWeight: 400 }}>·</span>
            <span style={{ color: '#64748b', fontWeight: 500 }}>
              Piattaforma digitale per Terapia Intensiva
            </span>
          </div>

          <div className="lp-footer-links">
            <a href="#problema">Il problema</a>
            <a href="#dashboard">Dashboard</a>
            <a href="#scheda-paziente">Scheda paziente</a>
            <a href="#consegne">Consegne</a>
            <a href="#integrazione">Integrazione</a>
            <Link href="/">Apri Demo</Link>
          </div>

          <span>Versione dimostrativa con dati clinici sintetici e simulati.</span>
        </div>
      </footer>

      {/* Lightbox per ingrandire gli screenshot reali */}
      {lightbox && (
        <div
          className="lp-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.alt}
          onClick={() => setLightbox(null)}
        >
          <div className="lp-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <div className="lp-lightbox-head">
              <span>{lightbox.caption}</span>
              <button
                type="button"
                className="lp-lightbox-close"
                aria-label="Chiudi anteprima"
                onClick={() => setLightbox(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="lp-lightbox-body">
              <img src={lightbox.src} alt={lightbox.alt} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
