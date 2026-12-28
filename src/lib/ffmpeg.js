import { FFmpeg } from '@ffmpeg/ffmpeg';
import { AppError, Cancelled, MSG, isMemoryError } from './errors.js';

let ff = null;
let loading = null;
let logs = [];
let onLog = null;
let jobSeq = 0;

export const engineReady = () => !!ff;

/** 영상·음성 처리 도구를 불러온다. 파일은 모두 이 폴더의 ffmpeg/ 에서 읽는다. */
export function loadEngine() {
  if (ff) return Promise.resolve(ff);
  if (loading) return loading.promise;
  if (typeof WebAssembly !== 'object' || typeof Worker !== 'function') return Promise.reject(new AppError(MSG.unsupported));
  const inst = new FFmpeg();
  inst.on('log', ({ message }) => {
    logs.push(message);
    if (logs.length > 400) logs.shift();
    onLog?.(message);
  });
  const url = (f) => new URL(`ffmpeg/${f}`, document.baseURI).href;
  let abort;
  const cancelled = new Promise((_, reject) => { abort = () => reject(new Cancelled()); });
  const promise = Promise.race([
    inst.load({ coreURL: url('ffmpeg-core.js'), wasmURL: url('ffmpeg-core.wasm') }),
    cancelled,
  ]).then(
    () => { ff = inst; loading = null; return inst; },
    (e) => {
      loading = null;
      inst.terminate();
      if (e instanceof Cancelled) throw e;
      console.error(e);
      throw new AppError(MSG.load, { kind: 'load' });
    },
  );
  loading = { promise, abort };
  return promise;
}

/** 진행 중인 작업을 멈춘다. 다음에 쓸 때 다시 불러온다. */
export function stopEngine() {
  loading?.abort();
  ff?.terminate();
  ff = null;
}

const timeOf = (line) => {
  const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(line);
  return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null;
};

/**
 * 입력 파일들을 붙이고 ffmpeg 를 돌린다.
 * work(session) 안에서 session.path(i), session.write, session.exec, session.read 를 쓴다.
 * 입력은 복사하지 않고 WORKERFS 로 붙여 메모리를 아낀다.
 */
export async function withEngine(files, signal, work) {
  if (signal?.aborted) throw new Cancelled();
  const engine = await loadEngine();
  if (signal?.aborted) throw new Cancelled();
  const job = `j${++jobSeq}`;
  const dir = `/${job}`;
  const made = [];
  const abort = () => stopEngine();
  signal?.addEventListener('abort', abort, { once: true });
  logs = [];
  let mounted = false;
  try {
    const blobs = files.map((f, i) => ({ name: `in${i}`, data: f }));
    await engine.createDir(dir);
    if (blobs.length) {
      await engine.mount('WORKERFS', { blobs }, dir);
      mounted = true;
    }
    const out = (name) => { const p = `${job}_${name}`; made.push(p); return p; };
    return await work({
      path: (i) => `${dir}/in${i}`,
      out,
      async write(name, data) {
        const p = out(name);
        await engine.writeFile(p, data);
        return p;
      },
      async read(p) {
        const data = await engine.readFile(p);
        if (!data.length) throw new Error('empty output');
        return data;
      },
      async exec(args, { duration, progress } = {}) {
        logs = [];
        onLog = (line) => {
          const t = timeOf(line);
          if (t != null && duration > 0) progress?.(Math.min(0.99, t / duration));
        };
        const code = await engine.exec(['-hide_banner', '-y', ...args]);
        onLog = null;
        if (code !== 0) throw new Error(`ffmpeg ${code}: ${logs.slice(-8).join('\n')}`);
      },
      /** 입력의 길이, 화면 크기, 소리 유무를 로그에서 읽는다. */
      async probe(i) {
        logs = [];
        await engine.exec(['-hide_banner', '-i', `${dir}/in${i}`]);
        return parseProbe(logs);
      },
    });
  } catch (e) {
    if (signal?.aborted) throw new Cancelled();
    if (e instanceof AppError) throw e;
    console.error(e);
    // wasm 이 죽으면 다시 쓸 수 없으므로 버린다.
    const memory = isMemoryError(e) || logs.some((l) => /Cannot allocate memory|out of memory/i.test(l));
    if (memory || !String(e?.message).startsWith('ffmpeg ')) stopEngine();
    throw new AppError(memory || /Aborted\(|unreachable/i.test(String(e?.message)) ? MSG.memory : MSG.generic);
  } finally {
    onLog = null;
    signal?.removeEventListener('abort', abort);
    if (ff === engine) {
      for (const p of made) await engine.deleteFile(p).catch(() => {});
      if (mounted) await engine.unmount(dir).catch(() => {});
      await engine.deleteDir(dir).catch(() => {});
    }
  }
}

export function parseProbe(lines) {
  const text = lines.join('\n');
  const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text);
  const v = /Stream #.*?Video: .*?, (\d{2,5})x(\d{2,5})/.exec(text);
  const rotated = /rotation of -?90|rotate\s*:\s*(90|270)/.test(text);
  return {
    duration: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0,
    width: v ? +(rotated ? v[2] : v[1]) : 0,
    height: v ? +(rotated ? v[1] : v[2]) : 0,
    hasAudio: /Stream #.*?Audio:/.test(text),
    hasVideo: !!v,
  };
}
