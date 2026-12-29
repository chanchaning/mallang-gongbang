import { tr } from './i18n.js';
import { extOf, bytes } from './format.js';
import { MAX_BYTES } from '../config.js';
import { AppError, MSG } from './errors.js';

const EXT = { jpeg: 'jpg' };
const FORMAT_EXT = { MP4: ['mp4'], WebM: ['webm'], MOV: ['mov'], GIF: ['gif'], PNG: ['png'], JPG: ['jpg', 'jpeg'], WebP: ['webp'], MP3: ['mp3'], WAV: ['wav'], M4A: ['m4a'], OGG: ['ogg'], PDF: ['pdf'] };
const MIME_FORMAT = { 'video/mp4': 'MP4', 'video/webm': 'WebM', 'video/quicktime': 'MOV', 'image/gif': 'GIF', 'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/webp': 'WebP', 'audio/mpeg': 'MP3', 'audio/wav': 'WAV', 'audio/x-wav': 'WAV', 'audio/mp4': 'M4A', 'audio/x-m4a': 'M4A', 'audio/ogg': 'OGG', 'application/pdf': 'PDF' };

const ascii = (b, a, n) => String.fromCharCode(...b.subarray(a, a + n));

/** 앞 몇 바이트로 실제 형식을 알아낸다. 모르면 null. */
export function sniff(b) {
  if (ascii(b, 0, 4) === 'GIF8') return 'GIF';
  if (b[0] === 0x89 && ascii(b, 1, 3) === 'PNG') return 'PNG';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'JPG';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'WebP';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') return 'WAV';
  if (ascii(b, 4, 4) === 'ftyp') {
    const brand = ascii(b, 8, 4);
    if (brand.startsWith('qt')) return 'MOV';
    if (brand.startsWith('M4A')) return 'M4A';
    return 'MP4';
  }
  if (['moov', 'mdat', 'wide', 'free'].includes(ascii(b, 4, 4))) return 'MOV';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'WebM';
  if (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'MP3';
  if (ascii(b, 0, 4) === 'OggS') return 'OGG';
  if (ascii(b, 0, Math.min(b.length, 1024)).includes('%PDF-')) return 'PDF';
  return null;
}

// 같은 상자(ISO BMFF)를 쓰는 형식끼리는 서로 인정한다.
const FAMILY = [['MP4', 'MOV', 'M4A']];
const sameFamily = (a, b) => a === b || FAMILY.some((f) => f.includes(a) && f.includes(b));

/**
 * 도구가 받는 파일인지 본다. accept 는 "MP4, WebM, MOV" 꼴.
 * 맞으면 형식 이름을 돌려주고 아니면 AppError 를 던진다.
 */
export async function checkFile(file, accept, target) {
  if (file.size > MAX_BYTES) throw new AppError(tr('파일이 너무 커요. 200MB까지 받을 수 있어요. (넣은 파일: {0})', bytes(file.size)), { kind: 'size' });
  if (!file.size) throw new AppError(MSG.read, { kind: 'read' });
  const formats = accept.split(', ');
  const ext = EXT[extOf(file.name)] || extOf(file.name);
  const byName = formats.find((f) => FORMAT_EXT[f].includes(ext)) || (formats.includes(MIME_FORMAT[file.type]) ? MIME_FORMAT[file.type] : null);
  let real;
  try {
    real = sniff(new Uint8Array(await file.slice(0, 1100).arrayBuffer()));
  } catch {
    throw new AppError(MSG.read, { kind: 'read' });
  }
  if (real) {
    const hit = formats.includes(real) ? real : formats.find((f) => sameFamily(f, real));
    if (hit) return hit;
  } else if (byName) {
    // 이름은 맞는데 내용이 그 형식이 아니다.
    throw new AppError(MSG.read, { kind: 'read' });
  }
  const josa = /(영상|파일)$/.test(target) ? tr('을') : tr('를');
  throw new AppError(tr('이 파일은 열 수 없어요. {0} {1}{2} 넣어 주세요. (넣은 파일: {3})', accept, target, josa, file.name), { kind: 'type' });
}
