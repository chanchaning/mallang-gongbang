import { tr } from '../lib/i18n.js';
import { h } from '../lib/dom.js';
import { AppError, MSG } from '../lib/errors.js';
import { extOf, secs, bytes } from '../lib/format.js';
import { withEngine } from '../lib/ffmpeg.js';
import { inspectVideo } from '../lib/media.js';
import { pillField, note } from '../components/fields.js';
import { rangeSelector } from '../components/range.js';
import { cropBox } from '../components/crop.js';
import { videoPreview, even, toBlob } from './shared.js';

const FIX_EVEN = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
const sameContainer = (item) => (item.format === 'WebM' || extOf(item.file.name) === 'webm' ? 'webm' : 'mp4');

function codecs(ext, width, height, { crf = 23, audio = 128 } = {}) {
  if (ext === 'webm') {
    const kbps = Math.min(6000, Math.max(500, Math.round((width * height * 2.5) / 1000)));
    return ['-c:v', 'libvpx', '-crf', '10', '-b:v', `${kbps}k`, '-deadline', 'realtime', '-cpu-used', '4', '-pix_fmt', 'yuv420p', '-c:a', 'libvorbis', '-q:a', '4'];
  }
  return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', `${audio}k`, '-movflags', '+faststart'];
}

const MAPS = ['-map', '0:v:0', '-map', '0:a:0?'];

async function encode(item, signal, progress, { ext, before = [], filters = [FIX_EVEN], width, height, duration, quality }) {
  const data = await withEngine([item.file], signal, async (s) => {
    const out = s.out(`out.${ext}`);
    await s.exec([...before, '-i', s.path(0), ...MAPS, '-vf', filters.join(','), ...codecs(ext, width, height, quality), out], { duration, progress });
    return s.read(out);
  });
  return { blob: toBlob(data, `video/${ext}`), ext };
}

const info = (duration, w, h2) => `${secs(duration)} · ${w} × ${h2}`;
const meta = (item) => note(`${item.width} × ${item.height} · ${secs(item.duration)}`);

function simple(extra) {
  return { target: 'video', engine: true, inspect: inspectVideo, ...extra };
}

const trim = simple({
  build(ctx) {
    const item = ctx.items[0];
    const { el, media } = videoPreview(item);
    const range = rangeSelector({ duration: item.duration, media, onchange: ctx.changed });
    const ext = sameContainer(item);
    return {
      preview: [el, range.el],
      settings: [note(tr('{0}로 저장해요. 남길 구간을 골라 주세요.', ext === 'mp4' ? 'MP4' : 'WebM'))],
      working: tr('구간을 자르고 있어요'),
      validate: () => (range.valid() ? null : tr('빨간 안내가 있는 칸을 고쳐 주세요.')),
      async run({ signal, progress }) {
        const length = range.end - range.start;
        const out = await encode(item, signal, progress, { ext, before: ['-ss', String(range.start), '-t', length.toFixed(2)], width: item.width, height: item.height, duration: length });
        return { outputs: [{ ...out, info: info(length, even(item.width), even(item.height)) }] };
      },
      destroy: () => media?.pause(),
    };
  },
});

const crop = simple({
  build(ctx) {
    const item = ctx.items[0];
    const { el, media } = videoPreview(item, { controls: false });
    const box = cropBox({ media: el, width: item.width, height: item.height, ratios: ['free', '1:1', '16:9', '9:16'], even: true, onchange: ctx.changed });
    const play = media ? h('button', { type: 'button', class: 'btn ghost small', onclick: () => (media.paused ? media.play().catch(() => {}) : media.pause()) }, tr('재생 / 멈춤')) : null;
    return {
      preview: [box.stage, h('div', { class: 'row between' }, meta(item), play)],
      settings: [box.controls],
      working: tr('화면을 자르고 있어요'),
      validate: () => (box.valid() ? null : tr('빨간 안내가 있는 칸을 고쳐 주세요.')),
      async run({ signal, progress }) {
        const r = box.rect();
        const out = await encode(item, signal, progress, { ext: sameContainer(item), filters: [`crop=${r.w}:${r.h}:${r.x}:${r.y}`], width: r.w, height: r.h, duration: item.duration });
        return { outputs: [{ ...out, info: info(item.duration, r.w, r.h) }] };
      },
      destroy: () => media?.pause(),
    };
  },
});

const compress = simple({
  build(ctx) {
    const item = ctx.items[0];
    const { el, media } = videoPreview(item);
    const level = pillField(tr('줄이는 정도'), [['light', tr('살짝')], ['normal', tr('보통')], ['strong', tr('많이')]], 'normal', ctx.changed);
    const size = pillField(tr('해상도'), [['0', tr('원본')], ['720', '720p'], ['480', '480p']], '0', ctx.changed);
    return {
      preview: [el, meta(item)],
      settings: [level.el, size.el, note(tr('MP4로 저장해요. 지금 용량은 {0}예요.', bytes(item.file.size)))],
      working: tr('용량을 줄이고 있어요'),
      async run({ signal, progress }) {
        const quality = { light: { crf: 26, audio: 128 }, normal: { crf: 30, audio: 96 }, strong: { crf: 35, audio: 64 } }[level.value];
        // 720p, 480p 는 짧은 변 기준이고 원본보다 키우지 않는다.
        const short = Math.min(item.width, item.height);
        const k = +size.value ? Math.min(1, +size.value / short) : 1;
        const w = even(item.width * k);
        const h2 = even(item.height * k);
        const out = await encode(item, signal, progress, { ext: 'mp4', filters: [`scale=${w}:${h2}`], width: w, height: h2, duration: item.duration, quality });
        return { outputs: [{ ...out, info: info(item.duration, w, h2) }] };
      },
      destroy: () => media?.pause(),
    };
  },
});

const convert = simple({
  build(ctx) {
    const item = ctx.items[0];
    const { el, media } = videoPreview(item);
    const format = pillField(tr('저장 형식'), [['mp4', 'MP4'], ['webm', 'WebM']], sameContainer(item) === 'mp4' ? 'webm' : 'mp4', ctx.changed);
    return {
      preview: [el, meta(item)],
      settings: [format.el, note(tr('WebM은 MP4보다 오래 걸려요.'))],
      working: tr('형식을 바꾸고 있어요'),
      async run({ signal, progress }) {
        const out = await encode(item, signal, progress, { ext: format.value, width: item.width, height: item.height, duration: item.duration });
        return { outputs: [{ ...out, info: info(item.duration, even(item.width), even(item.height)) }] };
      },
      destroy: () => media?.pause(),
    };
  },
});

const extract = simple({
  build(ctx) {
    const item = ctx.items[0];
    const { el, media } = videoPreview(item);
    const format = pillField(tr('저장 형식'), [['mp3', 'MP3'], ['wav', 'WAV']], 'mp3', ctx.changed);
    return {
      preview: [el, meta(item)],
      settings: [format.el],
      working: tr('소리를 뽑고 있어요'),
      async run({ signal, progress }) {
        const ext = format.value;
        const data = await withEngine([item.file], signal, async (s) => {
          if (!(await s.probe(0)).hasAudio) throw new AppError(MSG.noAudio);
          const out = s.out(`out.${ext}`);
          await s.exec(['-i', s.path(0), '-vn', '-map', '0:a:0', ...(ext === 'mp3' ? ['-c:a', 'libmp3lame', '-q:a', '2'] : ['-c:a', 'pcm_s16le']), out], { duration: item.duration, progress });
          return s.read(out);
        });
        return { outputs: [{ blob: toBlob(data, ext === 'mp3' ? 'audio/mpeg' : 'audio/wav'), ext, info: secs(item.duration) }] };
      },
      destroy: () => media?.pause(),
    };
  },
});

export default { 'video-trim': trim, 'video-crop': crop, 'video-compress': compress, 'video-convert': convert, 'video-audio': extract };
