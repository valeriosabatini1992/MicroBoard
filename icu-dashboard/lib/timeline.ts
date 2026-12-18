import { Patient, Sample, AntibioticTherapy, PatientDevice, ManualEventIcon } from './types';
import { isLisMicroBed, simulateLisMicro, simulateRadiology } from './lisSim';

export type TimelineCategory = 'admit' | 'micro' | 'abx' | 'device' | 'iso' | 'img' | 'manual';

export interface TimelineEvent {
  id: string;
  date: string;
  category: TimelineCategory;
  title: string;
  detail?: string;
  major?: boolean;
  manualId?: string;
  icon?: ManualEventIcon;
}

// Ordine cronologico intra-giornaliero (0 = primo evento della giornata -> va più in basso)
const INTRA_DAY_RANK: Record<TimelineCategory, number> = {
  admit: 0,
  iso: 1,
  abx: 2,
  micro: 3,
  img: 4,
  device: 5,
  manual: 6,
};

/** Costruisce automaticamente la timeline degli eventi clinici rilevanti del ricovero */
export function buildPatientTimeline(
  patient: Patient,
  dbSamples: Sample[],
  antibiotics: AntibioticTherapy[],
  _devices: PatientDevice[] = []
): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  if (patient.admitted) {
    events.push({
      id: `admit-${patient.id}`,
      date: patient.admitted,
      category: 'admit',
      title: 'Ingresso in Terapia Intensiva',
      detail: patient.summary || patient.dx || undefined,
      major: true,
    });
  }

  if (patient.iso?.since) {
    events.push({
      id: `iso-${patient.id}`,
      date: patient.iso.since,
      category: 'iso',
      title: `Avvio isolamento (${patient.iso.type})`,
      detail: patient.iso.reason || undefined,
      major: true,
    });
  }

  // Terapie antibiotiche (avvio e sospensione)
  for (const a of antibiotics) {
    if (a.startDate) {
      events.push({
        id: `abx-start-${a.id}`,
        date: a.startDate,
        category: 'abx',
        title: `Avvio ${a.drug}`,
        detail: [a.dosage, a.indication ? `Focus: ${a.indication}` : ''].filter(Boolean).join(' · '),
        major: true,
      });
    }
    if (a.status !== 'active' && a.endDate) {
      events.push({
        id: `abx-stop-${a.id}`,
        date: a.endDate,
        category: 'abx',
        title: `Stop ${a.drug}`,
        detail: a.stopReason || undefined,
      });
    }
  }

  // Positività microbiologiche (LIS simulato per letti 1-3, altrimenti dbSamples)
  const samples = isLisMicroBed(patient.bed) ? simulateLisMicro(patient) : dbSamples;
  for (const s of samples) {
    if (s.result === 'pos' && s.org) {
      events.push({
        id: `micro-${s.id}`,
        date: s.date,
        category: 'micro',
        title: `${s.site}: ${s.org}`,
        detail: s.mdro ? `MDRO: ${s.mdro}` : s.test,
        major: Boolean(s.mdro || s.cat === 'sig'),
      });
    }
  }

  // Imaging maggiore (TC) dal RIS simulato
  const rads = simulateRadiology(patient).filter(r => r.status === 'refertato' && r.modality === 'TC');
  for (const r of rads) {
    events.push({
      id: `rad-${r.id}`,
      date: r.date,
      category: 'img',
      title: r.exam,
      detail: r.summary,
    });
  }

  // Eventi clinici manuali
  for (const m of patient.clinicalEvents || []) {
    events.push({
      id: `man-${m.id}`,
      date: m.date,
      category: 'manual',
      title: m.title,
      major: true,
      manualId: m.id,
      icon: m.icon,
    });
  }

  const hidden = new Set(patient.timelineHiddenIds || []);
  const overrides = patient.timelineOverrides || {};

  return events
    .filter(ev => !hidden.has(ev.id))
    .map((ev, idx) => {
      const ov = overrides[ev.id];
      const base = ov
        ? {
            ...ev,
            date: ov.date ?? ev.date,
            title: ov.title ?? ev.title,
            detail: ov.detail !== undefined ? ov.detail : ev.detail,
          }
        : ev;
      return { base, idx };
    })
    .sort((a, b) => {
      const cmp = b.base.date.localeCompare(a.base.date);
      if (cmp !== 0) return cmp;
      // Stesso giorno: il primo evento (rank più basso o inserito prima) va PIÙ IN BASSO
      const rankDiff = (INTRA_DAY_RANK[b.base.category] ?? 5) - (INTRA_DAY_RANK[a.base.category] ?? 5);
      if (rankDiff !== 0) return rankDiff;
      return b.idx - a.idx;
    })
    .map(x => x.base);
}
