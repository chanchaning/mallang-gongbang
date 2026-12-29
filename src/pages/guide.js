/** 도구 아래의 사용법과 질문. 화면(dom.js)과 미리 만드는 페이지(scripts/seo.mjs)가 h 와 언어만 바꿔 같이 쓴다. */
export function guideSection(h, tool, { steps, faq }, tr) {
  const common = tool.accept
    ? [tr('넣은 파일이 서버에 올라가나요?'), tr('아니요. 지금 쓰는 브라우저 안에서만 처리해요. 화면을 닫으면 넣은 파일과 결과가 사라져요.')]
    : [tr('적은 내용이 서버로 가나요?'), tr('아니요. 브라우저 안에서 바로 그리고, 적은 내용은 어디에도 보내지 않아요.')];
  return h('section', { class: 'box guide' },
    h('h2', {}, tr('{0} 사용법', tool.name)),
    h('ol', {}, steps.map((s) => h('li', {}, s))),
    h('h2', {}, tr('자주 묻는 질문')),
    [...faq, common].map(([q, a]) => h('div', {}, h('h3', {}, q), h('p', {}, a))));
}
