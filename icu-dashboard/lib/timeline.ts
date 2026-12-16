import { Patient, Sample, AntibioticTherapy, PatientDevice } from './types';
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
}

/** Costruisce automaticamente la timeline degli eventi clinici rilevanti del ricovero */
export function buildPatientTimeline(
  patient: Patient,
  dbSamples: Sample[],
  antibiotics: AntibioticTherapy[],
  devices: PatientDevice[]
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

  // Presidi (posizionamento e rimozione)
  for (const d of devices) {
    if (d.insertionDate) {
      events.push({
        id: `dev-in-${d.id}`,
        date: d.insertionDate,
        category: 'device',
        title: `Posizionamento ${d.type}`,
        detail: d.site || d.note || undefined,
      });
    }
    if (d.removalDate) {
      events.push({
        id: `dev-out-${d.id}`,
        date: d.removalDate,
        category: 'device',
        title: `Rimozione ${d.type}`,
      });
    }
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
    });
  }

  return events.sort((a, b) => b.date.localeCompare(a.date));
}
