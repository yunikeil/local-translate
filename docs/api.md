# Local Translate API

[README](../README.md) · [Text](#text) · [Audio and subtitles](#audio-and-timed-subtitles) · [Live captions](#live-captions) · [Models](#models-and-cache) · [Local demo](#local-demo)

Local Translate bundles the Web Worker and WebAssembly engine into one ES module. Use a modern browser on HTTPS or localhost with Web Workers, WebAssembly, Web Crypto and DecompressionStream.

## How it works

Choose the source and target languages for text. A Web Worker loads the shared TinyTranslate core and the [files for your language pair](languages.md). The encoder reads the source text and the decoder generates the translation. The browser caches verified files and reuses them across pairs.

For audio, Local Speech first turns speech into text and word timings. Pass the transcript to `translateSpeech()` to translate the full text or to `translateSubtitles()` to translate each caption and keep its time range. A silent recording produces an empty translation and no subtitle cues. No translation models are needed for silence.

## Install from a local checkout

From the repository root, build a package with Node.js 24.

```sh
npm ci
npm pack
```

In your application, install the resulting archive. Adjust the path and version to match the file printed by `npm pack`.

```sh
npm install /path/to/localruntime-translate-0.1.1.tgz
```

## Text

Specify the source language (`from`) and target language (`to`). The optional `beam` setting accepts 1, 2 or 4. The default is 4. Use 1 for faster decoding.

`languages` lists the [82 supported base language codes](languages.md#language-codes). `languageForLocale(tag)` maps speech labels such as `zh-Hant`, `sr_latn` and `no-Bokmål` to a base code or returns `undefined`. If both codes resolve to the same language, the translator returns the original text.

```ts
import { Translator } from '@localruntime/translate';

const translator = new Translator();
try {
  const text = await translator.translate('Good morning!', { from: 'en', to: 'ru' });
  console.log(text);
} finally {
  translator.dispose();
}
```

Reuse one translator across requests. It queues work, retains the shared model and keeps one active language pair in memory. Use `await translator.prepare({ from: 'en', to: 'ru' })` to load a pair early. Calling `dispose()` terminates the worker and rejects unfinished requests.

## Audio and timed subtitles

Local Translate has no runtime npm dependencies. For the audio examples, install [Local Speech](https://github.com/yunikeil/local-speech) in your application.

```sh
npm install @localruntime/speech
```

`translateSpeech` accepts any object with `text` and `language`. The subtitle helper also needs the transcript’s `toVTT()` method.

```ts
import { Speech } from '@localruntime/speech';
import { Translator, translateSubtitles } from '@localruntime/translate';

async function translateAudio(file: Blob) {
  const transcript = await Speech.transcribe(file);
  const translator = new Translator();
  try {
    const text = await translator.translateSpeech(transcript, 'ru');
    const subs = await translateSubtitles(translator, transcript, 'ru');
    return { original: transcript.text, text, srt: subs.toSRT(), vtt: subs.toVTT() };
  } finally {
    translator.dispose();
  }
}
```

The full transcript provides more context. Subtitles use a separate translation for each Local Speech cue, so wording may differ. The adapter keeps cue boundaries, escapes text and leaves the original word timestamps untouched. It reads the plain WebVTT format emitted by Local Speech. It does not align translated words or parse arbitrary subtitle files.

## Live captions

Use HTTPS or localhost. Call `start()` from a button click and `stop()` when recording ends. Translate final `result` events because partial speech can change as the speaker continues. This example releases both instances after one session.

```ts
import { Speech } from '@localruntime/speech';
import { Translator } from '@localruntime/translate';

const speech = new Speech({ language: 'en' });
const translator = new Translator();
const pending = new Set<Promise<void>>();

speech.on('result', segment => {
  const task = translator.translateSpeech(segment, 'ru').then(console.log).catch(console.error);
  pending.add(task);
  task.finally(() => pending.delete(task));
});

async function start() {
  await speech.start();
}

async function stop() {
  try {
    await speech.stop();
    await Promise.all(pending);
  } finally {
    speech.dispose();
    translator.dispose();
  }
}
```

Translation runs on a single worker. On slower devices, captions can lag behind audio. Use `translator.translate(segment.text, { from: segment.language, to: 'ru', beam: 1 })` for faster decoding.

## Models and cache

The first English-to-Russian translation downloads 44.5 MiB of compressed data. Each language pair uses a shared core, two vocabularies, a source encoder and a target decoder. The browser reuses verified files when Cache Storage is available. Browsers can evict cached files.

```ts
import { models, Translator } from '@localruntime/translate';

const options = { modelBaseUrl: '/models/' };
const translator = new Translator({
  ...options,
  cache: true,
  onModel: ({ file, cached }) => console.log(file, cached),
  onProgress: ({ file, loaded, total }) => console.log(file, loaded / total)
});

try {
  await translator.prepare({ from: 'en', to: 'ru' });
  console.table(await models.list(options));
} finally {
  translator.dispose();
}
```

- `onModel` reports each file and whether it came from the cache. `onProgress` reports compressed bytes for uncached files.
- `models.list(options)` returns file names, compressed sizes and cache status without downloading models.
- `await models.remove(['ru_out.ttpack.gz'], options)` removes one cached file. Pass the same directory and file list used by your translator. Dispose of active translators to release models in memory.

### Hosting

By default, the loader downloads files from raw.githubusercontent.com and verifies their Git blob IDs against [the pinned TinyTranslate models](https://github.com/dkaraush/tinytranslate/tree/7a5531ca12c0712394664dd7dc9f94d888c9a6c5/models). The host can see which packs you request. Text stays in the browser.

Set `modelBaseUrl` to serve all translation files from your own directory. To host only some files, also set `modelFiles` to an array of their filenames. The loader gets the remaining files from upstream.

Serve the original gzip files as binary data without the HTTP header `Content-Encoding: gzip`. If you use a Content Security Policy, allow blob workers, WebAssembly compilation and connections to the selected model hosts.

## Local demo

Follow the [quick start](../README.md#local-demo). The demo opens with a pretranslated English and Chinese example, so viewing the page does not load model weights.

- **Text.** Translation starts 300 ms after the last edit. Select a language to translate immediately. The arrows swap the languages and both texts. If a translation is pending, the current input stays in place and the translation starts in the new direction.
- **Microphone.** Allow microphone access and speak in the selected source language. Recognized speech replaces the input. Each completed phrase is translated automatically. Select the stop icon to finish.
- **Audio files.** Drop or paste an audio file. Local Speech detects its language before transcription. After translation, choose SRT or VTT to save the translated subtitles. Editing the transcript clears its timing data.
- **Storage.** The translation and speech lists show file sizes and browser storage totals. The speech list previews the selected input language. Use the trash icons to remove individual files or **Delete all** to clear both caches. Server files stay on disk.

### Offline use

Serve the app, libraries and required models locally for offline operation. Run these optional commands before starting the demo server.

```sh
npm run models
npm run models:speech
```

The first command prepares English, Chinese and Russian translation packs. The second downloads the English, Russian and Ukrainian speech pack and its support files. For other translation languages, run a command such as `npm run models -- en es fr` and restart the server. Missing translation packs load from upstream. Local Speech fetches other speech packs separately.

## Verify

Run `npm test` to build and run the unit tests. Run both model commands above before `npm run test:browser`. The browser tests use Chrome, a simulated microphone and local models. Set `BROWSER_CHANNEL` to change the browser channel. Set `TEST_UPSTREAM=1` to test hosted translation models too.

See the [license](../LICENSE) and [third-party notices](../NOTICE). Model weights stay outside Git and the npm package.
