# Local Translate

Translate text, speech transcripts and timed subtitles in a browser using [TinyTranslate](https://github.com/dkaraush/tinytranslate). The TypeScript package bundles the Web Worker and WebAssembly engine into one ES module. Text and audio stay on your device.

## Try it locally

Use Node.js 24 and a current browser.

```sh
npm ci
npm run build
npm run models
npm run models:speech
npm run demo
```

Open [the demo](http://127.0.0.1:4174/) and type or paste text on the left. Translation starts automatically after a 300 ms pause. Selecting a language updates the translation immediately. The default languages are English and Chinese. Click the arrows between the languages to swap them along with the source text and translation. If the translation is still pending, the input stays in place and translates in the new direction.

Click the microphone in the left field and allow browser access on localhost or HTTPS. Speak in the selected source language. Recognized speech replaces the example or existing input, and each completed phrase is translated automatically. Click the stop icon to finish.

Drop or paste an audio file onto the page to transcribe it and translate into the selected language. After transcription, you can save the translated cues as SRT or WebVTT. Editing the transcript clears the timing data.

**Translation** and **Speech recognition** show model files, sizes and browser storage totals separately. The speech list previews the input language pack. Audio detection selects the actual pack when you drop or paste a file. Opening the page displays a pretranslated example without loading model weights. Changing a language with nonempty input starts a translation. Translation and speech recognition load missing files automatically when you use them. The trash buttons delete files from this browser. **Delete all** clears both kinds of cached models. Local server files stay on disk.

The two model commands are optional. They prepare English, Chinese and Russian translation packs and English and Russian speech recognition for offline use with the local server. Run `npm run models -- en es fr` to prepare more translation packs, then restart the server. Missing translation files load from the pinned upstream revision. Speech models for other languages load separately via Local Speech.

## Install from a local checkout

Run `npm pack` here. In your application, install the resulting archive.

```sh
npm install /path/to/localruntime-translate-0.1.0.tgz
```

### Text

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

### Audio and timed subtitles

Install `@localruntime/speech` separately for speech recognition. Local Translate accepts any object with the matching fields and has no runtime npm dependencies.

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

### Live captions

Translate final `result` events. Partial speech can change as a speaker continues. Call `start()` from a user gesture and `stop()` when recording ends.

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

## Languages and models

- `languages` lists 82 base codes. `languageForLocale(tag)` maps speech labels such as `zh-Hant`, `sr_latn` and `no-Bokmål` to a pack or returns `undefined`. Regional and script variants share a base model. Specify the source language for plain text. Matching base codes return the original text.
- `translate(text, { from, to, beam })` accepts plain text. The optional beam width is 1, 2 or 4 (default). Render results as text. Check proper names and technical terms before use.
- The first English → Russian translation loads about 45 MiB of compressed model data. The five packs are core, both vocabularies, source encoder and target decoder. Cached downloads are reused when Cache Storage is available. Browsers can evict stored files.
- `new Translator({ modelBaseUrl: '/models/', cache: true, onModel: ({ file, cached }) => console.log(file, cached) })` selects a directory and reports pack loads. Serve original gzip files as binary data without HTTP `Content-Encoding: gzip`. The loader checks Git blob IDs against [the pinned upstream tree](https://github.com/dkaraush/tinytranslate/tree/7a5531ca12c0712394664dd7dc9f94d888c9a6c5/models). By default files come from raw.githubusercontent.com. Model requests reveal the requested language packs to the host.
- `onProgress: ({ file, loaded, total }) => console.log(file, loaded / total)` reports compressed bytes for each uncached translation file. With `modelBaseUrl` set, supply `modelFiles` to list the files present locally. Other files use the upstream URL. Without this list all translation files use the configured directory.
- `await models.list(options)` returns file names, compressed sizes and cache status without fetching model data. Use `await models.remove(['es_out.ttpack.gz'], options)` to delete a cached file. Import `models` from `@localruntime/translate` and pass the same directory and file list used by your translator. Dispose any active translator to release its in-memory model.
- Use HTTPS or localhost with Web Workers, WebAssembly, Web Crypto and DecompressionStream. A restrictive CSP must allow blob workers, WebAssembly compilation and connections to the selected model hosts. For fully offline operation, serve the app, both libraries and all required models locally.

## Verify

`npm test` builds and runs the unit tests. Run both model commands above before `npm run test:browser`. The browser suite uses installed Chrome, a simulated microphone and local models. Set `BROWSER_CHANNEL` to change the browser channel. Set `TEST_UPSTREAM=1` to also test the hosted translation models.

## License

[Apache-2.0](LICENSE). See [NOTICE](NOTICE) for the bundled TinyTranslate binaries and example recording. Model weights stay outside Git and the npm package.
