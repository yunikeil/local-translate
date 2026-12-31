import test from 'node:test';
import assert from 'node:assert/strict';
import { languages as speechLanguages } from '@localruntime/speech';
import { languages, languageForLocale, Translator } from '../dist/index.js';
import hashes from '../src/packs.json' with { type: 'json' };

test('all catalog entries have complete packs and every Local Speech label resolves', () => {
  assert.equal(languages.length, 82);
  assert.equal(new Set(languages).size, languages.length);
  for (const code of languages) {
    for (const suffix of ['', '_in', '_out']) assert.ok(hashes[code + suffix + '.ttpack.gz']);
  }
  for (const label of Object.keys(speechLanguages)) assert.ok(languageForLocale(label), label);
  assert.equal(languageForLocale('zh-Hant'), 'zh');
  assert.equal(languageForLocale('sr_latn'), 'sr');
  assert.equal(languageForLocale('no-Bokmål'), 'no');
  assert.equal(languageForLocale('en-US'), 'en');
  assert.equal(languageForLocale('yue'), 'yue');
  assert.equal(languageForLocale('auto'), undefined);
  assert.equal(languageForLocale('xx-XX'), undefined);
});

test('same-language results and whitespace need no worker', async () => {
  const t = new Translator();
  const segment = Object.freeze({ language: 'ru-RU', text: 'Привет!' });
  assert.equal(await t.translateSpeech(segment, 'ru'), segment.text);
  assert.equal(await t.translate('  ', { from: 'en', to: 'ru' }), '  ');
  await t.prepare({ from: 'en', to: 'en-GB' });
  t.dispose();
  t.dispose();
  await assert.rejects(t.translateSpeech(segment, 'ru'), /disposed/);
  await assert.rejects(t.prepare({ from: 'en', to: 'en' }), /disposed/);
});

test('silent speech with no detected language needs no worker', async () => {
  const t = new Translator();
  for (const text of ['', ' \t\n']) {
    assert.equal(await t.translateSpeech({ language: 'auto', text }, 'ru'), text);
  }
  const silent = { language: 'auto', text: '' };
  await assert.rejects(t.translateSpeech(silent, 'unknown'), /Unsupported translation language: unknown/);
  await assert.rejects(t.translateSpeech({ ...silent, text: 'Hello' }, 'ru'), /Unsupported translation language: auto/);
  await assert.rejects(t.translateSpeech({ ...silent, language: 'unknown' }, 'ru'), /Unsupported translation language: unknown/);
  await assert.rejects(t.translateSpeech({ ...silent, text: '\0' }, 'ru'), /NUL/);
  await assert.rejects(t.translate(silent.text, { from: 'auto', to: 'ru' }), /Unsupported translation language: auto/);
  t.dispose();
  await assert.rejects(t.translateSpeech(silent, 'unknown'), /disposed/);
});

test('invalid inputs never trigger a model download', async () => {
  const t = new Translator();
  for (const from of ['auto', './en', 'en/../../', 'constructor', 'unknown', '']) {
    await assert.rejects(t.translate('Test', { from, to: 'ru' }), /Unsupported/);
  }
  await assert.rejects(t.translate('Hi', { from: 'en', to: 'ru', beam: 0 }), /beam/);
  await assert.rejects(t.translate('a\0b', { from: 'ru', to: 'en' }), /NUL/);
  assert.throws(() => new Translator({ modelBaseUrl: 'file:///tmp/' }), /HTTP/);
});

test('dispose cancels requests waiting for the worker', async () => {
  const t = new Translator();
  const queued = [t.translate('One', { from: 'en', to: 'ru' }), t.prepare({ from: 'ru', to: 'en' })];
  t.dispose();
  for (const task of queued) await assert.rejects(task, /disposed/);
});
