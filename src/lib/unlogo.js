// 재미나이(Gemini) 이미지의 반짝이 로고를 찾아 지운다. 화면(DOM)을 쓰지 않아 그대로 시험할 수 있다.
// 로고는 흰색 별을 반투명하게 얹은 것이라, 모양과 투명도를 알면 밑의 색을 거꾸로 계산할 수 있다.
//   보이는 색 = 원래 색 × (1 - a) + 255 × a
// 보이지 않는 표시(SynthID)는 다루지 않는다.

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/** 로고가 있을 수 있는 오른쪽 아래 구역 한 변의 길이 */
export const searchSide = (W, H) => Math.min(W, H, Math.round(clamp(Math.min(W, H) * 0.3, 110, 420)));

/** 실제 로고(96px)에서 잰 모양. 끝에서 i + 0.5 px 들어온 곳의 반폭(px) */
const PROFILE = [1.34, 2.09, 2.34, 2.63, 2.91, 3.25, 3.59, 3.91, 4.28, 4.72, 5.13, 5.56, 6.06, 6.5, 7, 7.56, 8.09, 8.66, 9.28, 9.91, 10.53, 11.22, 11.97, 12.66, 13.47, 14.25, 15.06, 16, 17, 17.91, 18.97];
/** 가운데에서 d(0 ~ 1) 떨어진 곳의 반폭(0 ~ 1). 1 은 별 크기의 절반 */
function halfWidth(d) {
  const i = (1 - d) * 48 - 0.5;
  if (i < -0.5) return 0;
  if (i <= 0) return PROFILE[0] / 48;
  if (i >= PROFILE.length - 1) return PROFILE.at(-1) / 48;
  const k = Math.floor(i);
  return (PROFILE[k] + (PROFILE[k + 1] - PROFILE[k]) * (i - k)) / 48;
}
/** 반폭이 가운데까지의 거리와 같아지는 곳. 여기서 가로 뿔과 세로 뿔이 만난다. */
const WAIST = 1 - (PROFILE.length - 0.5) / 48;
const inStar = (u, v) => (u < v ? u < halfWidth(v) : v < halfWidth(u)) || Math.max(u, v) < WAIST;

/** 별이 (cx,cy) 에 size 크기로 있을 때 각 픽셀이 덮이는 정도. soft: 가장자리가 번진 폭(px) */
function star(w, h, cx, cy, size, soft = 1) {
  const out = new Float32Array(w * h);
  const r = size / 2;
  const n = 4;
  const x0 = Math.max(0, Math.floor(cx - r - soft));
  const x1 = Math.min(w, Math.ceil(cx + r + soft));
  const y0 = Math.max(0, Math.floor(cy - r - soft));
  const y1 = Math.min(h, Math.ceil(cy + r + soft));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    let hit = 0;
    for (let j = 0; j < n; j++) {
      const v = Math.abs(y + 0.5 + ((j + 0.5) / n - 0.5) * soft - cy) / r;
      if (v >= 1) continue;
      for (let i = 0; i < n; i++) {
        const u = Math.abs(x + 0.5 + ((i + 0.5) / n - 0.5) * soft - cx) / r;
        if (u < 1 && inStar(u, v)) hit++;
      }
    }
    out[y * w + x] = hit / (n * n);
  }
  return out;
}

/** 밝기. 투명한 곳은 검은 바탕에 놓고 본다. 로고도 투명한 곳에 반투명한 흰색으로 얹혀 있다. */
const luma = ({ data, width, height }) => {
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) * (data[i * 4 + 3] / 255);
  return out;
};

function shrink(src, w, h, k) {
  const W = Math.floor(w * k);
  const H = Math.floor(h * k);
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += src[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.floor(x / k); const x1 = Math.max(x0 + 1, Math.min(w, Math.round((x + 1) / k)));
    const y0 = Math.floor(y / k); const y1 = Math.max(y0 + 1, Math.min(h, Math.round((y + 1) / k)));
    out[y * W + x] = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return { data: out, w: W, h: H };
}

function around(w, h, p) {
  const r = p.size / 2 + 3;
  return [Math.max(0, Math.floor(p.cx - r)), Math.max(0, Math.floor(p.cy - r)), Math.min(w - 1, Math.ceil(p.cx + r)), Math.min(h - 1, Math.ceil(p.cy + r))];
}

/** 되살린 결과에 윤곽이 얼마나 남는지. 되살리면 커지는 잡티는 (1 - a) 를 곱해 셈에서 뺀다. */
function edgeEnergy(lum, w, h, p) {
  const s = star(w, h, p.cx, p.cy, p.size, p.soft);
  const [x0, y0, x1, y1] = around(w, h, p);
  const back = (i) => (lum[i] - 255 * p.alpha * s[i]) / (1 - p.alpha * s[i]);
  let e = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * w + x;
    const b = back(i);
    for (const j of [i + 1, i + w]) e += Math.min(60, Math.abs(back(j) - b)) * (1 - p.alpha * (s[i] + s[j]) / 2);
  }
  return e;
}

/** 별 윤곽을 따라 안쪽이 바깥보다 밝은 비율(share, -1 ~ 1)과 밝기 차이의 평균(step). 로고가 있으면 거의 모든 윤곽에서 밝다. */
function outline(lum, w, h, p) {
  const r = p.size / 2;
  const gap = Math.max(1.5, p.soft, p.size * 0.035);
  const at = (x, y) => {
    x = clamp(x - 0.5, 0, w - 1.001); y = clamp(y - 0.5, 0, h - 1.001);
    const X = Math.floor(x); const Y = Math.floor(y); const i = Y * w + X; const u = x - X; const v = y - Y;
    return (lum[i] * (1 - u) + lum[i + 1] * u) * (1 - v) + (lum[i + w] * (1 - u) + lum[i + w + 1] * u) * v;
  };
  let sum = 0; let total = 0; let n = 0;
  for (let k = 0; k < 12; k++) {
    // 뿔의 옆선 위의 점과 바깥 방향. 뾰족한 끝은 뺀다.
    const d = WAIST + (0.92 - WAIST) * ((k + 0.5) / 12);
    const q = halfWidth(d);
    const slope = (halfWidth(d + 0.03) - halfWidth(d - 0.03)) / 0.06;
    const len = Math.hypot(1, slope);
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const flip of [false, true]) {
      const side = (g) => {
        const u = sx * (q * r + g / len); const v = sy * (d * r - (g * slope) / len);
        return flip ? at(p.cx + v, p.cy + u) : at(p.cx + u, p.cy + v);
      };
      const diff = (side(-gap) + side(-gap * 1.8) - side(gap) - side(gap * 1.8)) / 2;
      sum += clamp(diff / 6, -1, 1); total += diff; n++;
    }
  }
  return { share: sum / n, step: total / n };
}

/** 어림한 위치 p 에서 시작해 위치, 크기, 투명도를 맞춘다. */
function refine(lum, w, h, seed) {
  let p = { soft: 1, ...seed, alpha: 0.4 };
  let cost = edgeEnergy(lum, w, h, p);
  for (let step = 1; step > 0.04; step /= 2) {
    for (let again = true, n = 0; again && n < 12; n++) {
      again = false;
      for (const [key, d] of [['alpha', 0.12], ['cx', seed.size * 0.04], ['cy', seed.size * 0.04], ['size', seed.size * 0.06], ['soft', 0.6]]) for (const sign of [1, -1]) {
        const q = { ...p, [key]: p[key] + sign * d * step };
        if (q.size < seed.size * 0.75 || q.size > seed.size * 1.3 || q.alpha < 0.05 || q.alpha > 0.9 || q.soft < 0.6 || q.soft > 5) continue;
        const v = edgeEnergy(lum, w, h, q);
        if (v < cost) { cost = v; p = q; again = true; }
      }
    }
  }
  // 윤곽이 뚜렷하고, 되살리면 그 윤곽이 사라져야 로고로 본다.
  const before = outline(lum, w, h, p);
  const s = star(w, h, p.cx, p.cy, p.size, p.soft);
  const after = outline(lum.map((v, i) => (v - 255 * p.alpha * s[i]) / (1 - p.alpha * s[i])), w, h, p);
  p.score = before.step > 0 ? before.share - Math.min(1, Math.abs(after.step) / before.step) : -1;
  return p;
}

/** 사용자가 고른 상자 근처에서 로고를 맞춘다. 맞는 것이 없으면 null */
export function fitLogo(image, box) {
  const p = refine(luma(image), image.width, image.height, { cx: box.x + box.w / 2, cy: box.y + box.h / 2, size: Math.min(box.w, box.h) * 0.92 });
  return p.alpha > 0.08 && p.score > 0.4 ? p : null;
}

/**
 * 오른쪽 아래 구역(정사각형 RGBA)에서 로고를 찾는다. W, H 는 원본 크기.
 * 없으면 null. 있으면 구역 기준 { cx, cy, size, alpha, soft }
 */
export function findLogo(image, W, H) {
  const { width: w, height: h } = image;
  const lum = luma(image);
  // 알려진 자리: 큰 이미지는 96px(여백 64), 나머지는 48px(여백 32)
  const known = W > 1024 && H > 1024 ? [96, 64] : [48, 32];
  const seeds = [{ size: known[0], cx: w - known[1] - known[0] / 2, cy: h - known[1] - known[0] / 2 }];
  // 크기를 바꾼 이미지: 모양이 비슷한 곳을 크기별로 찾는다.
  const T = 20; const P = 26;
  const t = star(P, P, P / 2, P / 2, T);
  const tm = t.reduce((a, b) => a + b, 0) / t.length;
  const tn = Math.sqrt(t.reduce((a, b) => a + (b - tm) ** 2, 0));
  const found = [];
  for (let size = 20; size <= Math.min(w, h) * 0.6; size *= 1.08) {
    const k = T / size;
    const s = shrink(lum, w, h, k);
    // 로고는 늘 모서리에서 자기 크기의 절반쯤 떨어져 있다.
    const lo = (n) => Math.max(0, Math.floor(n - P - T * 1.6));
    let best = null;
    for (let y = lo(s.h); y <= s.h - P; y++) for (let x = lo(s.w); x <= s.w - P; x++) {
      if (Math.abs((s.w - x) - (s.h - y)) > T * 0.4) continue;
      let a = 0; let aa = 0; let at = 0;
      for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const v = s.data[(y + j) * s.w + x + i]; a += v; aa += v * v; at += v * t[j * P + i]; }
      const sd = Math.sqrt(Math.max(0, aa - (a * a) / t.length));
      if (sd < 8) continue;
      const score = (at - a * tm) / (sd * tn);
      if (!best || score > best.score) best = { score, cx: (x + P / 2) / k, cy: (y + P / 2) / k, size };
    }
    if (best && best.score > 0.4) found.push(best);
  }
  found.sort((a, b) => b.score - a.score);
  let win = null;
  for (const c of [...seeds, ...found.slice(0, 4)]) {
    const p = refine(lum, w, h, c);
    if (p.alpha > 0.15 && (!win || p.score > win.score)) win = p;
  }
  return win && win.score > 0.6 ? win : null;
}

/** 찾은 로고 밑의 색을 되살린다. image 를 바로 고친다. */
export function restoreLogo(image, p) {
  const { data, width, height } = image;
  const s = star(width, height, p.cx, p.cy, p.size, p.soft);
  const wide = star(width, height, p.cx, p.cy, p.size, p.soft + 3);
  for (let i = 0; i < s.length; i++) {
    if (!wide[i]) continue;
    const a = s[i] * p.alpha;
    const o = i * 4;
    const seen = data[o + 3] / 255;
    const own = seen === 1 ? 1 : (seen - a) / (1 - a); // 로고를 걷어 낸 투명도
    if (own < 0.15) { data.fill(0, o, o + 4); continue; } // 투명한 곳에 남는 옅은 테두리
    if (!a) continue;
    for (let c = 0; c < 3; c++) data[o + c] = Math.round((data[o + c] * seen - 255 * a) / (1 - a) / own);
    data[o + 3] = Math.round(own * 255);
  }
}

/** JPG 처럼 압축된 이미지는 로고 윤곽에 얼룩이 남는다. 비슷한 색끼리만 고르게 해서 그림의 선은 지킨다. */
export function smoothEdge(image, p) {
  const { data, width: w, height: h } = image;
  const wide = star(w, h, p.cx, p.cy, p.size, p.soft + 7);
  const from = data.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (wide[y * w + x] <= 0 || wide[y * w + x] >= 1) continue;
    const sum = [0, 0, 0]; let n = 0;
    for (let Y = Math.max(0, y - 4); Y <= Math.min(h - 1, y + 4); Y++) for (let X = Math.max(0, x - 4); X <= Math.min(w - 1, x + 4); X++) {
      const o = (Y * w + X) * 4;
      if (Math.abs(from[o] - from[i]) > 16 || Math.abs(from[o + 1] - from[i + 1]) > 16 || Math.abs(from[o + 2] - from[i + 2]) > 16) continue;
      for (let c = 0; c < 3; c++) sum[c] += from[o + c];
      n++;
    }
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(sum[c] / n);
  }
}

/** 상자 안을 주변에서 가장 비슷한 조각으로 채운다. image 를 바로 고친다. */
export function fillBox(image, box) {
  const { data, width: W, height: H } = image;
  const x0 = clamp(Math.floor(box.x), 0, W); const x1 = clamp(Math.ceil(box.x + box.w), 0, W);
  const y0 = clamp(Math.floor(box.y), 0, H); const y1 = clamp(Math.ceil(box.y + box.h), 0, H);
  const side = Math.max(x1 - x0, y1 - y0);
  const r = Math.max(3, Math.round(side / 14));
  const step = Math.max(1, Math.round(r / 4));
  const reach = Math.max(40, Math.round(side * 1.2));
  const hole = new Uint8Array(W * H);
  let left = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { hole[y * W + x] = 1; left++; }
  const fixed = hole.slice();
  // 구멍과 겹치지 않는, 가져올 수 있는 조각의 가운데
  const from = [];
  const stride = Math.max(1, Math.round(side / 45));
  for (let y = Math.max(r, y0 - reach); y < Math.min(H - r, y1 + reach); y += stride) for (let x = Math.max(r, x0 - reach); x < Math.min(W - r, x1 + reach); x += stride) {
    if (x + r < x0 || x - r >= x1 || y + r < y0 || y - r >= y1) from.push(y * W + x);
  }
  if (!from.length) return false;
  while (left) {
    // 이미 아는 이웃이 가장 많고 무늬가 뚜렷한 가장자리부터 채운다.
    let at = -1; let top = -1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * W + x;
      if (!hole[i]) continue;
      const edge = (x > 0 && !hole[i - 1]) || (x < W - 1 && !hole[i + 1]) || (y > 0 && !hole[i - W]) || (y < H - 1 && !hole[i + W]);
      if (!edge) continue;
      let known = 0; let all = 0; let min = 765; let max = 0;
      for (let j = -r; j <= r; j += step) for (let k = -r; k <= r; k += step) {
        const X = x + k; const Y = y + j;
        all++;
        if (X < 0 || Y < 0 || X >= W || Y >= H || hole[Y * W + X]) continue;
        const o = (Y * W + X) * 4; const v = data[o] + data[o + 1] + data[o + 2];
        known += fixed[Y * W + X] ? 0.6 : 1; if (v < min) min = v; if (v > max) max = v;
      }
      const score = (known / all) * (1 + Math.max(0, max - min) / 300);
      if (score > top) { top = score; at = i; }
    }
    const ax = at % W; const ay = (at - ax) / W;
    const need = [];
    for (let j = -r; j <= r; j += step) for (let k = -r; k <= r; k += step) {
      const X = ax + k; const Y = ay + j;
      if (X >= 0 && Y >= 0 && X < W && Y < H && !hole[Y * W + X]) { const o = (Y * W + X) * 4; need.push(j * W + k, data[o], data[o + 1], data[o + 2]); }
    }
    let best = from[0]; let cost = Infinity;
    for (const c of from) {
      let e = 0;
      for (let n = 0; n < need.length && e < cost; n += 4) {
        const o = (c + need[n]) * 4;
        e += (data[o] - need[n + 1]) ** 2 + (data[o + 1] - need[n + 2]) ** 2 + (data[o + 2] - need[n + 3]) ** 2;
      }
      if (e < cost) { cost = e; best = c; }
    }
    for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      const X = ax + k; const Y = ay + j;
      if (X < x0 || Y < y0 || X >= x1 || Y >= y1 || !hole[Y * W + X]) continue;
      const o = (Y * W + X) * 4; const b = (best + j * W + k) * 4;
      for (let c = 0; c < 4; c++) data[o + c] = data[b + c];
      hole[Y * W + X] = 0; left--;
    }
  }
  return true;
}
