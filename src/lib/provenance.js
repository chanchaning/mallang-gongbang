// 다시 저장해도 "AI로 만든 이미지"라는 출처 기록(C2PA, XMP)은 지우지 않고 옮긴다. PNG 와 JPG 만 다룬다.
// 그림이 바뀌었으니 기록의 서명 검사에서는 "수정됨"으로 나올 수 있다.
const text = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));
const u32 = (b, at) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const isPng = (b) => b.length > 33 && b[0] === 0x89 && text(b, 1, 3) === 'PNG';
const isJpg = (b) => b.length > 4 && b[0] === 0xff && b[1] === 0xd8;

function records(b) {
  const out = [];
  if (isPng(b)) {
    for (let at = 8; at + 12 <= b.length;) {
      const end = at + 12 + u32(b, at);
      if (end > b.length) break;
      if (['caBX', 'iTXt', 'tEXt'].includes(text(b, at + 4, 4))) out.push(b.subarray(at, end));
      at = end;
    }
  } else if (isJpg(b)) {
    for (let at = 2; at + 4 <= b.length && b[at] === 0xff && b[at + 1] !== 0xda;) {
      const end = at + 2 + ((b[at + 2] << 8) | b[at + 3]);
      if (end > b.length) break;
      // APP11 = C2PA, APP1 중 XMP. EXIF 는 회전 정보가 두 번 적용될 수 있어 옮기지 않는다.
      if (b[at + 1] === 0xeb || (b[at + 1] === 0xe1 && text(b, at + 4, 28) === 'http://ns.adobe.com/xap/1.0/')) out.push(b.subarray(at, end));
      at = end;
    }
  }
  return out;
}

export async function keepProvenance(original, blob) {
  const from = new Uint8Array(await original.arrayBuffer());
  const to = new Uint8Array(await blob.arrayBuffer());
  const same = (isPng(from) && isPng(to)) || (isJpg(from) && isJpg(to));
  const list = same ? records(from) : [];
  if (!list.length) return blob;
  const at = isPng(to) ? 33 : u32(to, 0) === 0xffd8ffe0 ? 4 + ((to[4] << 8) | to[5]) : 2; // PNG 는 IHDR 뒤, JPG 는 JFIF 뒤
  return new Blob([to.subarray(0, at), ...list, to.subarray(at)], { type: blob.type });
}
