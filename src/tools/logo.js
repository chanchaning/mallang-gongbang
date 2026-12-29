import { tr } from '../lib/i18n.js';
import { h } from '../lib/dom.js';
import { AppError } from '../lib/errors.js';
import { clamp } from '../lib/format.js';
import { decodeImage, canvasOf, canvasBlob } from '../lib/media.js';
import { findLogo, fitLogo, restoreLogo, smoothEdge, fillBox, searchSide } from '../lib/unlogo.js';
import { keepProvenance } from '../lib/provenance.js';
import { pillField, switchField, note } from '../components/fields.js';
import { cropBox } from '../components/crop.js';
import { imagePreview } from './shared.js';

const TYPES = { PNG: ['image/png', 'png'], JPG: ['image/jpeg', 'jpg'], WebP: ['image/webp', 'webp'] };

async function pixels(file) {
  const bitmap = await decodeImage(file);
  const { canvas, g } = canvasOf(bitmap.width, bitmap.height);
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { canvas, g };
}

async function inspect({ file, format, url }) {
  const { canvas: { width, height }, g } = await pixels(file);
  const side = searchSide(width, height);
  const x = width - side;
  const y = height - side;
  const p = findLogo(g.getImageData(x, y, side, side), width, height);
  return { width, height, format, src: url(file), logo: p && { ...p, cx: p.cx + x, cy: p.cy + y } };
}

const logoEraser = {
  target: 'image',
  inspect,
  build(ctx) {
    const item = ctx.items[0];
    const { width: W, height: H, logo } = item;
    // 로고만 다루는 도구라서, 고를 수 있는 크기를 짧은 변의 1/5 로 묶는다.
    const limit = Math.max(64, Math.round(Math.min(W, H) / 5));
    const size = logo ? logo.size * 1.12 : (W > 1024 && H > 1024 ? 96 : 48) * 1.12;
    const cx = logo ? logo.cx : W - (W > 1024 && H > 1024 ? 112 : 56);
    const cy = logo ? logo.cy : H - (W > 1024 && H > 1024 ? 112 : 56);
    const box = cropBox({
      media: imagePreview(item.src), width: W, height: H, ratios: ['free'], label: tr('로고 영역'), onchange: ctx.changed,
      start: { x: cx - size / 2, y: cy - size / 2, w: size, h: size },
    });
    const where = pillField(tr('로고 위치'), [['auto', tr('자동으로 찾은 곳')], ['hand', tr('직접 고르기')]], logo ? 'auto' : 'hand', () => { sync(); ctx.changed(); });
    const how = pillField(tr('지우는 방법'), [['restore', tr('밑그림 되살리기')], ['fill', tr('주변 무늬로 채우기')]], 'restore', ctx.changed);
    const mine = switchField(tr('내가 만든 이미지예요'), false, ctx.changed);
    const hand = h('div', { class: 'stack' }, note(tr('상자를 로고에 딱 맞게 옮겨 주세요.')), box.controls, how.el);
    const sync = () => {
      const auto = where.value === 'auto';
      hand.hidden = auto;
      box.still(auto);
    };
    where.el.hidden = !logo;
    sync();
    return {
      preview: [box.stage, note(`${W} × ${H} · ${item.format}`)],
      settings: [
        logo ? note(tr('로고를 찾았어요.')) : note(tr('로고를 자동으로 찾지 못했어요. 로고가 보이면 직접 골라 주세요.'), 'warn'),
        where.el, hand, mine.el,
        note(tr('재미나이로 직접 만든 이미지에만 써 주세요. 눈에 보이는 로고만 지워요. 보이지 않는 AI 표시(SynthID)는 지우지 않아요.')),
      ],
      working: tr('로고를 지우고 있어요'),
      validate() {
        if (where.value === 'hand') {
          if (!box.valid()) return tr('빨간 안내가 있는 칸을 고쳐 주세요.');
          const r = box.rect();
          if (Math.max(r.w, r.h) > limit) return tr('상자는 가로, 세로 {0}px까지예요. 로고에 맞게 줄여 주세요.', limit);
          if (Math.min(r.w, r.h) < 8) return tr('상자가 너무 작아요.');
        }
        return mine.value ? null : tr('내가 만든 이미지인지 확인해 주세요.');
      },
      async run() {
        await new Promise((r) => setTimeout(r, 50)); // 진행 화면이 먼저 보이게 한다.
        const { canvas, g } = await pixels(item.file);
        const auto = where.value === 'auto';
        const r = auto ? { x: logo.cx - logo.size / 2, y: logo.cy - logo.size / 2, w: logo.size, h: logo.size } : box.rect();
        const pad = Math.max(48, Math.round(Math.max(r.w, r.h) * 1.5));
        const x = Math.floor(clamp(r.x - pad, 0, W - 1));
        const y = Math.floor(clamp(r.y - pad, 0, H - 1));
        const part = g.getImageData(x, y, Math.ceil(clamp(r.x + r.w + pad, 1, W)) - x, Math.ceil(clamp(r.y + r.h + pad, 1, H)) - y);
        const local = { ...r, x: r.x - x, y: r.y - y };
        const p = auto ? { ...logo, cx: logo.cx - x, cy: logo.cy - y } : how.value === 'restore' ? fitLogo(part, local) : null;
        if (p) {
          restoreLogo(part, p);
          if (item.format !== 'PNG') smoothEdge(part, p);
        } else if (how.value === 'restore') {
          throw new AppError(tr('상자 안에서 재미나이 로고 모양을 찾지 못했어요. 상자를 로고에 더 딱 맞추거나 "주변 무늬로 채우기"를 골라 주세요.'));
        } else if (!fillBox(part, local)) {
          throw new AppError(tr('이미지가 작아서 채울 무늬를 찾지 못했어요.'));
        }
        g.putImageData(part, x, y);
        const [type, ext] = TYPES[item.format];
        const blob = await keepProvenance(item.file, await canvasBlob(canvas, type, 0.95));
        return { outputs: [{ blob, ext, info: `${W} × ${H} · ${p ? tr('밑그림을 되살렸어요') : tr('주변 무늬로 채웠어요')}` }] };
      },
    };
  },
};

export default { 'logo-eraser': logoEraser };
