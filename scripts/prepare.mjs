// 실행에 필요한 외부 파일과 라이선스를 public/ 에 모은다. (CDN 을 쓰지 않는다)
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const nm = (...p) => join('node_modules', ...p);
mkdirSync('public/ffmpeg', { recursive: true });
mkdirSync('public/licenses', { recursive: true });
for (const f of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) cpSync(nm('@ffmpeg/core/dist/esm', f), join('public/ffmpeg', f));
for (const d of ['cmaps', 'standard_fonts']) cpSync(nm('pdfjs-dist', d), join('public/pdfjs', d), { recursive: true });

// 배포본에 코드나 글꼴이 들어가는 패키지
const packages = ['@ffmpeg/ffmpeg', '@ffmpeg/core', 'pdf-lib', '@pdf-lib/standard-fonts', '@pdf-lib/upng', 'pako', 'tslib', 'pdfjs-dist', 'fflate', 'qrcode-generator', 'lucide', '@fontsource/jua', 'pretendard'];
const notes = {
  '@ffmpeg/core': [
    'FFmpeg 를 WebAssembly 로 빌드한 것. x264 등이 들어 있어 GPL-2.0-or-later 를 따른다.',
    '전문: licenses/GPL-2.0.txt',
    '소스: https://github.com/ffmpegwasm/ffmpeg.wasm (빌드 스크립트와 각 라이브러리 버전 포함), https://ffmpeg.org/download.html',
    '이 사이트를 다른 사람에게 배포하거나 공개할 때는 위 소스 안내를 함께 제공해야 한다.',
    ...(process.env.GITHUB_REPOSITORY ? [`이 사이트에 쓴 버전의 소스 묶음: https://github.com/${process.env.GITHUB_REPOSITORY}/releases/tag/ffmpeg-core-0.12.10-source`] : []),
  ].join('\n'),
};
let out = '말랑공방에 들어 있는 오픈소스 라이브러리와 글꼴\n\n';
for (const name of packages) {
  if (!existsSync(nm(name))) continue;
  const pkg = JSON.parse(readFileSync(nm(name, 'package.json'), 'utf8'));
  out += `${'='.repeat(70)}\n${name} ${pkg.version} (${pkg.license})\n`;
  if (pkg.homepage) out += `${pkg.homepage}\n`;
  if (notes[name]) out += `${notes[name]}\n`;
  const file = readdirSync(nm(name)).find((f) => /^(licen[sc]e|ofl)(\.|$)/i.test(f));
  // npm 패키지에 전문이 없는 것은 공식 저장소에서 받아 둔 파일을 쓴다.
  const extra = { pretendard: 'licenses-src/pretendard.txt', '@ffmpeg/ffmpeg': 'licenses-src/ffmpeg-wasm.txt', 'qrcode-generator': 'licenses-src/qrcode-generator.txt' }[name];
  const source = file ? nm(name, file) : extra;
  if (source) out += `\n${readFileSync(source, 'utf8').trim()}\n`;
  out += '\n';
}
out += `${'='.repeat(70)}\nPDF.js 에 딸린 CMap 과 표준 글꼴의 라이선스는 pdfjs/cmaps/LICENSE, pdfjs/standard_fonts/LICENSE_* 에 있다.\n`;
out += '화면 문구는 이 프로젝트에서 직접 만들었고, 마스코트 그림은 운영자가 만들어 넣었다.\n';
writeFileSync('public/licenses/NOTICES.txt', out, 'utf8');
// GPL 전문
const gpl = 'licenses-src/GPL-2.0.txt';
if (existsSync(gpl)) cpSync(gpl, 'public/licenses/GPL-2.0.txt');
else console.warn('licenses-src/GPL-2.0.txt 가 없어 GPL 전문을 담지 못했어요.');
