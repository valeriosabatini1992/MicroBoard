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
