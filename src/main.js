import { Moon, Sun } from 'lucide';
import '@fontsource/jua/400.css';
import './fonts.css';
import './tokens.css';
import './style.css';
import tools from './tools.json';
import { BRAND } from './config.js';
import { h, icon, mascot, preloadMascots } from './lib/dom.js';
import { CATEGORIES, homePage } from './pages/home.js';
import { helpPage } from './pages/help.js';
import { toolPage } from './pages/tool.js';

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
    h('a', { class: 'logo', href: '#/' }, mascot('face', 'logo-mascot'), BRAND),
    h('nav', { 'aria-label': '도구 종류' },
      Object.entries(CATEGORIES).map(([id, name]) => h('a', { href: `#/c/${id}` }, name)),
      h('a', { href: '#/help' }, '안내')),
    themeButton)),
  main,
  h('footer', {}, h('div', { class: 'wrap' },
    h('span', {}, `${BRAND} · 파일은 서버로 보내지 않아요.`),
    h('span', { class: 'foot-links' },
      h('a', { href: '#/help/usage' }, '사용법'),
      h('a', { href: '#/help/formats' }, '지원 형식과 제한'),
      h('a', { href: '#/help/privacy' }, '개인정보 안내')))),
);

let leave = null;
let current = null;
function route() {
  const [first = '', second] = location.hash.replace(/^#\/?/, '').split('/');
  const tool = tools.find((t) => t.id === first);
  const key = tool ? tool.id : first === 'help' ? 'help' : 'home';
  const same = key === current && key !== null;
  current = key;
  if (!same) {
    leave?.();
    leave = null;
    main.className = 'wrap';
    if (tool) {
      document.title = `${tool.name} · ${BRAND}`;
      leave = toolPage(main, tool);
    } else if (key === 'help') {
      document.title = `안내 · ${BRAND}`;
      main.replaceChildren(helpPage());
    } else {
      document.title = BRAND;
      main.replaceChildren(homePage());
    }
  }
  const anchor = key === 'help' && second ? `help-${second}` : first === 'c' ? `cat-${second}` : null;
  const target = anchor && document.getElementById(anchor);
  if (target) target.scrollIntoView();
  else if (!same) scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();
// 올리기 칸 밖에 파일을 떨어뜨려도 브라우저가 파일을 열지 않게 한다.
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
window.mascotImages = preloadMascots();
