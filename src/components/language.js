import { X } from 'lucide';
import { h, icon } from '../lib/dom.js';
import { LANG, LANGS, ROOT, HOME_URL, prefixOf } from '../lib/i18n.js';

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장이 막혀 있어도 바꾸기는 한다 */ } };
const same = (lang) => ROOT + prefixOf(lang) + location.href.slice(HOME_URL.length);

/** 전에 직접 고른 언어가 있으면 그 언어로 간다. 옮기는 중이면 true. */
export function goSavedLanguage() {
  const saved = get('lang');
  if (!LANGS[saved] || saved === LANG) return false;
  location.replace(same(saved));
  return true;
}
function choose(lang) { put('lang', lang); location.href = same(lang); }

export function languageSelect() {
  const select = h('select', { class: 'lang', 'aria-label': 'Language / 언어 / 言語', onchange: () => choose(select.value) },
    Object.entries(LANGS).map(([id, name]) => h('option', { value: id, lang: id }, name)));
  select.value = LANG;
  return select;
}

const HINT = { ko: ['이 페이지는 한국어로도 볼 수 있어요.', '한국어로 보기', '닫기'], en: ['This page is also available in English.', 'View in English', 'Close'], ja: ['このページは日本語でも見られます。', '日本語で見る', '閉じる'] };
/**
 * 브라우저 언어가 이 페이지와 다르면 맨 위에 한 줄로 권한다.
 * 저절로 옮기지 않는 까닭: 검색 로봇까지 옮겨져 한국어 페이지가 검색에서 빠질 수 있다.
 */
export function languageHint() {
  if (get('lang') || get('langHint')) return null;
  const first = (navigator.languages?.[0] || navigator.language || '').toLowerCase();
  const want = first.startsWith('ko') ? 'ko' : first.startsWith('ja') ? 'ja' : 'en';
  if (want === LANG) return null;
  const [text, go, close] = HINT[want];
  const bar = h('div', { class: 'lang-hint', lang: want, 'data-nosnippet': true }, h('div', { class: 'wrap' }, h('span', {}, text),
    h('button', { type: 'button', class: 'btn small', onclick: () => choose(want) }, go),
    h('button', { type: 'button', class: 'lang-close', 'aria-label': close, onclick: () => { put('langHint', 'off'); bar.remove(); } }, icon(X, 20))));
  return bar;
}
