import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const options = { bundle: true, minify: true, target: 'es2022', charset: 'utf8' };
async function binary(name) {
  return JSON.stringify(gzipSync(await readFile('wasm/' + name + '.wasm'), { level: 9 }).toString('base64'));
}

// A single ESM entry works in plain HTML and bundlers without asset relocation.
const worker = await build({
  ...options, entryPoints: ['src/worker.ts'], format: 'iife', write: false,
  define: { SIMD_WASM: await binary('tinytranslate'), SCALAR_WASM: await binary('tinytranslate-scalar') }
});
await build({
  ...options, entryPoints: ['src/index.ts'], format: 'esm', outfile: 'dist/index.js',
  define: { WORKER_SOURCE: JSON.stringify(worker.outputFiles[0].text) },
  banner: { js: '/*! Local Translate | Includes TinyTranslate | Apache-2.0 | See NOTICE. */' }
});
