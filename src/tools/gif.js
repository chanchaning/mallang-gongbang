import { tr } from '../lib/i18n.js';
import { h } from '../lib/dom.js';
import { AppError, MSG } from '../lib/errors.js';
import { bytes, round1, secs } from '../lib/format.js';
import { parseGif, effectiveDelays, gifSeconds, splitDelays, setDelays } from '../lib/gif.js';
import { withEngine } from '../lib/ffmpeg.js';
import { inspectVideo, decodeImage, canvasOf, canvasBlob } from '../lib/media.js';
import { selectField, pillField, numberField, switchField, note } from '../components/fields.js';
import { rangeSelector } from '../components/range.js';
import { cropBox } from '../components/crop.js';
import { orderList } from '../components/order.js';
import { videoPreview, imagePreview, toBlob } from './shared.js';

async function inspectGif({ file, url }) {
  const data = new Uint8Array(await file.arrayBuffer());
  let info;
  try { info = parseGif(data); } catch { throw new AppError(MSG.read, { kind: 'read' }); }
  const src = url(file);
  // 브라우저가 못 그리는 GIF 는 깨진 파일로 본다.
  await decodeImage(file).then((b) => b.close());
  return { ...info, src };
}

/** 장면 지연을 원하는 값으로 고친 GIF 결과 */
function gifOutput(data, delaysFor) {
  const made = parseGif(data);
  const delays = delaysFor(made.delays.length);
  setDelays(data, delays);
  const final = parseGif(data);
  return { blob: toBlob(data, 'image/gif'), ext: 'gif', info: `${secs(gifSeconds(final.delays))} · ${final.width} × ${final.height}` };
}

const videoToGif = {
  target: 'video',
  engine: true,
  desc: tr('원하는 구간을 골라 움직이는 그림으로 만들어요.'),
  inspect: inspectVideo,
  build(ctx) {
    const item = ctx.items[0];
    const { el, media } = videoPreview(item);
    const long = note(tr('구간이 길면 용량이 커지고 오래 걸려요.'), 'warn');
    const range = rangeSelector({ duration: item.duration, start: 0, end: Math.min(5, item.duration), media, onchange: () => { long.hidden = range.end - range.start <= 15; ctx.changed(); } });
    long.hidden = range.end - range.start <= 15;
    const widths = [['0', tr('원본')], ...[640, 480, 320, 240].map((w) => [String(w), `${w}px`, w > item.width])];
    const width = selectField(tr('가로 크기'), widths, item.width >= 480 ? '480' : '0', ctx.changed);
    const fps = pillField(tr('초당 장면 수'), [['5', tr('5장')], ['10', tr('10장')], ['15', tr('15장')], ['20', tr('20장')]], '10', ctx.changed);
    const count = numberField(tr('반복 횟수'), 3, { min: 2, max: 100 }, ctx.changed);
    count.el.hidden = true;
    const repeat = selectField(tr('반복'), [['0', tr('계속 반복')], ['once', tr('한 번')], ['count', tr('횟수 직접')]], '0', (v) => { count.el.hidden = v !== 'count'; ctx.changed(); });
    return {
      preview: [el, range.el, long],
      settings: [width.el, fps.el, repeat.el, count.el],
      working: tr('GIF를 만들고 있어요'),
      validate: () => (!range.valid() || (repeat.value === 'count' && !count.valid()) ? tr('빨간 안내가 있는 칸을 고쳐 주세요.') : null),
      async run({ signal, progress }) {
        const length = range.end - range.start;
        const scale = +width.value ? `,scale=${+width.value}:-1:flags=lanczos` : '';
        // GIF 의 loop 값은 "처음 한 번 뒤에 더 도는 횟수"다. -1 은 반복 없음.
        const loop = repeat.value === 'once' ? -1 : repeat.value === 'count' ? count.value - 1 : 0;
        const data = await withEngine([item.file], signal, async (s) => {
          const out = s.out('out.gif');
          await s.exec(['-ss', String(range.start), '-t', length.toFixed(2), '-i', s.path(0), '-an',
            '-filter_complex', `[0:v]fps=${+fps.value}${scale},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a`,
            '-loop', String(loop), out], { duration: length, progress });
          return s.read(out);
        });
        return { outputs: [gifOutput(data, (n) => splitDelays(Math.round(length * 100), n))] };
      },
      destroy: () => media?.pause(),
    };
  },
};

async function inspectStill({ file, url }) {
  const bitmap = await decodeImage(file);
  const { width, height } = bitmap;
  bitmap.close();
  const src = url(file);
  return { width, height, src, thumb: h('img', { src, alt: '' }) };
}

const gifMaker = {
  target: 'image',
  engine: true,
  list: { min: 2 },
  inspect: inspectStill,
  build(ctx) {
    const items = ctx.items;
    const img = h('img', { alt: tr('정한 속도로 움직이는 미리보기') });
    const interval = numberField(tr('장면 간격 (초)'), 0.5, { min: 0.1, max: 5, step: 0.1, integer: false }, () => { restart(); ctx.changed(); });
    const firstWidth = items[0].width;
    const widths = firstWidth < 640
      ? [[String(firstWidth), tr('원본 ({0}px)', firstWidth)], ...[480, 320].filter((w) => w < firstWidth).map((w) => [String(w), `${w}px`])]
      : [['640', '640px'], ['480', '480px'], ['320', '320px']];
    const width = pillField(tr('가로 크기'), widths, widths[0][0], ctx.changed);
    const repeat = pillField(tr('반복'), [['0', tr('계속 반복')], ['-1', tr('한 번')]], '0', ctx.changed);
    let frame = 0;
    let timer;
    function show() {
      if (!items.length) return;
      frame %= items.length;
      img.src = items[frame].src;
    }
    function restart() {
      clearInterval(timer);
      frame = 0;
      show();
      if (interval.valid()) timer = setInterval(() => { frame++; show(); }, interval.value * 1000);
    }
    const order = orderList({ items, onadd: ctx.addFiles, onchange: () => { restart(); ctx.changed(); } });
    restart();
    return {
      preview: [h('div', { class: 'media' }, img), order.el],
      settings: [interval.el, width.el, repeat.el, note(tr('비율은 첫 이미지를 따라요. 비율이 다른 이미지는 흰 여백이 생겨요.'))],
      working: tr('GIF를 만들고 있어요'),
      added: () => { order.render(); restart(); },
      validate: () => (interval.valid() ? null : tr('빨간 안내가 있는 칸을 고쳐 주세요.')),
      async run({ signal, progress }) {
        const list = [...items];
        const W = Math.min(+width.value, list[0].width);
        const H = Math.max(1, Math.round((list[0].height * W) / list[0].width));
        const cs = Math.round(interval.value * 100);
        const data = await withEngine([], signal, async (s) => {
          const lines = [];
          for (const [i, item] of list.entries()) {
            const bitmap = await decodeImage(item.file);
            const { canvas, g } = canvasOf(W, H);
            g.fillStyle = '#fff';
            g.fillRect(0, 0, W, H);
            const k = Math.min(W / bitmap.width, H / bitmap.height);
            g.drawImage(bitmap, Math.round((W - bitmap.width * k) / 2), Math.round((H - bitmap.height * k) / 2), Math.round(bitmap.width * k), Math.round(bitmap.height * k));
            bitmap.close();
            const png = await canvasBlob(canvas, 'image/png');
            lines.push(await s.write(`f${String(i).padStart(4, '0')}.png`, new Uint8Array(await png.arrayBuffer())));
            progress((i + 1) / list.length / 2);
          }
          // 이름이 번호 순서라 그대로 순서 입력으로 읽는다.
          const pattern = lines[0].replace('0000.png', '%04d.png');
          const out = s.out('out.gif');
          await s.exec(['-framerate', `100/${cs}`, '-i', pattern,
            '-filter_complex', '[0:v]split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a',
            '-loop', repeat.value, out], { duration: (list.length * cs) / 100, progress: (p) => progress(0.5 + p / 2) });
          return s.read(out);
        });
        return { outputs: [gifOutput(data, (n) => Array(n).fill(cs))] };
      },
      destroy: () => clearInterval(timer),
    };
  },
};

const CAPTION_COLORS = { white: ['#fff', '#000'], black: ['#000', '#fff'], yellow: ['#ffe14d', '#000'] };

async function captionPng(text, W, H, { position, size, color }) {
  const lines = text.split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 2);
  let px = Math.max(10, Math.round(Math.min(W, H * 1.6) * { small: 0.065, normal: 0.09, large: 0.125 }[size]));
  await document.fonts.load(`700 ${px}px Pretendard`, text).catch(() => {});
  const { canvas, g } = canvasOf(W, H);
  const font = () => `700 ${px}px Pretendard, 'Malgun Gothic', sans-serif`;
  g.font = font();
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > W * 0.94) px = Math.max(8, Math.floor((px * W * 0.94) / widest));
  g.font = font();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(2, px / 6);
  [g.fillStyle, g.strokeStyle] = CAPTION_COLORS[color];
  const lh = px * 1.25;
  const block = lh * lines.length;
  const top = { top: H * 0.04, middle: (H - block) / 2, bottom: H - block - H * 0.04 }[position];
  lines.forEach((l, i) => {
    const y = top + lh * i + lh / 2;
    g.strokeText(l, W / 2, y);
    g.fillText(l, W / 2, y);
  });
  return new Uint8Array(await (await canvasBlob(canvas, 'image/png')).arrayBuffer());
}

/** 소수 지연을 누적해서 0.01초 정수로 나눈다. */
function roundCumulative(values) {
  let sum = 0;
  return values.map((v) => { const from = Math.round(sum); sum += v; return Math.round(sum) - from; });
}

const gifEdit = {
  target: 'gif',
  engine: true,
  inspect: inspectGif,
  build(ctx) {
    const item = ctx.items[0];
    const { width: SW, height: SH } = item;
    let widthTouched = false;
    let cropOn = false;
    const img = imagePreview(item.src);
    const crop = cropBox({ media: img, width: SW, height: SH, ratios: ['free', '1:1', '4:3', '16:9'], onchange: () => { sync(); ctx.changed(); } });
    crop.stage.classList.add('off');
    crop.controls.hidden = true;
    const base = () => (cropOn ? crop.rect() : { x: 0, y: 0, w: SW, h: SH });
    const width = numberField(tr('가로 (px)'), SW, { min: 1, max: 4000 }, () => { widthTouched = true; sync(); ctx.changed(); });
    const heightNote = note('');
    const cropSwitch = switchField(tr('자르기 켜기'), false, (v) => {
      cropOn = v;
      crop.stage.classList.toggle('off', !v);
      crop.controls.hidden = !v;
      sync();
      ctx.changed();
    });
    function sync() {
      const r = base();
      if (!widthTouched) width.set(r.w);
      heightNote.textContent = width.valid() ? tr('세로 {0}px (비율 유지)', Math.max(1, Math.round((r.h * width.value) / r.w))) : '';
    }
    const speed = selectField(tr('속도'), ['0.25', '0.5', '1', '1.5', '2', '4'].map((v) => [v, tr('{0}배', v)]), '1', ctx.changed);
    const reverse = switchField(tr('거꾸로 재생'), false, ctx.changed);
    const text = h('textarea', { rows: '2', maxlength: '40', placeholder: tr('자막 (40자, 2줄까지)'), oninput: () => {
      const lines = text.value.split('\n');
      if (lines.length > 2) text.value = `${lines[0]}\n${lines.slice(1).join(' ')}`;
      ctx.changed();
    } });
    const position = pillField(tr('위치'), [['top', tr('위')], ['middle', tr('가운데')], ['bottom', tr('아래')]], 'bottom', ctx.changed);
    const size = pillField(tr('크기'), [['small', tr('작게')], ['normal', tr('보통')], ['large', tr('크게')]], 'normal', ctx.changed);
    const color = pillField(tr('색'), [['white', tr('흰색')], ['black', tr('검정')], ['yellow', tr('노랑')]], 'white', ctx.changed);
    const group = (title, ...body) => h('details', { class: 'group' }, h('summary', {}, title), h('div', { class: 'stack' }, body));
    sync();
    return {
      preview: [crop.stage, note(tr('{0} × {1} · {2} · {3}장면', SW, SH, secs(gifSeconds(item.delays)), item.delays.length))],
      settings: [
        group(tr('크기'), width.el, heightNote),
        group(tr('자르기'), cropSwitch.el, crop.controls),
        group(tr('속도'), speed.el),
        group(tr('거꾸로'), reverse.el),
        group(tr('자막'), h('label', { class: 'field' }, tr('글'), text), position.el, size.el, color.el),
      ],
      working: tr('GIF를 고치고 있어요'),
      validate() {
        if (!width.valid() || (cropOn && !crop.valid())) return tr('빨간 안내가 있는 칸을 고쳐 주세요.');
        const r = base();
        const changedSize = cropOn && (r.w !== SW || r.h !== SH);
        const same = !changedSize && width.value === r.w && speed.value === '1' && !reverse.value && !text.value.trim();
        return same ? tr('바꿀 설정을 하나 이상 골라 주세요.') : null;
      },
      async run({ signal, progress }) {
        const r = base();
        const W = width.value;
        const H = Math.max(1, Math.round((r.h * W) / r.w));
        const factor = +speed.value;
        let delays = effectiveDelays(item.delays);
        if (reverse.value) delays = [...delays].reverse();
        delays = delays.map((d) => d / factor);
        const totalCs = delays.reduce((a, c) => a + c, 0);
        const tooFast = Math.min(...delays) < 2; // 브라우저가 느리게 보여 주므로 장면을 솎는다.
        const filters = [];
        if (cropOn) filters.push(`crop=${r.w}:${r.h}:${r.x}:${r.y}:exact=1`);
        if (W !== r.w) filters.push(`scale=${W}:${H}:flags=lanczos`);
        if (reverse.value) filters.push('reverse');
        if (factor !== 1) filters.push(`setpts=PTS/${factor}`);
        if (tooFast) filters.push('fps=50');
        const caption = text.value.trim() ? await captionPng(text.value, W, H, { position: position.value, size: size.value, color: color.value }) : null;
        const loop = item.loop == null ? -1 : item.loop;
        const data = await withEngine([item.file], signal, async (s) => {
          const inputs = ['-i', s.path(0)];
          let graph = `[0:v]format=rgba${filters.map((f) => `,${f}`).join('')}`;
          if (caption) {
            inputs.push('-i', await s.write('caption.png', caption));
            graph += '[base];[base][1:v]overlay=format=auto';
          }
          graph += ',split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=dither=sierra2_4a:alpha_threshold=128';
          const out = s.out('out.gif');
          await s.exec([...inputs, '-filter_complex', graph, '-loop', String(loop), out], { duration: totalCs / 100, progress });
          return s.read(out);
        });
        return { outputs: [gifOutput(data, (n) => (!tooFast && n === delays.length ? roundCumulative(delays) : splitDelays(Math.round(totalCs), n)))] };
      },
    };
  },
};

const gifOptimize = {
  target: 'gif',
  engine: true,
  inspect: inspectGif,
  build(ctx) {
    const item = ctx.items[0];
    const level = pillField(tr('줄이는 정도'), [['light', tr('살짝 (256색)'), tr('화질 우선')], ['normal', tr('보통 (128색)'), tr('균형')], ['strong', tr('많이 (64색, 가로 75%)'), tr('용량 우선')]], 'normal', ctx.changed);
    return {
      preview: [h('div', { class: 'media' }, imagePreview(item.src)), note(tr('{0} × {1} · {2}장면 · {3}', item.width, item.height, item.delays.length, bytes(item.file.size)))],
      settings: [level.el],
      working: tr('용량을 줄이고 있어요'),
      async run({ signal, progress }) {
        const [colors, k] = { light: [256, 1], normal: [128, 1], strong: [64, 0.75] }[level.value];
        const scale = k < 1 ? `scale=${Math.max(1, Math.round(item.width * k))}:-1:flags=lanczos,` : '';
        const delays = effectiveDelays(item.delays);
        const data = await withEngine([item.file], signal, async (s) => {
          const out = s.out('out.gif');
          await s.exec(['-i', s.path(0), '-filter_complex',
            `[0:v]format=rgba,${scale}split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=diff:reserve_transparent=1[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
            '-loop', String(item.loop == null ? -1 : item.loop), out], { duration: gifSeconds(item.delays), progress });
          return s.read(out);
        });
        const total = delays.reduce((a, c) => a + c, 0);
        return { outputs: [gifOutput(data, (n) => (n === delays.length ? delays : splitDelays(total, n)))] };
      },
    };
  },
};

const gifToMp4 = {
  target: 'gif',
  engine: true,
  inspect: inspectGif,
  build(ctx) {
    const item = ctx.items[0];
    return {
      preview: [h('div', { class: 'media' }, imagePreview(item.src)), note(`${item.width} × ${item.height} · ${secs(gifSeconds(item.delays))}`)],
      settings: [note(tr('설정 없이 바로 바꿀 수 있어요.'))],
      working: tr('MP4로 바꾸고 있어요'),
      async run({ signal, progress }) {
        const seconds = gifSeconds(item.delays);
        const W = item.width + (item.width % 2);
        const H = item.height + (item.height % 2);
        const data = await withEngine([item.file], signal, async (s) => {
          const out = s.out('out.mp4');
          // 투명한 부분은 흰색으로 깐다.
          await s.exec(['-i', s.path(0), '-filter_complex',
            `[0:v]format=rgba,split[fg][m];[m]lutrgb=r=255:g=255:b=255:a=255[bg];[bg][fg]overlay=format=auto,pad=${W}:${H}:0:0:white,format=yuv420p`,
            '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-fps_mode', 'vfr', '-movflags', '+faststart', out], { duration: seconds, progress });
          return s.read(out);
        });
        return { outputs: [{ blob: toBlob(data, 'video/mp4'), ext: 'mp4', info: `${secs(round1(seconds))} · ${W} × ${H}` }] };
      },
    };
  },
};

export default { 'video-to-gif': videoToGif, 'gif-maker': gifMaker, 'gif-edit': gifEdit, 'gif-optimize': gifOptimize, 'gif-to-mp4': gifToMp4 };
