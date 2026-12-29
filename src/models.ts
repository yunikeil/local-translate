import { upstream } from './catalog.js';
import hashes from './packs.json' with { type: 'json' };
import sizes from './sizes.json' with { type: 'json' };

type ModelFile = keyof typeof hashes;
const files = Object.keys(hashes) as ModelFile[];
const cacheName = 'localruntime-translate-v1';

export interface ModelOptions {
  /** Directory with the pinned TinyTranslate .ttpack.gz files. */
  modelBaseUrl?: string | URL;
  /** When set, only listed files use modelBaseUrl. Other files use the pinned upstream. */
  modelFiles?: readonly string[];
}

export interface ModelInfo {
  file: string;
  size: number;
  cached: boolean;
}

export interface ModelProgress {
  file: string;
  loaded: number;
  total: number;
}

export function modelBase(modelBaseUrl: ModelOptions['modelBaseUrl']): string {
  const url = new URL(modelBaseUrl ?? upstream, globalThis.location?.href);
  if (!['https:', 'http:'].includes(url.protocol) || url.search || url.hash) {
    throw new TypeError('modelBaseUrl must be an HTTP(S) directory URL without a query or fragment');
  }
  return url.href.endsWith('/') ? url.href : url.href + '/';
}

function packUrl(base: string, localFiles: readonly string[] | undefined, file: string) {
  return (localFiles && !localFiles.includes(file) ? upstream : base) + file;
}

function packFile(file: string): ModelFile {
  if (!Object.hasOwn(hashes, file)) throw new RangeError('Unknown translation model: ' + file);
  return file as ModelFile;
}

async function openCache(required = false): Promise<Cache | undefined> {
  try {
    if (globalThis.caches) return await globalThis.caches.open(cacheName);
  } catch (error) {
    if (required) throw error;
  }
  if (required) throw new Error('Model storage requires browser Cache Storage');
}

async function readStream(
  response: Response, file: ModelFile,
  progress: ((loaded: number) => void) | undefined,
): Promise<ArrayBuffer> {
  if (!response.body || !progress) return response.arrayBuffer();
  const bytes = new Uint8Array(sizes[file]);
  const reader = response.body.getReader();
  let loaded = 0;
  let lastReport = performance.now();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (loaded + value.length > bytes.length) throw new Error('Model version mismatch: ' + file);
      bytes.set(value, loaded);
      loaded += value.length;
      const now = performance.now();
      if (loaded < bytes.length && now - lastReport >= 80) {
        progress(loaded);
        lastReport = now;
      }
    }
    if (loaded !== bytes.length) throw new Error('Model version mismatch: ' + file);
    return bytes.buffer;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Compare the compressed Git blob with the pinned tree, including cache hits.
async function checked(bytes: ArrayBuffer, file: ModelFile) {
  if (bytes.byteLength !== sizes[file]) throw new Error('Model version mismatch: ' + file);
  const blob = new Blob(['blob ' + bytes.byteLength + '\0', bytes]);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', await blob.arrayBuffer()));
  const id = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
  if (id !== hashes[file]) throw new Error('Model version mismatch: ' + file);
  return bytes;
}

interface LoadPackOptions {
  base: string;
  modelFiles?: readonly string[];
  cache: boolean;
  onProgress?: (event: ModelProgress) => void;
  onModel?: (cached: boolean) => void;
}

export async function loadPack(name: string, options: LoadPackOptions): Promise<ArrayBuffer> {
  const file = packFile(name);
  const { base, modelFiles, onProgress, onModel } = options;
  const url = packUrl(base, modelFiles, file);
  const total = sizes[file];
  const cache = options.cache ? await openCache() : undefined;
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) {
    const bytes = await hit.arrayBuffer().then(bytes => checked(bytes, file)).catch(() => undefined);
    if (bytes) {
      onModel?.(true);
      return bytes;
    }
    await cache?.delete(url).catch(() => {});
  }
  onModel?.(false);
  const response = await fetch(url, { credentials: 'omit', cache: options.cache ? 'default' : 'no-store' });
  if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
  onProgress?.({ loaded: 0, total, file });
  const progress = onProgress && ((loaded: number) => onProgress({ loaded, total, file }));
  const bytes = await checked(await readStream(response, file, progress), file);
  await cache?.put(url, new Response(bytes)).catch(() => {});
  onProgress?.({ loaded: total, total, file });
  return bytes;
}

export const models = {
  async list(options: ModelOptions = {}): Promise<ModelInfo[]> {
    const base = modelBase(options.modelBaseUrl);
    const keys = await openCache().then(cache => cache?.keys()).catch(() => undefined);
    const cached = new Set(keys?.map(key => key.url));
    return files.map(file => ({
      file,
      size: sizes[file],
      cached: cached.has(packUrl(base, options.modelFiles, file)),
    }));
  },

  async remove(names: readonly string[], options: ModelOptions = {}): Promise<void> {
    const selected = [...new Set(names.map(packFile))];
    const base = modelBase(options.modelBaseUrl);
    const cache = await openCache(true);
    await Promise.all(selected.map(file => cache?.delete(packUrl(base, options.modelFiles, file))));
  },
};
