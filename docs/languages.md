# Translation languages and model sizes

[Quick start](../README.md) · [Text API](api.md#text) · [Voice and subtitles](api.md#audio-and-timed-subtitles) · [Offline use](api.md#offline-use)

All **82 languages** work as text input and output. [Local Speech](https://github.com/yunikeil/local-speech/blob/main/docs/languages.md) can transcribe **73** of them. A dash in the voice column means you can still translate text to and from that language.

## First download

For a new language pair, add the shared core (**24.24 MiB**), both vocabularies, the source encoder and the target decoder. Sizes below are compressed MiB (1,048,576 bytes), rounded per file. Speech recognition models are separate.

English → Russian needs **44.5 MiB**. With those files cached, reversing the direction downloads only the Russian encoder and English decoder (**13.8 MiB**). Use [models.list()](api.md#models-and-cache) to check cached files and exact sizes.

## Language codes

Use the text code for `from` and `to`. The voice column lists the corresponding Local Speech codes. For example, both `zh-Hans` and `zh-Hant` map to `zh`. Translating between variants of one base language returns the input unchanged.

| Language | Text code | Voice input | Vocabulary | Encoder | Decoder |
| --- | --- | --- | ---: | ---: | ---: |
| Afrikaans | `af` | `af` | 3.22 | 6.68 | 7.11 |
| Albanian | `sq` | `sq` | 3.23 | 6.68 | 7.09 |
| Amharic | `am` | `am` | 3.23 | 6.68 | 7.11 |
| Arabic | `ar` | `ar`, `ar-EG`, `ar-Levantine`, `ar-Gulf`, `ar-IQ`, `ar-MA`, `ar-DZ`, `ar-TN`, `ar-LY`, `ar-SD`, `ar-YE`, `ar-MR` | 3.22 | 6.68 | 7.12 |
| Armenian | `hy` | `hy` | 3.25 | 6.67 | 7.10 |
| Assamese | `as` | `as` | 3.23 | 6.67 | 7.05 |
| Azerbaijani | `az` | `az` | 3.24 | 6.68 | 7.06 |
| Bangla | `bn` | `bn` | 3.25 | 6.68 | 7.06 |
| Bashkir | `ba` | `ba` | 3.25 | 6.67 | 7.05 |
| Belarusian | `be` | `be` | 3.25 | 6.69 | 7.10 |
| Bosnian | `bs` | `bs` | 3.23 | 6.68 | 7.10 |
| Bulgarian | `bg` | `bg` | 3.24 | 6.69 | 7.10 |
| Burmese | `my` | `my` | 3.18 | 6.69 | 7.10 |
| Cantonese | `yue` | `yue` | 3.22 | 6.65 | 7.07 |
| Catalan | `ca` | — | 3.22 | 6.69 | 7.11 |
| Chinese | `zh` | `zh-Hans`, `zh-Hant` | 3.22 | 6.68 | 7.09 |
| Croatian | `hr` | `hr` | 3.23 | 6.68 | 7.10 |
| Czech | `cs` | `cs` | 3.23 | 6.69 | 7.10 |
| Danish | `da` | `da` | 3.23 | 6.69 | 7.11 |
| Dutch | `nl` | `nl` | 3.23 | 6.69 | 7.11 |
| English | `en` | `en` | 3.22 | 6.72 | 7.13 |
| Estonian | `et` | `et` | 3.23 | 6.68 | 7.11 |
| Filipino | `tl` | — | 3.22 | 6.68 | 7.06 |
| Finnish | `fi` | `fi` | 3.23 | 6.69 | 7.11 |
| French | `fr` | `fr` | 3.22 | 6.69 | 7.11 |
| Galician | `gl` | — | 3.22 | 6.68 | 7.11 |
| Georgian | `ka` | `ka` | 3.25 | 6.67 | 7.09 |
| German | `de` | `de` | 3.23 | 6.69 | 7.12 |
| Greek | `el` | `el` | 3.24 | 6.69 | 7.11 |
| Gujarati | `gu` | `gu` | 3.23 | 6.67 | 7.09 |
| Hebrew | `he` | `he` | 3.22 | 6.69 | 7.12 |
| Hindi | `hi` | `hi`, `hi-Deva` | 3.25 | 6.68 | 7.09 |
| Hungarian | `hu` | `hu` | 3.24 | 6.69 | 7.11 |
| Icelandic | `is` | `is` | 3.23 | 6.68 | 7.11 |
| Indonesian | `id` | `id` | 3.22 | 6.68 | 7.06 |
| Italian | `it` | `it` | 3.23 | 6.69 | 7.11 |
| Japanese | `ja` | `ja`, `ja-Hira`, `ja-Kana` | 3.23 | 6.69 | 7.06 |
| Javanese | `jv` | — | 3.21 | 6.68 | 7.06 |
| Kannada | `kn` | `kn` | 3.24 | 6.67 | 7.06 |
| Kazakh | `kk` | `kk` | 3.25 | 6.68 | 7.06 |
| Khmer | `km` | `km` | 3.26 | 6.68 | 7.09 |
| Korean | `ko` | `ko` | 3.23 | 6.67 | 7.06 |
| Kurdish | `ku` | `ku-Kurmanji`, `ku-Sorani` | 3.24 | 6.67 | 7.06 |
| Kyrgyz | `ky` | `ky` | 3.25 | 6.69 | 7.06 |
| Lao | `lo` | `lo` | 3.26 | 6.67 | 7.09 |
| Latvian | `lv` | `lv` | 3.23 | 6.67 | 7.09 |
| Lithuanian | `lt` | `lt` | 3.23 | 6.68 | 7.10 |
| Macedonian | `mk` | `mk` | 3.24 | 6.68 | 7.09 |
| Malay | `ms` | `ms` | 3.22 | 6.69 | 7.06 |
| Malayalam | `ml` | `ml` | 3.24 | 6.68 | 7.06 |
| Maltese | `mt` | — | 3.23 | 6.68 | 7.11 |
| Marathi | `mr` | `mr`, `mr-Deva` | 3.24 | 6.67 | 7.09 |
| Mongolian | `mn` | `mn` | 3.23 | 6.66 | 7.09 |
| Nepali | `ne` | — | 3.25 | 6.67 | 7.09 |
| Norwegian | `no` | `no-Bokmål`, `no-Nynorsk` | 3.22 | 6.69 | 7.11 |
| Odia | `or` | `or` | 3.25 | 6.67 | 7.05 |
| Pashto | `ps` | — | 3.23 | 6.68 | 7.09 |
| Persian | `fa` | `fa` | 3.23 | 6.67 | 7.06 |
| Polish | `pl` | `pl` | 3.23 | 6.69 | 7.10 |
| Portuguese | `pt` | `pt` | 3.22 | 6.69 | 7.11 |
| Punjabi | `pa` | `pa` | 3.23 | 6.66 | 7.09 |
| Romanian | `ro` | `ro` | 3.23 | 6.69 | 7.10 |
| Russian | `ru` | `ru` | 3.24 | 6.70 | 7.13 |
| Serbian | `sr` | `sr`, `sr_latn` | 3.24 | 6.69 | 7.11 |
| Sinhala | `si` | `si` | 3.24 | 6.65 | 7.05 |
| Slovak | `sk` | `sk` | 3.23 | 6.69 | 7.10 |
| Slovenian | `sl` | `sl` | 3.22 | 6.68 | 7.09 |
| Somali | `so` | — | 3.22 | 6.67 | 7.11 |
| Spanish | `es` | `es` | 3.22 | 6.68 | 7.11 |
| Swedish | `sv` | `sv` | 3.23 | 6.69 | 7.11 |
| Tajik | `tg` | `tg` | 3.24 | 6.69 | 7.06 |
| Tamil | `ta` | `ta` | 3.24 | 6.67 | 7.06 |
| Tatar | `tt` | `tt` | 3.24 | 6.68 | 7.05 |
| Telugu | `te` | `te` | 3.25 | 6.67 | 7.06 |
| Thai | `th` | `th` | 3.25 | 6.69 | 7.09 |
| Turkish | `tr` | `tr` | 3.23 | 6.67 | 7.06 |
| Turkmen | `tk` | `tk` | 3.22 | 6.67 | 7.05 |
| Ukrainian | `uk` | `uk` | 3.23 | 6.68 | 7.09 |
| Urdu | `ur` | `ur` | 3.23 | 6.69 | 7.10 |
| Uzbek | `uz` | `uz-Latn`, `uz-Latin-Russian`, `uz-Cyrl` | 3.23 | 6.68 | 7.07 |
| Vietnamese | `vi` | `vi` | 3.21 | 6.67 | 7.09 |
| Welsh | `cy` | — | 3.22 | 6.67 | 7.08 |

<!-- Generated from the translation catalog, model sizes and @localruntime/speech by npm run docs:languages. -->
