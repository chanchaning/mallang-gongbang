import { tr, link, LANG } from '../lib/i18n.js';
import { tools, guides } from '../lib/content.js';
import { qrPage } from './qr.js';
import specs from '../tools/index.js';
import { CATEGORIES } from './home.js';
import { guideSection } from './guide.js';
import { BRAND, SUFFIX } from '../config.js';
import { h, mascot } from '../lib/dom.js';
import { AppError, Cancelled, MSG, isMemoryError } from '../lib/errors.js';
import { bytes, baseName } from '../lib/format.js';
import { checkFile } from '../lib/files.js';
import { engineReady, loadEngine, stopEngine } from '../lib/ffmpeg.js';

const TARGETS = { video: [tr('동영상'), tr('을')], image: [tr('이미지'), tr('를')], gif: ['GIF', tr('를')], audio: [tr('음성 파일'), tr('을')], pdf: ['PDF', tr('를')] };
const coarse = () => matchMedia('(pointer: coarse)').matches;

/** 모든 도구 화면의 공통 틀 */
const frame = (tool, desc, body) => [
  h('nav', { class: 'sub', 'aria-label': tr('{0} 도구', CATEGORIES[tool.category]) }, tools.filter((s) => s.category === tool.category).map((s) => h('a', { href: link(`${s.id}/`), class: s.id === tool.id ? 'on' : null, 'aria-current': s.id === tool.id ? 'page' : null }, s.name))),
  h('div', { class: 'title' }, h('h1', {}, tool.name), h('p', {}, desc)),
  body, guideSection(h, tool, guides[tool.id], tr)];

export function toolPage(main, tool) {
  if (tool.id === 'qr-maker') {
    main.className = `wrap ${tool.category}`;
    main.replaceChildren(...frame(tool, tool.desc, qrPage()));
    return null;
  }
  const spec = specs[tool.id];
  const [target, josa] = TARGETS[spec.target];
  const accept = tool.accept;
  const multi = !!spec.list;
  main.className = `wrap ${tool.category}`;

  let disposed = false;
  let items = [];
  let view = null; // 설정 화면
  let result = null;
  let running = null; // AbortController
  let loadSeq = 0;
  const urls = new Set();
  /** 화면을 벗어나면 한꺼번에 해제하는 blob 주소 */
  const url = (blob) => { const u = URL.createObjectURL(blob); urls.add(u); return u; };

  const picker = h('input', { type: 'file', hidden: true, multiple: multi, accept: accept.split(', ').map((f) => (f === 'JPG' ? '.jpg,.jpeg' : `.${f.toLowerCase()}`)).join(',') });
  let picking = 'replace';
  picker.addEventListener('change', () => { const files = [...picker.files]; picker.value = ''; if (files.length) receive(files, picking); });
  const pick = (mode) => { picking = mode; picker.click(); };

  const stage = h('div', { class: 'tool-stage' });
  main.replaceChildren(...frame(tool, (LANG === 'ko' && spec.desc) || tool.desc, stage), picker);
  main.querySelector('.sub .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });

  function reset() {
    running?.abort();
    loadSeq++;
    view?.destroy?.();
    view = null;
    result = null;
    for (const item of items) item.destroy?.();
    items = [];
    for (const u of urls) URL.revokeObjectURL(u);
    urls.clear();
  }

  // ---------- 빈 화면 ----------
  function showEmpty(error) {
    reset();
    const help = coarse() ? tr('버튼을 눌러 파일을 골라 주세요.') : tr('끌어다 놓거나 Ctrl+V로 붙여넣어도 돼요.');
    const title = h('h2', {}, tr('{0}{1} 여기에 놓아 주세요', target, josa));
    stage.replaceChildren(h('div', { class: `drop${error ? ' bad' : ''}`, 'data-title': title.textContent },
      mascot(error ? 'error' : 'idle'),
      title,
      error ? h('p', { class: 'alert', role: 'alert' }, error) : null,
      h('button', { type: 'button', class: 'btn', onclick: () => pick('replace') }, tr('파일 선택')),
      h('p', { class: 'hint' }, help, h('br'), tr('{0} · 최대 200MB', accept)),
      spec.target === 'video' && coarse() ? bigWarning() : null));
  }
  const bigWarning = () => h('p', { class: 'warn' }, tr('큰 동영상은 오래 걸리거나 실패할 수 있어요. 가능하면 컴퓨터에서 짧은 구간으로 해 주세요.'));

  const busyBox = (title) => h('div', { class: 'box center', 'aria-live': 'polite' }, mascot('working'), h('h2', {}, title), h('div', { class: 'bar ind' }, h('i')));

  // ---------- 파일 받기 ----------
  async function receive(files, mode) {
    if (running) return;
    const notices = [];
    const append = multi && view && (mode === 'append');
    if (!multi && files.length > 1) notices.push(tr('첫 번째 파일만 열었어요.'));
    if (!multi) files = files.slice(0, 1);
    const seq = append ? loadSeq : (reset(), loadSeq);
    if (!append) stage.replaceChildren(busyBox(tr('파일을 읽고 있어요')));
    const loaded = [];
    const failed = [];
    for (const file of files) {
      try {
        const format = await checkFile(file, accept, target);
        const item = { file, format };
        Object.assign(item, await spec.inspect({ file, format, url }));
        loaded.push(item);
      } catch (e) {
        if (!(e instanceof AppError)) console.error(e);
        failed.push({ file, error: e instanceof AppError ? e : new AppError(isMemoryError(e) ? MSG.memory : MSG.read) });
      }
      if (disposed || seq !== loadSeq) return;
    }
    if (failed.length) {
      if (!loaded.length && !append) return showEmpty(failed[0].error.message);
      const typeOnly = failed.every((f) => f.error.kind === 'type');
      const names = failed.map((f) => f.file.name).join(', ');
      notices.push(typeOnly ? tr('{0}개 파일은 형식이 달라 뺐어요: {1}', failed.length, names) : tr('{0}개 파일은 뺐어요: {1}. {2}', failed.length, names, failed[0].error.message));
    }
    if (append) {
      items.push(...loaded);
      view.added?.();
      setNotices(notices);
      changed();
    } else {
      items = loaded;
      await showReady(notices);
    }
  }

  // ---------- 설정 화면 ----------
  let noticeBox;
  let staleBox;
  let runButton;
  let whyNot;
  let work;
  let below;

  function setNotices(list) {
    noticeBox.replaceChildren(...list.map((t) => h('p', { class: 'warn', role: 'status' }, t)));
  }

  async function showReady(notices) {
    const seq = loadSeq;
    try {
      const ctx = { tool, items, url, changed, update, addFiles: () => pick('append'), empty: () => showEmpty() };
      const built = await spec.build(ctx);
      if (disposed || seq !== loadSeq) return built.destroy?.();
      view = built;
    } catch (e) {
      console.error(e);
      if (disposed || seq !== loadSeq) return;
      return showEmpty(e instanceof AppError ? e.message : MSG.read);
    }
    noticeBox = h('div', { class: 'stack' });
    staleBox = h('p', { class: 'warn', role: 'status', hidden: true }, tr('설정이 바뀌었어요. 다시 만들어 주세요.'));
    runButton = h('button', { type: 'button', class: 'btn full', onclick: run }, tool.action);
    whyNot = h('p', { class: 'hint', 'aria-live': 'polite' });
    const first = items[0].file;
    const fileRow = multi ? null : h('div', { class: 'row between file-row' },
      h('span', { class: 'ellipsis', title: first.name }, `${first.name} · ${bytes(first.size)}`),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => showEmpty() }, tr('다른 파일 넣기')));
    const big = spec.target === 'video' && (coarse() || first.size > 50 * 1024 * 1024) ? bigWarning() : null;
    work = h('div', { class: 'work' },
      h('div', { class: 'box preview-box' }, big, view.preview, fileRow),
      h('div', { class: 'box settings-box' }, h('h2', {}, tr('설정')), view.settings, runButton, whyNot));
    below = h('div', { class: 'stack below' });
    stage.replaceChildren(noticeBox, work, staleBox, below);
    setNotices(notices);
    update();
  }

  function update() {
    if (!view || running) return;
    if (multi && !items.length) return showEmpty();
    const short = multi && items.length < spec.list.min;
    const message = short ? tr('파일을 {0}개 이상 넣어 주세요.', spec.list.min) : view.validate?.();
    runButton.disabled = message != null;
    whyNot.textContent = message || '';
    whyNot.hidden = !message;
  }
  function changed() {
    if (!view) return;
    if (result) staleBox.hidden = false;
    else below.replaceChildren();
    update();
  }

  // ---------- 처리 ----------
  async function run() {
    update();
    if (runButton.disabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    running = controller;
    result = null;
    staleBox.hidden = true;
    runButton.disabled = true;
    work.inert = true;

    const title = h('h2', {});
    const fill = h('i');
    const bar = h('div', { class: 'bar ind', role: 'progressbar', 'aria-label': tr('진행률'), 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
    const percent = h('p', { class: 'percent', hidden: true });
    const sub = h('p', { class: 'hint' });
    const cancel = h('button', { type: 'button', class: 'btn ghost', onclick: () => controller.abort() }, tr('그만두기'));
    const box = h('div', { class: 'box center progress', 'aria-live': 'polite' }, mascot('working'), title, bar, percent, sub, cancel);
    below.replaceChildren(box);
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    cancel.focus({ preventScroll: true });

    const progress = (p) => {
      if (signal.aborted || p == null) return;
      const n = Math.floor(Math.max(0, Math.min(1, p)) * 100);
      bar.classList.remove('ind');
      fill.style.width = `${n}%`;
      bar.setAttribute('aria-valuenow', String(n));
      percent.hidden = false;
      percent.textContent = `${n}%`;
    };
    const aborted = new Promise((_, reject) => signal.addEventListener('abort', () => {
      if (spec.engine) stopEngine();
      reject(new Cancelled());
    }, { once: true }));
    const working = () => {
      title.textContent = view.working;
      sub.textContent = tr('이 화면을 닫으면 작업이 사라져요.');
    };
    const job = (async () => {
      if (spec.engine && !engineReady()) {
        title.textContent = tr('도구를 준비하고 있어요');
        sub.textContent = tr('처음 한 번은 시간이 조금 걸려요.');
        await loadEngine();
      }
      working();
      return view.run({ signal, progress });
    })();

    try {
      const out = await Promise.race([job, aborted]);
      if (disposed || signal.aborted) return;
      running = null;
      work.inert = false;
      showResult(out);
    } catch (e) {
      job.catch(() => {});
      if (disposed || running !== controller) return;
      running = null;
      work.inert = false;
      if (e instanceof Cancelled || signal.aborted) {
        below.replaceChildren();
        update();
        runButton.focus();
        return;
      }
      showFailure(e instanceof AppError ? e : (console.error(e), new AppError(isMemoryError(e) ? MSG.memory : MSG.generic)));
    }
    if (!running) update();
  }

  function showFailure(error) {
    const load = error.kind === 'load';
    const box = h('div', { class: 'box center failure', role: 'alert' },
      mascot('error'),
      h('p', { class: 'alert' }, error.message),
      h('button', { type: 'button', class: 'btn', onclick: () => (load ? location.reload() : run()) }, load ? tr('새로고침') : tr('다시 시도')));
    below.replaceChildren(box);
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------- 결과 ----------
  function showResult({ outputs, before, meta }) {
    result = outputs;
    const originals = items.length === 1 ? baseName(items[0].file.name) : null;
    const stem = originals ? `${originals}-${SUFFIX}` : tr('{0}-결과', BRAND);
    const many = outputs.length > 1;
    outputs.forEach((o, i) => { o.name = `${stem}${many ? `-${i + 1}` : ''}.${o.ext}`; o.url = url(o.blob); });
    const after = outputs.reduce((n, o) => n + o.blob.size, 0);
    before ??= items.reduce((n, item) => n + item.file.size, 0);

    const download = (href, name, text, cls = 'btn') => h('a', { class: cls, href, download: name }, text);
    const again = h('button', { type: 'button', class: 'btn ghost', onclick: () => showEmpty() }, tr('다른 파일 넣기'));
    const size = h('p', { class: `size${after > before ? ' bigger' : ''}` }, `${bytes(before)} → ${bytes(after)}`);
    let body;
    if (many || view.asList) {
      const zipButton = h('button', { type: 'button', class: 'btn', onclick: () => zip(outputs, `${stem}.zip`, zipButton) }, tr('모두 내려받기(ZIP)'));
      body = [
        h('div', { class: 'row mid' }, many ? zipButton : null, again),
        meta ? h('p', {}, meta) : null, size,
        h('ul', { class: 'results' }, outputs.map((o) => h('li', {},
          h('span', { class: 'file-name' }, h('span', { class: 'ellipsis', title: o.name }, o.name), h('small', {}, `${o.info} · ${bytes(o.blob.size)}`)),
          download(o.url, o.name, tr('내려받기'), 'btn ghost small')))),
      ];
    } else {
      const [o] = outputs;
      body = [
        preview(o),
        h('p', { class: 'result-name' }, `${o.name} · ${o.info}`), size,
        h('div', { class: 'row mid' }, download(o.url, o.name, tr('내려받기')), again),
      ];
    }
    const box = h('div', { class: 'box center result', 'aria-live': 'polite' }, mascot('done'), h('h2', {}, tr('다 됐어요')), ...body);
    below.replaceChildren(box);
    box.scrollIntoView({ block: 'start', behavior: 'smooth' });
    box.querySelector('a.btn, button.btn')?.focus({ preventScroll: true });
  }

  function preview(o) {
    const type = o.blob.type;
    let el = null;
    if (type.startsWith('image/')) el = h('img', { src: o.url, alt: tr('결과 미리보기') });
    else if (type.startsWith('video/')) el = h('video', { src: o.url, controls: true, playsinline: true });
    else if (type.startsWith('audio/')) el = h('audio', { src: o.url, controls: true });
    if (!el) return null;
    if (el.tagName === 'VIDEO') el.addEventListener('error', () => el.replaceWith(h('p', { class: 'hint' }, tr('이 브라우저에서는 결과를 바로 재생할 수 없어요. 내려받아 확인해 주세요.'))));
    return h('div', { class: 'result-preview' }, el);
  }

  async function zip(outputs, name, button) {
    button.disabled = true;
    try {
      const { zipSync } = await import('fflate');
      const data = {};
      for (const o of outputs) data[o.name] = [new Uint8Array(await o.blob.arrayBuffer()), { level: 0 }];
      const a = h('a', { href: url(new Blob([zipSync(data)], { type: 'application/zip' })), download: name });
      a.click();
    } catch (e) {
      console.error(e);
      button.after(h('p', { class: 'alert', role: 'alert' }, isMemoryError(e) ? MSG.memory : MSG.generic));
    }
    button.disabled = false;
  }

  // ---------- 끌어다 놓기, 붙여넣기 ----------
  let depth = 0;
  const hover = (on) => {
    const drop = stage.querySelector('.drop');
    stage.classList.toggle('over', on);
    if (drop) drop.querySelector('h2').textContent = on ? tr('여기에 놓으면 돼요') : drop.dataset.title;
  };
  const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
  const onEnter = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; hover(true); };
  const onOver = (e) => { if (hasFiles(e)) e.preventDefault(); };
  const onLeave = (e) => { if (!hasFiles(e)) return; if (--depth <= 0) { depth = 0; hover(false); } };
  const onDrop = (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    hover(false);
    const files = [...e.dataTransfer.files];
    if (files.length) receive(files, multi ? 'append' : 'replace');
  };
  const onPaste = (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (!files.length) return;
    e.preventDefault();
    receive(files, multi ? 'append' : 'replace');
  };
  main.addEventListener('dragenter', onEnter);
  main.addEventListener('dragover', onOver);
  main.addEventListener('dragleave', onLeave);
  main.addEventListener('drop', onDrop);
  document.addEventListener('paste', onPaste);

  showEmpty();

  return () => {
    disposed = true;
    reset();
    main.removeEventListener('dragenter', onEnter);
    main.removeEventListener('dragover', onOver);
    main.removeEventListener('dragleave', onLeave);
    main.removeEventListener('drop', onDrop);
    document.removeEventListener('paste', onPaste);
    stage.classList.remove('over');
  };
}
