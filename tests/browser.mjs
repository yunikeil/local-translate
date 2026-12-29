import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serve } from '../scripts/server.mjs';

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture=' + resolve('examples/sample.wav')]
});
const { server, url } = await serve();
try {
  const page = await browser.newPage();
  const external = [];
  page.on('request', request => {
    if (request.url().startsWith('http') && !request.url().startsWith(url + '/')) external.push(request.url());
  });
  page.on('pageerror', error => console.error(error));
  await page.goto(url + '/models.json');
  const results = await page.evaluate(async () => {
    const { Translator, translateSubtitles } = await import('/translate.js');
    const { Speech } = await import('/speech.js');
    const events = [];
    const options = { modelBaseUrl: '/models/', onModel: e => events.push(e) };
    const t = new Translator(options);
    const file = await (await fetch('/sample.wav')).blob();
    const transcript = await Speech.transcribe(file, { language: ['en', 'ru'], modelBaseUrl: '/models/' });
    const [ru, en, translation] = await Promise.all([
      t.translate('Hello, world!', { from: 'en', to: 'ru' }),
      t.translate('Доброе утро!', { from: 'ru', to: 'en' }),
      t.translateSpeech(transcript, 'ru')
    ]);
    const subs = await translateSubtitles(t, transcript, 'ru');
    t.dispose();
    return { ru, en, translation, events, language: transcript.language, text: transcript.text,
      original: transcript.toVTT(), vtt: subs.toVTT(), srt: subs.toSRT() };
  });
  console.log('Transcript:', results.text, '\nTranslation:', results.translation);
  assert.match(results.ru, /привет|здравств/i);
  assert.match(results.en, /good morning/i);
  assert.equal(results.language, 'en');
  assert.match(results.text, /local speech/i);
  assert.match(results.translation, /[а-яё]{3}/i);
  assert.match(results.vtt, /[а-яё]{3}/i);
  const timings = str => str.split('\n').filter(line => line.includes(' --> '));
  assert(timings(results.original).length > 1);
  assert.deepEqual(timings(results.original), timings(results.vtt));
  assert.deepEqual(timings(results.original), timings(results.srt.replaceAll(',', '.')));
  assert.equal(results.events.filter(e => !e.cached).length, 7);
  await page.context().setOffline(true);
  const cached = await page.evaluate(async () => {
    const { Translator } = await import('/translate.js');
    const events = [];
    const translator = new Translator({ modelBaseUrl: '/models', onModel: e => events.push(e) });
    await translator.prepare({ from: 'ru', to: 'en' });
    const text = await translator.translateSpeech({ language: 'ru', text: 'Доброе утро!' }, 'en');
    translator.dispose();
    return { events, text };
  });
  assert.equal(cached.text, results.en);
  assert.equal(cached.events.length, 5);
  assert(cached.events.every(e => e.cached));
  await page.context().setOffline(false);
  await page.goto(url);
  await page.click('#translate');
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'Translation ready');
  assert.match(await page.textContent('#output'), /утр/i);
  await page.click('#sample');
  await page.waitForSelector('#vtt:visible', { timeout: 60000 }).catch(async error => {
    console.error(await page.textContent('#status'));
    throw error;
  });
  assert.match(await page.inputValue('#source'), /local speech/i);
  assert.equal(await page.textContent('#output'), results.translation);
  for (const ext of ['srt', 'vtt']) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#' + ext)]);
    const { readFile } = await import('node:fs/promises');
    assert.equal(await readFile(await download.path(), 'utf8'), results[ext]);
  }
  for (const width of [1200, 360]) {
    await page.setViewportSize({ width, height: 800 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.PREVIEW) await page.screenshot({path: '../local-translate-' + width + '.png', fullPage: true});
  }
  await page.fill('#source', 'Edited.');
  assert(await page.isHidden('#srt'));
  const live = await page.evaluate(async () => {
    const { Speech } = await import('/speech.js');
    const { Translator } = await import('/translate.js');
    const speech = new Speech({ language: 'en', modelBaseUrl: '/models/' });
    const t = new Translator({ modelBaseUrl: '/models/' });
    const translations = [];
    speech.on('result', segment => translations.push(t.translateSpeech(segment, 'ru')));
    try {
      await t.prepare({ from: 'en', to: 'ru' });
      await speech.start();
      await new Promise(resolve => setTimeout(resolve, 5200));
      const transcript = await speech.stop();
      return { original: transcript.text, translated: await Promise.all(translations) };
    } finally { speech.dispose(); t.dispose(); }
  });
  console.log('Live final segments:', live);
  assert.match(live.original, /local speech|recording|device/i);
  assert.match(live.translated.join(' '), /[а-яё]{3}/i);
  assert.deepEqual(external, []);
  if (process.env.TEST_UPSTREAM) {
    const remote = await page.evaluate(async () => {
      const { Translator } = await import('/translate.js');
      const t = new Translator({ cache: false });
      try { return await t.translate('Hello, world!', { from: 'en', to: 'ru' }); }
      finally { t.dispose(); }
    });
    assert.equal(remote, results.ru);
    console.log('Default hosted models passed.');
  }
  console.log('Browser integration and offline cache passed.');
} finally {
  await browser.close();
  server.close();
}
