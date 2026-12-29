import { ChevronDown, ChevronUp } from 'lucide';
import { tr } from '../lib/i18n.js';
import { h, icon, nextId } from '../lib/dom.js';

export function selectField(label, options, value, onchange) {
  const id = nextId();
  const select = h('select', { id, onchange: () => onchange?.(select.value) },
    options.map(([v, text, disabled]) => h('option', { value: v, disabled }, text)));
  select.value = String(value);
  return { el: h('div', { class: 'field' }, h('label', { for: id }, label), select), get value() { return select.value; }, input: select };
}

/** 선택지 4개 이하는 알약 모양 라디오 묶음. options: [값, 이름, 설명?] */
export function pillField(label, options, value, onchange) {
  const name = nextId();
  let current = String(value);
  const el = h('fieldset', { class: 'field pills' }, h('legend', {}, label),
    h('div', { class: 'pill-row' }, options.map(([v, text, desc]) => h('label', { class: 'pill' },
      h('input', { type: 'radio', name, value: v, checked: String(v) === current, onchange: () => { current = String(v); onchange?.(current); } }),
      h('span', {}, text, desc ? h('small', {}, desc) : null)))));
  return { el, get value() { return current; } };
}

/** 범위를 벗어나면 칸 아래에 오류를 보이고 valid() 가 false 가 된다. */
export function numberField(label, value, { min, max, step = 1, integer = true, message } = {}, onchange) {
  const id = nextId();
  const error = h('p', { class: 'field-error', id: `${id}e`, hidden: true });
  const input = h('input', { type: 'number', id, min, max, step, value: String(value), inputmode: integer ? 'numeric' : 'decimal' });
  const valid = () => {
    const n = input.valueAsNumber;
    return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n));
  };
  const show = () => {
    const bad = !valid();
    error.hidden = !bad;
    error.textContent = bad ? message || tr('{0}에서 {1} 사이로 적어 주세요.', min, max) : '';
    input.setAttribute('aria-invalid', String(bad));
    if (bad) input.setAttribute('aria-describedby', error.id); else input.removeAttribute('aria-describedby');
  };
  input.addEventListener('input', () => { show(); onchange?.(); });
  // 기본 위아래 버튼은 칸 끝에 붙고 작아서 직접 그린다. 키보드는 칸 안에서 방향키를 쓰므로 탭 순서와 읽어 주기에서 뺀다.
  const step1 = (glyph, by) => h('button', { type: 'button', tabindex: '-1', onclick: () => {
    if (by > 0) input.stepUp(); else input.stepDown();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  } }, icon(glyph, 14));
  return {
    el: h('div', { class: 'field' }, h('label', { for: id }, label),
      h('div', { class: 'number' }, input, h('span', { class: 'steps', 'aria-hidden': 'true' }, step1(ChevronUp, 1), step1(ChevronDown, -1))), error),
    input,
    valid,
    get value() { return input.valueAsNumber; },
    set(v) { input.value = String(v); show(); },
  };
}

export function switchField(label, checked, onchange) {
  const input = h('input', { type: 'checkbox', checked, onchange: () => onchange?.(input.checked) });
  return { el: h('label', { class: 'switch' }, input, h('span', {}, label)), input, get value() { return input.checked; }, set(v) { input.checked = v; } };
}

export const note = (text, kind = 'hint') => h('p', { class: kind }, text);
