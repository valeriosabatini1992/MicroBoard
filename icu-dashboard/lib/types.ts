export type ResultType = 'pos' | 'neg' | 'pending';
export type CatType = 'sig' | 'col' | 'con';
export type StatusType = 'pending' | 'confirmed' | 'none';

export interface Proposal {
  cat: CatType;
  reason: string;
}

export interface Sample {
  id: string;
  pid: string;
  date: string;
  result: ResultType;
  site: string;
  test: string;
  org: string;
  label: string;
  setsPos: number | null;
  setsTot: number | null;
  cfu: number | null;
  mdro: string;
  ab?: string;
  clinical?: boolean;
  bloodDrawSite?: string;
  isCompleteBloodCulture?: boolean;
  resistanceGenes?: string[];
  proposal: Proposal | null;
  status: StatusType;
  cat: CatType | null;
  by: string;
  at: string;
  note: string;
  source?: 'LIS' | 'manual';
  accession?: string;   // n. accettazione LIS
  receivedAt?: string;  // data/ora ricezione messaggio LIS (ISO)
}

export interface PatientDevice {
  id: string;
  pid: string;
  type: string; // 'CVC' | 'Art' | 'CV' | 'PICC' | 'Midline' | string
  insertionDate: string; // YYYY-MM-DD
  removalDate?: string | null;
  site?: string;
  note?: string;
}

export interface HandoverSbar {
  situation?: string;
  background?: string;
  assessment?: string;
  recommendation?: string;
  severity?: 'stabile' | 'osservare' | 'instabile';
  updatedAt?: string;
}

export type ManualEventIcon = 'flag' | 'fever' | 'airway' | 'surgery' | 'crrt' | 'img' | 'micro' | 'abx' | 'heart';

export interface ManualClinicalEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  kind?: 'proc' | 'clin' | 'img';
  icon?: ManualEventIcon;
}

export interface Patient {
  id: string;
  bed: number | string; // string used for non-numeric beds, e.g. "9bis"
  code: string;
  age: number;
  sex: string;
  admitted: string;
  summary: string;
  dx: string;
  iso: {
    type: string;
    since: string;
    reason: string;
  } | null;
  nodx: boolean;
  isDemo?: boolean;
  saps2?: number | null;
  airway?: 'IOT' | 'TRK' | null;
  allergies?: string | null;
  pmhx?: string;
  hpi?: string;
  sbar?: HandoverSbar;
  clinicalEvents?: ManualClinicalEvent[];
  timelineHiddenIds?: string[];
  timelineOverrides?: Record<string, { date?: string; title?: string; detail?: string }>;
}

export interface AntibioticTherapy {
  id: string;
  pid: string;
  drug: string;
  dosage: string;
  route?: string; // 'EV' | 'OS' | 'Inalatoria' | 'Intratecale' | string
  startDate: string; // YYYY-MM-DD
  endDate?: string | null; // YYYY-MM-DD
  status: 'active' | 'completed' | 'stopped';
  indication?: string; // es. "VAP", "Sepsi CVC", "Empirica"
  stopReason?: string; // es. "Completato ciclo", "De-escalation", "Tossicità"
  note?: string;
}

export interface DB {
  operator: string;
  wardNotes?: string;
  patients: Patient[];
  samples: Sample[];
  antibiotics?: AntibioticTherapy[];
  devices?: PatientDevice[];
}
