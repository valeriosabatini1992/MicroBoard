// Parser delle righe di Recommendation (R) nella SBAR:
// - Voci spuntabili:  "☐ Testo" oppure "[ ] Testo" / "☑ Testo"
// - Eventi schedulati: "📅 19/12/26 10:30 TC encefalo" oppure "📅 19/12/26 TC encefalo"
// - Testo libero:      qualsiasi altra riga (es. "Se picco febbrile > 38.5 °C: ...")

export type RecLine =
  | { kind: 'todo'; checked: boolean; text: string }
  | { kind: 'scheduled'; dateLabel: string; isoDate: string; time?: string; text: string }
  | { kind: 'plain'; text: string };

/** Converte GG/MM/AA o GG/MM/AAAA in YYYY-MM-DD per ordinamento cronologico */
function dmyToIso(dmy: string): string {
  const parts = dmy.split('/');
  if (parts.length !== 3) return '9999-99-99';
  const [dd, mm, yy] = parts;
  const yyyy = yy.length === 2 ? `20${yy}` : yy;
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

export function isoToDmyShort(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y.slice(-2)}`;
}

const SCHED_RE = /^(?:📅|@)\s*(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s+(\d{1,2}:\d{2}))?\s*[-–:]?\s*(.+)$/;
const TODO_RE = /^([☐☑]|\[[ xX]\])\s*(.+)$/;

export function parseRecommendation(raw?: string): RecLine[] {
  if (!raw) return [];
  const out: RecLine[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const sm = trimmed.match(SCHED_RE);
    if (sm) {
      const dateLabel = sm[1];
      const time = sm[2] || undefined;
      const text = sm[3].trim();
      out.push({ kind: 'scheduled', dateLabel, isoDate: dmyToIso(dateLabel), time, text });
      continue;
    }

    const tm = trimmed.match(TODO_RE);
    if (tm) {
      const checked = /^([☑]|\[[xX]\])/.test(tm[1]);
      out.push({ kind: 'todo', checked, text: tm[2].trim() });
      continue;
    }

    out.push({ kind: 'plain', text: trimmed });
  }
  return out;
}
