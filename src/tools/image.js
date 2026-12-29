import { tr } from '../lib/i18n.js';
import { h } from '../lib/dom.js';
import { extOf, bytes } from '../lib/format.js';
import { decodeImage, canvasOf, canvasBlob } from '../lib/media.js';
import { pillField, numberField, switchField, note } from '../components/fields.js';
import { cropBox } from '../components/crop.js';
import { imagePreview } from './shared.js';

const FORMATS = { PNG: ['image/png', 'png'], JPG: ['image/jpeg', 'jpg'], WebP: ['image/webp', 'webp'] };

async function inspect({ file, format, url }) {
  const bitmap = await decodeImage(file);
  const { width, height } = bitmap;
  bitmap.close();
  return { width, height, src: url(file), format };
}

/** 원본의 (sx,sy,sw,sh) 를 width × height 로 그려 저장한다. */
async function draw(item, format, { sx = 0, sy = 0, sw = item.width, sh = item.height, width = sw, height = sh, quality = 0.92 }) {
  const [type, ext] = FORMATS[format];
  const bitmap = await decodeImage(item.file);
  const { canvas, g } = canvasOf(width, height);
  if (format === 'JPG') { g.fillStyle = '#fff'; g.fillRect(0, 0, width, height); }
  g.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
  bitmap.close();
  const blob = await canvasBlob(canvas, type, quality);
  return { blob, ext: ext === 'jpg' && extOf(item.file.name) === 'jpeg' ? 'jpeg' : ext, info: `${width} × ${height}` };
}

const about = (item) => note(`${item.width} × ${item.height} · ${item.format}`);

const resize = {
  target: 'image',
  inspect,
  build(ctx) {
    const item = ctx.items[0];
    const { width: W, height: H } = item;
    const keep = switchField(tr('비율 유지'), true, (v) => { if (v) follow('w'); ctx.changed(); });
    const opts = { min: 1, max: 10000 };
    const width = numberField(tr('너비 (px)'), W, opts, () => { follow('w'); ctx.changed(); });
    const height = numberField(tr('높이 (px)'), H, opts, () => { follow('h'); ctx.changed(); });
    function follow(from) {
      if (!keep.value) return;
      if (from === 'w' && width.valid()) height.set(Math.max(1, Math.round((width.value * H) / W)));
      if (from === 'h' && height.valid()) width.set(Math.max(1, Math.round((height.value * W) / H)));
    }
    const quick = h('div', { class: 'row' }, [25, 50, 75].map((p) => h('button', { type: 'button', class: 'btn ghost small', onclick: () => {
      width.set(Math.max(1, Math.round((W * p) / 100)));
      height.set(Math.max(1, Math.round((H * p) / 100)));
      ctx.changed();
    } }, `${p}%`)));
    return {
      preview: [h('div', { class: 'media' }, imagePreview(item.src)), about(item)],
      settings: [h('div', { class: 'grid2' }, width.el, height.el), keep.el, quick, note(tr('형식은 원본 그대로 저장해요.'))],
      working: tr('크기를 바꾸고 있어요'),
      validate: () => (width.valid() && height.valid() ? null : tr('빨간 안내가 있는 칸을 고쳐 주세요.')),
      run: async () => ({ outputs: [await draw(item, item.format, { width: width.value, height: height.value })] }),
    };
  },
};

const crop = {
  target: 'image',
  inspect,
  build(ctx) {
    const item = ctx.items[0];
    const box = cropBox({ media: imagePreview(item.src), width: item.width, height: item.height, ratios: ['free', '1:1', '4:3', '16:9'], onchange: ctx.changed });
    return {
      preview: [box.stage, about(item)],
      settings: [box.controls],
      working: tr('자르고 있어요'),
      validate: () => (box.valid() ? null : tr('빨간 안내가 있는 칸을 고쳐 주세요.')),
      async run() {
        const r = box.rect();
        return { outputs: [await draw(item, item.format, { sx: r.x, sy: r.y, sw: r.w, sh: r.h })] };
      },
    };
  },
};

async function hasAlpha(item) {
  if (item.format === 'JPG') return false;
  const bitmap = await decodeImage(item.file);
  const k = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  const { canvas, g } = canvasOf(Math.max(1, Math.round(bitmap.width * k)), Math.max(1, Math.round(bitmap.height * k)));
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

const convert = {
  target: 'image',
  inspect,
  async build(ctx) {
    const item = ctx.items[0];
    const alpha = await hasAlpha(item);
    const value = h('output', {}, '90');
    const slider = h('input', { type: 'range', min: '10', max: '100', step: '1', value: '90', oninput: () => { value.textContent = slider.value; ctx.changed(); } });
    const quality = h('label', { class: 'field' }, h('span', { class: 'row between' }, tr('화질'), value), slider);
    const warn = note(tr('투명한 부분은 흰색이 돼요.'), 'warn');
    const sync = () => { quality.hidden = format.value === 'PNG'; warn.hidden = !(alpha && format.value === 'JPG'); };
    const format = pillField(tr('저장 형식'), [['PNG', 'PNG'], ['JPG', 'JPG'], ['WebP', 'WebP']], item.format === 'JPG' ? 'PNG' : 'JPG', () => { sync(); ctx.changed(); });
    sync();
    return {
      preview: [h('div', { class: 'media' }, imagePreview(item.src)), note(`${item.width} × ${item.height} · ${item.format} · ${bytes(item.file.size)}`)],
      settings: [format.el, quality, warn],
      working: tr('형식을 바꾸고 있어요'),
      async run() {
        const out = await draw(item, format.value, { quality: +slider.value / 100 });
        out.ext = FORMATS[format.value][1];
        return { outputs: [out] };
      },
    };
  },
};

export default { 'image-resize': resize, 'image-crop': crop, 'image-convert': convert };
