# Local Translate

Translate text between **82 languages** in your browser. Add [Local Speech](https://github.com/yunikeil/local-speech) for voice input in **73 languages** and timed subtitles.

[Live demo](https://yunikeil.github.io/local-translate/) · [npm](https://www.npmjs.com/package/@localruntime/translate) · [Languages and sizes](https://github.com/yunikeil/local-translate/blob/main/docs/languages.md) · [API reference](https://github.com/yunikeil/local-translate/blob/main/docs/api.md) · [Audio and subtitles](https://github.com/yunikeil/local-translate/blob/main/docs/api.md#audio-and-timed-subtitles) · [Live captions](https://github.com/yunikeil/local-translate/blob/main/docs/api.md#live-captions)

<a href="https://yunikeil.github.io/local-translate/"><img src="https://raw.githubusercontent.com/yunikeil/local-translate/main/docs/demo.gif" width="100%" alt="Translate an English question into Chinese and Russian, then swap the languages"></a>

## Install

```sh
npm install @localruntime/translate
```

Works with JavaScript and TypeScript. No runtime npm dependencies. [Translation runs locally](https://github.com/yunikeil/local-translate/blob/main/docs/api.md#how-it-works) in a Web Worker. The browser downloads and caches models on first use (44.5 MiB for English → Russian). Text and audio stay on your device.

## Translate text

```ts
import { Translator } from '@localruntime/translate';

const translator = new Translator();
try {
  const text = await translator.translate('Where is the nearest train station?', {
    from: 'en',
    to: 'ru'
  });
  console.log(text);
} finally {
  translator.dispose();
}
```

Reuse one translator across requests. Call `dispose()` when you're done.

## Local demo

Run these commands from the repository root with Node.js 24.

```sh
npm ci
npm run build
npm run demo
```

Open [the demo](http://127.0.0.1:4174/) and start typing. Click either language to change it, or use the arrows to swap both fields. For voice input, click the microphone or drop an audio file.

See [offline setup](https://github.com/yunikeil/local-translate/blob/main/docs/api.md#offline-use) to serve models locally.

## License

[Apache-2.0](https://github.com/yunikeil/local-translate/blob/main/LICENSE) · [Third-party notices](https://github.com/yunikeil/local-translate/blob/main/NOTICE)

Powered by [TinyTranslate](https://github.com/dkaraush/tinytranslate).
