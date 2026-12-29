import { tr } from '../lib/i18n.js';
import { h } from '../lib/dom.js';
import { clamp, round1, secs } from '../lib/format.js';
import { numberField } from './fields.js';

/**
 * 구간 선택. 손잡이 2개, 시작/끝 입력, 선택 구간 재생.
 * media 가 없으면(미리보기 불가) 숫자로만 고른다.
 */
export function rangeSelector({ duration, start = 0, end = duration, media, peaks, onchange }) {
  const max = Math.max(0.1, round1(duration || 3600));
  let a = round1(clamp(start, 0, max));
  let b = round1(clamp(end || max, 0, max));
  let stopAt = null;

  const fill = h('div', { class: 'range-fill' });
  const handle = (which, label) => h('div', { class: 'range-handle', role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(max), 'data-which': which });
  const hStart = handle('a', tr('시작 지점'));
  const hEnd = handle('b', tr('끝 지점'));
  const track = h('div', { class: 'range-track' });
  if (peaks) track.append(waveform(peaks));
  track.append(fill, hStart, hEnd);

  const numberOpts = { min: 0, max, step: 0.1, integer: false };
  const from = numberField(tr('시작 (초)'), a.toFixed(1), numberOpts, () => typed());
  const to = numberField(tr('끝 (초)'), b.toFixed(1), numberOpts, () => typed());
  const order = h('p', { class: 'field-error', role: 'alert', hidden: true }, tr('끝은 시작보다 뒤여야 해요.'));
  const length = h('p', { class: 'hint' });

  function draw() {
    const pa = (a / max) * 100;
    const pb = (b / max) * 100;
    hStart.style.left = `${pa}%`;
    hEnd.style.left = `${pb}%`;
    fill.style.left = `${Math.min(pa, pb)}%`;
    fill.style.width = `${Math.max(0, pb - pa)}%`;
    hStart.setAttribute('aria-valuenow', String(a));
    hEnd.setAttribute('aria-valuenow', String(b));
    hStart.setAttribute('aria-valuetext', secs(a));
    hEnd.setAttribute('aria-valuetext', secs(b));
    order.hidden = !(b - a < 0.1 - 1e-9);
    length.textContent = tr('선택한 길이 {0}', secs(Math.max(0, b - a)));
  }
  function seek(t) { if (media && Number.isFinite(media.duration || 0)) { media.pause(); media.currentTime = t; } }
  function typed() {
    if (from.valid()) a = round1(from.value);
    if (to.valid()) b = round1(to.value);
    draw();
    onchange?.();
  }
  function move(which, value) {
    if (which === 'a') a = round1(clamp(value, 0, Math.max(0, b - 0.1)));
    else b = round1(clamp(value, Math.min(max, a + 0.1), max));
    from.set(a.toFixed(1));
    to.set(b.toFixed(1));
    draw();
    seek(which === 'a' ? a : b);
    onchange?.();
  }
  for (const el of [hStart, hEnd]) {
    const which = el.dataset.which;
    el.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 1 : 0.1;
      const now = which === 'a' ? a : b;
      const next = { ArrowLeft: now - step, ArrowDown: now - step, ArrowRight: now + step, ArrowUp: now + step, Home: 0, End: max }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      move(which, next);
    });
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.focus();
      el.setPointerCapture(e.pointerId);
      const drag = (ev) => {
        const r = track.getBoundingClientRect();
        move(which, ((ev.clientX - r.left) / r.width) * max);
      };
      el.addEventListener('pointermove', drag);
      el.addEventListener('lostpointercapture', () => el.removeEventListener('pointermove', drag), { once: true });
    });
  }

  const play = media ? h('button', {
    type: 'button', class: 'btn ghost small',
    onclick: () => { media.currentTime = a; stopAt = b; media.play().catch(() => {}); },
  }, tr('선택 구간 재생')) : null;
  media?.addEventListener('timeupdate', () => {
    if (stopAt != null && media.currentTime >= stopAt) { media.pause(); stopAt = null; }
  });

  draw();
  return {
    el: h('div', { class: 'range' }, track, h('div', { class: 'row' }, from.el, to.el), order, h('div', { class: 'row between' }, length, play)),
    get start() { return a; },
    get end() { return b; },
    valid: () => from.valid() && to.valid() && b - a >= 0.1 - 1e-9,
  };
}

function waveform(peaks) {
  const canvas = h('canvas', { class: 'wave', width: peaks.length * 3, height: 44, 'aria-hidden': 'true' });
  const g = canvas.getContext('2d');
  g.fillStyle = '#7656B8';
  peaks.forEach((p, i) => { const height = Math.max(2, p * 40); g.fillRect(i * 3, 22 - height / 2, 2, height); });
  return canvas;
}
