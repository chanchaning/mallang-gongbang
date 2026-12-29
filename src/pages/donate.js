import qr from '../donate-qr.png';
import { h, mascot } from '../lib/dom.js';

/** 모든 화면 아래에 나오는 후원 안내 */
export const donateBox = () => h('section', { class: 'wrap donate-wrap', 'aria-label': '후원 안내' }, h('div', { class: 'box donate' },
  mascot('done'),
  h('div', { class: 'donate-text' },
    h('h2', {}, '사용이 맘에 드셨다면 후원해주세요!'),
    h('p', {}, '더 많은 기능을 만들어드릴게요.'),
    h('p', { class: 'donate-by' }, '개발자 찬찬잉')),
  h('figure', {}, h('img', { src: qr, alt: '카카오페이 후원 QR 코드', width: 540, height: 540, loading: 'lazy' }), h('figcaption', {}, '카카오톡이나 카카오페이로 찍어 주세요'))));
