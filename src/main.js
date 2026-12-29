import { Moon, Sun } from 'lucide';
import '@fontsource/jua/400.css';
import './fonts.css';
import './tokens.css';
import './style.css';
import tools from './tools.json';
import guides from './guides.js';
import { BRAND } from './config.js';
import { SITE, HOME, HELP } from './site.js';
import { h, icon, mascot, preloadMascots } from './lib/dom.js';
import { CATEGORIES, homePage } from './pages/home.js';
import { helpPage } from './pages/help.js';
import { toolPage } from './pages/tool.js';
import { donateBox } from './pages/donate.js';

// 사이트의 뿌리 주소. 주소가 바뀌어도 링크와 파일의 기준이 흔들리지 않게 고정한다.
const ROOT = new URL('./', document.baseURI).href;
(document.querySelector('base') || document.head.appendChild(document.createElement('base'))).href = ROOT;

const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };
const media = matchMedia('(prefers-color-scheme: dark)');
const themeButton = h('button', { class: 'theme', type: 'button' });

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  themeButton.setAttribute('aria-label', dark ? '밝게 보기' : '어둡게 보기');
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
  h('a', { class: 'skip', href: '#main', onclick: (e) => { e.preventDefault(); main.focus(); } }, '본문으로 건너뛰기'),
  h('header', {}, h('div', { class: 'wrap' },
    h('a', { class: 'logo', href: './' }, mascot('face', 'logo-mascot'), BRAND),
    h('nav', { 'aria-label': '도구 종류' },
      Object.entries(CATEGORIES).map(([id, name]) => h('a', { href: `./#cat-${id}` }, name)),
      h('a', { href: './help/' }, '안내')),
    themeButton)),
  main,
  donateBox(),
  h('footer', {}, h('div', { class: 'wrap' },
    h('span', {}, `${BRAND} · 파일은 서버로 보내지 않아요.`),
    h('span', { class: 'foot-links' },
      h('a', { href: './help/#help-usage' }, '사용법'),
      h('a', { href: './help/#help-formats' }, '지원 형식과 제한'),
      h('a', { href: './help/#help-privacy' }, '개인정보 안내')))),
);

let leave = null;
let current = null;

/** 예전 주소(#/gif-edit, #/c/gif, #/help/usage)를 새 주소로 바꾼다. */
function fromOldAddress() {
  if (!location.hash.startsWith('#/')) return;
  const [first = '', second] = location.hash.slice(2).split('/');
  const next = first === 'c' ? `#cat-${second}` : first === 'help' ? `help/${second ? `#help-${second}` : ''}` : tools.some((t) => t.id === first) ? `${first}/` : '';
  history.replaceState(null, '', ROOT + next);
}

const pageOf = (url) => (url.href.startsWith(ROOT) ? url.pathname.slice(new URL(ROOT).pathname.length).replace(/index\.html$/, '').replace(/\/$/, '') : null);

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
      document.title = HELP.title;
      main.replaceChildren(helpPage());
    } else {
      document.title = HOME.title;
      main.replaceChildren(homePage());
    }
    // 휴대폰의 공유 버튼이 이 주소를 쓴다.
    document.querySelector('link[rel=canonical]')?.setAttribute('href', SITE + (key === 'home' ? '' : `${key}/`));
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
document.getElementById('pre')?.remove();
route();
// 올리기 칸 밖에 파일을 떨어뜨려도 브라우저가 파일을 열지 않게 한다.
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
window.mascotImages = preloadMascots();
