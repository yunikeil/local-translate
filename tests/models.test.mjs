import test from 'node:test';
import assert from 'node:assert/strict';
import { models } from '../dist/index.js';
import { loadPack } from '../dist/models.js';
import { upstream } from '../dist/catalog.js';
import hashes from '../src/packs.json' with { type: 'json' };
import sizes from '../src/sizes.json' with { type: 'json' };

const localBase = 'https://models.test/packs/';
const localFile = 'my.ttpack.gz';
const upstreamFile = 'vi.ttpack.gz';
const mixed = { modelBaseUrl: new URL(localBase), modelFiles: [localFile] };

function mockCache(t) {
  const entries = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'caches', original);
    else delete globalThis.caches;
  });
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      async open(name) {
        assert.equal(name, 'localruntime-translate-v1');
        return {
          async match(url) { return entries.get(url)?.clone(); },
          async keys() { return [...entries.keys()].map(url => new Request(url)); },
          async delete(url) { return entries.delete(url); },
          async put(url, response) { entries.set(url, new Response(await response.arrayBuffer())); },
        };
      },
    },
  });
  return entries;
}

test('lists all pinned model sizes without fetching anything', async t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected model fetch'));
  const all = await models.list();
  assert.equal(all.length, 247);
  assert.deepEqual(Object.keys(sizes).sort(), Object.keys(hashes).sort());
  assert.deepEqual(all.map(({ file, size }) => [file, size]), Object.keys(hashes).map(file => [file, sizes[file]]));
  assert.ok(all.every(({ size, cached }) => Number.isSafeInteger(size) && size > 0 && !cached));
});

test('loads and removes selected files using shared local and upstream cache keys', async t => {
  const entries = mockCache(t);
  const localUrl = localBase + localFile;
  const upstreamUrl = upstream + upstreamFile;
  const payloads = new Map([
    [localUrl, new Uint8Array(sizes[localFile])],
    [upstreamUrl, new Uint8Array(sizes[upstreamFile])],
  ]);
  t.mock.method(globalThis, 'fetch', async url => new Response(payloads.get(url)));
  t.mock.method(crypto.subtle, 'digest', async (algorithm, bytes) => {
    const data = Buffer.from(bytes);
    const header = data.subarray(0, data.indexOf(0) + 1).toString();
    const length = data.length - header.length;
    const file = length === sizes[localFile] ? localFile : upstreamFile;
    assert.equal(algorithm, 'SHA-1');
    assert.equal(header, 'blob ' + sizes[file] + '\0');
    return Uint8Array.from(Buffer.from(hashes[file], 'hex')).buffer;
  });

  const events = [];
  const onProgress = event => events.push(event);
  const modelEvents = [];
  const onModel = cached => modelEvents.push(cached);
  const options = { base: localBase, modelFiles: [localFile], cache: true, onProgress, onModel };
  for (const file of [localFile, upstreamFile]) await loadPack(file, options);
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [url] }) => url), [localUrl, upstreamUrl]);
  assert.deepEqual([...entries.keys()], [localUrl, upstreamUrl]);
  for (const file of [localFile, upstreamFile]) {
    const progress = events.filter(event => event.file === file);
    const total = sizes[file];
    assert.deepEqual(progress[0], { file, loaded: 0, total });
    assert.deepEqual(progress.at(-1), { file, loaded: total, total });
    assert.ok(progress.every(({ loaded }, i) => loaded >= (progress[i - 1]?.loaded ?? 0)));
  }

  events.length = 0;
  await loadPack(localFile, options);
  assert.deepEqual(events, []);
  assert.deepEqual(modelEvents, [false, false, true]);
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(new Set((await models.list(mixed)).filter(model => model.cached).map(model => model.file)),
    new Set([localFile, upstreamFile]));

  await models.remove([localFile, upstreamFile], mixed);
  assert.equal(entries.size, 0);
});

test('discards corrupt entries and reports invalid selections and HTTP errors', async t => {
  const entries = mockCache(t);
  const url = localBase + localFile;
  entries.set(url, new Response('corrupt'));
  t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array(sizes[localFile])));
  const load = () => loadPack(localFile, { base: localBase, cache: true });

  await assert.rejects(models.remove([localFile, '../file'], mixed), /Unknown translation model/);
  assert.equal(entries.has(url), true);
  await assert.rejects(load(), /Model version mismatch/);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(entries.has(url), false);
  fetch.mock.mockImplementation(async () => new Response(null, { status: 404 }));
  await assert.rejects(load(), /HTTP 404/);
});
