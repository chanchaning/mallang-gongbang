import { tr } from './i18n.js';
export function bytes(n) {
  if (n < 1024 * 1024) return `${Math.max(n ? 1 : 0, Math.round(n / 1024))}KB`;
  return `${(n / 1024 / 1024).toFixed(1)}MB`;
}
export const secs = (s) => tr('{0}초', s.toFixed(1));
export const baseName = (name) => name.replace(/\.[^.]*$/, '') || name;
export const extOf = (name) => (/\.([^.]+)$/.exec(name)?.[1] || '').toLowerCase();
export const round1 = (n) => Math.round(n * 10) / 10;
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/** "1-3, 5" 를 [[1,3],[5,5]] 로 바꾼다. 틀리면 null. */
export function parseRanges(text, pages) {
  const parts = String(text).split(',').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const out = [];
  for (const p of parts) {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(p);
    if (!m) return null;
    const a = +m[1];
    const b = m[2] ? +m[2] : a;
    if (a < 1 || b > pages || a > b) return null;
    out.push([a, b]);
  }
  return out;
}
