import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { AppError, MSG, isMemoryError } from './errors.js';
import { canvasOf } from './media.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const asset = (dir) => new URL(`pdfjs/${dir}/`, document.baseURI).href;

export { PDFDocument };

export async function loadPdf(file) {
  try {
    const doc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
    if (!doc.getPageCount()) throw new Error('no pages');
    return doc;
  } catch (e) {
    if (/encrypted/i.test(String(e?.message))) throw new AppError(MSG.encrypted, { kind: 'encrypted' });
    throw new AppError(isMemoryError(e) ? MSG.memory : MSG.read, { kind: 'read' });
  }
}

/** 화면에 그리기 위한 문서. 다 쓰면 destroy() 를 부른다. */
export async function openRender(file) {
  try {
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: asset('cmaps'), cMapPacked: true, standardFontDataUrl: asset('standard_fonts'), isEvalSupported: false });
    const doc = await task.promise;
    return { doc, destroy: () => task.destroy() };
  } catch (e) {
    throw new AppError(e?.name === 'PasswordException' ? MSG.encrypted : MSG.read, { kind: 'read' });
  }
}

export async function renderPage(doc, number, { width, scale }) {
  const page = await doc.getPage(number);
  const base = page.getViewport({ scale: 1 });
  let s = scale ?? width / base.width;
  // 캔버스 한계(약 1,600만 px)를 넘지 않게 줄인다.
  s = Math.min(s, Math.sqrt(16e6 / (base.width * base.height)));
  const viewport = page.getViewport({ scale: s });
  const { canvas, g } = canvasOf(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
  await page.render({ canvasContext: g, viewport, background: '#fff' }).promise;
  page.cleanup();
  return canvas;
}
