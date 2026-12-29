// 검색엔진이 읽을 수 있게 언어와 도구마다 진짜 주소의 페이지와 sitemap.xml 을 만든다.
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SITE, VERIFY, HOME, HELP } from '../src/site.js';
import koGuides from '../src/guides.js';
import en from '../src/i18n/en.js';
import ja from '../src/i18n/ja.js';
import { guideSection } from '../src/pages/guide.js';
import { LANGS, translate, localTools, localGuides, localSite, prefixOf } from '../src/lib/i18n.js';

const base = JSON.parse(readFileSync('src/tools.json', 'utf8'));
const CATEGORIES = { gif: 'GIF', image: '이미지', video: '동영상', audio: '음성', pdf: 'PDF' };
const LOCALE = { ko: 'ko_KR', en: 'en_US', ja: 'ja_JP' };
const OG = { ko: 'og.png', en: 'og-en.png', ja: 'og-ja.png' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** 글자는 모두 esc 를 거친 뒤 Raw 로 감싼다. */
class Raw { constructor(s) { this.s = s; } }
const h = (tag, props, ...kids) => new Raw(`<${tag}${Object.entries(props).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${kids.flat(Infinity).map((k) => (k instanceof Raw ? k.s : esc(k))).join('')}</${tag}>`);

function pagesOf(lang) {
  const tr = (key, ...args) => translate(lang, key, ...args);
  const tools = localTools(lang, base);
  const guides = localGuides(lang, koGuides);
  const site = localSite(lang, { home: HOME, help: HELP });
  const link = (path) => `./${prefixOf(lang)}${path}`;
  const brand = tr('말랑공방');
  const cards = (list) => h('div', { class: 'grid' }, list.map((t) => h('a', { class: 'card', href: link(`${t.id}/`) }, h('span', { class: 'card-text' }, h('h3', {}, t.name), h('p', {}, t.desc)))));
  // 화면 프로그램이 켜지면 #pre 를 지우고 같은 내용을 다시 그린다.
  const page = (path, title, desc, ...body) => ({
    lang, path, title, desc,
    body: h('div', { id: 'pre' },
      h('header', {}, h('div', { class: 'wrap' }, h('a', { class: 'logo', href: link('') }, brand))),
      h('main', { class: 'wrap' }, body),
      h('footer', {}, h('div', { class: 'wrap' }, h('span', { class: 'foot-links' }, Object.entries(LANGS).map(([id, name]) => h('a', { href: `./${prefixOf(id)}${path}`, hreflang: id, lang: id }, name)))))).s,
  });
  return [
    page('', site.home.title, site.home.desc, h('div', { class: 'hero' }, h('div', { class: 'hero-text' }, h('h1', {}, tr('파일 손질, 말랑하게')), h('p', {}, site.home.desc))),
      Object.entries(CATEGORIES).map(([id, name]) => h('section', { class: `cat ${id}` }, h('h2', { class: 'pill-title' }, name === 'GIF' || name === 'PDF' ? name : tr(name)), cards(tools.filter((t) => t.category === id))))),
    ...tools.map((t) => page(`${t.id}/`, `${guides[t.id].title} | ${brand}`, guides[t.id].desc,
      h('nav', { class: 'sub' }, tools.filter((s) => s.category === t.category).map((s) => h('a', { href: link(`${s.id}/`) }, s.name))),
      h('div', { class: 'title' }, h('h1', {}, t.name), h('p', {}, guides[t.id].desc)), guideSection(h, t, guides[t.id], tr))),
    page('help/', site.help.title, site.help.desc, h('div', { class: 'help' }, h('h1', {}, tr('안내')), h('p', {}, site.help.desc))),
  ];
}

const urlOf = (lang, path) => SITE + prefixOf(lang) + path;
/** 같은 페이지의 다른 언어 주소. 어느 언어도 아닌 사람에게는 영어를 권한다. */
const alternates = (path) => [...Object.keys(LANGS).map((l) => [l, urlOf(l, path)]), ['x-default', urlOf('en', path)]];

function render(html, page) {
  const full = prefixOf(page.lang) + page.path;
  const meta = (k, v, name = 'name') => `<meta ${name}="${k}" content="${esc(v)}">`;
  const og = (k, v) => meta(`og:${k}`, v, 'property');
  const head = [
    `<base href="${'../'.repeat(full.split('/').length - 1) || './'}">`, `<title>${esc(page.title)}</title>`, meta('description', page.desc),
    `<link rel="canonical" href="${SITE}${full}">`, ...alternates(page.path).map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${u}">`),
    og('type', 'website'), og('site_name', translate(page.lang, '말랑공방')), og('locale', LOCALE[page.lang]), og('title', page.title), og('description', page.desc), og('url', SITE + full),
    og('image', SITE + OG[page.lang]), og('image:width', 1200), og('image:height', 630), meta('twitter:card', 'summary_large_image'),
    ...(full ? [] : Object.entries(VERIFY).filter(([, v]) => v).map(([k, v]) => meta(k, v))),
  ].join('\n  ');
  // <base> 는 주소를 쓰는 다른 태그보다 앞에 있어야 한다.
  return html.replace('<html lang="ko">', `<html lang="${page.lang}">`).replace(/\s*<title>[^<]*<\/title>/, '').replace(/(<meta name="viewport"[^>]*>)/, (m) => `${m}\n  ${head}`).replace('<body>', () => `<body>\n  ${page.body}`);
}

/** 번역이 빠진 문구를 찾는다. 하나라도 있으면 빌드를 멈춘다. */
function missingText() {
  const files = ['src/config.js', 'src/main.js', ...['components', 'lib', 'pages', 'tools'].flatMap((d) => readdirSync(`src/${d}`).map((f) => `src/${d}/${f}`))];
  const keys = new Set(files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\btr\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\(.)/g, '$1'))));
  const out = [];
  for (const [lang, d] of Object.entries({ en, ja })) {
    for (const k of keys) if (!(k in d.ui)) out.push(`${lang}: ${k}`);
    for (const t of base) if (!d.tools[t.id] || !d.guides[t.id]) out.push(`${lang}: ${t.id}`);
  }
  for (const t of base) if (!koGuides[t.id]) out.push(`ko: ${t.id}`);
  return out;
}

export default function seo() {
  let out;
  return {
    name: 'mallang-seo',
    configResolved(c) { out = c.build.outDir; },
    // 개발 화면에서는 어느 주소로 열어도 뿌리를 기준으로 파일을 찾게 한다.
    transformIndexHtml: (html, ctx) => (ctx.server ? html.replace('<head>', '<head><base href="/">') : html),
    buildStart() {
      const missing = missingText();
      if (missing.length) throw new Error(`번역이 빠졌어요. src/i18n/ 과 src/guides.js 를 채워 주세요.\n${missing.join('\n')}`);
    },
    closeBundle() {
      const html = readFileSync(join(out, 'index.html'), 'utf8');
      const pages = Object.keys(LANGS).flatMap(pagesOf);
      for (const page of pages) {
        const dir = join(out, prefixOf(page.lang), page.path);
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'index.html'), render(html, page), 'utf8');
      }
      const entry = (p) => `  <url><loc>${urlOf(p.lang, p.path)}</loc>${alternates(p.path).map(([l, u]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${u}"/>`).join('')}</url>`;
      writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${pages.map(entry).join('\n')}\n</urlset>\n`, 'utf8');
    },
  };
}
