import assert from 'node:assert/strict';
import test from 'node:test';
import { translateSubtitles } from '../dist/subtitles.js';

test('translates each cue once in order and preserves its timestamps', async () => {
  const calls = [];
  const translator = {
    async translate(text, options) {
      calls.push({ text, options });
      return calls.length === 1 ? 'A & B\r\n\r\n<test> --> OK' : 'Next cue.';
    },
  };
  const cues = [
    '00:00:00.001 --> 00:00:03.750',
    '00:00:05.000 --> 00:00:05.994',
  ];
  const transcript = {
    language: 'ru',
    toVTT: () => 'WEBVTT\r\n\r\n' + cues[0] + '\r\nПервая &lt;строка&gt;\r\n&amp; &amp;lt;\r\n\r\n'
      + cues[1] + '\r\nСледующая.\r\n\r\n',
  };

  const subtitles = await translateSubtitles(translator, transcript, 'en');
  assert.deepEqual(calls, [
    { text: 'Первая <строка> & &lt;', options: { from: 'ru', to: 'en' } },
    { text: 'Следующая.', options: { from: 'ru', to: 'en' } },
  ]);
  assert.equal(subtitles.toVTT(), 'WEBVTT\n\n' + cues[0] + '\nA &amp; B\n&lt;test&gt; --&gt; OK\n\n'
    + cues[1] + '\nNext cue.\n\n');
  assert.equal(subtitles.toSRT(), '1\n' + cues[0].replaceAll('.', ',') + '\nA &amp; B\n&lt;test&gt; --&gt; OK\n\n'
    + '2\n' + cues[1].replaceAll('.', ',') + '\nNext cue.\n\n');
});

test('formats an empty transcript without invoking the translator', async () => {
  const translator = { translate: () => assert.fail('Unexpected translation') };
  const subtitles = await translateSubtitles(translator, { language: 'en', toVTT: () => 'WEBVTT\n\n' }, 'ru');
  assert.equal(subtitles.toVTT(), 'WEBVTT\n\n');
  assert.equal(subtitles.toSRT(), '');
});

test('keeps cue timing when a cue or its translation has no text', async () => {
  let calls = 0;
  const translator = {
    async translate() {
      calls++;
      return '\r\n\t';
    },
  };
  const first = '00:00:00.000 --> 00:00:01.000';
  const second = '00:00:02.000 --> 00:00:03.000';
  const subtitles = await translateSubtitles(translator, {
    language: 'en',
    toVTT: () => 'WEBVTT\n\n' + first + '\n\n' + second + '\nHello\n\n',
  }, 'ru');

  assert.equal(calls, 1);
  assert.equal(subtitles.toVTT(), 'WEBVTT\n\n' + first + '\n\n' + second + '\n\n');
  assert.equal(subtitles.toSRT(), '1\n' + first.replaceAll('.', ',') + '\n\n2\n' + second.replaceAll('.', ',') + '\n\n');
});
