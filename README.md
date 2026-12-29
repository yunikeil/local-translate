# Local Translate

Translate text between 82 languages in your browser. Pair it with [Local Speech](https://github.com/yunikeil/local-speech) to translate speech and export timed subtitles.

[Local demo](#local-demo) · [API reference](docs/api.md) · [Audio and subtitles](docs/api.md#audio-and-timed-subtitles) · [Live captions](docs/api.md#live-captions)

![Typing a question in English, translating it into Chinese and Russian, then swapping the languages](docs/demo.gif)

## Local demo

Run these commands from the repository root with Node.js 24.

```sh
npm ci
npm run build
npm run demo
```

Open [the demo](http://127.0.0.1:4174/) and start typing. Click either language to change it, or use the arrows to swap both fields. For voice input, click the microphone or drop an audio file.

Text and audio stay on your device. The browser downloads the models you need on first use and caches them for later. You can also [prepare models for offline use](docs/api.md#offline-use).

## Translate text

[Install from a local checkout](docs/api.md#install-from-a-local-checkout), then use the same translator for multiple requests.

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

[Apache-2.0](LICENSE) · [Third-party notices](NOTICE)

Powered by [TinyTranslate](https://github.com/dkaraush/tinytranslate).
