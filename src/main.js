import { tr, link, LANG, ROOT, HOME_URL, prefixOf } from './lib/i18n.js';
import { Moon, Sun } from 'lucide';
import '@fontsource/jua/400.css';
import './fonts.css';
import './tokens.css';
import './style.css';
import { tools, guides, site } from './lib/content.js';
import { BRAND } from './config.js';
import { SITE } from './site.js';
import { goSavedLanguage, languageSelect, languageHint } from './components/language.js';
import { h, icon, mascot, preloadMascots } from './lib/dom.js';
import { CATEGORIES, homePage } from './pages/home.js';
import { helpPage } from './pages/help.js';
import { toolPage } from './pages/tool.js';
import { donateBox } from './pages/donate.js';

document.documentElement.lang = LANG;

const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };
const media = matchMedia('(prefers-color-scheme: dark)');
const themeButton = h('button', { class: 'theme', type: 'button' });

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  themeButton.setAttribute('aria-label', dark ? tr('밝게 보기') : tr('어둡게 보기'));
  themeButton.replaceChildren(icon(dark ? Sun : Moon, 22));
}
applyTheme(saved() || (media.matches ? 'dark' : 'light'));
media.addEventListener('change', () => { if (!saved()) applyTheme(media.matches ? 'dark' : 'light'); });
themeButton.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', next); } catch { /* 저장이 막혀 있어도 바꾸기는 한다 */ }
  applyTheme(next);
});

const main = h('main', { class: 'wrap', id: 'main', tabindex: '-1' });
document.body.append(
  languageHint() || '',
  h('a', { class: 'skip', href: '#main', onclick: (e) => { e.preventDefault(); main.focus(); } }, tr('본문으로 건너뛰기')),
  h('header', {}, h('div', { class: 'wrap' },
    h('a', { class: 'logo', href: link('') }, mascot('face', 'logo-mascot'), BRAND),
    h('nav', { 'aria-label': tr('도구 종류') },
      Object.entries(CATEGORIES).map(([id, name]) => h('a', { href: link(`#cat-${id}`) }, name)),
      h('a', { href: link('help/') }, tr('안내'))),
    h('div', { class: 'head-tools' }, languageSelect(), themeButton))),
  main,
  donateBox(),
  h('footer', {}, h('div', { class: 'wrap' },
    h('span', {}, tr('{0} · 파일은 서버로 보내지 않아요.', BRAND)),
    h('span', { class: 'foot-links' },
      h('a', { href: link('help/#help-usage') }, tr('사용법')),
      h('a', { href: link('help/#help-formats') }, tr('지원 형식과 제한')),
      h('a', { href: link('help/#help-privacy') }, tr('개인정보 안내'))))),
);

let leave = null;
let current = null;

/** 예전 주소(#/gif-edit, #/c/gif, #/help/usage)를 새 주소로 바꾼다. */
function fromOldAddress() {
  if (!location.hash.startsWith('#/')) return;
  const [first = '', second] = location.hash.slice(2).split('/');
  const next = first === 'c' ? `#cat-${second}` : first === 'help' ? `help/${second ? `#help-${second}` : ''}` : tools.some((t) => t.id === first) ? `${first}/` : '';
  history.replaceState(null, '', HOME_URL + next);
}

const pageOf = (url) => (url.href.startsWith(HOME_URL) ? url.pathname.slice(new URL(HOME_URL).pathname.length).replace(/index\.html$/, '').replace(/\/$/, '') : null);

function route() {
  fromOldAddress();
  const path = pageOf(location);
  const tool = tools.find((t) => t.id === path);
  const key = tool ? tool.id : path === 'help' ? 'help' : 'home';
  const same = key === current;
  current = key;
  if (!same) {
    leave?.();
    leave = null;
    main.className = 'wrap';
    if (tool) {
      document.title = `${guides[tool.id].title} | ${BRAND}`;
      leave = toolPage(main, tool);
    } else if (key === 'help') {
      document.title = site.help.title;
      main.replaceChildren(helpPage());
    } else {
      document.title = site.home.title;
      main.replaceChildren(homePage());
    }
    // 휴대폰의 공유 버튼이 이 주소를 쓴다.
    document.querySelector('link[rel=canonical]')?.setAttribute('href', SITE + prefixOf(LANG) + (key === 'home' ? '' : `${key}/`));
  }
  const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (target) target.scrollIntoView();
  else if (!same) scrollTo(0, 0);
}
// 사이트 안에서 옮길 때는 페이지를 새로 받지 않는다. 받아 둔 변환 도구를 계속 쓰기 위해서다.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]');
  if (!a || a.target || a.hasAttribute('download')) return;
  const path = pageOf(new URL(a.href));
  if (path == null || !(path === '' || path === 'help' || tools.some((t) => t.id === path))) return;
  e.preventDefault();
  if (a.href !== location.href) history.pushState(null, '', a.href);
  route();
});
addEventListener('popstate', route);
fromOldAddress();
if (!goSavedLanguage()) {
  document.getElementById('pre')?.remove();
  route();
}
// 올리기 칸 밖에 파일을 떨어뜨려도 브라우저가 파일을 열지 않게 한다.
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
window.mascotImages = preloadMascots();
