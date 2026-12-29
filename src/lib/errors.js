import { tr } from './i18n.js';
export class AppError extends Error {
  constructor(message, { kind = 'process' } = {}) {
    super(message);
    this.name = 'AppError';
    this.kind = kind;
  }
}
export class Cancelled extends Error {
  constructor() { super('cancelled'); this.name = 'Cancelled'; }
}
export const MSG = {
  read: tr('파일을 읽지 못했어요. 파일이 손상되지 않았는지 확인해 주세요.'),
  encrypted: tr('암호가 걸린 PDF는 열 수 없어요. 암호를 푼 파일을 넣어 주세요.'),
  noAudio: tr('이 동영상에는 소리가 없어요.'),
  memory: tr('기기의 메모리가 모자라 멈췄어요. 구간이나 크기를 줄여 다시 해 주세요.'),
  generic: tr('처리하다가 문제가 생겼어요. 설정을 바꾸거나 다시 시도해 주세요.'),
  load: tr('도구를 불러오지 못했어요. 새로고침해 주세요.'),
  unsupported: tr('이 브라우저에서는 이 도구를 쓸 수 없어요. 최신 Chrome, Edge, Safari, Firefox에서 열어 주세요.'),
  preview: tr('미리보기를 보여 줄 수 없지만 바꾸기는 할 수 있어요.'),
};
export const isMemoryError = (e) => e instanceof RangeError || /memory|OOM|allocation|Cannot enlarge/i.test(String(e?.message || e));
