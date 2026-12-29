import { tr } from '../lib/i18n.js';
import { ArrowLeft, ArrowRight, RotateCw, Trash2, Undo2 } from 'lucide';
import { degrees } from 'pdf-lib';
import { h, icon } from '../lib/dom.js';
import { Cancelled } from '../lib/errors.js';
import { bytes, parseRanges } from '../lib/format.js';
import { loadPdf, openRender, renderPage, PDFDocument } from '../lib/pdf.js';
import { decodeImage, canvasOf, canvasBlob } from '../lib/media.js';
import { pillField, note } from '../components/fields.js';
import { orderList } from '../components/order.js';
import { toBlob } from './shared.js';

const stop = (signal) => { if (signal.aborted) throw new Cancelled(); };
const pdfOut = async (doc, info) => ({ blob: toBlob(await doc.save(), 'application/pdf'), ext: 'pdf', info: info ?? tr('{0}쪽', doc.getPageCount()) });

async function inspect({ file }) {
  const pdf = await loadPdf(file);
  return { pdf, pages: pdf.getPageCount() };
}

/** 첫 쪽 작은 그림. 못 그려도 도구는 계속 쓴다. */
async function thumbOf(file) {
  let r;
  try {
    r = await openRender(file);
    return await renderPage(r.doc, 1, { width: 80 });
  } catch {
    return null;
  } finally {
    r?.destroy();
  }
}

const merge = {
  target: 'pdf',
  list: { min: 2 },
  async inspect(args) {
    const meta = await inspect(args);
    return { ...meta, thumb: await thumbOf(args.file), meta: tr('{0}쪽 · {1}', meta.pages, bytes(args.file.size)) };
  },
  build(ctx) {
    const items = ctx.items;
    const total = note('');
    const sum = () => { total.textContent = tr('총 {0}쪽', items.reduce((n, i) => n + i.pages, 0)); };
    const order = orderList({ items, onadd: ctx.addFiles, onchange: () => { sum(); ctx.changed(); } });
    sum();
    return {
      preview: [order.el],
      settings: [total, note(tr('목록 순서대로 합쳐요.'))],
      working: tr('PDF를 합치고 있어요'),
      added: () => { order.render(); sum(); },
      async run({ signal, progress }) {
        const list = [...items];
        const out = await PDFDocument.create();
        for (const [i, item] of list.entries()) {
          stop(signal);
          for (const page of await out.copyPages(item.pdf, item.pdf.getPageIndices())) out.addPage(page);
          progress((i + 1) / list.length);
        }
        return { outputs: [await pdfOut(out)] };
      },
    };
  },
};

const split = {
  target: 'pdf',
  inspect,
  build(ctx) {
    const item = ctx.items[0];
    const n = item.pages;
    const ranges = h('input', { type: 'text', placeholder: tr('예: 1-3, 4-6'), oninput: () => { sync(); ctx.changed(); } });
    const error = h('p', { class: 'field-error', hidden: true }, tr('쪽 범위를 다시 확인해 주세요. 1부터 {0}까지 쓸 수 있어요. 예: 1-3, 5', n));
    const rangeField = h('div', { class: 'field' }, h('label', {}, tr('쪽 범위'), ranges), error);
    const count = note('');
    const mode = pillField(tr('방법'), [['each', tr('한 쪽씩')], ['range', tr('범위 직접 입력')]], 'each', () => { sync(); ctx.changed(); });
    const chosen = () => (mode.value === 'each' ? Array.from({ length: n }, (_, i) => [i + 1, i + 1]) : parseRanges(ranges.value, n));
    function sync() {
      rangeField.hidden = mode.value === 'each';
      const list = chosen();
      error.hidden = mode.value === 'each' || !ranges.value.trim() || !!list;
      count.hidden = !list;
      count.textContent = list ? tr('파일 {0}개가 만들어져요.', list.length) : '';
    }
    const thumb = h('div', { class: 'media' });
    thumbLarge(item.file, thumb);
    sync();
    return {
      preview: [thumb, note(tr('총 {0}쪽', n))],
      settings: [mode.el, rangeField, count],
      working: tr('PDF를 나누고 있어요'),
      asList: true,
      validate: () => (chosen() ? null : mode.value === 'range' && !ranges.value.trim() ? tr('쪽 범위를 적어 주세요.') : tr('빨간 안내가 있는 칸을 고쳐 주세요.')),
      async run({ signal, progress }) {
        const list = chosen();
        const outputs = [];
        for (const [i, [a, b]] of list.entries()) {
          stop(signal);
          const out = await PDFDocument.create();
          for (const page of await out.copyPages(item.pdf, Array.from({ length: b - a + 1 }, (_, k) => a - 1 + k))) out.addPage(page);
          outputs.push(await pdfOut(out, tr('{0}쪽{1}', a === b ? a : `${a}-${b}`, '')));
          progress((i + 1) / list.length);
        }
        return { outputs, meta: tr('파일 {0}개', outputs.length) };
      },
    };
  },
};

async function thumbLarge(file, box) {
  let r;
  try {
    r = await openRender(file);
    const canvas = await renderPage(r.doc, 1, { width: 480 });
    canvas.setAttribute('aria-label', tr('첫 쪽 미리보기'));
    box.append(canvas);
  } catch {
    box.append(note(tr('미리보기를 보여 줄 수 없지만 바꾸기는 할 수 있어요.')));
  } finally {
    r?.destroy();
  }
}

const pagesTool = {
  target: 'pdf',
  inspect,
  build(ctx) {
    const item = ctx.items[0];
    let alive = true;
    const initial = () => Array.from({ length: item.pages }, (_, i) => ({ index: i, turn: 0, removed: false, holder: h('span', { class: 'page-thumb' }) }));
    let pages = initial();
    const grid = h('ol', { class: 'pages' });
    let dragged = null;
    const thumbs = pages.map((p) => p.holder);
    const changed = () => { draw(); ctx.changed(); };
    function move(from, to) {
      if (to < 0 || to >= pages.length || from === to) return;
      pages.splice(to, 0, ...pages.splice(from, 1));
      changed();
    }
    function draw(focus) {
      const active = focus || (grid.contains(document.activeElement) ? [document.activeElement.closest('li')?.dataset.page, document.activeElement.dataset.key] : null);
      grid.replaceChildren(...pages.map((p, i) => {
        const button = (key, text, node, onclick, disabled) => h('button', { type: 'button', class: 'mini', 'data-key': key, onclick, disabled, 'aria-label': tr('{0}쪽 {1}', p.index + 1, text) }, icon(node, 16), text);
        p.holder.style.transform = `rotate(${p.turn}deg)`;
        const li = h('li', { class: p.removed ? 'removed' : null, draggable: 'true', 'data-page': String(p.index) },
          h('span', { class: 'page-frame' }, p.holder),
          h('strong', {}, tr('{0}쪽{1}', p.index + 1, p.removed ? tr(' (지움)') : '')),
          h('span', { class: 'page-buttons' },
            button('prev', tr('앞으로'), ArrowLeft, () => move(i, i - 1), i === 0),
            button('next', tr('뒤로'), ArrowRight, () => move(i, i + 1), i === pages.length - 1),
            button('turn', tr('돌리기'), RotateCw, () => { p.turn = (p.turn + 90) % 360; changed(); }, p.removed),
            p.removed
              ? button('remove', tr('되돌리기'), Undo2, () => { p.removed = false; changed(); })
              : button('remove', tr('지우기'), Trash2, () => { p.removed = true; changed(); })));
        li.addEventListener('dragstart', (e) => { dragged = i; e.dataTransfer.setData('text/plain', String(i)); });
        li.addEventListener('dragover', (e) => { if (dragged != null) e.preventDefault(); });
        li.addEventListener('drop', (e) => { if (dragged == null) return; e.preventDefault(); e.stopPropagation(); const from = dragged; dragged = null; move(from, i); });
        li.addEventListener('dragend', () => { dragged = null; });
        return li;
      }));
      if (active?.[1]) {
        const li = grid.querySelector(`li[data-page="${active[0]}"]`);
        (li?.querySelector(`[data-key="${active[1]}"]:not(:disabled)`) || li?.querySelector('button:not(:disabled)'))?.focus();
      }
    }
    draw();
    (async () => {
      let r;
      try {
        r = await openRender(item.file);
        for (let i = 0; i < item.pages && alive; i++) thumbs[i].replaceChildren(await renderPage(r.doc, i + 1, { width: 160 }));
      } catch (e) {
        console.error(e);
      } finally {
        r?.destroy();
      }
    })();
    const resetButton = h('button', { type: 'button', class: 'btn ghost small', onclick: () => {
      pages = initial().map((p, i) => ({ ...p, holder: thumbs[i] }));
      changed();
    } }, tr('처음 상태로'));
    return {
      preview: [grid],
      settings: [note(tr('쪽을 끌어서 옮기거나 버튼으로 바꿔 주세요.')), resetButton],
      working: tr('PDF를 저장하고 있어요'),
      validate: () => (pages.every((p) => p.removed) ? tr('쪽을 하나 이상 남겨 주세요.') : null),
      async run({ signal }) {
        const keep = pages.filter((p) => !p.removed);
        const out = await PDFDocument.create();
        const copied = await out.copyPages(item.pdf, keep.map((p) => p.index));
        stop(signal);
        copied.forEach((page, i) => {
          page.setRotation(degrees((page.getRotation().angle + keep[i].turn) % 360));
          out.addPage(page);
        });
        return { outputs: [await pdfOut(out)] };
      },
      destroy: () => { alive = false; },
    };
  },
};

const A4 = [595.28, 841.89];

const imageToPdf = {
  target: 'image',
  list: { min: 1 },
  async inspect({ file, url }) {
    const bitmap = await decodeImage(file);
    const { width, height } = bitmap;
    bitmap.close();
    return { width, height, thumb: h('img', { src: url(file), alt: '' }) };
  },
  build(ctx) {
    const items = ctx.items;
    const size = pillField(tr('쪽 크기'), [['image', tr('이미지 크기 그대로')], ['a4', 'A4']], 'image', ctx.changed);
    const order = orderList({ items, onadd: ctx.addFiles, onchange: ctx.changed });
    return {
      preview: [order.el],
      settings: [size.el, note(tr('이미지 한 장이 한 쪽이 돼요.'))],
      working: tr('PDF를 만들고 있어요'),
      added: () => order.render(),
      async run({ signal, progress }) {
        const list = [...items];
        const out = await PDFDocument.create();
        for (const [i, item] of list.entries()) {
          stop(signal);
          // 캔버스를 거쳐야 휴대폰 사진의 회전 정보가 반영된다. JPG 만 JPG 로 둔다.
          const jpg = item.format === 'JPG';
          const bitmap = await decodeImage(item.file);
          const { canvas, g } = canvasOf(bitmap.width, bitmap.height);
          g.drawImage(bitmap, 0, 0);
          bitmap.close();
          const data = await (await canvasBlob(canvas, jpg ? 'image/jpeg' : 'image/png', 0.95)).arrayBuffer();
          const image = jpg ? await out.embedJpg(data) : await out.embedPng(data);
          let [pw, ph] = [image.width, image.height];
          let [w, h2] = [pw, ph];
          if (size.value === 'a4') {
            [pw, ph] = image.width > image.height ? [A4[1], A4[0]] : A4;
            const k = Math.min(pw / image.width, ph / image.height);
            [w, h2] = [image.width * k, image.height * k];
          }
          out.addPage([pw, ph]).drawImage(image, { x: (pw - w) / 2, y: (ph - h2) / 2, width: w, height: h2 });
          progress((i + 1) / list.length);
        }
        return { outputs: [await pdfOut(out)] };
      },
    };
  },
};

const pdfToImage = {
  target: 'pdf',
  inspect,
  build(ctx) {
    const item = ctx.items[0];
    const format = pillField(tr('저장 형식'), [['png', 'PNG'], ['jpg', 'JPG']], 'png', ctx.changed);
    const dpi = pillField(tr('선명도'), [['150', tr('보통 (150dpi)')], ['220', tr('선명 (220dpi)')]], '150', ctx.changed);
    const thumb = h('div', { class: 'media' });
    thumbLarge(item.file, thumb);
    return {
      preview: [thumb, note(tr('총 {0}쪽', item.pages))],
      settings: [format.el, dpi.el, note(tr('이미지 {0}개가 만들어져요.', item.pages))],
      working: tr('이미지로 바꾸고 있어요'),
      asList: true,
      async run({ signal, progress }) {
        const ext = format.value;
        const r = await openRender(item.file);
        const outputs = [];
        try {
          for (let i = 1; i <= item.pages; i++) {
            stop(signal);
            const canvas = await renderPage(r.doc, i, { scale: +dpi.value / 72 });
            const blob = await canvasBlob(canvas, ext === 'jpg' ? 'image/jpeg' : 'image/png', 0.92);
            outputs.push({ blob, ext, info: tr('{0}쪽 · {1} × {2}', i, canvas.width, canvas.height) });
            canvas.width = 0;
            progress(i / item.pages);
          }
        } finally {
          r.destroy();
        }
        return { outputs, meta: tr('이미지 {0}개', outputs.length) };
      },
    };
  },
};

export default { 'pdf-merge': merge, 'pdf-split': split, 'pdf-pages': pagesTool, 'image-to-pdf': imageToPdf, 'pdf-to-image': pdfToImage };
