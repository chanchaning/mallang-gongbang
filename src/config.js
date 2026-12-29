// 이름과 마스코트는 임시다. 바꿀 때 이 파일(과 index.html 의 title)만 고친다.
import { tr } from './lib/i18n.js';
import idle from './mascot/mascot-idle.webp';
import working from './mascot/mascot-working.webp';
import done from './mascot/mascot-done.webp';
import error from './mascot/mascot-error.webp';
import face from './mascot/mascot-face.webp';

export const BRAND = tr('말랑공방');
export const SUFFIX = tr('말랑');
export const SLOGAN = tr('파일 손질, 말랑하게');
export const MAX_BYTES = 200 * 1024 * 1024;
export const MASCOTS = {
  idle: [idle, tr('손을 흔드는 새싹 친구')],
  working: [working, tr('톱니바퀴를 돌리며 일하는 새싹 친구')],
  done: [done, tr('기뻐하는 새싹 친구')],
  error: [error, tr('속상한 새싹 친구')],
  face: [face, ''],
};
