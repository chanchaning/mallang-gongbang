import { tr, LANG } from '../lib/i18n.js';
import qr from '../donate-qr.png';
import { h, mascot } from '../lib/dom.js';

// QR 과 같은 주소. QR 을 바꾸면 함께 바꾼다.
const PAY = 'https://qr.kakaopay.com/281006011168629332002136';
// 단순한 주소 수집 프로그램이 못 읽게 나눠 적고, 누를 때만 화면에 만든다.
const MAIL = ['ducks0413', 'naver.com'];

function contact() {
  const panel = h('div', { class: 'contact-panel', id: 'contact-panel', hidden: true });
  const button = h('button', { type: 'button', class: 'btn ghost small', 'aria-expanded': 'false', 'aria-controls': 'contact-panel', onclick: () => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (panel.hidden) return panel.replaceChildren();
    const address = MAIL.join('@');
    const text = h('strong', {}, address);
    const copy = h('button', { type: 'button', class: 'btn ghost small', onclick: async () => {
      try {
        await navigator.clipboard.writeText(address);
        copy.textContent = tr('복사했어요');
      } catch {
        getSelection().selectAllChildren(text);
        copy.textContent = tr('길게 눌러 복사해 주세요');
      }
    } }, tr('주소 복사'));
    panel.replaceChildren(text, copy, h('a', { class: 'btn ghost small', href: `mailto:${address}?subject=${encodeURIComponent(tr('말랑공방 문의'))}` }, tr('메일 쓰기')));
  } }, tr('문의하기'));
  return h('div', { class: 'contact' }, button, panel);
}

/** 모든 화면 아래에 나오는 후원과 문의 안내 */
export const donateBox = () => h('section', { class: 'wrap donate-wrap', 'aria-label': tr('후원과 문의') }, h('div', { class: 'box donate' },
  mascot('done'),
  h('div', { class: 'donate-text' },
    h('h2', {}, tr('사용이 맘에 드셨다면 후원해주세요!')),
    h('p', {}, tr('더 많은 기능을 만들어드릴게요.')),
    h('p', { class: 'donate-by' }, tr('개발자 찬찬잉')),
    // 휴대폰에서는 자기 화면의 QR 을 찍을 수 없어 버튼을 보여 준다.
    LANG === 'ko' ? h('a', { class: 'btn donate-pay', href: PAY, target: '_blank', rel: 'noopener' }, tr('카카오페이로 후원하기')) : null,
    contact()),
  // 카카오페이는 해외에서 쓰기 어려워 한국어 화면에만 둔다.
  LANG === 'ko' ? h('figure', {}, h('img', { src: qr, alt: tr('카카오페이 후원 QR 코드'), width: 540, height: 540, loading: 'lazy' })) : null));
