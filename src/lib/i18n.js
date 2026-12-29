// 한국어 문장이 곧 열쇠다. 문구를 바꾸거나 더하면 src/i18n/en.js, ja.js 도 함께 고친다(npm run build 가 빠진 것을 알려 준다).
import en from '../i18n/en.js';
import ja from '../i18n/ja.js';

export const LANGS = { ko: '한국어', en: 'English', ja: '日本語' };
const DICT = { en, ja };

export function translate(lang, key, ...args) {
  const found = lang === 'ko' ? key : DICT[lang].ui[key] ?? key;
  return typeof found === 'function' ? found(...args) : found.replace(/\{(\d)\}/g, (_, i) => args[i]);
}
/** 도구 목록에 그 언어의 이름, 설명, 검색어, 버튼 이름을 씌운다. */
export const localTools = (lang, tools) => (lang === 'ko' ? tools : tools.map((t) => ({ ...t, ...DICT[lang].tools[t.id] })));
export const localGuides = (lang, ko) => (lang === 'ko' ? ko : DICT[lang].guides);
export const localSite = (lang, ko) => (lang === 'ko' ? ko : DICT[lang].site);
export const prefixOf = (lang) => (lang === 'ko' ? '' : `${lang}/`);

// 여기부터는 브라우저에서만 쓴다. 사이트의 뿌리 주소를 고정해서 주소가 바뀌어도 링크와 파일의 기준이 흔들리지 않게 한다.
const web = typeof document !== 'undefined';
export const ROOT = web ? new URL('./', document.baseURI).href : '';
if (web) (document.querySelector('base') || document.head.appendChild(document.createElement('base'))).href = ROOT;
export const LANG = (web && /^(en|ja)(?=\/|$)/.exec(location.href.slice(ROOT.length))?.[1]) || 'ko';
export const HOME_URL = `${ROOT}${prefixOf(LANG)}`;
export const tr = (key, ...args) => translate(LANG, key, ...args);
/** 지금 언어의 사이트 안 주소. link('gif-edit/') */
export const link = (path) => `./${prefixOf(LANG)}${path}`;
