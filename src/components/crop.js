import { tr } from '../lib/i18n.js';
import { h } from '../lib/dom.js';
import { clamp } from '../lib/format.js';
import { numberField, selectField } from './fields.js';

const RATIOS = { free: [tr('자유'), 0], '1:1': ['1:1', 1], '4:3': ['4:3', 4 / 3], '16:9': ['16:9', 16 / 9], '9:16': ['9:16', 9 / 16] };
const HANDLES = { nw: tr('왼쪽 위'), n: tr('위'), ne: tr('오른쪽 위'), e: tr('오른쪽'), se: tr('오른쪽 아래'), s: tr('아래'), sw: tr('왼쪽 아래'), w: tr('왼쪽') };

/**
 * media 요소 위에 올리는 자르기 상자. 좌표는 원본 px.
 * even: 동영상처럼 짝수 크기만 가능한 경우.
 */
export function cropBox({ media, width: W, height: H, ratios, even = false, onchange, start, label = tr('자르기 영역') }) {
  const min = even ? 2 : 1;
  let ratio = 0;
  const rect = { x: 0, y: 0, w: 0, h: 0 };
  const box = h('div', { class: 'crop-box', tabindex: '0', role: 'group', 'aria-label': tr('{0}. 방향키로 옮겨요', label) },
    Object.entries(HANDLES).map(([k, name]) => h('div', { class: `crop-handle ${k}`, 'data-h': k, tabindex: '0', role: 'button', 'aria-label': tr('{0} 손잡이. 방향키로 크기를 바꿔요', name) })));
  const stage = h('div', { class: 'stage' }, media, h('div', { class: 'crop-layer' }, box));
  /** 상자를 표시만 하고 움직이지 못하게 한다. */
  const still = (on) => { stage.classList.toggle('still', on); stage.lastChild.inert = on; };
  // 화면 요소의 높이 제한과 상관없이 상자 위치가 맞도록 원본 비율을 그대로 쓴다.
  stage.style.aspectRatio = `${W} / ${H}`;
  stage.style.width = `min(100%, ${Math.round((420 * W) / H)}px)`;

  const fields = {
    x: numberField(tr('왼쪽 (px)'), 0, { min: 0, max: W - min }, () => typed('x')),
    y: numberField(tr('위 (px)'), 0, { min: 0, max: H - min }, () => typed('y')),
    w: numberField(tr('너비 (px)'), W, { min, max: W }, () => typed('w')),
    h: numberField(tr('높이 (px)'), H, { min, max: H }, () => typed('h')),
  };
  const ratioField = selectField(tr('비율'), ratios.map((r) => [r, RATIOS[r][0]]), ratios[0], (v) => {
    ratio = RATIOS[v][1];
    center();
    onchange?.();
  });

  const snap = (n) => (even ? Math.floor(n / 2) * 2 : Math.round(n));
  function set(x, y, w, hh, skip) {
    rect.w = snap(clamp(w, min, W));
    rect.h = snap(clamp(hh, min, H));
    rect.x = Math.round(clamp(x, 0, W - rect.w));
    rect.y = Math.round(clamp(y, 0, H - rect.h));
    Object.assign(box.style, { left: `${(rect.x / W) * 100}%`, top: `${(rect.y / H) * 100}%`, width: `${(rect.w / W) * 100}%`, height: `${(rect.h / H) * 100}%` });
    for (const k of ['x', 'y', 'w', 'h']) if (k !== skip) fields[k].set(rect[k]);
  }
  /** 가운데 80% (비율이 있으면 그 안에서 가장 크게) */
  function center() {
    let w = W * 0.8;
    let hh = H * 0.8;
    if (ratio) {
      if (w / hh > ratio) w = hh * ratio; else hh = w / ratio;
    }
    set((W - w) / 2, (H - hh) / 2, w, hh);
  }
  function typed(key) {
    const f = fields[key];
    if (f.valid()) {
      const next = { ...rect, [key]: f.value };
      if (ratio && key === 'w') next.h = next.w / ratio;
      if (ratio && key === 'h') next.w = next.h * ratio;
      set(next.x, next.y, next.w, next.h, key);
    }
    onchange?.();
  }
  /** 손잡이 방향 k 로 (dx,dy) 만큼 움직인 결과 */
  function resize(from, k, dx, dy) {
    let l = from.x;
    let t = from.y;
    let r = from.x + from.w;
    let b = from.y + from.h;
    if (k.includes('w')) l = clamp(l + dx, 0, r - min);
    if (k.includes('e')) r = clamp(r + dx, l + min, W);
    if (k.includes('n')) t = clamp(t + dy, 0, b - min);
    if (k.includes('s')) b = clamp(b + dy, t + min, H);
    let w = r - l;
    let hh = b - t;
    if (ratio) {
      if (k === 'n' || k === 's') w = hh * ratio; else hh = w / ratio;
      const maxW = k.includes('w') ? from.x + from.w : W - from.x;
      const maxH = k.includes('n') ? from.y + from.h : H - from.y;
      const scale = Math.min(1, maxW / w, maxH / hh);
      w *= scale;
      hh *= scale;
      if (k.includes('w')) l = from.x + from.w - w;
      if (k.includes('n')) t = from.y + from.h - hh;
    }
    set(l, t, w, hh);
    onchange?.();
  }
  const move = (from, dx, dy) => { set(from.x + dx, from.y + dy, from.w, from.h); onchange?.(); };

  box.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const target = e.target;
    const k = target.dataset.h;
    target.focus();
    target.setPointerCapture(e.pointerId);
    const from = { ...rect };
    const scale = W / stage.getBoundingClientRect().width;
    const drag = (ev) => {
      const dx = (ev.clientX - e.clientX) * scale;
      const dy = (ev.clientY - e.clientY) * scale;
      if (k) resize(from, k, dx, dy); else move(from, dx, dy);
    };
    target.addEventListener('pointermove', drag);
    target.addEventListener('lostpointercapture', () => target.removeEventListener('pointermove', drag), { once: true });
  });
  box.addEventListener('keydown', (e) => {
    const step = (e.shiftKey ? 10 : 1) * (even ? 2 : 1);
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const k = e.target.dataset.h;
    if (k) resize({ ...rect }, k, ...d); else move({ ...rect }, ...d);
  });

  if (start) { set(start.x, start.y, start.w, start.h); stage.classList.add('logo-pick'); } else center();
  return {
    stage,
    still,
    controls: h('div', { class: 'crop-controls' }, ratios.length > 1 ? ratioField.el : null, h('div', { class: 'grid2' }, fields.x.el, fields.y.el, fields.w.el, fields.h.el)),
    rect: () => ({ ...rect }),
    valid: () => Object.values(fields).every((f) => f.valid()),
  };
}
