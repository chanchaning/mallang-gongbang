import guides from '../guides.js';

const COMMON = [['넣은 파일이 서버에 올라가나요?', '아니요. 지금 쓰는 브라우저 안에서만 처리해요. 화면을 닫으면 넣은 파일과 결과가 사라져요.']];

/** 도구 아래의 사용법과 질문. 화면(dom.js)과 미리 만드는 페이지(scripts/seo.mjs)가 h 만 바꿔 같이 쓴다. */
export function guideSection(h, tool) {
  const { steps, faq } = guides[tool.id];
  return h('section', { class: 'box guide' },
    h('h2', {}, `${tool.name} 사용법`),
    h('ol', {}, steps.map((t) => h('li', {}, t))),
    h('h2', {}, '자주 묻는 질문'),
    [...faq, ...COMMON].map(([q, a]) => h('div', {}, h('h3', {}, q), h('p', {}, a))));
}
