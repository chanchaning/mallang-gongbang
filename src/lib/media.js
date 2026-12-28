import { AppError, MSG } from './errors.js';
import { withEngine } from './ffmpeg.js';

/** 브라우저가 읽을 수 있으면 길이와 크기를, 아니면 null 을 돌려준다. */
function metadata(tag, src) {
  return new Promise((resolve) => {
    const el = document.createElement(tag);
    el.preload = 'metadata';
    el.muted = true;
    const done = (v) => { clearTimeout(timer); el.onloadedmetadata = el.onerror = el.ontimeupdate = null; el.removeAttribute('src'); el.load(); resolve(v); };
    const read = () => done({ duration: el.duration, width: el.videoWidth || 0, height: el.videoHeight || 0 });
    const timer = setTimeout(() => done(null), 8000);
    el.onerror = () => done(null);
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration)) return read();
      // 녹화한 WebM 은 길이가 없어서 끝까지 한 번 옮겨 봐야 안다.
      el.ontimeupdate = () => { if (Number.isFinite(el.duration)) read(); };
      el.currentTime = 1e101;
    };
    el.src = src;
  });
}

export async function inspectVideo({ file, url }) {
  const src = url(file);
  const m = await metadata('video', src);
  if (m?.width && m.duration > 0) return { ...m, src, playable: true };
  // 브라우저가 재생하지 못하는 코덱은 처리 도구로 읽는다.
  const p = await withEngine([file], null, (s) => s.probe(0));
  if (!p.hasVideo || !p.width) throw new AppError(MSG.read, { kind: 'read' });
  return { duration: p.duration, width: p.width, height: p.height, src, playable: false };
}

export async function inspectAudio({ file, url }) {
  const src = url(file);
  const m = await metadata('audio', src);
  if (m?.duration > 0) return { duration: m.duration, src, playable: true };
  const p = await withEngine([file], null, (s) => s.probe(0));
  if (!p.hasAudio) throw new AppError(MSG.read, { kind: 'read' });
  return { duration: p.duration, src, playable: false };
}

/** 파형 막대 값. 큰 파일이나 못 푸는 형식은 파형 없이 간다. */
export async function audioPeaks(file, count = 240) {
  if (file.size > 40 * 1024 * 1024) return null;
  try {
    const ctx = new OfflineAudioContext(1, 1, 22050);
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    const data = buffer.getChannelData(0);
    const size = Math.max(1, Math.floor(data.length / count));
    const peaks = Array.from({ length: count }, (_, i) => {
      let max = 0;
      for (let j = i * size; j < Math.min(data.length, (i + 1) * size); j += 8) max = Math.max(max, Math.abs(data[j]));
      return max;
    });
    const top = Math.max(...peaks, 0.01);
    return peaks.map((p) => p / top);
  } catch {
    return null;
  }
}

export async function decodeImage(file) {
  try {
    return await createImageBitmap(file);
  } catch {
    throw new AppError(MSG.read, { kind: 'read' });
  }
}

export function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) throw new AppError(MSG.memory);
  g.imageSmoothingQuality = 'high';
  return { canvas, g };
}

export function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new AppError(MSG.memory));
      else if (blob.type !== type) reject(new AppError(MSG.unsupported));
      else resolve(blob);
    }, type, quality);
  });
}
