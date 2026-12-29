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
  accession: string;
  date: string;
  validatedAt: string;
  modality: 'RX' | 'TC' | 'ECO' | 'RM';
  exam: string;
  status: 'refertato' | 'in attesa';
  radiologist: string;
  indication: string;
  technique: string;
  summary: string;     // sintesi breve mostrata a riga chiusa
  fullReport: string;  // referto integrale importato dal RIS mostrato all'apertura
}

const RAD_TEMPLATES: Omit<RadReport, 'id' | 'accession' | 'date' | 'validatedAt' | 'status' | 'radiologist'>[] = [
  {
    modality: 'RX',
    exam: 'RX torace a letto (AP)',
    indication: 'Controllo posizionamento presidi e valutazione parenchima polmonare all\'ingresso in T.I.',
    technique: 'Esame radiografico del torace eseguito al letto del paziente in decubito supino, proiezione antero-posteriore.',
    summary: 'Addensamento basale dx (focolaio flogistico). Presidi in sede.',
    fullReport: `PRESIDI: Tubo endotracheale con estremità distale proiettata a circa 4 cm dalla carena tracheale. Catetere venoso centrale con accesso giugulare interno destro e punta nel tratto distale della vena cava superiore, in prossimità della giunzione cavo-atriale. Sondino naso-gastrico con apice in sede sottodiaframmatica (stomaco).\n\nPARENCHIMA E PLEURA: Campi polmonari discretamente espansi. Si osserva sfumato addensamento parenchimale a limiti mal definiti in sede basale destra, compatibile in prima ipotesi con focolaio broncopneumonico. Accentuazione diffusa della trama broncovasale perilare bilaterale. Modesto versamento pleurico bilaterale, più evidente a destra, con obliterazione del seno costo-frenico. Non falde di pneumotorace apprezzabili nei limiti della metodica supina.\n\nMEDIASTINO: Ombra cardio-mediastinica nei limiti volumetrici in relazione alla proiezione antero-posteriore. Non slargamento del peduncolo vascolare.\n\nCONCLUSIONI: Addensamento parenchimale basale destro compatibile con focolaio flogistico; modesto versamento pleurico bilaterale. Presidi regolarmente posizionati.`,
  },
  {
    modality: 'RX',
    exam: 'RX torace a letto (AP)',
    indication: 'Rivalutazione radiologica in corso di terapia antibiotica.',
    technique: 'Radiogramma toracico al letto in proiezione antero-posteriore, confrontato con il precedente.',
    summary: 'Riduzione addensamento basale dx; quadro in miglioramento.',
    fullReport: `CONFRONTO CON PRECEDENTE: Rispetto al controllo radiografico precedente, si apprezza apprezzabile riduzione di estensione e densità dell'addensamento parenchimale basale destro, con migliore areazione del campo polmonare inferiore omolaterale.\n\nPARENCHIMA E PLEURA: Non comparsa di nuovi focolai addensativi nei restanti campi polmonari. Sostanzialmente invariato il modesto versamento pleurico basale bilaterale. Non segni radiografici di pneumotorace.\n\nPRESIDI E MEDIASTINO: Invariata la posizione del tubo endotracheale, del CVC destro e del sondino naso-gastrico. Profilo cardio-mediastinico immodificato.\n\nCONCLUSIONI: Quadro radiologico toracico in netto miglioramento rispetto al precedente.`,
  },
  {
    modality: 'RX',
    exam: 'RX torace a letto (AP)',
    indication: 'Peggioramento scambi respiratori e rialzo febbrile; sospetta VAP.',
    technique: 'Radiogramma del torace al letto del paziente in decubito supino (AP), confrontato con controllo precedente.',
    summary: 'Nuova opacità retrocardiaca sx: sospetta VAP.',
    fullReport: `CONFRONTO CON PRECEDENTE: Rispetto al precedente esame, si rileva comparsa di nuova opacità parenchimale a carattere addensativo in sede basale retrocardiaca sinistra, con parziale mascheramento del profilo emidiaframmatico omolaterale.\n\nPARENCHIMA E PLEURA: Accentuazione della trama interstiziale perilare ed ilo-periferica bilateralmente, con lieve redistribuzione del circolo polmonare. Discreto versamento pleurico basale sinistro, stabile il versamento a destra. Non evidenti falde di pneumotorace.\n\nPRESIDI E MEDIASTINO: Presidi endovascolari ed endotracheali invariati. Ombra cardiaca ai limiti superiori della norma.\n\nCONCLUSIONI: Comparsa di addensamento basale retrocardiaco sinistro con versamento pleurico consensuale; quadro da correlare con i dati clinico-laboratoristici (sospetta polmonite associata a ventilatore).`,
  },
  {
    modality: 'TC',
    exam: 'TC torace senza mdc',
    indication: 'Insufficienza respiratoria ipossiemica persistente; bilancio parenchimale e pleurico.',
    technique: 'Esame eseguito con tecnica spirale volumetrica ad alta risoluzione del torace senza somministrazione di mezzo di contrasto e.v., con ricostruzioni multiplanari (MPR).',
    summary: 'Consolidazioni declivi bilaterali (dx > sx); versamento pleurico.',
    fullReport: `PARENCHIMA POLMONARE: Estese aree di consolidazione parenchimale in sede declive postero-basale bilaterale, più ampie a destra (segmenti basali del lobo inferiore), con presenza di broncogramma aereo nel contesto, riferibili a combinazione di componente atelettasica declive e flogistica. Diffuse aree a vetro smerigliato (ground-glass) nei lobi superiori e nel lobo medio. Non lesioni escavate né ascessi polmonari. Vie aeree principali pervie fino ai rami segmentari, con quota di secrezioni endoluminali nel bronco principale destro.\n\nPLEURA: Versamento pleurico bilaterale di grado moderato a destra (spessore max 3,2 cm) e lieve a sinistra (1,6 cm), privo di ispessimenti pleurici significativi. Non pneumotorace.\n\nMEDIASTINO: Non significative linfoadenomegalie ilo-mediastiniche con asse corto patologico. Non versamento pericardico. Aorta toracica di calibro regolare con lieve ateromasia calcifica.\n\nCONCLUSIONI: Consolidazioni parenchimali declivi bilaterali con broncogramma aereo (prevalenti a destra) e aree ground-glass diffuse; versamento pleurico bilaterale moderato a destra. Non pneumotorace né raccolte ascessuali.`,
  },
  {
    modality: 'TC',
    exam: 'TC addome con mdc',
    indication: 'Ricerca focolaio settico addominale in paziente con indici di flogosi persistentemente elevati.',
    technique: 'Acquisizione volumetrica addome completo in fase basale, arteriosa e portale dopo somministrazione e.v. di 110 mL di mdc iodato non ionico (350 mgI/mL).',
    summary: 'Non raccolte né focolai settici endoaddominali.',
    fullReport: `FEGATO E VIE BILIARI: Fegato di dimensioni regolari, a margini lisci e densità parenchimale omogenea, esente da lesioni focali o raccolte ascessuali. Vie biliari intra- ed extraepatiche non dilatate. Colecisti normodistesa, alitiasica, con pareti non ispessite e assenza di fluido pericolecistico.\n\nPANCREAS, MILZA, RENI: Pancreas di morfologia e impregnazione regolari, senza raccolte peripancreatiche. Milza omogenea, nei limiti. Reni in sede, normofunzionanti, con regolare eliminazione del mdc; non dilatazione delle cavità calico-pieliche né segni di pielonefrite focale. Surreni indenni.\n\nTRATTO GASTROINTESTINALE E PERITONEO: Anse intestinali non dilatate, con pareti regolarmente vascolarizzate; non segni di perforazione (assenza di aria libera endoperitoneale). Non raccolte fluide organizzate né ascessi in sede addominale o pelvica; minima falda fluida libera nel cavo di Douglas.\n\nVASI: Aorta addominale e vasi mesenterici pervi.\n\nCONCLUSIONI: Non evidenza di raccolte fluide, ascessi o altri focolai settici endoaddominali. Non aria libera né sofferenza ischemica intestinale.`,
  },
  {
    modality: 'ECO',
    exam: 'Ecografia torace',
    indication: 'Valutazione quantitativa del versamento pleurico destro in vista di eventuale toracentesi.',
    technique: 'Esame ecografico toracico eseguito al letto del paziente con sonda convex (3,5 MHz) e lineare (10 MHz) in scansioni intercostali anteriori, laterali e posteriori.',
    summary: 'Versamento pleurico dx 3 cm non saccato; sindrome interstiziale.',
    fullReport: `EMITORACE DESTRO: In sede basale postero-laterale si rileva versamento pleurico libero, anecogeno, privo di tralci fibrinici o concamerazioni, con distanza massima interpleurica di circa 3,0 cm (volume stimato ~450–500 mL). Parenchima polmonare adiacente parzialmente atelettasico con segni di consolidamento subpleurico.\n\nEMITORACE SINISTRO: Minima falda di versamento pleurico basale (< 1 cm), non drenabile. Diffusa presenza di linee B coalescenti nei campi medio-basali bilateralmente, compatibile con sindrome alveolo-interstiziale. Sliding pleurico conservato bilateralmente nei campi anteriori (assenza di pneumotorace).\n\nCONCLUSIONI: Versamento pleurico destro libero, anecogeno, di entità moderata (spessore max 3 cm), tecnicamente accessibile a toracentesi ecoguidata; sindrome interstiziale bilaterale.`,
  },
  {
    modality: 'TC',
    exam: 'TC encefalo senza mdc',
    indication: 'Mancato risveglio alla sospensione della sedazione; esclusione eventi acuti.',
    technique: 'Acquisizione volumetrica cranio-encefalica senza somministrazione di mezzo di contrasto e.v., ricostruzioni assiali e coronali per parenchima e osso.',
    summary: 'Nessuna lesione emorragica o ischemica acuta.',
    fullReport: `PARENCHIMA ENCEFALICO: Non si documentano raccolte ematiche acute intra- o extra-assiali in sede sovra- né sottotentoriale. Normale differenziazione cortico-sottocorticale; non aree ipodense riferibili con certezza a lesioni ischemiche acute nei limiti della metodica TC basale.\n\nSISTEMA VENTRICOLARE E CISTERNE: Sistema ventricolare in asse rispetto alla linea mediana, di morfologia e dimensioni regolari per età. Cisterne della base e solchi corticali ben rappresentati, senza segni di ipertensione endocranica né erniazioni.\n\nSTRUTTURE OSSEE E SENI: Teca cranica indenne. Lieve ispessimento mucoso dei seni mascellari; celle mastoidee normopneumatizzate.\n\nCONCLUSIONI: Esame TC encefalo privo di alterazioni acute emorragiche o espansive. Strutture mediane in asse.`,
  },
];
const RADIOLOGISTS = ['Dr. M. Bianchi', 'Dr.ssa E. Rossi', 'Dr. L. Verdi', 'Dr.ssa C. Neri'];

export function simulateRadiology(p: Patient): RadReport[] {
  const r = rng(seedOf(p.id + 'RIS'));
  const start = p.admitted && p.admitted <= todayISO ? p.admitted : todayISO;
  const span = Math.min(MAX_DAYS - 1, Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 864e5));
  const reps: RadReport[] = [];
  let day = span;
  let i = 0;
  while (day >= 0) {
    const tpl = i === 0 ? RAD_TEMPLATES[0] : RAD_TEMPLATES[1 + Math.floor(r() * (RAD_TEMPLATES.length - 1))];
    const dt = addDays(todayISO, -day);
    const hh = String(8 + Math.floor(r() * 11)).padStart(2, '0');
    const mm = String(Math.floor(r() * 60)).padStart(2, '0');
    reps.push({
      id: `${p.id}-rad-${i}`,
      accession: `RIS${dt.replace(/-/g, '').slice(2)}${String(100 + Math.floor(r() * 899))}`,
      date: dt,
      validatedAt: `${dt} ${hh}:${mm}`,
      status: 'refertato',
      radiologist: RADIOLOGISTS[Math.floor(r() * RADIOLOGISTS.length)],
      ...tpl,
    });
    day -= 2 + Math.floor(r() * 2);
    i++;
  }
  if (r() < 0.6) {
    reps.push({
      id: `${p.id}-rad-pend`,
      accession: `RIS${todayISO.replace(/-/g, '').slice(2)}999`,
      date: todayISO,
      validatedAt: '',
      modality: 'RX',
      exam: 'RX torace a letto (AP)',
      status: 'in attesa',
      radiologist: '',
      indication: 'Controllo giornaliero al letto.',
      technique: '',
      summary: 'Esame eseguito · in attesa di referto RIS',
      fullReport: '',
    });
  }
  return reps.sort((a, b) => b.date.localeCompare(a.date));
}

// ---- Microbiologia (LIS) ----
import type { Sample, AntibioticTherapy } from './types';

/** Letti per cui la microbiologia viene mostrata come flusso LIS simulato (tutti i letti 1–14) */
export const LIS_MICRO_BEDS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14'];
export const isLisMicroBed = (bed: number | string) => LIS_MICRO_BEDS.includes(String(bed));

type MicroTpl = Partial<Sample> & { day: number; site: string; test: string };

const MICRO_POOL: MicroTpl[][] = [
  // sempre presenti: screening all'ingresso (emocolture distinte VP e CVC + tamponi)
  [
    { day: 0, site: 'Emocoltura da VP', bloodDrawSite: 'Vena periferica', test: 'Colturale', result: 'neg', setsPos: 0, setsTot: 2, label: 'Ingresso · Vena periferica' },
    { day: 0, site: 'Emocoltura da CVC', bloodDrawSite: 'Catetere (CVC)', test: 'Colturale', result: 'neg', setsPos: 0, setsTot: 2, label: 'Ingresso · Catetere venoso centrale' },
    { day: 0, site: 'Tampone rettale', test: 'Colturale', result: 'neg', label: 'Sorveglianza CRE' },
  ],
  // scenario A: VAP da Klebsiella KPC + emocolture di controllo distinte
  [
    { day: 3, site: 'BAL', test: 'PCR multiplex', result: 'pos', org: 'Klebsiella pneumoniae', resistanceGenes: ['KPC'], mdro: 'CRE (KPC)', label: 'Pannello polmonite' },
    { day: 3, site: 'BAL', test: 'Colturale', result: 'pos', org: 'Klebsiella pneumoniae', cfu: 1e6, mdro: 'CRE (KPC)', resistanceGenes: ['KPC'], ab: 'Ceftazidime-avibactam S · Meropenem R · Colistina S · Amikacina S', proposal: { cat: 'sig', reason: 'Carica ≥10⁴ UFC/mL su BAL con quadro clinico-radiologico compatibile' } },
    { day: 4, site: 'Tampone rettale', test: 'Colturale', result: 'pos', org: 'Klebsiella pneumoniae', mdro: 'CRE (KPC)', resistanceGenes: ['KPC'], proposal: { cat: 'col', reason: 'Isolamento da tampone di sorveglianza' }, label: 'Sorveglianza CRE' },
  ],
  // scenario B: CRBSI da S. aureus (emocoltura CVC positiva prima della VP — DTP +6h)
  [
    { day: 2, site: 'Emocoltura da CVC', bloodDrawSite: 'Catetere (CVC)', test: 'Colturale', result: 'pos', org: 'Staphylococcus aureus', setsPos: 2, setsTot: 2, mdro: '', ab: 'Oxacillina S · Cefazolina S · Vancomicina S (MIC 1)', label: 'TTP 7h (DTP +6h vs VP)', proposal: { cat: 'sig', reason: 'S. aureus da CVC con TTP anticipato di 6h rispetto a VP: batteriemia da catetere (CRBSI)' } },
    { day: 2, site: 'Emocoltura da VP', bloodDrawSite: 'Vena periferica', test: 'Colturale', result: 'pos', org: 'Staphylococcus aureus', setsPos: 2, setsTot: 2, mdro: '', ab: 'Oxacillina S · Cefazolina S · Vancomicina S (MIC 1)', label: 'TTP 13h', proposal: { cat: 'sig', reason: 'S. aureus in emocoltura periferica: sempre significativo' } },
    { day: 4, site: 'Emocoltura da VP', bloodDrawSite: 'Vena periferica', test: 'Colturale', result: 'neg', setsPos: 0, setsTot: 2, label: 'Controllo negativizzazione VP' },
    { day: 4, site: 'Emocoltura da CVC', bloodDrawSite: 'Catetere (CVC)', test: 'Colturale', result: 'neg', setsPos: 0, setsTot: 2, label: 'Controllo negativizzazione CVC' },
  ],
  // scenario C: contaminante su VP (1/2 set) con CVC negativo + candiduria
  [
    { day: 2, site: 'Emocoltura da VP', bloodDrawSite: 'Vena periferica', test: 'Colturale', result: 'pos', org: 'Staphylococcus epidermidis', setsPos: 1, setsTot: 2, mdro: '', label: '1/2 flaconi · TTP 28h', proposal: { cat: 'con', reason: 'Stafilococco coagulasi-negativo (commensale cutaneo) in 1 set da VP con CVC negativo: probabile contaminante' } },
    { day: 2, site: 'Emocoltura da CVC', bloodDrawSite: 'Catetere (CVC)', test: 'Colturale', result: 'neg', setsPos: 0, setsTot: 2, label: 'Negativa (concordante con contaminazione VP)' },
    { day: 3, site: 'Urine', test: 'Colturale', result: 'pos', org: 'Candida albicans', cfu: 1e4, mdro: '', proposal: { cat: 'col', reason: 'Candiduria in paziente con catetere vescicale' } },
  ],
  // scenario D: batteriemia da E. coli ESBL concordante VP + CVC
  [
    { day: 2, site: 'Emocoltura da VP', bloodDrawSite: 'Vena periferica', test: 'Colturale', result: 'pos', org: 'Escherichia coli', setsPos: 2, setsTot: 2, mdro: 'ESBL', ab: 'Meropenem S · Piperacillina/Tazobactam I · Ceftriaxone R · Amikacina S', label: 'TTP 10h', proposal: { cat: 'sig', reason: 'E. coli ESBL in 2/2 set da vena periferica: batteriemia significativa' } },
    { day: 2, site: 'Emocoltura da CVC', bloodDrawSite: 'Catetere (CVC)', test: 'Colturale', result: 'pos', org: 'Escherichia coli', setsPos: 2, setsTot: 2, mdro: 'ESBL', ab: 'Meropenem S · Piperacillina/Tazobactam I · Ceftriaxone R · Amikacina S', label: 'TTP 11h (non CRBSI)', proposal: { cat: 'sig', reason: 'E. coli ESBL concordante da CVC (TTP analogo a VP: origine non da catetere)' } },
  ],
];

const MICRO_PENDING: MicroTpl[][] = [
  [
    { day: 99, site: 'Emocoltura da VP', bloodDrawSite: 'Vena periferica', test: 'Colturale', result: 'pending', label: 'In incubazione (VP)' },
    { day: 99, site: 'Emocoltura da CVC', bloodDrawSite: 'Catetere (CVC)', test: 'Colturale', result: 'pending', label: 'In incubazione (CVC)' },
  ],
  [
    { day: 99, site: 'BAL', test: 'Colturale', result: 'pending', label: 'In corso' },
  ],
];

const pad2 = (n: number) => String(n).padStart(2, '0');

export function simulateLisMicro(p: Patient): Sample[] {
  const r = rng(seedOf(p.id + 'MICRO'));
  const start = p.admitted && p.admitted <= todayISO ? p.admitted : todayISO;
  const span = Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 864e5);
  const bedIdx = Math.max(0, LIS_MICRO_BEDS.indexOf(String(p.bed)));
  const pendingPack = MICRO_PENDING[Math.floor(r() * MICRO_PENDING.length)];
  const tpls = [...MICRO_POOL[0], ...MICRO_POOL[1 + (bedIdx % 4)], ...pendingPack];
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

// ---- Emogasanalisi (EGA) seriali giornalieri ----
export interface EgaSample {
  id: string;
  date: string;       // YYYY-MM-DD
  time: string;       // HH:MM
  datetime: string;   // YYYY-MM-DDTHH:MM
  type: 'Art' | 'Ven';
  fio2: number;       // es. 40 (%)
  pf: number;         // PaO2 / (FiO2/100)
  ph: number;
  pco2: number;       // mmHg
  po2: number;        // mmHg
  hco3: number;       // mmol/L
  be: number;         // mmol/L
  lac: number;        // mmol/L
  k: number;          // mmol/L
  glu: number;        // mg/dL
  hb: number;         // g/dL
}

const EGA_SLOTS = ['06:15', '11:30', '16:45', '21:30'];

export function simulateEga(p: Patient): EgaSample[] {
  const r = rng(seedOf(p.id + 'EGA'));
  const start = p.admitted && p.admitted <= todayISO ? p.admitted : todayISO;
  const span = Math.min(9, Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 864e5));

  // traiettoria clinica di base per il paziente
  const worsening = r() < 0.28;
  let pf = 130 + r() * 140;      // es. 130–270 mmHg
  let fio2 = pf < 180 ? 60 : pf < 240 ? 50 : 40;
  let ph = 7.28 + r() * 0.14;
  let pco2 = 34 + r() * 18;
  let be = -6 + r() * 8;
  let lac = 1.0 + r() * 3.2;
  let k = 3.6 + r() * 1.3;
  let glu = 105 + r() * 85;
  let hb = 8.4 + r() * 3.4;

  const out: EgaSample[] = [];
  let idx = 0;

  for (let day = span; day >= 0; day--) {
    const dt = addDays(todayISO, -day);
    // Oggi mostriamo 3 prelievi (fino al pomeriggio), negli altri giorni 3 o 4
    const count = day === 0 ? 3 : (r() < 0.55 ? 4 : 3);
    const slots = EGA_SLOTS.slice(0, count);
    for (const time of slots) {
      // evoluzione graduale tra un prelievo e l'altro
      const pfDrift = worsening ? -4 : 6;
      pf = Math.max(70, Math.min(460, pf + pfDrift + (r() - 0.5) * 26));
      fio2 = pf < 130 ? 70 : pf < 180 ? 60 : pf < 240 ? 50 : pf < 310 ? 40 : 30;
      const po2 = Math.max(52, Math.round(pf * (fio2 / 100)));
      const calcPf = Math.round(po2 / (fio2 / 100));

      ph = Math.max(7.12, Math.min(7.56, ph + (7.40 - ph) * (worsening ? 0.04 : 0.14) + (r() - 0.5) * 0.04));
      pco2 = Math.max(24, Math.min(72, pco2 + (40 - pco2) * 0.1 + (r() - 0.5) * 5));
      be = Math.max(-14, Math.min(10, be + (0 - be) * (worsening ? 0.02 : 0.12) + (r() - 0.5) * 1.8));
      const hco3 = Math.max(10, Math.min(38, 24 + be * 0.85 + (pco2 - 40) * 0.1));
      lac = Math.max(0.5, Math.min(9.5, lac + (worsening ? 0.12 : -0.18) + (r() - 0.5) * 0.6));
      k = Math.max(2.7, Math.min(6.4, k + (4.1 - k) * 0.15 + (r() - 0.5) * 0.4));
      glu = Math.max(65, Math.min(280, glu + (130 - glu) * 0.12 + (r() - 0.5) * 28));
      hb = Math.max(6.8, Math.min(15.5, hb + (r() - 0.5) * 0.4));

      out.push({
        id: `${p.id}-ega-${idx++}`,
        date: dt,
        time,
        datetime: `${dt}T${time}`,
        type: 'Art',
        fio2,
        pf: calcPf,
        ph: Number(ph.toFixed(2)),
        pco2: Number(pco2.toFixed(1)),
        po2,
        hco3: Number(hco3.toFixed(1)),
        be: Number(be.toFixed(1)),
        lac: Number(lac.toFixed(1)),
        k: Number(k.toFixed(1)),
        glu: Math.round(glu),
        hb: Number(hb.toFixed(1)),
      });
    }
  }

  return out; // ordine cronologico crescente (comodo per il trend)
}

// ---- Anamnesi (Remota / Prossima) e SBAR realistiche per i pazienti DEMO (letti 1-5) ----
import type { HandoverSbar } from './types';

export interface DemoNarrative {
  pmhx: string;
  hpi: string;
  sbar: HandoverSbar;
}

const DEMO_BEDS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14'];

export function isDemoNarrativePatient(p: Patient): boolean {
  return Boolean(p.isDemo) || DEMO_BEDS.includes(String(p.bed));
}

export function getDemoNarrative(p: Patient, _abx: AntibioticTherapy[]): DemoNarrative | null {
  if (!isDemoNarrativePatient(p)) return null;

  const egas = simulateEga(p);
  const lastEga = egas[egas.length - 1];
  const labs = simulateLabs(p);
  const lastOf = (k: string) => {
    const arr = labs[k];
    return arr?.[arr.length - 1]?.value;
  };
  const prevOf = (k: string) => {
    const arr = labs[k];
    return arr && arr.length >= 2 ? arr[arr.length - 2].value : undefined;
  };

  const pcr = lastOf('PCR');
  const pcrPrev = prevOf('PCR');
  const pf = lastEga?.pf;
  const lac = lastEga?.lac;
  const los = Math.max(1, Math.round((new Date(todayISO + 'T12:00:00').getTime() - new Date((p.admitted || todayISO) + 'T12:00:00').getTime()) / 864e5));

  const pcrTrend =
    pcr !== undefined && pcrPrev !== undefined
      ? pcr < pcrPrev * 0.92
        ? 'flogosi in calo'
        : pcr > pcrPrev * 1.08
        ? 'flogosi in rialzo'
        : 'flogosi stazionaria'
      : 'flogosi da monitorare';

  const rads = simulateRadiology(p).filter(r => r.status === 'refertato');
  const lastRad = rads[0];

  const text = `${p.summary} ${p.dx}`.toLowerCase();
  const severity: HandoverSbar['severity'] =
    (pf !== undefined && pf < 180) || (lac !== undefined && lac >= 3.5)
      ? 'instabile'
      : (pf !== undefined && pf < 280) || (pcr !== undefined && pcr > 10)
      ? 'osservare'
      : 'stabile';

  // Scenari clinici SBAR canonici (zero duplicazione di numeri KPI o liste farmaci)
  if (text.includes('meningit')) {
    return {
      pmhx: 'Ipertensione arteriosa in terapia con ACE-inibitore, otite media cronica ricorrente, ex-fumatore (20 pack-years). Allergia nota a penicilline (rash cutaneo). Autonomia basale completa (Barthel 100).',
      hpi: 'Accesso in PS per febbre elevata (39.4 °C), cefalea nucale e rapido decadimento neurologico (GCS 9). TC encefalo basale negativa per lesioni acute; rachicentesi con liquor torbido. Ricoverato in TI per protezione vie aeree e terapia mirata.',
      sbar: {
        severity,
        situation: `Uomo ${p.age}a, ${los}ª giornata di TI per meningite pneumococcica, quadro complessivamente stabile in progressivo miglioramento.`,
        background: `Esordio acuto con coma febbrile e liquor purulento; avviata terapia mirata e protezione vie aeree all'ingresso. Decorso finora privo di complicanze emodinamiche.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
        assessment: `Neuro: risvegliabile a finestra di sedazione, senza nuovi deficit focali. Resp: ${p.airway ? `in ${p.airway}, scambi buoni` : 'respiro spontaneo con O₂-terapia a bassi flussi, scambi ottimali'}. Emo: stabile senza amine. Renale: diuresi conservata. Infettivo: apiretico da 36h, ${pcrTrend}; colonizzazione rettale KPC da sorvegliare.`,
        recommendation: `☐ Finestra di sedazione al mattino per valutazione GCS e focalità\n☐ Verificare TDM antibiotico e adeguare posologia sul filtrato renale\n📅 ${addDays(todayISO, 2).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 10:30 TC encefalo di controllo\nSe picco febbrile > 38.5 °C o calo scambi: eseguire BAL + emocolture e rivalutare copertura su KPC`,
        updatedAt: `${todayISO} 08:00`,
      },
    };
  }

  if (text.includes('encefalit')) {
    return {
      pmhx: 'Tiroidite di Hashimoto in terapia con levotiroxina, dislipidemia in statina. Non diabete né cardiopatia nota. Nessuna allergia farmacologica riferita.',
      hpi: 'Comparsa progressiva di stato confusionale, afasia e crisi comiziali subentranti precedute da febbricola. EEG con rallentamento focale temporale; liquor con linfocitosi e iperproteinorrachia. Trasferito in TI per monitoraggio neurologico.',
      sbar: {
        severity,
        situation: `${p.sex === 'F' ? 'Donna' : 'Uomo'} ${p.age}a, ${los}ª giornata di TI per encefalite acuta, stazionaria sotto monitoraggio neurologico.`,
        background: `Crisi comiziali controllate dopo carico antiepilettico all'ingresso. Decorso complicato da episodio batteriemico già in trattamento mirato.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
        assessment: `Neuro: assenza di nuove crisi nelle ultime 24h, stato di coscienza lievemente soporoso. Resp: ${p.airway ? `in ${p.airway}, secrezioni scarse` : 'respiro spontaneo valido'}. Emo: normotesa senza amine. Renale: bilancio in pari. Infettivo: picco febbrile 38.4 °C nel turno precedente (emocolture in corso), ${pcrTrend}.`,
        recommendation: `☐ Controllo EEG di rivalutazione e dosaggio livelli antiepilettici\n☐ Rivalutare rimozione/sostituzione presidi vascolari se persistenza febbre\n📅 ${addDays(todayISO, 1).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 09:30 EEG di controllo\nSe ricomparsa clonie o desaturazione: bolo benzodiazepina + EGA urgente`,
        updatedAt: `${todayISO} 08:00`,
      },
    };
  }

  if (text.includes('vap') || text.includes('polmonit') || text.includes('pseudomonas')) {
    return {
      pmhx: 'BPCO moderata (GOLD II) in terapia inalatoria LABA/LAMA, ipertensione arteriosa, diabete mellito tipo 2 in metformina, pregressa cardiopatia ischemica con stenting coronarico (2021).',
      hpi: 'Ricoverato per insufficienza respiratoria acuta ipossiemica con necessità di IOT e ventilazione meccanica invasiva. Nel decorso comparsa di secrezioni purulente e addensamento polmonare compatibile con VAP.',
      sbar: {
        severity,
        situation: `${p.sex === 'F' ? 'Donna' : 'Uomo'} ${p.age}a, ${los}ª giornata di TI per polmonite associata a ventilatore (VAP), in ventilazione meccanica protettiva.`,
        background: `Intubazione all'ingresso per ipossiemia severa; comparsa di VAP in 6ª giornata con isolamento di patogeno multiresistente.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
        assessment: `Neuro: sedazione leggera (RASS -1/-2), risvegliabile. Resp: in ${p.airway || 'IOT'} con secrezioni tracheali moderate, tolleranza allo svezzamento da testare. Emo: stabile senza supporto vasopressorio. Renale: diuresi valida con diuretico a basse dosi. Infettivo: febbricola serale (37.9 °C), ${pcrTrend}.`,
        recommendation: `☐ Trial di respiro spontaneo (SBT) al mattino se scambi stabili\n☐ Mantenere bilancio idrico negativo (-500 mL) e fisioterapia respiratoria\n📅 ${addDays(todayISO, 1).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 11:00 Broncoscopia + BAL di controllo\nSe picco febbrile > 38.5 °C o instabilità emodinamica: ripetere emocolture e rivalutare terapia`,
        updatedAt: `${todayISO} 08:00`,
      },
    };
  }

  if (text.includes('colangit') || text.includes('biliar')) {
    return {
      pmhx: 'Colelitiasi nota, diabete mellito tipo 2 in terapia orale, ipertensione arteriosa, pregressa fibrillazione atriale parossistica.',
      hpi: 'Accesso in PS per dolore in ipocondrio destro, ittero ingravescente e febbre con brivido. Sottoposto a ERCP con sfinterotomia e posizionamento di stent biliare; successivo sviluppo di shock settico con necessità di ricovero in TI.',
      sbar: {
        severity,
        situation: `Uomo ${p.age}a, ${los}ª giornata di TI per shock settico da colangite acuta post-ERCP, in progressivo svezzamento dalle amine.`,
        background: `Drenaggio biliare eseguito all'ingresso con buona decompressione; emocolture da VP e CVC positive per E. coli ESBL con escalation mirata.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
        assessment: `Neuro: sedazione leggera, risvegliabile. Resp: in ${p.airway || 'IOT'} con buoni scambi. Emo: noradrenalina in scalaggio a basse dosi. Renale: diuresi ripresa validamente. Infettivo: apiretico da 24h, ${pcrTrend}.`,
        recommendation: `☐ Completare svezzamento da noradrenalina e valutare estubazione\n☐ Controllo indici di colestasi e funzionalità epatica il ${addDays(todayISO, 1).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} mattina\n📅 ${addDays(todayISO, 1).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 10:00 Ecografia vie biliari di controllo\nSe ripresa ipotensione o ittero in rialzo: rivalutare pervietà stent biliare`,
        updatedAt: `${todayISO} 08:00`,
      },
    };
  }

  if (text.includes('ards') || text.includes('influenza')) {
    return {
      pmhx: 'Asma lieve intermittente, obesità di I grado (BMI 31). Non fumatrice, non cardiopatie note.',
      hpi: 'Sindrome influenzale esordita 5 giorni prima con rapido peggioramento della dispnea e desaturazione refrattaria ad HFNC. Tampone molecolare positivo per Influenza A (H1N1); intubata per ARDS severa con necessità di cicli di pronazione.',
      sbar: {
        severity,
        situation: `Donna ${p.age}a, ${los}ª giornata di TI per ARDS severa da Influenza A (H1N1), in ventilazione protettiva con lento miglioramento degli scambi.`,
        background: `Eseguiti 2 cicli di pronazione nei primi giorni con buona risposta ossigenativa; in isolamento droplet.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
        assessment: `Neuro: sedata e curarizzata solo in fase acuta, ora RASS -2 senza curaro. Resp: in ${p.airway || 'IOT'}, compliance polmonare in lieve miglioramento, secrezioni chiare. Emo: stabile senza amine. Renale: bilancio negativo mirato. Infettivo: febbricola serale, ${pcrTrend}.`,
        recommendation: `☐ Mantenere strategia protettiva (Vt 6 mL/kg) e bilancio idrico negativo\n☐ Rivalutare necessità di nuovo ciclo di pronazione se P/F < 150\n📅 ${addDays(todayISO, 2).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 09:00 RX torace di controllo\nSe peggioramento secrezioni o picco febbrile: eseguire BAL per esclusione sovrainfezione`,
        updatedAt: `${todayISO} 08:00`,
      },
    };
  }

  if (text.includes('trauma cranic') || text.includes('esa')) {
    return {
      pmhx: 'Anamnesi remota sostanzialmente muta, sportivo, nessuna terapia domiciliare né allergie note.',
      hpi: 'Incidente stradale ad alta energia con trauma cranico grave (GCS 6 sul posto) e piccola ESA traumatica frontale. Intubato sul territorio, posizionato catetere intraparenchimale per monitoraggio PIC.',
      sbar: {
        severity,
        situation: `Uomo ${p.age}a, ${los}ª giornata di TI per trauma cranico grave con monitoraggio PIC, neuro-stabile senza picchi ipertensivi.`,
        background: `PIC costantemente < 15 mmHg nelle ultime 48h con CPP > 65 mmHg; TC di controllo stabile senza espansione emorragica.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
        assessment: `Neuro: pupille isocoriche fotoreagenti, PIC nella norma in sedazione modulabile. Resp: in ${p.airway || 'IOT'}, scambi normali. Emo: stabile con obiettivo PAM > 75 mmHg. Renale: normodiuretico, sodiemia controllata. Infettivo: apiretico, ${pcrTrend}.`,
        recommendation: `☐ Mantenere normocapnia, normotermia e testata letto a 30°\n☐ Discutere con neurochirurgo rimozione catetere PIC se stabile 48h\n📅 ${addDays(todayISO, 1).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 11:30 Consulenza neurochirurgica + TC encefalo\nSe PIC > 20 mmHg per > 5 min: approfondire sedazione + bolo salina ipertonica`,
        updatedAt: `${todayISO} 08:00`,
      },
    };
  }

  if (text.includes('pancreatit')) {
    return {
      pmhx: 'Dislipidemia mista, ipertensione arteriosa, pregressa litiasi biliare. Allergia nota a FANS.',
      hpi: 'Pancreatite acuta severa biliare complicata in 2ª settimana da raccolte necrotiche infette; posizionato drenaggio percutaneo retroperitoneale ecoguidato e avviata terapia antibiotica ad ampio spettro.',
      sbar: {
        severity,
        situation: `Uomo ${p.age}a, ${los}ª giornata di TI per pancreatite acuta necrotizzante infetta, in fase di stabilizzazione con drenaggio percutaneo.`,
        background: `Tracheostomizzato per svezzamento prolungato; drenaggio retroperitoneale funzionante con lavaggi programmati.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
        assessment: `Neuro: vigile e collaborante durante le pause di sedazione. Resp: in ${p.airway || 'TRK'} in supporto ventilatorio moderato. Emo: stabile, non amine. Addome: disteso ma trattabile, nutrizione enterale su SNG ben tollerata. Infettivo: febbricola persistente, ${pcrTrend}.`,
        recommendation: `☐ Lavaggio drenaggio retroperitoneale secondo protocollo e bilancio giornaliero\n☐ Incrementare progressivamente la nutrizione enterale fino a target calorico\n📅 ${addDays(todayISO, 2).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 15:00 TC addome con mdc di controllo\nSe peggioramento dolore addominale o sepsi: rivalutazione chirurgica per necrosectomia`,
        updatedAt: `${todayISO} 08:00`,
      },
    };
  }

  if (text.includes('cardiogen') || text.includes('ima')) {
    return {
      pmhx: 'Cardiopatia ischemica cronica, ipertensione arteriosa, ipercolesterolemia, ex-fumatrice.',
      hpi: 'STEMI anteriore esteso complicato da shock cardiogeno (Killip IV) trattato con angioplastica primaria su IVA prossimale. Ricoverata in TI per supporto ventilatorio ed emodinamico.',
      sbar: {
        severity,
        situation: `Donna ${p.age}a, ${los}ª giornata di TI per shock cardiogeno post-IMA anteriore, emodinamica in netto miglioramento e valutabile per UTIC.`,
        background: `Rivascolarizzazione efficace su IVA; progressiva riduzione del supporto inotropo (dobutamina quasi sospesa) e diuresi ripresa.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
        assessment: `Neuro: vigile, orientata. Resp: in svezzamento ventilatorio rapido, congestione polmonare risolta. Emo: PAM stabile, FE 35% all'eco odierno, non aritmie maggiori. Renale: diuresi valida con furosemide. Infettivo: apiretica, ${pcrTrend}.`,
        recommendation: `☐ Sospendere dobutamina e valutare estubazione in giornata\n☐ Verificare doppia antiaggregazione (DAPT) e assetto coagulativo\n📅 ${addDays(todayISO, 1).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 09:00 Ecocardiogramma di controllo per trasferimento in UTIC\nSe ricomparsa dolore toracico o aritmie ventricolari: ECG 12 derivazioni + cardiologo urgente`,
        updatedAt: `${todayISO} 08:00`,
      },
    };
  }

  if (text.includes('epilettic')) {
    return {
      pmhx: 'Pregresso ictus ischemico emisferico sinistro (2022) con lieve ipostenia residua arto superiore dx, ipertensione arteriosa in terapia.',
      hpi: 'Stato di male epilettico tonico-clonico refrattario a benzodiazepine e levetiracetam in PS; intubato e trasferito in TI per sedazione continua con propofol/midazolam sotto monitoraggio EEG.',
      sbar: {
        severity,
        situation: `Uomo ${p.age}a, ${los}ª giornata di TI per stato di male epilettico refrattario, libero da crisi da oltre 24h.`,
        background: `Raggiunto controllo elettrico all'EEG dopo ottimizzazione politerapia antiepilettica; in fase di lento décalage della sedazione.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
        assessment: `Neuro: non attività epilettiforme all'ultimo EEG, sedazione in riduzione progressiva. Resp: in ${p.airway || 'IOT'} con parametri minimi. Emo: stabile senza amine. Renale: diuresi conservata. Infettivo: apiretico, ${pcrTrend}.`,
        recommendation: `☐ Proseguire scalaggio sedazione sotto controllo EEG e valutare risveglio\n☐ Controllo dosaggio plasmatico farmaci antiepilettici\n📅 ${addDays(todayISO, 1).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 10:30 EEG di controllo post-scalaggio\nSe ricomparsa crisi cliniche o elettriche: ripristinare infusione sedativo + neurologo`,
        updatedAt: `${todayISO} 08:00`,
      },
    };
  }

  return {
    pmhx: 'Ipertensione arteriosa, cardiopatia ipertensiva con FE conservata (58%), pregressa colecistectomia. Neoformazione addominale sottoposta a chirurgia maggiore.',
    hpi: 'Decorso post-operatorio in Terapia Intensiva dopo intervento chirurgico addominale maggiore. Monitoraggio emodinamico, gestione bilancio idroelettrolitico e sorveglianza infettivologica.',
    sbar: {
      severity,
      situation: `${p.sex === 'F' ? 'Donna' : 'Uomo'} ${p.age}a, ${los}ª giornata post-operatoria in TI dopo chirurgia addominale maggiore, decorso regolare.`,
      background: `Intervento senza complicanze intraoperatorie maggiori; trasferito in TI per monitoraggio post-op e sorveglianza colonizzazione rettale.${lastRad ? ` Ultimo imaging: ${lastRad.summary}` : ''}`,
      assessment: `Neuro: vigile, orientato, buon controllo del dolore. Resp: respiro spontaneo con O₂ a bassi flussi, buona meccanica. Emo: stabile, non amine. Addome: trattabile, drenaggi sierosi. Infettivo: apiretico, ${pcrTrend}.`,
      recommendation: `☐ Monitorare qualità/quantità drenaggi addominali e bilancio entrate/uscite\n☐ Valutare ripresa nutrizione enterale trofica e profilassi antitrombotica\n📅 ${addDays(todayISO, 2).split('-').reverse().map((v, i) => (i === 2 ? v.slice(-2) : v)).join('/')} 14:00 Rivalutazione chirurgica drenaggi\nSe calo anemizzazione o instabilità emodinamica: trasfusione 1 U EC + rivalutazione chirurgica`,
      updatedAt: `${todayISO} 08:00`,
    },
  };
}
