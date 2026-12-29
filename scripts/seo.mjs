// 검색엔진이 읽을 수 있게 도구마다 진짜 주소의 페이지와 sitemap.xml 을 만든다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE, VERIFY, HOME, HELP } from '../src/site.js';
import guides from '../src/guides.js';
import { guideSection } from '../src/pages/guide.js';

const tools = JSON.parse(readFileSync('src/tools.json', 'utf8'));
const CATEGORIES = { gif: 'GIF', image: '이미지', video: '동영상', audio: '음성', pdf: 'PDF' };
const BRAND = '말랑공방';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** 글자는 모두 esc 를 거친 뒤 raw 로 감싼다. */
class Raw { constructor(s) { this.s = s; } }
const h = (tag, props, ...kids) => new Raw(`<${tag}${Object.entries(props).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${kids.flat(Infinity).map((k) => (k instanceof Raw ? k.s : esc(k))).join('')}</${tag}>`);

const cards = (list) => h('div', { class: 'grid' }, list.map((t) => h('a', { class: 'card', href: `./${t.id}/` }, h('span', { class: 'card-text' }, h('h3', {}, t.name), h('p', {}, t.desc)))));
const byCategory = () => Object.entries(CATEGORIES).map(([id, name]) => h('section', { class: `cat ${id}` }, h('h2', { class: 'pill-title' }, name), cards(tools.filter((t) => t.category === id))));

// 화면 프로그램이 켜지면 #pre 를 지우고 같은 내용을 다시 그린다.
const pre = (...body) => h('div', { id: 'pre' }, h('header', {}, h('div', { class: 'wrap' }, h('a', { class: 'logo', href: './' }, BRAND))), h('main', { class: 'wrap' }, body)).s;

const pages = [
  { path: '', ...HOME, body: pre(h('div', { class: 'hero' }, h('div', { class: 'hero-text' }, h('h1', {}, '파일 손질, 말랑하게'), h('p', {}, HOME.desc))), byCategory()) },
  ...tools.map((t) => ({
    path: `${t.id}/`, title: `${guides[t.id].title} | ${BRAND}`, desc: guides[t.id].desc,
    body: pre(h('nav', { class: 'sub' }, tools.filter((s) => s.category === t.category).map((s) => h('a', { href: `./${s.id}/` }, s.name))),
      h('div', { class: 'title' }, h('h1', {}, t.name), h('p', {}, guides[t.id].desc)), guideSection(h, t)),
  })),
  { path: 'help/', ...HELP, body: pre(h('div', { class: 'help' }, h('h1', {}, '안내'), h('p', {}, HELP.desc))) },
];

function render(html, page) {
  const url = SITE + page.path;
  const meta = (k, v, name = 'name') => `<meta ${name}="${k}" content="${esc(v)}">`;
  const head = [
    `<base href="${page.path ? '../' : './'}">`, `<title>${esc(page.title)}</title>`, meta('description', page.desc), `<link rel="canonical" href="${url}">`,
    meta('og:type', 'website', 'property'), meta('og:site_name', BRAND, 'property'), meta('og:locale', 'ko_KR', 'property'),
    meta('og:title', page.title, 'property'), meta('og:description', page.desc, 'property'), meta('og:url', url, 'property'),
    meta('og:image', `${SITE}og.png`, 'property'), meta('og:image:width', 1200, 'property'), meta('og:image:height', 630, 'property'),
    meta('twitter:card', 'summary_large_image'),
    ...(page.path ? [] : Object.entries(VERIFY).filter(([, v]) => v).map(([k, v]) => meta(k, v))),
  ].join('\n  ');
  // <base> 는 주소를 쓰는 다른 태그보다 앞에 있어야 한다.
  return html.replace(/\s*<title>[^<]*<\/title>/, '').replace(/(<meta name="viewport"[^>]*>)/, (m) => `${m}\n  ${head}`).replace('<body>', () => `<body>\n  ${page.body}`);
}

export default function seo() {
  let out;
  return {
    name: 'mallang-seo',
    configResolved(c) { out = c.build.outDir; },
    // 개발 화면에서는 어느 주소로 열어도 뿌리를 기준으로 파일을 찾게 한다.
    transformIndexHtml: (html, ctx) => (ctx.server ? html.replace('<head>', '<head><base href="/">') : html),
    closeBundle() {
      const missing = tools.filter((t) => !guides[t.id]);
      if (missing.length) throw new Error(`src/guides.js 에 없는 도구: ${missing.map((t) => t.id)}`);
      const html = readFileSync(join(out, 'index.html'), 'utf8');
      for (const page of pages) {
        mkdirSync(join(out, page.path), { recursive: true });
        writeFileSync(join(out, page.path, 'index.html'), render(html, page), 'utf8');
      }
      writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${SITE}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`, 'utf8');
    },
  };
}
