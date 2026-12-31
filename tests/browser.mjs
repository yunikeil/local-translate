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
    const progress = [];
    const options = { modelBaseUrl: '/models/', onModel: e => events.push(e), onProgress: e => progress.push(e) };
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
    return { ru, en, translation, events, progress, language: transcript.language, text: transcript.text,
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
  for (const {file} of results.events.filter(e => !e.cached)) {
    const updates = results.progress.filter(e => e.file === file);
    assert.equal(updates[0].loaded, 0);
    assert.equal(updates.at(-1).loaded, updates[0].total);
    assert.equal(updates.filter(e => e.loaded === e.total).length, 1);
  }
  const silence = await page.evaluate(async () => {
    const { Translator, translateSubtitles } = await import('/translate.js');
    const { Speech } = await import('/speech.js');
    // Two seconds of silent 16 kHz mono PCM.
    const sampleRate = 16000;
    const dataSize = 2 * sampleRate * 2;
    const wav = new Uint8Array(44 + dataSize);
    const header = new DataView(wav.buffer);
    const ascii = new TextEncoder();
    wav.set(ascii.encode('RIFF'), 0);
    wav.set(ascii.encode('WAVEfmt '), 8);
    wav.set(ascii.encode('data'), 36);
    header.setUint32(4, wav.length - 8, true);
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true);
    header.setUint16(22, 1, true);
    header.setUint32(24, sampleRate, true);
    header.setUint32(28, sampleRate * 2, true);
    header.setUint16(32, 2, true);
    header.setUint16(34, 16, true);
    header.setUint32(40, dataSize, true);
    const file = new Blob([wav], { type: 'audio/wav' });
    const transcript = await Speech.transcribe(file, { language: ['en', 'ru'], modelBaseUrl: '/models/' });
    const events = [];
    const t = new Translator({ modelBaseUrl: '/models/', onModel: e => events.push(e) });
    try {
      const translation = await t.translateSpeech(transcript, 'ru');
      const subs = await translateSubtitles(t, transcript, 'ru');
      return { language: transcript.language, text: transcript.text, translation, vtt: subs.toVTT(), srt: subs.toSRT(), events };
    } finally { t.dispose(); }
  });
  assert.deepEqual(silence, { language: 'auto', text: '', translation: '', vtt: 'WEBVTT\n\n', srt: '', events: [] });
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
  // Start the demo with a fresh translation cache after testing the SDK in this isolated context.
  await page.evaluate(() => Promise.all(['localruntime-translate-v1','local-speech-models-v1'].map(key => caches.delete(key))));
  const downloads = [];
  page.on('request', request => {
    if (request.url().endsWith('.gz')) downloads.push(request.url().split('/').pop());
  });
  await page.goto(url);
  await page.waitForSelector('.workspace[aria-busy="false"]');
  assert.equal(await page.title(), 'Local Translate Demo');
  assert.equal(await page.getByRole('button', { name: 'Translate', exact: true }).count(), 0);
  const waitForTranslation = async () => {
    await page.waitForFunction(() => document.querySelector('#output').textContent.trim());
    await page.waitForSelector('.workspace[aria-busy="false"]');
  };
  assert.equal(await page.textContent('#from span'), 'English');
  assert.equal(await page.textContent('#to span'), 'Chinese');
  assert.match(await page.textContent('#output'), /早上好/);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('#model-list li').count(), 5);
  assert.equal(await page.textContent('#model-title'), 'Translation');
  assert.equal(await page.textContent('#speech-title'), 'Speech recognition');
  assert.match(await page.textContent('#model-list'), /TinyTranslate/);
  assert.match(await page.textContent('#speech-list'), /TinyASR/);
  assert.equal(await page.locator('#speech-list li:visible').count(), 4);
  assert.equal(await page.locator('#open, #sample, #copy, footer').count(), 0);
  assert.equal(await page.locator('button:visible').count(), 4);
  assert(await page.isVisible('#model-list'));
  assert.equal(await page.locator('#storage details, #storage summary').count(), 0);
  assert.deepEqual(await page.locator('#model-list .model-state').allTextContents(), Array(5).fill('Not saved'));
  assert(await page.evaluate(() => ['source-field', 'output'].every(id =>
    getComputedStyle(document.getElementById(id)).boxShadow !== 'none')));
  assert.equal(await page.locator('#storage button:visible').count(), 0);
  assert.match(await page.textContent('#model-message'), /MiB.*automatically/);
  const swap = page.getByRole('button', { name: 'Swap languages' });
  for (const width of [1200, 360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    assert(await page.evaluate(() => {
      const left = document.querySelector('#source').getBoundingClientRect();
      const right = document.querySelector('#output').getBoundingClientRect();
      const mic = document.querySelector('#mic').getBoundingClientRect();
      return left.bottom <= mic.top && mic.bottom <= right.bottom && left.right < right.left && left.top === right.top && document.documentElement.scrollWidth <= innerWidth;
    }));
    for (const id of ['from', 'to']) {
      const label = await page.locator('#' + id + ' span').boundingBox();
      const icon = await page.locator('#' + id + ' svg').boundingBox();
      assert(icon.x > label.x + label.width && icon.x + icon.width <= width);
    }
    const middle = await swap.boundingBox();
    const from = await page.locator('#from').boundingBox();
    const to = await page.locator('#to').boundingBox();
    const field = await page.locator('#output').boundingBox();
    assert.equal(middle.x + middle.width / 2, width / 2);
    assert(from.x + from.width <= middle.x && middle.x + middle.width <= to.x);
    assert(to.y + to.height < field.y);
    const translationBox = await page.locator('#model-title').boundingBox();
    const speechBox = await page.locator('#speech-title').boundingBox();
    if (width > 780) {
      assert.equal(translationBox.y, speechBox.y);
      assert(translationBox.x < speechBox.x);
    } else {
      assert.equal(translationBox.x, speechBox.x);
      assert(translationBox.y < speechBox.y);
    }
    if (process.env.PREVIEW) await page.screenshot({path: '../local-translate-home-' + width + '.png', fullPage: true});
  }
  const example = await page.inputValue('#source');
  const chinese = await page.textContent('#output');
  await swap.click();
  assert.equal(await page.textContent('#from span'), 'Chinese');
  assert.equal(await page.textContent('#to span'), 'English');
  assert.equal(await page.inputValue('#source'), chinese);
  assert.equal(await page.textContent('#output'), example);
  assert.equal(await page.getAttribute('#source', 'lang'), 'zh');
  assert.equal(await page.getAttribute('#output', 'lang'), 'en');
  assert.match(await page.textContent('#model-list'), /Chinese encoder/);
  assert.match(await page.textContent('#model-list'), /English decoder/);
  await swap.press('Enter');
  assert.equal(await page.inputValue('#source'), example);
  assert.equal(await page.textContent('#output'), chinese);
  assert.deepEqual(downloads, []);
  // Hold a real model response until a newer input has superseded the running request.
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.context().route('**/core.ttpack.gz', async route => {
    await gate;
    await route.continue();
  }, { times: 1 });
  await page.evaluate(() => {
    window.observed = [];
    const output = document.querySelector('#output');
    new MutationObserver(() => {
      if (output.textContent) window.observed.push(output.textContent);
    }).observe(output, { childList: true });
  });
  const firstModel = page.waitForRequest('**/core.ttpack.gz');
  await page.fill('#source', 'Good night!');
  await firstModel;
  try {
    assert(await page.isEditable('#source'));
    await page.fill('#source', 'Hello');
    await page.fill('#source', 'Good morning! How are you today?');
    await page.waitForTimeout(380);
    assert.equal(await page.textContent('#output'), '');
    assert(await page.locator('#source').evaluate(el => el === document.activeElement));
  } finally { release(); }
  await waitForTranslation();
  assert.equal(await page.evaluate(() => window.observed.length), 1);
  console.log('Default translation:', await page.textContent('#output'));
  assert.match(await page.textContent('#output'), /早上好/);
  await page.waitForFunction(() => document.querySelector('#model-message').textContent === 'Ready offline');
  assert.equal(await page.locator('#model-list button:visible').count(), 5);
  assert.equal(downloads.length, 5);
  assert.deepEqual(downloads.slice().sort(), ['core','en','en_in','zh','zh_out'].map(key => key + '.ttpack.gz').sort());
  assert.equal(await page.getByRole('button', {name: /^Download( |$)/}).count(), 0);
  assert.match(await page.textContent('#model-list'), /Chinese/);
  if (process.env.PREVIEW) {
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.screenshot({path: '../local-translate-en-zh.png', fullPage: true});
  }
  await page.reload();
  await page.waitForSelector('.workspace[aria-busy="false"]');
  assert.match(await page.textContent('#model-message'), /Ready offline/);
  await page.fill('#source', '');
  await page.locator('#source').pressSequentially('Hello world!', {delay: 20});
  await waitForTranslation();
  assert.match(await page.textContent('#output'), /世界/);
  await page.fill('#source', '   ');
  await page.waitForTimeout(350);
  assert.equal(await page.textContent('#output'), '');
  assert.equal(downloads.length, 5);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', {name: 'Delete Chinese decoder'}).click();
  await page.waitForSelector('.workspace[aria-busy="false"]');
  assert.equal(await page.locator('#model-list button:visible').count(), 4);
  assert.equal(await page.locator('[data-file="zh_out.ttpack.gz"] .model-state').textContent(), 'Not saved');
  if (process.env.PREVIEW) await page.screenshot({path:'../local-translate-mixed.png', fullPage:true});
  assert.match(await page.textContent('#model-message'), /automatically/);
  assert.equal(downloads.length, 5);
  await page.fill('#source', 'Good morning!');
  await waitForTranslation();
  assert.deepEqual(downloads.slice(5), ['zh_out.ttpack.gz']);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.evaluate(async () => {
    const blob = await (await fetch('/sample.wav')).blob();
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([blob], 'sample.wav', {type:'audio/wav'}));
    document.dispatchEvent(new DragEvent('drop', {dataTransfer, cancelable: true}));
  });
  await page.waitForSelector('#vtt:visible', { timeout: 60000 }).catch(async error => {
    console.error(await page.textContent('#status'));
    throw error;
  });
  assert.match(await page.inputValue('#source'), /local speech/i);
  assert.match(await page.textContent('#output'), /[\p{Script=Han}]{4}/u);
  await page.waitForSelector('.workspace[aria-busy="false"]');
  assert(await page.locator('#speech-list li').filter({ hasText: 'TinyASR' }).isVisible());
  assert.equal(await page.locator('#model-list button:visible').count(), 5);
  assert.equal(await page.locator('#speech-list button:visible').count(), 4);
  assert.match(await page.textContent('#speech-total'), /MiB saved/);
  assert.doesNotMatch(await page.textContent('#model-list'), /TinyASR/);
  if (process.env.PREVIEW) await page.screenshot({path: '../local-translate-zh-audio.png', fullPage: true});
  await page.click('#to svg');
  assert(await page.isVisible('#picker'));
  await page.fill('#search', 'рус');
  await page.press('#search', 'Enter');
  assert.equal(await page.textContent('#to span'), 'Russian');
  assert(await page.locator('#to').evaluate(el => el.matches(':focus-visible') && parseFloat(getComputedStyle(el).outlineOffset) < 0));
  if (process.env.PREVIEW) await page.screenshot({path: '../local-translate-focus.png', fullPage:true});
  await page.waitForSelector('#vtt:visible');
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
  await swap.click();
  assert.equal(await page.inputValue('#source'), results.translation);
  assert(await page.isHidden('#srt'));
  await swap.click();
  await page.click('#from svg');
  assert(await page.isVisible('#picker'));
  await page.fill('#search', 'zh');
  await page.press('#search', 'Enter');
  assert.equal(await page.textContent('#from span'), 'Chinese');
  assert.equal(await page.textContent('#to span'), 'Russian');
  await page.fill('#source', '早上好。');
  assert(await page.isHidden('#srt'));
  await waitForTranslation();
  assert.match(await page.textContent('#output'), /добр/i);
  await page.fill('#source', 'Доброе утро!');
  await swap.click();
  await waitForTranslation();
  assert.equal(await page.inputValue('#source'), 'Доброе утро!');
  assert.match(await page.textContent('#output'), /[\p{Script=Han}]/u);
  page.once('dialog', dialog => dialog.accept());
  await page.click('#clear-models');
  await page.waitForSelector('.workspace[aria-busy="false"]');
  assert.equal(await page.textContent('#model-total'), '');
  assert.equal(await page.textContent('#speech-total'), '');
  assert.equal(await page.locator('#storage button:visible').count(), 0);
  await page.reload();
  await page.waitForSelector('.workspace[aria-busy="false"]');
  const mic = page.getByRole('button', { name: 'Start microphone' });
  await mic.click();
  const stop = page.getByRole('button', { name: 'Stop microphone' });
  assert.equal(await stop.getAttribute('aria-pressed'), 'true');
  await page.waitForFunction(() => /local speech|recording|device/i.test(document.querySelector('#source').value)
    && /\p{Script=Han}/u.test(document.querySelector('#output').textContent), null, {timeout: 30000})
    .catch(async error => {
      console.error(await page.inputValue('#source'), await page.textContent('#output'), await page.textContent('#status'));
      throw error;
    });
  if (process.env.PREVIEW) await page.screenshot({path: '../local-translate-recording.png', fullPage:true});
  await page.evaluate(() => {
    const status = document.getElementById('status');
    window.stopMessages = [];
    new MutationObserver(() => {
      if (status.textContent) window.stopMessages.push(status.textContent);
    }).observe(status, {childList: true});
  });
  assert(await stop.evaluate(button => {
    const icon = getComputedStyle(button, '::after');
    return icon.backgroundColor === getComputedStyle(button).color && parseFloat(icon.width) <= 12
      && icon.height === icon.width && button.offsetWidth >= 44 && button.offsetHeight >= 44;
  }));
  await stop.click();
  await page.waitForSelector('.workspace[aria-busy="false"]');
  assert.deepEqual(await page.evaluate(() => window.stopMessages), []);
  assert.equal(await mic.getAttribute('aria-pressed'), 'false');
  assert(await page.isEditable('#source'));
  assert(await page.isVisible('#vtt'));
  assert.match(await page.textContent('#output'), /\p{Script=Han}/u);
  const original = await page.inputValue('#source');
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await mic.click();
  await page.waitForSelector('.workspace[aria-busy="false"]');
  assert.match(await page.textContent('#status'), /Allow microphone access/);
  assert.equal(await page.inputValue('#source'), original);
  assert(await page.isEditable('#source'));
  assert(await page.isVisible('#vtt'));
  await page.reload();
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
