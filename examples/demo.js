import { Translator, languages, languageForLocale, translateSubtitles } from '/translate.js';

const $ = id => document.getElementById(id);
const source = $('source'), output = $('output'), from = $('from'), to = $('to');
const names = new Intl.DisplayNames(['en'], { type: 'language' });
for (const code of [...languages].sort((a, b) => names.of(a).localeCompare(names.of(b), 'en'))) {
  for (const select of [from, to]) select.add(new Option(names.of(code), code));
}
from.value = 'en';
to.value = 'ru';

const files = new Set(await (await fetch('/models.json')).json());
const local = { modelBaseUrl: '/models/' };
const hasSpeech = ['en-ru-uk.tzf.gz', 'tinylid.bin.gz', 'silero_vad.onnx.gz', 'tinypar.tpar.gz'].every(f => files.has(f));
let engine, offline, transcript, subtitles, busy = false;

function status(message, error = false) {
  $('status').classList.toggle('error', error);
  $('status').textContent = message;
}
function reset(clearAudio = true) {
  if (clearAudio) transcript = null;
  subtitles = null;
  output.textContent = '';
  $('srt').hidden = $('vtt').hidden = true;
  $('copy').disabled = true;
  $('translate').disabled = !source.value.trim();
  status('Ready');
}
function getTranslator() {
  const available = ['core', from.value, from.value + '_in', to.value, to.value + '_out']
    .every(name => files.has(name + '.ttpack.gz'));
  if (!engine || offline !== available) {
    engine?.dispose();
    offline = available;
    engine = new Translator({
      ...(available ? local : {}),
      onModel: ({ file, cached }) => status((cached || available ? 'Loading ' : 'Downloading ') + file + '…')
    });
  }
  return engine;
}

async function run(file) {
  if (busy) return;
  busy = true;
  reset(Boolean(file));
  for (const el of document.querySelectorAll('button,select,textarea')) el.disabled = true;
  try {
    if (file) {
      status('Detecting audio language…');
      const { Speech } = await import('/speech.js');
      const detected = await Speech.detectLanguage(file, hasSpeech ? local : {});
      if (!detected) throw new Error('No speech detected.');
      const code = languageForLocale(detected.language);
      if (!code) throw new Error('Unsupported language: ' + detected.language);
      status('Transcribing ' + names.of(code) + '…');
      const useLocal = hasSpeech && ['en', 'ru', 'uk'].includes(code);
      const result = await Speech.transcribe(file, { ...(useLocal ? local : {}), language: detected.language });
      if (!result.text.trim()) throw new Error('No speech detected.');
      transcript = result;
      from.value = code;
      source.value = result.text;
    }
    status('Translating…');
    const translator = getTranslator();
    output.textContent = transcript
      ? await translator.translateSpeech(transcript, to.value)
      : await translator.translate(source.value, { from: from.value, to: to.value });
    if (transcript) {
      status('Translating subtitles…');
      subtitles = await translateSubtitles(translator, transcript, to.value);
      $('srt').hidden = $('vtt').hidden = false;
    }
    status(from.value === to.value ? 'Same language selected. Original text shown.' : 'Translation ready');
  } catch (error) {
    status(error.message, true);
  } finally {
    busy = false;
    for (const el of document.querySelectorAll('button,select,textarea')) el.disabled = false;
    $('copy').disabled = !output.textContent;
    $('translate').disabled = !source.value.trim();
  }
}

source.oninput = from.onchange = () => reset();
to.onchange = () => reset(false);
$('translate').onclick = () => run();
$('swap').onclick = () => {
  [from.value, to.value] = [to.value, from.value];
  source.value = output.textContent || source.value;
  reset();
};
$('open').onclick = () => $('audio').click();
$('audio').onchange = event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file) run(file);
};
$('sample').onclick = async () => {
  try {
    const response = await fetch('/sample.wav');
    if (!response.ok) throw new Error('Cannot load example audio.');
    await run(await response.blob());
  } catch (error) { status(error.message, true); }
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(output.textContent); status('Copied'); }
  catch { status('Select and copy the translation manually.', true); }
};
for (const ext of ['srt', 'vtt']) {
  $(ext).onclick = () => {
    const link = document.createElement('a');
    const text = ext === 'srt' ? subtitles.toSRT() : subtitles.toVTT();
    link.download = 'translation.' + to.value + '.' + ext;
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
}
reset();
