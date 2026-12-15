// Simulazione dei flussi LIS (laboratorio) e RIS (radiologia).
// I dati sono generati in modo deterministico a partire dall'ID paziente,
// così restano stabili tra un ricaricamento e l'altro. Verrà sostituito
// dall'import reale (HL7 ORU^R01 / FHIR DiagnosticReport).
import { Patient } from './types';
import { todayISO } from './logic';

export interface LabParam {
  code: string;
  name: string;
  unit: string;
  low: number;   // limite inferiore di riferimento
  high: number;  // limite superiore di riferimento
  base: number;  // valore di partenza tipico in TI
  vol: number;   // volatilità giornaliera relativa
  dec: number;   // decimali
  critLow?: number;
  critHigh?: number;
}

export interface LabPanel { id: string; name: string; params: LabParam[]; }

export const LAB_PANELS: LabPanel[] = [
  { id: 'inf', name: 'Infiammazione', params: [
    { code: 'PCR', name: 'PCR', unit: 'mg/dL', low: 0, high: 0.5, base: 12, vol: 0.25, dec: 1 },
    { code: 'PCT', name: 'Procalcitonina', unit: 'ng/mL', low: 0, high: 0.5, base: 3, vol: 0.35, dec: 2, critHigh: 10 },
  ]},
  { id: 'cbc', name: 'Emocromo', params: [
    { code: 'WBC', name: 'Leucociti', unit: '10³/µL', low: 4, high: 10, base: 13, vol: 0.18, dec: 1, critLow: 1, critHigh: 30 },
    { code: 'NEU', name: 'Neutrofili', unit: '%', low: 40, high: 75, base: 82, vol: 0.05, dec: 0 },
    { code: 'HB', name: 'Emoglobina', unit: 'g/dL', low: 12, high: 16, base: 9.5, vol: 0.06, dec: 1, critLow: 7 },
    { code: 'PLT', name: 'Piastrine', unit: '10³/µL', low: 150, high: 400, base: 160, vol: 0.15, dec: 0, critLow: 50 },
  ]},
  { id: 'coag', name: 'Coagulazione', params: [
    { code: 'INR', name: 'INR', unit: '', low: 0.8, high: 1.2, base: 1.3, vol: 0.08, dec: 2, critHigh: 3 },
    { code: 'APTTR', name: 'aPTT ratio', unit: '', low: 0.8, high: 1.2, base: 1.15, vol: 0.08, dec: 2 },
    { code: 'FIB', name: 'Fibrinogeno', unit: 'mg/dL', low: 200, high: 400, base: 480, vol: 0.12, dec: 0, critLow: 100 },
  ]},
  { id: 'ren', name: 'Renale ed elettroliti', params: [
    { code: 'CREA', name: 'Creatinina', unit: 'mg/dL', low: 0.6, high: 1.2, base: 1.6, vol: 0.15, dec: 2, critHigh: 4 },
    { code: 'UREA', name: 'Urea', unit: 'mg/dL', low: 15, high: 50, base: 70, vol: 0.12, dec: 0 },
    { code: 'NA', name: 'Sodio', unit: 'mmol/L', low: 135, high: 145, base: 139, vol: 0.015, dec: 0, critLow: 125, critHigh: 155 },
    { code: 'K', name: 'Potassio', unit: 'mmol/L', low: 3.5, high: 5.1, base: 4.2, vol: 0.08, dec: 1, critLow: 2.8, critHigh: 6 },
  ]},
  { id: 'liv', name: 'Funzione epatica', params: [
    { code: 'BIL', name: 'Bilirubina tot.', unit: 'mg/dL', low: 0.2, high: 1.2, base: 1.4, vol: 0.15, dec: 2 },
    { code: 'AST', name: 'AST', unit: 'U/L', low: 5, high: 40, base: 55, vol: 0.2, dec: 0 },
    { code: 'ALT', name: 'ALT', unit: 'U/L', low: 5, high: 41, base: 48, vol: 0.2, dec: 0 },
  ]},
  { id: 'ega', name: 'Emogasanalisi', params: [
    { code: 'LAC', name: 'Lattati', unit: 'mmol/L', low: 0.5, high: 2, base: 3.2, vol: 0.2, dec: 1, critHigh: 4 },
    { code: 'PH', name: 'pH', unit: '', low: 7.35, high: 7.45, base: 7.32, vol: 0.004, dec: 2, critLow: 7.2, critHigh: 7.6 },
  ]},
];

export interface LabPoint { date: string; value: number; }
export type LabSeries = Record<string, LabPoint[]>;

// PRNG deterministico (mulberry32) con seed da stringa
const seedOf = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

const MAX_DAYS = 14;

export function simulateLabs(p: Patient): LabSeries {
  const start = p.admitted && p.admitted <= todayISO ? p.admitted : todayISO;
  const firstDay = (() => { const d = Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 864e5); return Math.min(d, MAX_DAYS - 1); })();
  const out: LabSeries = {};
  for (const panel of LAB_PANELS) for (const prm of panel.params) {
    const r = rng(seedOf(p.id + prm.code));
    // tendenza: la maggior parte dei pazienti migliora verso il range, alcuni peggiorano
    const target = (prm.low + prm.high) / 2;
    const worsening = r() < 0.25;
    let v = prm.base * (0.75 + r() * 0.5);
    const pts: LabPoint[] = [];
    for (let i = firstDay; i >= 0; i--) {
      const drift = worsening ? (prm.base - target) * 0.06 : (target - v) * 0.12;
      v = v + drift + v * prm.vol * (r() - 0.5);
      if (prm.low > 0) v = Math.max(prm.low * 0.3, v); else v = Math.max(0.01, v);
      pts.push({ date: addDays(todayISO, -i), value: Number(v.toFixed(prm.dec)) });
    }
    out[prm.code] = pts;
  }
  return out;
}

export type Flag = 'N' | 'H' | 'L' | 'HH' | 'LL';
export const flagOf = (prm: LabParam, v: number): Flag => {
  if (prm.critHigh !== undefined && v >= prm.critHigh) return 'HH';
  if (prm.critLow !== undefined && v <= prm.critLow) return 'LL';
  if (v > prm.high) return 'H';
  if (v < prm.low) return 'L';
  return 'N';
};

// ---- Radiologia (RIS) ----
export interface RadReport {
  id: string;
  date: string;
  modality: 'RX' | 'TC' | 'ECO' | 'RM';
  exam: string;
  status: 'refertato' | 'in attesa';
  radiologist: string;
  findings: string;
  conclusion: string;
}

const RAD_TEMPLATES: Omit<RadReport, 'id' | 'date' | 'status' | 'radiologist'>[] = [
  { modality: 'RX', exam: 'RX torace a letto (AP)', findings: 'Tubo endotracheale con apice a circa 4 cm dalla carena. CVC giugulare destro con punta in vena cava superiore. Sfumato addensamento parenchimale basale destro. Modesto versamento pleurico bilaterale.', conclusion: 'Addensamento basale destro, compatibile con focolaio flogistico. Presidi in sede.' },
  { modality: 'RX', exam: 'RX torace a letto (AP)', findings: 'Rispetto al precedente, riduzione dell\'addensamento basale destro. Invariato il modesto versamento pleurico. Presidi invariati.', conclusion: 'Quadro in miglioramento.' },
  { modality: 'RX', exam: 'RX torace a letto (AP)', findings: 'Comparsa di opacità parenchimale in sede retrocardiaca sinistra. Accentuazione della trama interstiziale perilare bilaterale.', conclusion: 'Nuova opacità retrocardiaca sinistra: da correlare con il quadro clinico (VAP?).' },
  { modality: 'TC', exam: 'TC torace senza mdc', findings: 'Consolidazioni parenchimali declivi bilaterali con broncogramma aereo, prevalenti a destra. Versamento pleurico bilaterale di grado lieve-moderato. Non pneumotorace.', conclusion: 'Consolidazioni declivi bilaterali; versamento pleurico bilaterale.' },
  { modality: 'TC', exam: 'TC addome con mdc', findings: 'Non raccolte fluide endoaddominali. Fegato di dimensioni nei limiti. Non dilatazione delle vie biliari. Anse intestinali non distese.', conclusion: 'Non segni di focolai settici addominali.' },
  { modality: 'ECO', exam: 'Ecografia torace', findings: 'Versamento pleurico destro con spessore massimo di 3 cm, anecogeno. Linee B diffuse bilateralmente.', conclusion: 'Versamento pleurico destro non saccato; sindrome interstiziale.' },
  { modality: 'TC', exam: 'TC encefalo senza mdc', findings: 'Non lesioni emorragiche acute intra o extra-assiali. Sistema ventricolare in asse, di normali dimensioni.', conclusion: 'Nessuna alterazione acuta.' },
];
const RADIOLOGISTS = ['Dr. Bianchi', 'Dr.ssa Rossi', 'Dr. Verdi', 'Dr.ssa Neri'];

export function simulateRadiology(p: Patient): RadReport[] {
  const r = rng(seedOf(p.id + 'RIS'));
  const start = p.admitted && p.admitted <= todayISO ? p.admitted : todayISO;
  const span = Math.min(MAX_DAYS - 1, Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 864e5));
  const reps: RadReport[] = [];
  // RX all'ingresso, poi ogni 2-3 giorni; qualche TC/ECO
  let day = span;
  let i = 0;
  while (day >= 0) {
    const tpl = i === 0 ? RAD_TEMPLATES[0] : RAD_TEMPLATES[1 + Math.floor(r() * (RAD_TEMPLATES.length - 1))];
    reps.push({ id: `${p.id}-rad-${i}`, date: addDays(todayISO, -day), status: 'refertato', radiologist: RADIOLOGISTS[Math.floor(r() * RADIOLOGISTS.length)], ...tpl });
    day -= 2 + Math.floor(r() * 2);
    i++;
  }
  // un esame odierno in attesa di referto
  if (r() < 0.6) reps.push({ id: `${p.id}-rad-pend`, date: todayISO, modality: 'RX', exam: 'RX torace a letto (AP)', status: 'in attesa', radiologist: '', findings: '', conclusion: '' });
  return reps.sort((a, b) => b.date.localeCompare(a.date));
}

// ---- Microbiologia (LIS) ----
import type { Sample, AntibioticTherapy } from './types';

/** Letti per cui la microbiologia viene mostrata come flusso LIS simulato */
export const LIS_MICRO_BEDS = ['1', '2', '3'];
export const isLisMicroBed = (bed: number | string) => LIS_MICRO_BEDS.includes(String(bed));

type MicroTpl = Partial<Sample> & { day: number; site: string; test: string };

const MICRO_POOL: MicroTpl[][] = [
  // sempre presenti: screening all'ingresso
  [
    { day: 0, site: 'Emocoltura', test: 'Colturale', result: 'neg', setsPos: 0, setsTot: 2, label: 'Emocoltura ingresso' },
    { day: 0, site: 'Tampone rettale', test: 'Colturale', result: 'neg', label: 'Sorveglianza CRE' },
    { day: 0, site: 'Tampone nasale', test: 'Colturale', result: 'neg', label: 'Sorveglianza MRSA' },
  ],
  // scenario A: VAP da Klebsiella KPC
  [
    { day: 4, site: 'BAL', test: 'PCR multiplex', result: 'pos', org: 'Klebsiella pneumoniae', resistanceGenes: ['KPC'], mdro: 'CRE (KPC)', label: 'Pannello polmonite' },
    { day: 4, site: 'BAL', test: 'Colturale', result: 'pos', org: 'Klebsiella pneumoniae', cfu: 1e6, mdro: 'CRE (KPC)', resistanceGenes: ['KPC'], ab: 'Ceftazidime-avibactam S · Meropenem R · Colistina S · Amikacina S', proposal: { cat: 'sig', reason: 'Carica ≥10⁴ UFC/mL su BAL con quadro clinico-radiologico compatibile' } },
    { day: 5, site: 'Tampone rettale', test: 'Colturale', result: 'pos', org: 'Klebsiella pneumoniae', mdro: 'CRE (KPC)', resistanceGenes: ['KPC'], proposal: { cat: 'col', reason: 'Isolamento da tampone di sorveglianza' }, label: 'Sorveglianza CRE' },
  ],
  // scenario B: batteriemia da S. aureus
  [
    { day: 2, site: 'Emocoltura', test: 'Colturale', result: 'pos', org: 'Staphylococcus aureus', setsPos: 2, setsTot: 2, mdro: '', ab: 'Oxacillina S · Cefazolina S · Vancomicina S (MIC 1)', bloodDrawSite: 'Periferico + CVC', proposal: { cat: 'sig', reason: 'S. aureus in emocoltura: sempre significativo' } },
    { day: 2, site: 'Punta CVC', test: 'Colturale', result: 'pos', org: 'Staphylococcus aureus', cfu: 1e3, mdro: '', proposal: { cat: 'sig', reason: 'Stesso germe di emocoltura (≥15 UFC semiquantitativo)' } },
    { day: 5, site: 'Emocoltura', test: 'Colturale', result: 'neg', setsPos: 0, setsTot: 2, label: 'Emocoltura di controllo' },
  ],
  // scenario C: contaminante + candiduria
  [
    { day: 3, site: 'Emocoltura', test: 'Colturale', result: 'pos', org: 'Staphylococcus epidermidis', setsPos: 1, setsTot: 2, mdro: '', proposal: { cat: 'col', reason: 'Stafilococco coagulasi-negativo in 1 set su 2: probabile contaminante' } },
    { day: 3, site: 'Urine', test: 'Colturale', result: 'pos', org: 'Candida albicans', cfu: 1e4, mdro: '', proposal: { cat: 'col', reason: 'Candiduria in paziente con catetere vescicale' } },
    { day: 6, site: 'Aspirato tracheale', test: 'Colturale', result: 'neg', label: 'Flora orofaringea commensale' },
  ],
];

const MICRO_PENDING: MicroTpl[] = [
  { day: 99, site: 'Emocoltura', test: 'Colturale', result: 'pending', label: 'In incubazione' },
  { day: 99, site: 'BAL', test: 'Colturale', result: 'pending', label: 'In corso' },
];

const pad2 = (n: number) => String(n).padStart(2, '0');

export function simulateLisMicro(p: Patient): Sample[] {
  const r = rng(seedOf(p.id + 'MICRO'));
  const start = p.admitted && p.admitted <= todayISO ? p.admitted : todayISO;
  const span = Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 864e5);
  const bedIdx = Math.max(0, LIS_MICRO_BEDS.indexOf(String(p.bed)));
  const tpls = [...MICRO_POOL[0], ...MICRO_POOL[1 + (bedIdx % 3)], MICRO_PENDING[Math.floor(r() * MICRO_PENDING.length)]];
  return tpls.map((t, i) => {
    const offset = t.day === 99 ? 0 : Math.max(0, span - t.day);
    const date = addDays(todayISO, -Math.min(offset, span));
    const hh = 6 + Math.floor(r() * 12), mm = Math.floor(r() * 60);
    const recv = t.result === 'pending' ? date : addDays(date, t.result === 'pos' ? 2 : 1);
    return {
      id: `${p.id}-lis-${i}`, pid: p.id, date,
      result: t.result ?? 'neg', site: t.site, test: t.test, org: t.org ?? '', label: t.label ?? '',
      setsPos: t.setsPos ?? null, setsTot: t.setsTot ?? null, cfu: t.cfu ?? null, mdro: t.mdro ?? '',
      ab: t.ab, bloodDrawSite: t.bloodDrawSite, resistanceGenes: t.resistanceGenes,
      proposal: t.proposal ?? null, status: t.result === 'pos' ? 'pending' : 'none', cat: null,
      by: 'LIS', at: '', note: '',
      source: 'LIS', accession: `MB${date.replace(/-/g, '').slice(2)}${pad2(bedIdx + 1)}${pad2(i)}`,
      receivedAt: `${recv > todayISO ? todayISO : recv}T${pad2(hh)}:${pad2(mm)}`,
    } as Sample;
  }).sort((a, b) => b.date.localeCompare(a.date));
}

/** Ricostruisce un messaggio HL7 v2.5 ORU^R01 di esempio per mostrare come arriva il dato */
export function toHl7(s: Sample, p: Patient): string {
  const ts = (s.receivedAt || s.date).replace(/[-:T]/g, '');
  const dt = s.date.replace(/-/g, '');
  const st = s.result === 'pending' ? 'P' : 'F';
  const lines = [
    `MSH|^~\\&|LIS|MICROBIOLOGIA|MICROBOARD|TI|${ts}||ORU^R01|${s.accession}|P|2.5`,
    `PID|1||${p.code}^^^OSP^MR||PAZIENTE^${p.code}||${p.sex === 'F' ? 'F' : 'M'}`,
    `PV1|1|I|TI^^${p.bed}`,
    `OBR|1|${s.accession}||${s.test}^${s.test}|||${dt}|||||||${dt}|${s.site}|||||||${ts}|||${st}`,
  ];
  let n = 1;
  if (s.result === 'pending') lines.push(`OBX|${n++}|ST|RES^Esito||In corso||||||P`);
  else if (s.result === 'neg') lines.push(`OBX|${n++}|ST|RES^Esito||Negativo${s.label ? ' - ' + s.label : ''}||||||F`);
  else {
    lines.push(`OBX|${n++}|CE|ORG^Microrganismo||${s.org}||||||F`);
    if (s.cfu) lines.push(`OBX|${n++}|NM|CFU^Carica||${s.cfu.toExponential(0)}|UFC/mL|||||F`);
    if (s.setsTot) lines.push(`OBX|${n++}|ST|SETS^Set positivi||${s.setsPos}/${s.setsTot}||||||F`);
    (s.resistanceGenes || []).forEach(g => lines.push(`OBX|${n++}|CE|GENE^Gene resistenza||${g}||||||F`));
    (s.ab || '').split('·').map(x => x.trim()).filter(Boolean).forEach(x => {
      const [drug, sir, ...rest] = x.split(' ');
      lines.push(`OBX|${n++}|ST|AST^${drug}||${sir}${rest.length ? ' ' + rest.join(' ') : ''}||||||F`);
    });
  }
  return lines.join('\n');
}

// ---- Pannelli mirati / su richiesta (dentro Laboratorio) ----
export type TargetedLabGroup =
  | 'TDM Farmaci'
  | 'Assetto marziale'
  | 'Tiroide'
  | 'Cardiaci'
  | 'Metabolismo & Nutrizione';

export interface TargetedLabPoint {
  date: string;
  value: number;
  interp: 'ok' | 'alto' | 'basso';
}

export interface TargetedLabResult {
  id: string;
  group: TargetedLabGroup;
  date: string;
  test: string;
  value: string;
  prevValue?: string;
  prevDate?: string;
  unit?: string;
  lo: number;
  hi: number;
  dec: number;
  ref: string;
  interp: 'ok' | 'alto' | 'basso';
  comment?: string;
  history: TargetedLabPoint[];
}

const TDM_DRUGS: { match: RegExp; test: string; unit: string; lo: number; hi: number; ref: string }[] = [
  { match: /vancomic/i, test: 'Vancomicina Cmin', unit: 'mg/L', lo: 15, hi: 20, ref: 'target 15–20' },
  { match: /meropen/i, test: 'Meropenem CSS', unit: 'mg/L', lo: 8, hi: 40, ref: 'target 8–40' },
  { match: /linezol/i, test: 'Linezolid Cmin', unit: 'mg/L', lo: 2, hi: 7, ref: 'target 2–7' },
  { match: /amikac/i, test: 'Amikacina Cmax', unit: 'mg/L', lo: 60, hi: 80, ref: 'target 60–80' },
  { match: /teicopl/i, test: 'Teicoplanina Cmin', unit: 'mg/L', lo: 20, hi: 40, ref: 'target 20–40' },
  { match: /voricon/i, test: 'Voriconazolo Cmin', unit: 'mg/L', lo: 1, hi: 5.5, ref: 'target 1–5.5' },
  { match: /piperac|tazob/i, test: 'Piperacillina CSS', unit: 'mg/L', lo: 32, hi: 100, ref: 'target 32–100' },
];

export function simulateTargetedLabs(p: Patient, abx: AntibioticTherapy[]): TargetedLabResult[] {
  const r = rng(seedOf(p.id + 'TARGETED'));
  const start = p.admitted && p.admitted <= todayISO ? p.admitted : todayISO;
  const span = Math.min(MAX_DAYS - 1, Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 864e5));
  const out: TargetedLabResult[] = [];
  let k = 0;
  const id = () => `${p.id}-tl-${k++}`;

  const interpOf = (v: number, lo: number, hi: number): 'ok' | 'alto' | 'basso' => (v < lo ? 'basso' : v > hi ? 'alto' : 'ok');

  // 1. TDM Farmaci (storico ogni 2 giorni dall'avvio o negli ultimi giorni)
  const drugs = abx.map(a => ({ a, d: TDM_DRUGS.find(d => d.match.test(a.drug)) })).filter(x => x.d);
  const list = drugs.length ? drugs : [{ a: null, d: TDM_DRUGS[0] }];
  for (const { a, d } of list) {
    if (!d) continue;
    const from = a
      ? Math.min(span, Math.max(0, Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date(a.startDate + 'T12:00:00').getTime()) / 864e5) - 1))
      : Math.min(span, 6);
    const history: TargetedLabPoint[] = [];
    for (let day = Math.max(0, from); day >= 0; day -= 2) {
      const val = Number((d.lo * (0.65 + r() * 0.85)).toFixed(1));
      history.push({ date: addDays(todayISO, -day), value: val, interp: interpOf(val, d.lo, d.hi) });
    }
    if (!history.length) {
      const val = Number((d.lo * (0.7 + r() * 0.7)).toFixed(1));
      history.push({ date: todayISO, value: val, interp: interpOf(val, d.lo, d.hi) });
    }
    const last = history[history.length - 1];
    const prev = history.length >= 2 ? history[history.length - 2] : undefined;
    out.push({
      id: id(),
      group: 'TDM Farmaci',
      date: last.date,
      prevDate: prev?.date,
      prevValue: prev !== undefined ? String(prev.value) : undefined,
      test: d.test,
      value: String(last.value),
      unit: d.unit,
      lo: d.lo,
      hi: d.hi,
      dec: 1,
      ref: d.ref,
      interp: last.interp,
      comment: last.interp === 'basso' ? 'Sottodosato' : last.interp === 'alto' ? 'Sovradosato' : 'In target',
      history,
    });
  }

  // Helper per esami non quotidiani con storico opzionale
  const addExam = (
    group: TargetedLabGroup,
    test: string,
    unit: string,
    lo: number,
    hi: number,
    dec: number,
    daysList: number[],
    baseVal: number,
    vol = 0.18
  ) => {
    const validDays = Array.from(new Set(daysList.map(d => Math.min(d, span)))).sort((a, b) => b - a);
    let cur = baseVal;
    const history: TargetedLabPoint[] = validDays.map((d, idx) => {
      if (idx > 0) cur = Math.max(lo * 0.25 || 0.05, cur * (1 + (r() - 0.5) * 2 * vol));
      const val = Number(cur.toFixed(dec));
      return { date: addDays(todayISO, -d), value: val, interp: interpOf(val, lo, hi) };
    });
    const last = history[history.length - 1];
    const prev = history.length >= 2 ? history[history.length - 2] : undefined;
    out.push({
      id: id(),
      group,
      date: last.date,
      prevDate: prev?.date,
      prevValue: prev !== undefined ? String(prev.value) : undefined,
      test,
      value: String(last.value),
      unit,
      lo,
      hi,
      dec,
      ref: `${lo}–${hi}`,
      interp: last.interp,
      history,
    });
  };

  // 2. Assetto marziale (1-2 dosaggi se degenza > 5 gg)
  const fe = 25 + r() * 90;
  const trf = 130 + r() * 140;
  const ferr = 120 + r() * 950;
  const tsat = (fe / (trf * 1.4)) * 100;
  const marzDays = span >= 6 ? [6, 1] : [2];
  addExam('Assetto marziale', 'Sideremia', 'µg/dL', 50, 160, 0, marzDays, fe);
  addExam('Assetto marziale', 'Transferrina', 'mg/dL', 200, 360, 0, marzDays, trf, 0.1);
  addExam('Assetto marziale', 'Ferritina', 'ng/mL', 30, 300, 0, marzDays, ferr);
  addExam('Assetto marziale', 'Sat. Transferrina', '%', 20, 50, 0, marzDays, tsat);

  // 3. Tiroide (di solito 1 dosaggio)
  addExam('Tiroide', 'TSH', 'mUI/L', 0.4, 4.0, 2, [3], 0.3 + r() * 5.2);
  addExam('Tiroide', 'fT3', 'pg/mL', 2.0, 4.4, 1, [3], 1.4 + r() * 2.4);
  addExam('Tiroide', 'fT4', 'ng/dL', 0.9, 1.7, 2, [3], 0.8 + r() * 1.0);

  // 4. Cardiaci (seriali)
  const cardDays = span >= 4 ? [5, 3, 1, 0] : [2, 0];
  addExam('Cardiaci', 'Troponina I hs', 'ng/L', 0, 19, 0, cardDays, 8 + r() * 120, 0.25);
  addExam('Cardiaci', 'NT-proBNP', 'pg/mL', 0, 300, 0, cardDays, 180 + r() * 2400, 0.2);

  // 5. Metabolismo & Nutrizione
  const nutDays = span >= 4 ? [6, 3, 0] : [2, 0];
  addExam('Metabolismo & Nutrizione', 'Albumina', 'g/dL', 3.5, 5.0, 1, nutDays, 2.2 + r() * 1.5, 0.08);
  addExam('Metabolismo & Nutrizione', 'Prealbumina', 'mg/dL', 20, 40, 0, marzDays, 10 + r() * 22, 0.12);
  addExam('Metabolismo & Nutrizione', 'Lipasi', 'U/L', 10, 60, 0, [2], 20 + r() * 110);
  addExam('Metabolismo & Nutrizione', 'Ammonio', 'µmol/L', 15, 45, 0, nutDays, 22 + r() * 48, 0.22);

  return out;
}

// ---- Esami di laboratorio infettivologici (tab separata) ----
export interface InfectiousLabResult {
  id: string;
  group: 'Marcatori fungini' | 'Sierologia e virologia' | 'Antigeni urinari';
  date: string;
  test: string;
  value: string;
  unit?: string;
  ref: string;
  interp: 'pos' | 'neg';
  comment?: string;
}

export function simulateInfectiousLab(p: Patient): InfectiousLabResult[] {
  const r = rng(seedOf(p.id + 'INFECTLAB'));
  const start = p.admitted && p.admitted <= todayISO ? p.admitted : todayISO;
  const span = Math.min(MAX_DAYS - 1, Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 864e5));
  const out: InfectiousLabResult[] = [];
  let k = 0;
  const id = () => `${p.id}-il-${k++}`;

  // Marcatori fungini
  for (let day = span; day >= 0; day -= 3 + Math.floor(r() * 2)) {
    const bdg = Math.round(20 + r() * 160);
    out.push({ id: id(), group: 'Marcatori fungini', date: addDays(todayISO, -day), test: '(1,3)-β-D-glucano', value: String(bdg), unit: 'pg/mL', ref: '< 80', interp: bdg >= 80 ? 'pos' : 'neg' });
    const gm = Number((r() * 0.9).toFixed(2));
    out.push({ id: id(), group: 'Marcatori fungini', date: addDays(todayISO, -day), test: 'Galattomannano siero', value: String(gm), unit: 'indice', ref: '< 0.5', interp: gm >= 0.5 ? 'pos' : 'neg' });
  }

  // Sierologia / virologia
  const d0 = addDays(todayISO, -span);
  const hasHiv = /hiv/i.test(`${p.code} ${p.summary} ${p.dx}`);
  out.push(
    { id: id(), group: 'Sierologia e virologia', date: d0, test: 'HIV Ab/Ag', value: hasHiv ? 'Reattivo' : 'Non reattivo', ref: 'Non reattivo', interp: hasHiv ? 'pos' : 'neg' },
    { id: id(), group: 'Sierologia e virologia', date: d0, test: 'HBsAg', value: 'Negativo', ref: 'Negativo', interp: 'neg' },
    { id: id(), group: 'Sierologia e virologia', date: d0, test: 'Anti-HCV', value: 'Negativo', ref: 'Negativo', interp: 'neg' },
    { id: id(), group: 'Sierologia e virologia', date: d0, test: 'CMV IgG / IgM', value: 'IgG pos / IgM neg', ref: '', interp: 'pos', comment: 'Pregressa infezione' },
  );
  for (let day = Math.min(span, 7); day >= 0; day -= 7) {
    const cmv = r() < 0.5 ? 0 : Math.round(200 + r() * 3000);
    out.push({ id: id(), group: 'Sierologia e virologia', date: addDays(todayISO, -day), test: 'CMV-DNA plasma', value: cmv ? String(cmv) : 'Non rilevato', unit: cmv ? 'UI/mL' : undefined, ref: 'Non rilevato', interp: cmv ? 'pos' : 'neg' });
  }

  // Antigeni urinari
  const pneuPos = r() < 0.3;
  out.push(
    { id: id(), group: 'Antigeni urinari', date: d0, test: 'Ag urinario Legionella', value: 'Negativo', ref: 'Negativo', interp: 'neg' },
    { id: id(), group: 'Antigeni urinari', date: d0, test: 'Ag urinario Pneumococco', value: pneuPos ? 'Positivo' : 'Negativo', ref: 'Negativo', interp: pneuPos ? 'pos' : 'neg' },
  );

  return out.sort((a, b) => b.date.localeCompare(a.date));
}
