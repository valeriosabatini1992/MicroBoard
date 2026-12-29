// Parser delle righe di Recommendation (R) nella SBAR:
// - Voci spuntabili:  "☐ Testo" oppure "[ ] Testo" / "☑ Testo"
// - Eventi schedulati: "📅 19/12/26 10:30 TC encefalo" oppure "📅 19/12/26 TC encefalo"
// - Testo libero:      qualsiasi altra riga (es. "Se picco febbrile > 38.5 °C: ...")

export type RecLine =
  | { kind: 'todo'; checked: boolean; text: string }
  | { kind: 'scheduled'; checked?: boolean; dateLabel: string; isoDate: string; time?: string; text: string }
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

const SCHED_RE = /^(?:([☑✓])\s*)?(?:📅|@)\s*(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s+(\d{1,2}:\d{2}))?\s*[-–:]?\s*(.+)$/;
const TODO_RE = /^([☐☑]|\[[ xX]\])\s*(.+)$/;

export function parseRecommendation(raw?: string): RecLine[] {
  if (!raw) return [];
  const out: RecLine[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const sm = trimmed.match(SCHED_RE);
    if (sm) {
      const checked = Boolean(sm[1]);
      const dateLabel = sm[2];
      const time = sm[3] || undefined;
      const text = sm[4].trim();
      out.push({ kind: 'scheduled', checked, dateLabel, isoDate: dmyToIso(dateLabel), time, text });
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

/**
 * Inverte una voce spuntabile (☐ ↔ ☑ / [ ] ↔ [x]) nel testo grezzo della Recommendation SBAR
 * senza perdere le altre righe.
 */
export function toggleTodoInRecommendation(raw: string, todoText: string): string {
  const target = todoText.trim();
  const lines = (raw || '').split('\n');
  let toggled = false;
  return lines
    .map(line => {
      if (toggled) return line;
      const trimmed = line.trim();
      const tm = trimmed.match(TODO_RE);
      if (tm && tm[2].trim() === target) {
        toggled = true;
        const wasChecked = /^([☑]|\[[xX]\])/.test(tm[1]);
        const leading = line.match(/^\s*/)?.[0] || '';
        return `${leading}${wasChecked ? '☐' : '☑'} ${tm[2].trim()}`;
      }
      return line;
    })
    .join('\n');
}

/**
 * Segna un evento schedulato (📅 GG/MM/AA ...) come eseguito (☑ 📅 ...) o lo riapre.
 */
export function toggleScheduledInRecommendation(raw: string, dateLabel: string, text: string): string {
  const targetText = text.trim();
  const lines = (raw || '').split('\n');
  let toggled = false;
  return lines
    .map(line => {
      if (toggled) return line;
      const trimmed = line.trim();
      const sm = trimmed.match(SCHED_RE);
      if (sm && sm[2] === dateLabel && sm[4].trim() === targetText) {
        toggled = true;
        const wasChecked = Boolean(sm[1]);
        const leading = line.match(/^\s*/)?.[0] || '';
        const body = trimmed.replace(/^(?:[☑✓])\s*/, '');
        return `${leading}${wasChecked ? body : `☑ ${body}`}`;
      }
      return line;
    })
    .join('\n');
}
