import { DB, Patient } from './types';
import { fmtDMY, daysSince, todayISO } from './logic';
import {
  isLisMicroBed,
  simulateLisMicro,
  simulateEga,
  simulateLabs,
  getDemoNarrative,
} from './lisSim';
import { buildPatientTimeline } from './timeline';
import { parseRecommendation } from './recParser';

export interface HandoverPrintOptions {
  bedsPerPage: 2 | 3;
  includePmhx: boolean;
  includeTimeline: boolean;
  includeNotesSpace: boolean;
  shiftLabel: string;
  hideInternalToolbar?: boolean;
}

const esc = (s: string | number | null | undefined) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const shortDate = (d: string) => fmtDMY(d).slice(0, 5);

function renderPatientSheet(p: Patient, db: DB, opts: HandoverPrintOptions): string {
  const abx = (db.antibiotics || []).filter(a => a.pid === p.id);
  const activeAbx = abx.filter(a => a.status === 'active').sort((a, b) => b.startDate.localeCompare(a.startDate));
  const devices = (db.devices || []).filter(d => d.pid === p.id && !d.removalDate);
  const samples = isLisMicroBed(p.bed) ? simulateLisMicro(p) : db.samples.filter(s => s.pid === p.id);
  const posSamples = samples.filter(s => s.result === 'pos').slice(0, 3);
  const pendSamples = samples.filter(s => s.result === 'pending');

  const demo = getDemoNarrative(p, abx);
  const pmhx = p.pmhx || demo?.pmhx || '';
  const sbar = {
    severity: p.sbar?.severity || demo?.sbar.severity || 'osservare',
    situation: p.sbar?.situation || demo?.sbar.situation || '',
    background: p.sbar?.background || demo?.sbar.background || p.hpi || p.dx || '',
    assessment: p.sbar?.assessment || demo?.sbar.assessment || '',
    recommendation: p.sbar?.recommendation || demo?.sbar.recommendation || '',
  };

  const egas = simulateEga(p);
  const lastEga = egas[egas.length - 1];
  const labs = simulateLabs(p);
  const lastLab = (k: string) => {
    const arr = labs[k];
    return arr?.[arr.length - 1]?.value;
  };

  const timeline = opts.includeTimeline
    ? buildPatientTimeline(p, samples, abx).slice(0, opts.bedsPerPage === 2 ? 7 : 5)
    : [];

  const catColor: Record<string, string> = {
    admit: '#0f172a',
    micro: '#be123c',
    abx: '#15803d',
    iso: '#0f766e',
    img: '#7c3aed',
    manual: '#d97706',
  };

  const sevLabel = sbar.severity === 'instabile' ? 'INSTABILE' : sbar.severity === 'stabile' ? 'STABILE' : 'DA OSSERVARE';
  const sevCls = sbar.severity === 'instabile' ? 'sev-crit' : sbar.severity === 'stabile' ? 'sev-ok' : 'sev-warn';
  const los = daysSince(p.admitted);

  const kpis: { k: string; v: string; alert?: boolean }[] = [];
  if (lastEga) {
    kpis.push({ k: `P/F (${lastEga.fio2}%)`, v: String(lastEga.pf), alert: lastEga.pf < 200 });
    kpis.push({ k: 'Lac', v: lastEga.lac.toFixed(1), alert: lastEga.lac > 2.0 });
    kpis.push({ k: 'pH', v: lastEga.ph.toFixed(2), alert: lastEga.ph < 7.30 || lastEga.ph > 7.50 });
  }
  const pcr = lastLab('PCR');
  const pct = lastLab('PCT');
  const wbc = lastLab('WBC');
  const hb = lastLab('HB');
  const plt = lastLab('PLT');
  const crea = lastLab('CREA');
  const na = lastLab('NA');
  const k = lastLab('K');
  if (pcr !== undefined) kpis.push({ k: 'PCR', v: String(pcr), alert: pcr > 10 });
  if (pct !== undefined) kpis.push({ k: 'PCT', v: String(pct), alert: pct > 2 });
  if (wbc !== undefined) kpis.push({ k: 'WBC', v: String(wbc), alert: wbc > 12 || wbc < 4 });
  if (hb !== undefined) kpis.push({ k: 'Hb', v: String(hb), alert: hb < 8.5 });
  if (plt !== undefined) kpis.push({ k: 'PLT', v: String(plt), alert: plt < 100 });
  if (crea !== undefined) kpis.push({ k: 'Crea', v: String(crea), alert: crea > 1.8 });
  if (na !== undefined && k !== undefined) kpis.push({ k: 'Na/K', v: `${na}/${k}` });

  return `
    <article class="bed-sheet ${opts.bedsPerPage === 3 ? 'compact' : ''}">
      <header class="bs-head">
        <div class="bs-id">
          <span class="bs-bed">L${esc(p.bed)}</span>
          <strong class="bs-code">${esc(p.code)}</strong>
          <span class="bs-demo">${esc(p.age)}${esc(p.sex)} · gg ${los}</span>
          ${p.saps2 != null ? `<span class="tag">SAPS ${p.saps2}</span>` : ''}
          ${p.airway ? `<span class="tag tag-air">${esc(p.airway)}</span>` : ''}
          ${p.allergies && p.allergies.toLowerCase() !== 'nessuna' ? `<span class="tag tag-all">ALLERGIA: ${esc(p.allergies)}</span>` : ''}
          ${p.iso ? `<span class="tag tag-iso">ISOL. ${esc(p.iso.type.toUpperCase())}</span>` : ''}
        </div>
        <span class="sev-pill ${sevCls}">${sevLabel}</span>
      </header>

      <div class="bs-dx">
        <strong>${esc(p.summary)}</strong>${p.dx && p.dx !== p.summary ? ` — ${esc(p.dx)}` : ''}
        ${opts.includePmhx && pmhx ? `<div class="bs-pmhx"><em>Remota:</em> ${esc(pmhx)}</div>` : ''}
      </div>

      <div class="bs-kpi-strip">
        ${kpis.map(x => `<span class="kpi ${x.alert ? 'kpi-alert' : ''}"><small>${esc(x.k)}</small> <b>${esc(x.v)}</b></span>`).join('')}
      </div>

      <div class="bs-body ${opts.includeTimeline ? 'has-tl' : ''}">
        <div class="bs-sbar">
          <div class="sbar-line"><span class="sl sl-s">S</span><div>${esc(sbar.situation || '—')}</div></div>
          <div class="sbar-line"><span class="sl sl-b">B</span><div>${esc(sbar.background || '—')}</div></div>
          <div class="sbar-line"><span class="sl sl-a">A</span><div>${esc(sbar.assessment || '—')}</div></div>
          <div class="sbar-line"><span class="sl sl-r">R</span><div>${
            sbar.recommendation
              ? parseRecommendation(sbar.recommendation)
                  .map(item => {
                    if (item.kind === 'todo') {
                      return `<div class="todo-line"><span class="todo-box">${item.checked ? '☑' : '☐'}</span><span>${esc(item.text)}</span></div>`;
                    }
                    if (item.kind === 'scheduled') {
                      return `<div class="sched-line"><span class="sched-pill">${esc(item.dateLabel)}${item.time ? ` ${esc(item.time)}` : ''}</span><span>${esc(item.text)}</span></div>`;
                    }
                    return `<div class="rec-plain">${esc(item.text)}</div>`;
                  })
                  .join('')
              : '—'
          }</div></div>
        </div>

        <aside class="bs-side">
          <div class="side-block">
            <div class="side-lbl">Terapia antibiotica (${activeAbx.length})</div>
            ${activeAbx.length
              ? activeAbx.map(a => `<div class="side-row"><b>${esc(a.drug)}</b> ${esc(a.dosage)} <span class="mut">gg ${daysSince(a.startDate) + 1}</span></div>`).join('')
              : '<div class="mut">Nessuna attiva</div>'}
          </div>

          <div class="side-block">
            <div class="side-lbl">Presidi in situ</div>
            ${devices.length
              ? `<div class="dev-line">${devices.map(d => `<span class="dev-pill"><b>${esc(d.type)}</b> gg ${daysSince(d.insertionDate) + 1}</span>`).join('')}</div>`
              : '<div class="mut">Nessuno</div>'}
          </div>

          <div class="side-block">
            <div class="side-lbl">Microbiologia</div>
            ${posSamples.length
              ? posSamples.map(s => `<div class="side-row"><b>${esc(s.org)}</b> <span class="mut">(${esc(s.site)}, ${shortDate(s.date)})</span>${s.mdro ? ` <span class="mdro-t">${esc(s.mdro)}</span>` : ''}</div>`).join('')
              : '<div class="mut">Nessuna positività</div>'}
            ${pendSamples.length ? `<div class="mut" style="margin-top:2px">In corso: ${pendSamples.map(s => esc(s.site)).join(', ')}</div>` : ''}
          </div>
        </aside>

        ${opts.includeTimeline ? `
          <aside class="bs-tl-col">
            <div class="side-lbl">Timeline eventi</div>
            ${timeline.length
              ? `<div class="tl-vert">${timeline
                  .map(
                    ev => `
                  <div class="tl-v-row">
                    <span class="tl-v-date">${shortDate(ev.date)}</span>
                    <span class="tl-v-dot" style="background:${catColor[ev.category] || '#64748b'}"></span>
                    <span class="tl-v-txt"><b>${esc(ev.title)}</b></span>
                  </div>`
                  )
                  .join('')}</div>`
              : '<div class="mut">Nessun evento</div>'}
          </aside>
        ` : ''}
      </div>

      ${opts.includeNotesSpace ? `
        <div class="bs-notes">
          <span class="notes-lbl">Note turno:</span>
          <div class="notes-lines"><span></span><span></span></div>
        </div>
      ` : ''}
    </article>
  `;
}

export function buildHandoverPrintHtml(patients: Patient[], db: DB, opts: HandoverPrintOptions): string {
  const sorted = [...patients].sort((a, b) => Number(a.bed) - Number(b.bed));
  const pages: Patient[][] = [];
  for (let i = 0; i < sorted.length; i += opts.bedsPerPage) {
    pages.push(sorted.slice(i, i + opts.bedsPerPage));
  }

  const timestamp = `${fmtDMY(todayISO)} · ${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;

  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8" />
<title>Consegne Terapia Intensiva — ${esc(fmtDMY(todayISO))}</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
    color: #0f172a;
    background: #e2e8f0;
    font-size: 9.5pt;
    line-height: 1.32;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .toolbar {
    position: sticky; top: 0; z-index: 50;
    background: #0b1726; color: #fff;
    padding: 10px 18px;
    display: flex; justify-content: space-between; align-items: center; gap: 12px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.2);
  }
  .toolbar-info { font-size: 13px; }
  .toolbar-info small { color: #94a3b8; margin-left: 8px; }
  .toolbar-btns { display: flex; gap: 8px; }
  .tb-btn {
    border: none; border-radius: 6px; padding: 7px 14px; font-weight: 700; font-size: 12.5px; cursor: pointer;
  }
  .tb-btn.primary { background: #2dd4bf; color: #0b1726; }
  .tb-btn.sec { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }

  .sheet-page {
    width: 210mm;
    min-height: 297mm;
    margin: 14px auto;
    padding: 7mm 8mm;
    background: #ffffff;
    box-shadow: 0 6px 24px rgba(15, 23, 42, 0.16);
    display: flex;
    flex-direction: column;
    gap: 5mm;
  }
  .page-hdr {
    display: flex; justify-content: space-between; align-items: baseline;
    border-bottom: 1.5px solid #0f172a; padding-bottom: 2mm; font-size: 8.5pt;
  }
  .page-hdr strong { font-size: 10pt; letter-spacing: 0.02em; }
  .page-grid {
    flex: 1;
    display: grid;
    grid-template-rows: repeat(${opts.bedsPerPage}, 1fr);
    gap: 4.5mm;
  }

  .bed-sheet {
    border: 1px solid #94a3b8;
    border-radius: 5px;
    padding: 3mm 3.5mm;
    display: flex;
    flex-direction: column;
    gap: 2mm;
    overflow: hidden;
    page-break-inside: avoid;
  }
  .bed-sheet.compact { font-size: 8.4pt; padding: 2.2mm 3mm; gap: 1.4mm; }

  .bs-head {
    display: flex; justify-content: space-between; align-items: center; gap: 6px;
    border-bottom: 1px solid #cbd5e1; padding-bottom: 1.5mm;
  }
  .bs-id { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; }
  .bs-bed { background: #0f172a; color: #fff; font-weight: 800; padding: 1px 6px; border-radius: 4px; font-size: 10pt; }
  .bs-code { font-size: 10pt; }
  .bs-demo { color: #475569; font-size: 8.5pt; }
  .tag { font-size: 7.5pt; font-weight: 700; padding: 0.5px 5px; border-radius: 3px; background: #f1f5f9; color: #334155; border: 0.5px solid #cbd5e1; }
  .tag-air { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
  .tag-all { background: #fee2e2; color: #991b1b; border-color: #fca5a5; }
  .tag-iso { background: #ccfbf1; color: #0f766e; border-color: #5eead4; }
  .sev-pill { font-size: 7.5pt; font-weight: 800; padding: 1px 6px; border-radius: 99px; white-space: nowrap; }
  .sev-ok { background: #dcfce7; color: #15803d; }
  .sev-warn { background: #fef3c7; color: #b45309; }
  .sev-crit { background: #be123c; color: #fff; }

  .bs-dx { font-size: 8.8pt; color: #0f172a; }
  .bs-pmhx { font-size: 8pt; color: #475569; margin-top: 1px; }

  .bs-kpi-strip {
    display: flex; flex-wrap: wrap; gap: 3px 6px;
    background: #f8fafc; border: 0.6px solid #e2e8f0; border-radius: 4px;
    padding: 1.5mm 2.5mm; font-size: 8pt; font-variant-numeric: tabular-nums;
  }
  .kpi small { color: #64748b; font-weight: 600; }
  .kpi b { color: #0f172a; }
  .kpi-alert b { color: #be123c; }

  .bs-body {
    display: grid;
    grid-template-columns: 1.55fr 1fr;
    gap: 2.5mm;
    flex: 1;
    min-height: 0;
  }
  .bs-body.has-tl {
    grid-template-columns: 1.45fr 0.92fr 0.92fr;
  }
  .bs-sbar { display: flex; flex-direction: column; gap: 1.5mm; }
  .sbar-line { display: flex; align-items: flex-start; gap: 4.5px; font-size: 8.3pt; }
  .sl {
    width: 15px; height: 15px; border-radius: 3px; flex-shrink: 0;
    display: inline-flex; align-items: center; justify-content: center;
    font-weight: 800; font-size: 8pt; margin-top: 1px;
  }
  .sl-s { background: #e0f2fe; color: #0369a1; }
  .sl-b { background: #e2e8f0; color: #334155; }
  .sl-a { background: #fef3c7; color: #b45309; }
  .sl-r { background: #dcfce7; color: #15803d; }
  .todo-line { display: flex; align-items: flex-start; gap: 4px; margin-bottom: 1.5px; }
  .todo-box { font-size: 9pt; line-height: 1.1; color: #334155; flex-shrink: 0; }
  .sched-line { display: flex; align-items: baseline; gap: 4px; margin-bottom: 1.5px; }
  .sched-pill { font-size: 7.2pt; font-weight: 700; color: #0369a1; background: #e0f2fe; border: 0.5px solid #bae6fd; border-radius: 3px; padding: 0 4px; white-space: nowrap; flex-shrink: 0; }
  .rec-plain { margin-bottom: 1.5px; }

  .bs-side {
    border-left: 0.8px solid #e2e8f0;
    padding-left: 2.5mm;
    display: flex;
    flex-direction: column;
    gap: 2mm;
    font-size: 8pt;
  }
  .side-lbl { font-size: 7pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin-bottom: 1px; }
  .side-row { line-height: 1.3; }
  .mut { color: #64748b; }
  .dev-line { display: flex; flex-wrap: wrap; gap: 3px; }
  .dev-pill { background: #f1f5f9; border: 0.5px solid #cbd5e1; border-radius: 3px; padding: 0 4px; font-size: 7.5pt; }
  .mdro-t { color: #6d28d9; font-weight: 700; font-size: 7.5pt; }

  .bs-tl-col {
    border-left: 0.8px solid #e2e8f0;
    padding-left: 2.5mm;
    display: flex;
    flex-direction: column;
    gap: 1.2mm;
    font-size: 7.7pt;
  }
  .tl-vert {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 1.4mm;
  }
  .tl-v-row {
    display: flex;
    align-items: baseline;
    gap: 4px;
    line-height: 1.25;
  }
  .tl-v-date {
    font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
    font-size: 7pt;
    color: #64748b;
    width: 26px;
    flex-shrink: 0;
  }
  .tl-v-dot {
    width: 5.5px;
    height: 5.5px;
    border-radius: 50%;
    flex-shrink: 0;
    transform: translateY(-0.5px);
  }
  .tl-v-txt {
    color: #1e293b;
    min-width: 0;
  }

  .bs-notes {
    margin-top: auto;
    border-top: 0.6px dashed #cbd5e1;
    padding-top: 1.5mm;
    display: flex; gap: 6px; align-items: flex-end;
  }
  .notes-lbl { font-size: 7.2pt; color: #94a3b8; white-space: nowrap; }
  .notes-lines { flex: 1; display: flex; flex-direction: column; gap: 4.5mm; }
  .notes-lines span { display: block; border-bottom: 0.5px dotted #cbd5e1; height: 1px; }

  @media print {
    body { background: #ffffff; }
    .toolbar { display: none !important; }
    .sheet-page {
      width: 210mm;
      min-height: 297mm;
      height: 297mm;
      margin: 0;
      padding: 7mm 8mm;
      box-shadow: none;
      page-break-after: always;
    }
    .sheet-page:last-child { page-break-after: auto; }
  }
</style>
</head>
<body>
  ${opts.hideInternalToolbar ? '' : `
  <div class="toolbar">
    <div class="toolbar-info">
      <strong>Consegne Terapia Intensiva</strong>
      <small>${sorted.length} letti · ${pages.length} ${pages.length === 1 ? 'foglio' : 'fogli'} A4 (${opts.bedsPerPage} letti/foglio) · ${esc(opts.shiftLabel)} · ${esc(timestamp)}</small>
    </div>
    <div class="toolbar-btns">
      <button class="tb-btn primary" onclick="window.print()">Stampa / Salva PDF</button>
      <button class="tb-btn sec" onclick="window.close()">Chiudi</button>
    </div>
  </div>`}
  ${pages
    .map(
      (pagePatients, pi) => `
    <section class="sheet-page">
      <div class="page-hdr">
        <strong>MICROBOARD · CONSEGNE TERAPIA INTENSIVA</strong>
        <span>${esc(opts.shiftLabel)} · ${esc(timestamp)} · Pag. ${pi + 1}/${pages.length}</span>
      </div>
      <div class="page-grid">
        ${pagePatients.map(p => renderPatientSheet(p, db, opts)).join('')}
      </div>
    </section>
  `
    )
    .join('')}
</body>
</html>`;
}

export function openHandoverPrintPreview(patients: Patient[], db: DB, opts: HandoverPrintOptions): boolean {
  const html = buildHandoverPrintHtml(patients, db, opts);
  const win = window.open('', '_blank');
  if (!win) {
    // Fallback se il popup è bloccato: apre come Blob URL
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    return false;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
