// 지금 언어로 된 도구 목록, 안내 글, 페이지 제목
import base from '../tools.json';
import koGuides from '../guides.js';
import { HOME, HELP } from '../site.js';
import { LANG, localTools, localGuides, localSite } from './i18n.js';

export const tools = localTools(LANG, base);
export const guides = localGuides(LANG, koGuides);
export const site = localSite(LANG, { home: HOME, help: HELP });
