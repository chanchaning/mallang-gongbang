import { h } from '../lib/dom.js';

export function helpPage() {
  const chip = (id, name) => h('a', { class: 'chip', href: `./help/#help-${id}` }, name);
  const section = (id, title, ...body) => h('section', { class: 'box', id: `help-${id}` }, h('h2', {}, title), ...body);
  const rows = [
    ['GIF', 'GIF, MP4, WebM, MOV, PNG, JPG, WebP', 'GIF, MP4'],
    ['이미지', 'PNG, JPG, WebP', 'PNG, JPG, WebP'],
    ['동영상', 'MP4, WebM, MOV', 'MP4, WebM, MP3, WAV'],
    ['음성', 'MP3, WAV, M4A, OGG', 'MP3, WAV'],
    ['PDF', 'PDF, PNG, JPG, WebP', 'PDF, PNG, JPG'],
  ];
  return h('div', { class: 'help' },
    h('h1', {}, '안내'),
    h('p', { class: 'row' }, chip('usage', '사용법'), chip('formats', '지원 형식과 제한'), chip('privacy', '개인정보')),
    section('usage', '사용법', h('ol', {}, ['첫 화면에서 도구를 골라 주세요.', '파일을 선택하거나, 끌어다 놓거나, 붙여넣어 주세요.', '설정을 고르고 실행 버튼을 눌러 주세요.', '결과를 확인하고 내려받아 주세요.'].map((t) => h('li', {}, t)))),
    section('formats', '지원 형식과 제한',
      h('table', {}, h('thead', {}, h('tr', {}, ['분류', '받는 형식', '저장 형식'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, rows.map(([a, b, c]) => h('tr', {}, h('th', { scope: 'row' }, a), h('td', {}, b), h('td', {}, c))))),
      h('ul', {}, ['파일 하나에 200MB까지 받아요.', '휴대폰이나 느린 컴퓨터에서는 큰 동영상 처리가 오래 걸리거나 실패할 수 있어요.', '암호가 걸린 PDF는 열 수 없어요.'].map((t) => h('li', {}, t)))),
    section('privacy', '개인정보 안내', h('ul', {}, ['파일은 서버로 보내지 않아요. 지금 쓰는 브라우저 안에서만 처리해요.', '화면을 닫거나 새로고침하면 넣은 파일과 결과가 사라져요.', '회원가입이 없고, 이름이나 이메일을 받지 않아요.', '브라우저에는 밝기 설정만 저장해요.', '문의 메일을 보내면 보낸 사람의 메일 주소와 내용이 개발자에게 전달돼요.', '이 사이트는 GitHub를 통해 제공돼요. 인터넷 주소로 접속하면 GitHub가 보안을 위해 방문자의 IP 주소를 기록해요.'].map((t) => h('li', {}, t)))),
    h('p', { class: 'hint' }, '사용한 라이브러리와 글꼴의 라이선스: ', h('a', { class: 'link', href: './licenses/NOTICES.txt', target: '_blank', rel: 'noopener' }, '라이선스 보기')));
}
