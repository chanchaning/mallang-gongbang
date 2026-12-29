import { tr, link } from '../lib/i18n.js';
import * as L from 'lucide';
import { tools } from '../lib/content.js';
import { SLOGAN } from '../config.js';
import { h, icon, mascot } from '../lib/dom.js';

export const CATEGORIES = { gif: 'GIF', image: tr('이미지'), video: tr('동영상'), audio: tr('음성'), pdf: 'PDF' };

const ICONS = { film: L.Film, images: L.Images, 'wand-sparkles': L.WandSparkles, eraser: L.Eraser, 'minimize-2': L.Minimize2, 'file-video': L.FileVideoCamera, scaling: L.Scaling, crop: L.Crop, 'arrow-right-left': L.ArrowRightLeft, scissors: L.Scissors, music: L.Music, link: L.Link, 'volume-2': L.Volume2, files: L.Files, split: L.Split, 'layout-grid': L.LayoutGrid, 'file-image': L.FileImage, 'image-down': L.ImageDown, 'qr-code': L.QrCode };

export function searchTools(query) {
  const q = query.trim().toLowerCase();
  if (!q) return tools;
  return tools.filter((t) => [t.name, t.desc, t.keywords, CATEGORIES[t.category]].join(' ').toLowerCase().includes(q));
}

const card = (t) => h('a', { class: 'card', href: link(`${t.id}/`) },
  h('span', { class: 'card-icon' }, icon(ICONS[t.icon])),
  h('span', { class: 'card-text' }, h('h3', {}, t.name), h('p', {}, t.desc)));

export function homePage() {
  const list = h('div', {});
  const status = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const search = h('input', { type: 'search', class: 'search', placeholder: tr('하고 싶은 일을 찾아보세요. 예: 자르기'), 'aria-label': tr('도구 검색'), autocomplete: 'off' });
  const draw = () => {
    const found = searchTools(search.value);
    status.textContent = search.value.trim() ? tr('도구 {0}개', found.length) : '';
    if (!found.length) {
      list.replaceChildren(h('div', { class: 'box center' },
        mascot('error'),
        h('p', {}, tr('\'{0}\'에 맞는 도구가 없어요. 다른 말로 찾아보세요.', search.value.trim())),
        h('button', { class: 'btn', type: 'button', onclick: () => { search.value = ''; draw(); search.focus(); } }, tr('전체 도구 보기'))));
      return;
    }
    list.replaceChildren(...Object.entries(CATEGORIES).flatMap(([id, name]) => {
      const items = found.filter((t) => t.category === id);
      if (!items.length) return [];
      return [h('section', { class: `cat ${id}`, id: `cat-${id}` }, h('h2', { class: 'pill-title' }, name), h('div', { class: 'grid' }, items.map(card)))];
    }));
  };
  search.addEventListener('input', draw);
  draw();
  return h('div', {},
    h('div', { class: 'hero' },
      mascot('idle', 'mascot hero-mascot'),
      h('div', { class: 'hero-text' },
        h('h1', {}, SLOGAN),
        h('p', {}, tr('GIF, 이미지, 동영상, 음성, PDF를 가입 없이 바꾸고 다듬어요. 파일은 내 브라우저 안에서만 처리돼요.')),
        search, status)),
    list);
}
