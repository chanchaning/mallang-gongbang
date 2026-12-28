// index.html 을 바로 열면 브라우저가 처리 도구를 막는다. 실행 방법을 알려 준다.
if (location.protocol === 'file:') {
  const box = document.createElement('p');
  box.textContent = "이 파일은 바로 열면 동작하지 않아요. 상위 폴더의 '말랑공방 실행.bat'를 더블클릭해 주세요.";
  box.style.cssText = 'font:18px/1.6 sans-serif;max-width:560px;margin:80px auto;padding:24px';
  document.body.prepend(box);
}
