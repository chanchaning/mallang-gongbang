import { tr } from '../lib/i18n.js';
import { h } from '../lib/dom.js';
import { MSG } from '../lib/errors.js';

export function videoPreview(item, { controls = true } = {}) {
  if (!item.playable) {
    const box = h('div', { class: 'no-preview' }, h('p', {}, MSG.preview));
    return { el: box, media: null };
  }
  const video = h('video', { src: item.src, controls, playsinline: true, preload: 'auto' });
  return { el: video, media: video };
}

export const imagePreview = (src, alt = tr('미리보기')) => h('img', { src, alt, draggable: 'false' });

export const even = (n) => Math.max(2, Math.floor(n / 2) * 2);
export const toBlob = (data, type) => new Blob([data], { type });
