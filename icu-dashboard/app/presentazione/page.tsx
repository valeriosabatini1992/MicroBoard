'use client';
import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  X,
  Layers,
  Microscope,
  Activity,
  FileText,
  Users,
  Printer,
  Server,
  ShieldCheck,
  Clock,
  Sparkles,
} from 'lucide-react';
import './presentazione.css';

const COMPARISONS = [
  {
    beforeTag: 'Prima · Applicativi frammentati',
    beforeTitle: 'Saltare continuamente tra WLAB, RIS Elephant e cartella',
    beforeDesc:
      'Ogni giro letti richiede di aprire più programmi, rifare login e ricostruire a mente il quadro tra esami ematici su WLAB, referti radiologici su RIS Elephant e terapie.',
    afterTag: 'Con MicroBoard · Tutto in 1 scheda',
    afterTitle: 'Un unico cruscotto clinico per ogni posto letto',
    afterDesc:
      'Laboratorio cumulativo con trend e sparkline, Infettivologia Lab (funghi e sierologia), Microbiologia e referti RIS integrali convivono nella stessa cartella a un clic.',
  },
  {
    beforeTag: 'Prima · Griglie cartacee di microbiologia',
    beforeTitle: 'Grafie distorte e dato decisivo perso nel rumore',
    beforeDesc:
      'Trascrivere a mano colture e tamponi su griglie cartacee rende i referti difficili da decifrare e fa passare inosservato un isolato rilevante o un MDRO in mezzo a decine di righe.',
    afterTag: 'Con MicroBoard · Flusso LIS strutturato',
    afterTitle: 'Referti leggibili, emocolture VP/CVC distinte e validazione assistita',
    afterDesc:
      'Zero trascrizione manuale: emocolture da vena periferica (VP) e da catetere (CVC) separate, geni di resistenza evidenziati e suggerimento automatico ★ Contaminante sui commensali.',
  },
  {
    beforeTag: 'Prima · Scontrini EGA spillati ai fogli',
    beforeTitle: 'Almeno 3 scontrini termici al giorno che svolazzano via',
    beforeDesc:
      'A inizio turno la mattina si perde tempo a cercare gli scontrini dell’emogas spillati ai fogli clinici, spesso sbiaditi o smarriti, rendendo difficile valutare il trend di P/F e lattati.',
    afterTag: 'Con MicroBoard · Tab EGA trasposta',
    afterTitle: 'Tutti gli EGA giornalieri e lo storico sempre in ordine',
    afterDesc:
      'Parametri EGA in verticale e orari/giorni in orizzontale, con P/F calcolato in automatico, variazione rispetto al prelievo precedente e mini-trend sempre leggibili in un secondo.',
  },
  {
    beforeTag: 'Prima · Consegne su file Word',
    beforeTitle: 'Documenti spaginati e impaginazione che salta a ogni turno',
    beforeDesc:
      'Copia-incolla continui su Word creano tabelle spezzate, pagine fuori margine e fogli disordinati che non guidano il passaggio di consegne verbale al letto del malato.',
    afterTag: 'Con MicroBoard · SBAR + Stampa A4',
    afterTitle: 'Consegna SBAR strutturata e PDF A4 a 2 letti per foglio',
    afterDesc:
      'Anamnesi Remota, SBAR canonica con voci spuntabili ☐ e appuntamenti 📅, Timeline clinica verticale modificabile e stampa A4 sempre perfetta con al massimo 2 letti per pagina.',
  },
  {
    beforeTag: 'Prima · Blocco "Sola lettura"',
    beforeTitle: 'Un solo medico alla volta può aggiornare le consegne',
    beforeDesc:
      'Se un collega sta già scrivendo sul file Word di rete, gli altri possono aprirlo solo in "Sola lettura": le modifiche si bloccano o vanno perse tra copie duplicate.',
    afterTag: 'Con MicroBoard · Multi-utente in tempo reale',
    afterTitle: 'Collaborazione simultanea da tutte le postazioni',
    afterDesc:
      'Più medici possono aggiornare contemporaneamente SBAR, terapie, note di reparto e validazioni microbiologiche senza mai conflitti di blocco o file in sola lettura.',
  },
];

export default function PresentazionePage() {
  return (
    <div className="lp-root">
      {/* Navbar */}
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Link href="/presentazione" className="lp-brand">
            <span className="lp-logo">
              Micro<span className="lp-logo-grad">Board</span>
            </span>
            <span className="lp-brand-tag">Terapia Intensiva</span>
          </Link>
          <nav className="lp-nav-links">
            <a href="#confronto">Prima e Dopo</a>
            <a href="#funzioni">Funzionalità</a>
            <a href="#architettura">Integrazione</a>
            <Link href="/" className="lp-btn primary">
              Apri la demo live <ArrowRight size={14} />
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="lp-hero">
        <div className="lp-hero-inner">
          <div>
            <span className="lp-eyebrow">
              <Sparkles size={12} /> Suite clinica &amp; consegne per Terapia Intensiva
            </span>
            <h1>
              Tutta la Terapia Intensiva in un&apos;unica interfaccia.
            </h1>
            <p className="lp-hero-sub">
              MicroBoard riunisce ciò che oggi richiede <strong>WLAB</strong>, <strong>RIS Elephant</strong>,{' '}
              <strong>griglie cartacee di microbiologia</strong>, <strong>scontrini EGA spillati</strong> e{' '}
              <strong>file Word bloccati in &ldquo;Sola lettura&rdquo;</strong> — in un gestionale collaborativo
              progettato per guidare il giro letti e le consegne di turno.
            </p>
            <div className="lp-hero-cta">
              <Link href="/" className="lp-btn primary">
                Esplora la demo interattiva <ArrowRight size={15} />
              </Link>
              <a href="#confronto" className="lp-btn ghost">
                Perché nasce MicroBoard
              </a>
            </div>
            <div className="lp-hero-pills">
              <span className="lp-hero-pill"><Users size={12} /> Multi-utente simultaneo</span>
              <span className="lp-hero-pill"><Activity size={12} /> EGA &amp; Trend integrati</span>
              <span className="lp-hero-pill"><Printer size={12} /> Stampa A4 · 2 letti/foglio</span>
            </div>
          </div>

          {/* Anteprima fedele UI */}
          <div className="lp-hero-mock" aria-hidden="true">
            <div className="lm-chrome">
              <div className="lm-dots"><span /><span /><span /></div>
              <span>MicroBoard · Dashboard Terapia Intensiva</span>
              <span>Turno Giorno 08–20</span>
            </div>
            <div className="lm-body">
              <div className="lm-sb">
                <div className="lm-sb-item act">Dashboard</div>
                <div className="lm-sb-item">Piantina reparto</div>
                <div className="lm-sb-item">Microbiologia</div>
                <div className="lm-sb-item">Consegne</div>
              </div>
              <div className="lm-main">
                <div className="lm-top-strip">
                  <div className="lm-mini-box">
                    <b>Agenda &amp; To-do</b>
                    <div className="lm-line"><span className="lm-tag">19/12 10:30</span> TC encefalo (L1)</div>
                    <div className="lm-line">☐ Finestra sedazione (L1)</div>
                    <div className="lm-line">☐ Trial SBT (L3)</div>
                  </div>
                  <div className="lm-mini-box">
                    <b>Alert critici &amp; Micro 24h</b>
                    <div className="lm-line"><span className="lm-tag crit">Hb 6.1</span> Letto 9</div>
                    <div className="lm-line"><span className="lm-tag">Micro 24h</span> E. coli ESBL (L6)</div>
                  </div>
                </div>
                <div className="lm-cards">
                  <div className="lm-card">
                    <div className="lm-card-h">
                      <span className="lm-dot" style={{ background: '#10b981' }} />
                      <strong>L1 · TI-0417</strong>
                      <span style={{ color: '#94a3b8', marginLeft: 'auto' }}>G4</span>
                    </div>
                    <div style={{ fontWeight: 600 }}>Meningite pneumococcica</div>
                    <div className="lm-kpis">
                      <div><span>P/F</span><strong>420</strong></div>
                      <div><span>LAC</span><strong>0.8</strong></div>
                      <div><span>PCR</span><strong>14 ↓</strong></div>
                    </div>
                    <div style={{ color: '#475569' }}>Ceftriaxone G4 · Vanco G4</div>
                  </div>
                  <div className="lm-card">
                    <div className="lm-card-h">
                      <span className="lm-dot" style={{ background: '#f59e0b' }} />
                      <strong>L6 · TI-0512</strong>
                      <span style={{ color: '#94a3b8', marginLeft: 'auto' }}>G5</span>
                    </div>
                    <div style={{ fontWeight: 600 }}>Shock settico colangite</div>
                    <div className="lm-kpis">
                      <div><span>P/F</span><strong>245</strong></div>
                      <div><span>LAC</span><strong>2.4</strong></div>
                      <div><span>PCR</span><strong>18 ↓</strong></div>
                    </div>
                    <div style={{ color: '#475569' }}>Meropenem G3</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Prima vs Dopo */}
      <section id="confronto" className="lp-sec">
        <div className="lp-sec-head">
          <span className="lp-sec-kicker">Il cambio di paradigma</span>
          <h2>Cinque problemi quotidiani in TI, risolti in un solo posto</h2>
          <p>
            Costruito partendo dal flusso reale del cambio turno: eliminare i passaggi ridondanti,
            i fogli volanti e i colli di bottiglia documentali per lasciare spazio alle decisioni cliniche.
          </p>
        </div>

        <div className="lp-compare-list">
          {COMPARISONS.map((c, idx) => (
            <div key={idx} className="lp-compare-row">
              <div className="lp-comp-col before">
                <span className="lp-comp-badge bad"><X size={11} /> {c.beforeTag}</span>
                <h3>{c.beforeTitle}</h3>
                <p>{c.beforeDesc}</p>
              </div>
              <div className="lp-comp-arrow" aria-hidden="true">
                <ArrowRight size={18} />
              </div>
              <div className="lp-comp-col after">
                <span className="lp-comp-badge good"><Check size={11} /> {c.afterTag}</span>
                <h3>{c.afterTitle}</h3>
                <p>{c.afterDesc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Funzionalità chiave */}
      <div className="lp-sec-alt">
        <section id="funzioni" className="lp-sec">
          <div className="lp-sec-head">
            <span className="lp-sec-kicker">Progettato per l&apos;area critica</span>
            <h2>Quiet UI, Loud Alerts: vedi subito ciò che conta</h2>
            <p>
              Niente sovraccarico visivo: i dati ordinari restano sobri e ordinati, mentre il colore
              evidenzia solo criticità reali, allergie, isolamenti e nuove positività.
            </p>
          </div>

          <div className="lp-feat-grid">
            <article className="lp-feat-card">
              <span className="lp-feat-ico"><Layers size={18} /></span>
              <h3>Dashboard operativa del turno</h3>
              <p>
                Tutto il reparto in una schermata bilanciata, con i 3 pannelli operativi sempre a vista in alto.
              </p>
              <ul className="lp-feat-bullets">
                <li><Check size={13} /> <strong>Note di reparto condivise</strong> (dimissioni, ingressi attesi, pazienti attenzionati)</li>
                <li><Check size={13} /> <strong>Agenda &amp; To-do aggregati</strong> da tutti i letti (eventi 📅 e voci ☐)</li>
                <li><Check size={13} /> <strong>Alert solo critici &amp; Micro 24h</strong> (zero rumore da alterazioni lievi)</li>
              </ul>
            </article>

            <article className="lp-feat-card">
              <span className="lp-feat-ico"><FileText size={18} /></span>
              <h3>Scheda paziente orientata alla SBAR</h3>
              <p>
                Aprendo un letto non trovi un muro di numeri, ma la copertina clinica pronta per le consegne verbali.
              </p>
              <ul className="lp-feat-bullets">
                <li><Check size={13} /> Anamnesi <strong>Remota</strong> e <strong>Prossima</strong> modificabili inline</li>
                <li><Check size={13} /> <strong>SBAR canonica</strong> con inserimento rapido di voci ☐ e appuntamenti 📅</li>
                <li><Check size={13} /> <strong>Timeline eventi clinici</strong> automatica e completamente modificabile</li>
              </ul>
            </article>

            <article className="lp-feat-card">
              <span className="lp-feat-ico"><Microscope size={18} /></span>
              <h3>Laboratorio, EGA, Microbiologia e RIS insieme</h3>
              <p>
                Consultazione verticale pulita per ogni dominio diagnostico, pronta per il collegamento ai flussi aziendali.
              </p>
              <ul className="lp-feat-bullets">
                <li><Check size={13} /> <strong>Laboratorio cumulativo</strong> con Δ verso il range, sparkline, TDM e ricerca rapida</li>
                <li><Check size={13} /> <strong>EGA trasposto per orari</strong> (niente più scontrini spillati) + Infettivologia Lab</li>
                <li><Check size={13} /> <strong>Microbiologia LIS</strong> (VP e CVC distinti, HL7) e <strong>Referto integrale RIS</strong></li>
              </ul>
            </article>

            <article className="lp-feat-card">
              <span className="lp-feat-ico"><Printer size={18} /></span>
              <h3>Stampa Consegne A4 pronta per il giro letti</h3>
              <p>
                Selezioni i letti del turno e ottieni in un clic un PDF A4 pulito, pensato per accompagnare le consegne a voce.
              </p>
              <ul className="lp-feat-bullets">
                <li><Check size={13} /> Sempre <strong>2 letti per foglio A4</strong>, zero tagli o intestazioni del browser</li>
                <li><Check size={13} /> Parametri chiave, SBAR con caselle ☐ spuntabili a penna, terapia e microbiologia</li>
                <li><Check size={13} /> <strong>Timeline verticale</strong> degli eventi salienti e righe dedicate alle note del turno</li>
              </ul>
            </article>
          </div>
        </section>
      </div>

      {/* Architettura ospedaliera */}
      <section id="architettura" className="lp-sec">
        <div className="lp-sec-head">
          <span className="lp-sec-kicker">Pronto per l&apos;integrazione aziendale</span>
          <h2>Architettura pensata per i sistemi ospedalieri</h2>
          <p>
            La versione demo utilizza flussi simulati realistici per validare l&apos;interfaccia con il team clinico,
            ma il modello dati è già predisposto per ricevere i referti reali in rete interna ospedaliera.
          </p>
        </div>

        <div className="lp-arch-flow">
          <div className="lp-arch-node">
            <h4>Sorgenti cliniche esistenti</h4>
            <p>
              <strong>WLAB (LIS)</strong> per chimica clinica, TDM e microbiologia · <strong>RIS Elephant</strong> per
              radiologia · <strong>Emogasanalizzatore</strong> di reparto.
            </p>
          </div>
          <div className="lp-arch-arrow">
            <span>HL7 ORU^R01</span>
            <ArrowRight size={18} />
          </div>
          <div className="lp-arch-node center">
            <h4>MicroBoard Server (Intranet)</h4>
            <p>
              Motore di normalizzazione e database locale ospedaliero conforme GDPR: nessun dato identificabile fuori
              dalla rete aziendale.
            </p>
          </div>
          <div className="lp-arch-arrow">
            <span>Real-time</span>
            <ArrowRight size={18} />
          </div>
          <div className="lp-arch-node">
            <h4>Postazioni TI &amp; Stampa A4</h4>
            <p>
              Accesso simultaneo da più PC di reparto senza blocchi &ldquo;Sola lettura&rdquo;, validazione clinica e
              generazione PDF consegne.
            </p>
          </div>
        </div>
      </section>

      {/* Impatto */}
      <div className="lp-sec-alt">
        <section className="lp-sec">
          <div className="lp-impact-grid">
            <div className="lp-impact-card">
              <div className="lp-impact-num">1 sola</div>
              <h4>Interfaccia unificata</h4>
              <p>Al posto di WLAB, RIS Elephant, griglie cartacee, scontrini EGA e Word separati.</p>
            </div>
            <div className="lp-impact-card">
              <div className="lp-impact-num">0</div>
              <h4>Conflitti &ldquo;Sola lettura&rdquo;</h4>
              <p>Aggiornamenti simultanei in tempo reale da tutte le postazioni mediche del turno.</p>
            </div>
            <div className="lp-impact-card">
              <div className="lp-impact-num">0</div>
              <h4>Scontrini EGA smarriti</h4>
              <p>Tutti gli emogas giornalieri e lo storico sempre ordinati con P/F calcolato.</p>
            </div>
            <div className="lp-impact-card">
              <div className="lp-impact-num">2 letti</div>
              <h4>Per foglio A4 pulito</h4>
              <p>Stampa consegne standardizzata con SBAR, caselle ☐ e timeline verticale.</p>
            </div>
          </div>
        </section>
      </div>

      {/* CTA Finale */}
      <section className="lp-sec">
        <div className="lp-cta-banner">
          <div>
            <h2>Prova subito la demo interattiva</h2>
            <p>
              10 casi clinici simulati completi di esami ematici con trend, EGA seriali, microbiologia LIS
              (emocolture VP e CVC distinte), referti RIS integrali, SBAR e stampa consegne A4.
            </p>
          </div>
          <Link href="/" className="lp-btn primary">
            Apri MicroBoard <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <footer className="lp-footer">
        <span><strong>MicroBoard</strong> · Terapia Intensiva</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><ShieldCheck size={13} /> Dati demo anonimi</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Clock size={13} /> Turni 08–20 / 20–08</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Server size={13} /> Ready for HL7 LIS/RIS</span>
        </span>
      </footer>
    </div>
  );
}
