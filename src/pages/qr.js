import { tr } from '../lib/i18n.js';
import { h, mascot, nextId } from '../lib/dom.js';
import { canvasBlob } from '../lib/media.js';
import { makeQr, wifiText, drawQr, svgQr, contrast } from '../lib/qr.js';
import { pillField, selectField, switchField, note } from '../components/fields.js';

/** 파일을 넣지 않는 도구라 tool.js 의 흐름을 쓰지 않는다. */
export function qrPage() {
  const input = (label, props) => {
    const id = nextId();
    const el = h(props.rows ? 'textarea' : 'input', { id, autocomplete: 'off', oninput: () => draw(), ...props });
    return { el: h('div', { class: 'field' }, h('label', { for: id }, label), el), get value() { return el.value; } };
  };
  const kind = pillField(tr('담을 내용'), [['text', tr('링크나 글')], ['wifi', tr('와이파이')]], 'text', () => draw());
  const text = input(tr('링크나 글'), { rows: '4', placeholder: tr('예: https://example.com') });
  const name = input(tr('와이파이 이름'), { type: 'text' });
  const password = input(tr('와이파이 비밀번호'), { type: 'text', spellcheck: 'false' });
  const security = selectField(tr('보안'), [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', tr('비밀번호 없음')]], 'WPA', () => draw());
  const hidden = switchField(tr('숨겨진 와이파이예요'), false, () => draw());
  const wifi = h('div', { class: 'stack' }, name.el, security.el, password.el, hidden.el, note(tr('비밀번호가 QR 코드 안에 그대로 들어가요. 와이파이를 써도 되는 사람에게만 보여 주세요.')));
  const size = pillField(tr('이미지 크기'), [['512', '512px'], ['1024', '1024px'], ['2048', '2048px']], '1024', () => draw());
  const color = input(tr('QR 색'), { type: 'color', value: '#000000' });
  const light = note(tr('색이 밝아서 잘 안 찍힐 수 있어요. 더 어두운 색을 골라 주세요.'), 'warn');
  const long = h('p', { class: 'alert', role: 'alert' }, tr('내용이 너무 길어요. 줄여 주세요.'));
  const picture = h('div', { class: 'qr-view', 'aria-live': 'polite' });
  const png = h('button', { type: 'button', class: 'btn', onclick: async () => save(await canvasBlob(drawQr(qr, +size.value, color.value), 'image/png'), 'png') }, tr('PNG 내려받기'));
  const svg = h('button', { type: 'button', class: 'btn ghost', onclick: () => save(new Blob([svgQr(qr, +size.value, color.value)], { type: 'image/svg+xml' }), 'svg') }, tr('SVG 내려받기'));
  let qr = null;

  function save(blob, ext) {
    const href = URL.createObjectURL(blob);
    h('a', { href, download: `${tr('QR코드')}.${ext}` }).click();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  }
  function draw() {
    const isWifi = kind.value === 'wifi';
    text.el.hidden = isWifi;
    wifi.hidden = !isWifi;
    password.el.hidden = security.value === 'nopass';
    const content = !isWifi ? text.value.trim()
      : name.value && (security.value === 'nopass' || password.value) ? wifiText({ name: name.value, password: password.value, security: security.value, hidden: hidden.value }) : '';
    qr = content ? makeQr(content) : null;
    long.hidden = !content || !!qr;
    light.hidden = contrast(color.value) >= 4.5;
    png.disabled = svg.disabled = !qr;
    if (qr) {
      const canvas = drawQr(qr, 1024, color.value);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', tr('QR 코드 미리보기'));
      picture.replaceChildren(canvas);
    } else picture.replaceChildren(mascot('idle'), h('p', { class: 'hint' }, tr('내용을 적으면 여기에 QR 코드가 나와요.')));
  }
  draw();
  return h('div', { class: 'work' },
    h('div', { class: 'box preview-box center' }, picture, long, h('div', { class: 'row mid' }, png, svg), note(tr('쓰기 전에 휴대폰으로 한 번 찍어 보세요.'))),
    h('div', { class: 'box settings-box' }, h('h2', {}, tr('설정')), kind.el, text.el, wifi, size.el, color.el, light));
}
