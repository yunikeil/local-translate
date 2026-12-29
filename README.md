# Local Translate

Translate text between 82 languages in your browser. Use [Local Speech](https://github.com/yunikeil/local-speech) to translate speech and export timed subtitles.

[Live demo](https://yunikeil.github.io/local-translate/) · [API reference](https://github.com/yunikeil/local-translate/blob/main/docs/api.md) · [Audio and subtitles](https://github.com/yunikeil/local-translate/blob/main/docs/api.md#audio-and-timed-subtitles) · [Live captions](https://github.com/yunikeil/local-translate/blob/main/docs/api.md#live-captions)

<a href="https://yunikeil.github.io/local-translate/"><img src="https://raw.githubusercontent.com/yunikeil/local-translate/main/docs/demo.gif" width="100%" alt="Translate an English question into Chinese and Russian, then swap the languages"></a>

## Local demo

Run these commands from the repository root with Node.js 24.

```sh
npm ci
npm run build
npm run demo
```

Open [the demo](http://127.0.0.1:4174/) and start typing. Click either language to change it, or use the arrows to swap both fields. For voice input, click the microphone or drop an audio file.

Text and audio stay on your device. The browser downloads the models you need on first use and caches them for later. You can also [prepare models for offline use](https://github.com/yunikeil/local-translate/blob/main/docs/api.md#offline-use).

## Translate text

[Install from a local checkout](https://github.com/yunikeil/local-translate/blob/main/docs/api.md#install-from-a-local-checkout), then use the same translator for multiple requests.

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

## License

[Apache-2.0](https://github.com/yunikeil/local-translate/blob/main/LICENSE) · [Third-party notices](https://github.com/yunikeil/local-translate/blob/main/NOTICE)

Powered by [TinyTranslate](https://github.com/dkaraush/tinytranslate).
