import { readFile, writeFile } from 'node:fs/promises';
import { languages as speechLanguages } from '@localruntime/speech';
import { languages, languageForLocale } from '../src/catalog.ts';
import sizes from '../src/sizes.json' with { type: 'json' };

const names = new Intl.DisplayNames(['en'], { type: 'language' });
const speech = Object.keys(speechLanguages);
const rows = languages.map(code => ({
  code,
  name: names.of(code),
  voice: speech.filter(tag => languageForLocale(tag) === code)
})).sort((a, b) => a.name.localeCompare(b.name, 'en'));
const size = id => sizes[id + '.ttpack.gz'];
const mib = bytes => (bytes / 2 ** 20).toFixed(2);
const total = size('core') + size('en') + size('en_in') + size('ru') + size('ru_out');
const voiceCount = rows.filter(row => row.voice.length).length;

const document = `# Translation languages and model sizes

[Quick start](../README.md) · [Text API](api.md#text) · [Voice and subtitles](api.md#audio-and-timed-subtitles) · [Offline use](api.md#offline-use)

All **${rows.length} languages** work as text input and output. [Local Speech](https://github.com/yunikeil/local-speech/blob/main/docs/languages.md) can transcribe **${voiceCount}** of them. A dash in the voice column means you can still translate text to and from that language.

## First download

For a new language pair, add the shared core (**${mib(size('core'))} MiB**), both vocabularies, the source encoder and the target decoder. Sizes below are compressed MiB (1,048,576 bytes), rounded per file. Speech recognition models are separate.

English → Russian needs **${(total / 2 ** 20).toFixed(1)} MiB**. With those files cached, reversing the direction downloads only the Russian encoder and English decoder (**${((size('ru_in') + size('en_out')) / 2 ** 20).toFixed(1)} MiB**). Use [models.list()](api.md#models-and-cache) to check cached files and exact sizes.

## Language codes

Use the text code for \`from\` and \`to\`. The voice column lists the corresponding Local Speech codes. For example, both \`zh-Hans\` and \`zh-Hant\` map to \`zh\`. Translating between variants of one base language returns the input unchanged.

| Language | Text code | Voice input | Vocabulary | Encoder | Decoder |
| --- | --- | --- | ---: | ---: | ---: |
${rows.map(({ name, code, voice }) => {
  const tags = voice.map(tag => '\`' + tag + '\`').join(', ') || '—';
  return `| ${name} | \`${code}\` | ${tags} | ${mib(size(code))} | ${mib(size(code + '_in'))} | ${mib(size(code + '_out'))} |`;
}).join('\n')}

<!-- Generated from the translation catalog, model sizes and @localruntime/speech by npm run docs:languages. -->
`;

const path = new URL('../docs/languages.md', import.meta.url);
if (process.argv.includes('--check')) {
  if ((await readFile(path, 'utf8')).replaceAll('\r\n', '\n') !== document) {
    throw new Error('Language table is outdated. Run npm run docs:languages and commit docs/languages.md.');
  }
} else {
  await writeFile(path, document);
}
