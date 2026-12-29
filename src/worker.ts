import hashes from './packs.json' with { type: 'json' };
import type { Request, Reply } from './protocol.js';

declare const SIMD_WASM: string;
declare const SCALAR_WASM: string;

type Engine = { memory: WebAssembly.Memory } & Record<`tinytranslate_${string}`, (...args: number[]) => number>;
let engine: Engine | undefined;
let core = 0;
let translator = 0;
let pair = '';
const decoder = new TextDecoder();

function send(reply: Reply) { self.postMessage(reply); }

async function inflate(bytes: ArrayBuffer) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function startEngine() {
  const unpack = (data: string) => inflate(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer);
  let bytes = await unpack(SIMD_WASM);
  if (!WebAssembly.validate(bytes)) bytes = await unpack(SCALAR_WASM);
  const { instance } = await WebAssembly.instantiate(bytes);
  return instance.exports as unknown as Engine;
}

// Compare the compressed Git blob with the pinned tree, including cache hits.
async function checked(response: Response, file: string) {
  const bytes = await response.arrayBuffer();
  const blob = new Blob(['blob ' + bytes.byteLength + '\0', bytes]);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', await blob.arrayBuffer()));
  const id = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
  if (id !== hashes[file as keyof typeof hashes]) throw new Error('Model version mismatch: ' + file);
  return bytes;
}

async function pack(name: string, job: Request) {
  const file = name + '.ttpack.gz';
  const url = job.base + file;
  const cache = job.cache && self.caches ? await caches.open('localruntime-translate-v1').catch(() => undefined) : undefined;
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) {
    const bytes = await checked(hit, file).catch(() => undefined);
    if (bytes) {
      send({ type: 'model', file, cached: true });
      return inflate(bytes);
    }
    await cache?.delete(url).catch(() => {});
  }
  send({ type: 'model', file, cached: false });
  const response = await fetch(url, { credentials: 'omit', cache: job.cache ? 'default' : 'no-store' });
  if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
  const bytes = await checked(response, file);
  await cache?.put(url, new Response(bytes)).catch(() => {});
  return inflate(bytes);
}

function readString(x: Engine, ptr: number) {
  const memory = new Uint8Array(x.memory.buffer);
  const end = memory.indexOf(0, ptr);
  if (end < 0) throw new Error('Invalid string in TinyTranslate memory');
  return decoder.decode(memory.subarray(ptr, end));
}

// Each allocation can grow WASM memory and invalidate previous JS views.
function withBuffers(x: Engine, arrays: Uint8Array[], run: (args: number[]) => number) {
  const args: number[] = [];
  try {
    for (const data of arrays) {
      const ptr = x.tinytranslate_alloc(data.length);
      if (!ptr) throw new Error('TinyTranslate ran out of memory');
      args.push(ptr, data.length);
      new Uint8Array(x.memory.buffer, ptr, data.length).set(data);
    }
    return run(args);
  } finally {
    for (let i = 0; i < args.length; i += 2) x.tinytranslate_dealloc(args[i], args[i + 1]);
  }
}

function load(x: Engine, packs: Uint8Array[], create: (...args: number[]) => number) {
  return withBuffers(x, [...packs, new Uint8Array(256)], args => {
    const ptr = create(...args);
    if (!ptr) throw new Error(readString(x, args[args.length - 2]) || 'Cannot load TinyTranslate model');
    return ptr;
  });
}

async function translate(job: Request) {
  const x = engine ??= await startEngine();
  if (!core) core = load(x, [await pack('core', job)], x.tinytranslate_core_load);
  const key = job.from + '>' + job.to;
  if (key !== pair) {
    const packs = await Promise.all([job.from, job.from + '_in', job.to, job.to + '_out'].map(name => pack(name, job)));
    if (translator) x.tinytranslate_free(translator);
    translator = 0;
    pair = '';
    translator = load(x, packs, (...args) => x.tinytranslate_load(core, ...args));
    pair = key;
  }
  if (!job.text) return '';
  const input = new TextEncoder().encode(job.text);
  const ptr = withBuffers(x, [input], ([addr, length]) =>
    x.tinytranslate_translate(translator, addr, length, 0, job.beam, 0, 0));
  if (!ptr) throw new Error('TinyTranslate failed to translate text');
  try { return readString(x, ptr); }
  finally { x.tinytranslate_string_free(ptr); }
}

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    send({ type: 'done', text: await translate(data) });
  } catch (error) {
    send({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
