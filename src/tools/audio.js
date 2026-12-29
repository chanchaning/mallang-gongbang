import { tr } from '../lib/i18n.js';
import { Music } from 'lucide';
import { h, icon } from '../lib/dom.js';
import { secs, bytes, extOf } from '../lib/format.js';
import { withEngine } from '../lib/ffmpeg.js';
import { inspectAudio, audioPeaks } from '../lib/media.js';
import { pillField, note } from '../components/fields.js';
import { rangeSelector } from '../components/range.js';
import { orderList } from '../components/order.js';
import { toBlob } from './shared.js';

const ENCODE = { mp3: ['-c:a', 'libmp3lame', '-q:a', '2'], wav: ['-c:a', 'pcm_s16le'] };
const TYPE = { mp3: 'audio/mpeg', wav: 'audio/wav' };
const formatField = (ctx, value = 'mp3') => pillField(tr('저장 형식'), [['mp3', 'MP3'], ['wav', 'WAV']], value, ctx.changed);

function player(item) {
  if (!item.playable) return { el: note(tr('미리 듣기는 할 수 없지만 바꾸기는 할 수 있어요.'), 'warn'), media: null };
  const audio = h('audio', { src: item.src, controls: true, preload: 'auto' });
  return { el: audio, media: audio };
}

async function render(file, signal, progress, ext, { before = [], filters = [], duration }) {
  const data = await withEngine([file], signal, async (s) => {
    const out = s.out(`out.${ext}`);
    await s.exec([...before, '-i', s.path(0), '-vn', '-map', '0:a:0', ...(filters.length ? ['-af', filters.join(',')] : []), ...ENCODE[ext], out], { duration, progress });
    return s.read(out);
  });
  return { blob: toBlob(data, TYPE[ext]), ext, info: secs(duration) };
}

const single = (build) => ({ target: 'audio', engine: true, inspect: inspectAudio, build });

const trim = single(async (ctx) => {
  const item = ctx.items[0];
  const { el, media } = player(item);
  const range = rangeSelector({ duration: item.duration, media, peaks: await audioPeaks(item.file), onchange: ctx.changed });
  const format = formatField(ctx);
  return {
    preview: [el, range.el],
    settings: [format.el],
    working: tr('음성을 자르고 있어요'),
    validate: () => (range.valid() ? null : tr('빨간 안내가 있는 칸을 고쳐 주세요.')),
    async run({ signal, progress }) {
      const length = range.end - range.start;
      return { outputs: [await render(item.file, signal, progress, format.value, { before: ['-ss', String(range.start), '-t', length.toFixed(2)], duration: length })] };
    },
    destroy: () => media?.pause(),
  };
});

const volume = single((ctx) => {
  const item = ctx.items[0];
  const { el, media } = player(item);
  const value = h('output', {}, '100%');
  const loud = note(tr('소리를 많이 키우면 찢어질 수 있어요.'), 'warn');
  loud.hidden = true;
  const slider = h('input', { type: 'range', min: '0', max: '300', step: '5', value: '100', oninput: () => {
    value.textContent = `${slider.value}%`;
    slider.setAttribute('aria-valuetext', `${slider.value}%`);
    loud.hidden = +slider.value <= 100;
    ctx.changed();
  } });
  const format = formatField(ctx);
  return {
    preview: [el, note(secs(item.duration))],
    settings: [h('label', { class: 'field' }, h('span', { class: 'row between' }, tr('음량'), value), slider), loud, format.el],
    working: tr('음량을 바꾸고 있어요'),
    validate: () => (slider.value === '100' ? tr('음량을 100%가 아닌 값으로 바꿔 주세요.') : null),
    async run({ signal, progress }) {
      return { outputs: [await render(item.file, signal, progress, format.value, { filters: [`volume=${+slider.value / 100}`], duration: item.duration })] };
    },
    destroy: () => media?.pause(),
  };
});

const convert = single((ctx) => {
  const item = ctx.items[0];
  const { el, media } = player(item);
  const format = formatField(ctx, extOf(item.file.name) === 'mp3' || item.format === 'MP3' ? 'wav' : 'mp3');
  return {
    preview: [el, note(secs(item.duration))],
    settings: [format.el],
    working: tr('형식을 바꾸고 있어요'),
    async run({ signal, progress }) {
      return { outputs: [await render(item.file, signal, progress, format.value, { duration: item.duration })] };
    },
    destroy: () => media?.pause(),
  };
});

const join = {
  target: 'audio',
  engine: true,
  list: { min: 2 },
  async inspect(args) {
    const meta = await inspectAudio(args);
    return { ...meta, thumb: icon(Music, 20), meta: `${bytes(args.file.size)} · ${secs(meta.duration)}` };
  },
  build(ctx) {
    const items = ctx.items;
    const format = formatField(ctx);
    const total = note('');
    const sum = () => { total.textContent = tr('이어 붙인 길이 {0}', secs(items.reduce((n, i) => n + i.duration, 0))); };
    const order = orderList({ items, onadd: ctx.addFiles, onchange: () => { sum(); ctx.changed(); } });
    sum();
    return {
      preview: [order.el, total],
      settings: [format.el],
      working: tr('음성을 이어 붙이고 있어요'),
      added: () => { order.render(); sum(); },
      async run({ signal, progress }) {
        const list = [...items];
        const ext = format.value;
        const duration = list.reduce((n, i) => n + i.duration, 0);
        const data = await withEngine(list.map((i) => i.file), signal, async (s) => {
          const inputs = list.flatMap((_, i) => ['-i', s.path(i)]);
          // 형식이 달라도 이어지도록 같은 표본 속도와 채널로 맞춘다.
          const parts = list.map((_, i) => `[${i}:a:0]aformat=sample_rates=44100:channel_layouts=stereo[a${i}]`);
          const graph = `${parts.join(';')};${list.map((_, i) => `[a${i}]`).join('')}concat=n=${list.length}:v=0:a=1[out]`;
          const out = s.out(`out.${ext}`);
          await s.exec([...inputs, '-filter_complex', graph, '-map', '[out]', ...ENCODE[ext], out], { duration, progress });
          return s.read(out);
        });
        return { outputs: [{ blob: toBlob(data, TYPE[ext]), ext, info: secs(duration) }] };
      },
    };
  },
};

export default { 'audio-trim': trim, 'audio-join': join, 'audio-volume': volume, 'audio-convert': convert };
