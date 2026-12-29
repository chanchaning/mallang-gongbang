import qrcode from 'qrcode-generator';

const MARGIN = 4; // 규격이 정한 흰 여백(칸)
qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)];

/** 글을 QR 칸으로 바꾼다. 너무 길면 null. */
export function makeQr(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  try { qr.make(); } catch { return null; }
  return { count: qr.getModuleCount(), dark: (y, x) => qr.isDark(y, x) };
}

/** 와이파이 QR 형식. 이름과 비밀번호의 \ ; , : " 앞에는 \ 를 붙인다. */
export function wifiText({ name, password, security, hidden }) {
  const esc = (s) => s.replace(/[\\;,:"]/g, '\\$&');
  return `WIFI:T:${security};S:${esc(name)};${security === 'nopass' ? '' : `P:${esc(password)};`}${hidden ? 'H:true;' : ''};`;
}

export function drawQr(qr, size, color) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  g.fillStyle = color;
  // 칸 크기를 정수로 맞춰야 경계가 흐려지지 않는다. 남는 만큼은 여백이 된다.
  const k = Math.floor(size / (qr.count + MARGIN * 2));
  const from = Math.floor((size - k * qr.count) / 2);
  for (let y = 0; y < qr.count; y++) for (let x = 0; x < qr.count; x++) if (qr.dark(y, x)) g.fillRect(from + x * k, from + y * k, k, k);
  return canvas;
}

export function svgQr(qr, size, color) {
  const n = qr.count + MARGIN * 2;
  let d = '';
  for (let y = 0; y < qr.count; y++) for (let x = 0; x < qr.count; x++) if (qr.dark(y, x)) d += `M${x + MARGIN} ${y + MARGIN}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="${color}" d="${d}"/></svg>`;
}

/** 흰 바탕과의 명암비 (1~21) */
export function contrast(color) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
