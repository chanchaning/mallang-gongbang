import { tr } from '../lib/i18n.js';
import { ArrowDown, ArrowUp, X } from 'lucide';
import { h, icon } from '../lib/dom.js';
import { bytes } from '../lib/format.js';

/** 순서 목록. items 배열을 직접 바꾸고 onchange 를 부른다. */
export function orderList({ items, onchange, onadd }) {
  const list = h('ol', { class: 'order' });
  let dragged = null;
  function move(from, to) {
    if (to < 0 || to >= items.length || from === to) return;
    items.splice(to, 0, ...items.splice(from, 1));
    render();
    onchange?.();
  }
  function button(text, node, onclick, disabled, key) {
    return h('button', { type: 'button', class: 'mini', onclick, disabled, 'data-key': key }, icon(node, 16), text);
  }
  function render() {
    list.replaceChildren(...items.map((item, i) => {
      const li = h('li', { draggable: 'true' },
        h('span', { class: 'num' }, String(i + 1)),
        h('span', { class: 'thumb' }, item.thumb || null),
        h('span', { class: 'file-name' }, h('span', { class: 'ellipsis', title: item.file.name }, item.file.name), h('small', {}, item.meta || bytes(item.file.size))),
        h('span', { class: 'row tight' },
          button(tr('위로'), ArrowUp, () => { move(i, i - 1); refocus(i - 1, 'up'); }, i === 0, 'up'),
          button(tr('아래로'), ArrowDown, () => { move(i, i + 1); refocus(i + 1, 'down'); }, i === items.length - 1, 'down'),
          button(tr('빼기'), X, () => { items.splice(i, 1); render(); onchange?.(); refocus(Math.min(i, items.length - 1), 'remove'); }, false, 'remove')));
      li.addEventListener('dragstart', (e) => { dragged = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); });
      li.addEventListener('dragover', (e) => { if (dragged != null) e.preventDefault(); });
      li.addEventListener('drop', (e) => { if (dragged == null) return; e.preventDefault(); e.stopPropagation(); move(dragged, i); dragged = null; });
      li.addEventListener('dragend', () => { dragged = null; });
      return li;
    }));
  }
  /** 다시 그려도 키보드 초점이 따라가게 한다. */
  function refocus(index, key) {
    const li = list.children[index];
    const b = li?.querySelector(`[data-key="${key}"]:not(:disabled)`) || li?.querySelector('button:not(:disabled)');
    b?.focus();
  }
  render();
  return { el: h('div', { class: 'order-wrap' }, list, h('button', { type: 'button', class: 'btn ghost', onclick: onadd }, tr('파일 더 넣기'))), render };
}
