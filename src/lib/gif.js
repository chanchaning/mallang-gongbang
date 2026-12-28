/** GIF 의 크기, 장면 지연(1/100초), 반복 횟수를 읽는다. 지연 위치도 함께 돌려준다. */
export function parseGif(b) {
  if (b.length < 13 || String.fromCharCode(...b.subarray(0, 4)) !== 'GIF8') throw new Error('not gif');
  const width = b[6] | (b[7] << 8);
  const height = b[8] | (b[9] << 8);
  let p = 13;
  if (b[10] & 0x80) p += 3 * (2 << (b[10] & 7));
  const delays = [];
  const delayAt = [];
  let loop = null; // null: 한 번, 0: 계속, n: n번 더
  let pending = null;
  const skip = () => { while (p < b.length && b[p]) p += b[p] + 1; p++; };
  while (p < b.length) {
    const block = b[p++];
    if (block === 0x3b) break;
    if (block === 0x21) {
      const label = b[p++];
      if (label === 0xf9) pending = p + 2;
      else if (label === 0xff && String.fromCharCode(...b.subarray(p + 1, p + 12)) === 'NETSCAPE2.0') loop = b[p + 14] | (b[p + 15] << 8);
      skip();
    } else if (block === 0x2c) {
      const flags = b[p + 8];
      p += 9;
      if (flags & 0x80) p += 3 * (2 << (flags & 7));
      p++;
      skip();
      delayAt.push(pending);
      delays.push(pending == null ? 0 : b[pending] | (b[pending + 1] << 8));
      pending = null;
    } else break;
  }
  if (!delays.length || !width || !height) throw new Error('empty gif');
  return { width, height, delays, delayAt, loop };
}

/** 브라우저는 0.01초 이하 지연을 0.1초로 보여 준다. */
export const effectiveDelays = (delays) => delays.map((d) => (d < 2 ? 10 : d));
export const gifSeconds = (delays) => effectiveDelays(delays).reduce((a, c) => a + c, 0) / 100;

/** 전체 길이 totalCs 를 count 장에 0.01초 단위로 나눈다. */
export function splitDelays(totalCs, count) {
  return Array.from({ length: count }, (_, i) => Math.round(((i + 1) * totalCs) / count) - Math.round((i * totalCs) / count));
}

/** 장면 지연을 덮어쓴다. 장면 수가 다르면 그대로 둔다. */
export function setDelays(bytes, delays) {
  const { delayAt } = parseGif(bytes);
  if (delayAt.length !== delays.length) return bytes;
  delayAt.forEach((at, i) => {
    if (at == null) return;
    const d = Math.max(2, Math.min(65535, delays[i]));
    bytes[at] = d & 255;
    bytes[at + 1] = d >> 8;
  });
  return bytes;
}
