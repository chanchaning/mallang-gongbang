import { createElement } from 'lucide';
import { MASCOTS } from '../config.js';

/** 요소를 만든다. 문자열 자식은 항상 글자로 들어가므로 파일 이름이 HTML 로 해석되지 않는다. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

export function icon(node, size = 24) {
  const svg = createElement(node);
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

/** 우리가 그린 고정 SVG 만 넣는다. */
export function mascot(name, cls = 'mascot') {
  const span = h('span', { class: cls, 'data-mascot': name });
  span.innerHTML = MASCOTS[name];
  return span;
}

let uid = 0;
export const nextId = () => `id${++uid}`;
