import { CatType } from './types';

export const LIS_CATS_KEY = 'microboard_lis_cats_v1';
const EVENT_NAME = 'microboard-lis-cats-changed';

export function loadLisCats(): Record<string, CatType> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LIS_CATS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLisCat(sampleId: string, cat: CatType): Record<string, CatType> {
  const next = { ...loadLisCats(), [sampleId]: cat };
  try {
    localStorage.setItem(LIS_CATS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
  } catch {}
  return next;
}

export function subscribeLisCats(cb: (cats: Record<string, CatType>) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(loadLisCats());
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
}
