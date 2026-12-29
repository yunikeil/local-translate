import { Translator, models, languages, languageForLocale, translateSubtitles } from './translate.js';
import { Speech, models as speechModels } from './speech.js';

const $ = id => document.getElementById(id);
const source = $('source'), output = $('output'), from = $('from'), to = $('to');
const mic = $('mic');
const names = new Intl.DisplayNames(['en'], { type: 'language' });
const picker = $('picker'), search = $('search'), choices = $('choices');
let anchor = from;
for (const button of [from, to]) {
  button.onclick = () => { anchor = button; };
}
function setLanguage(button, code) {
  const name = names.of(code);
  button.value = code;
  button.querySelector('span').textContent = name;
  button.setAttribute('aria-label', (button === from ? 'Source' : 'Target') + ' language: ' + name);
  (button === from ? source : output).lang = code;
  renderModels();
}

function positionPicker() {
  if (!picker.matches(":popover-open")) return;
  const view = window.visualViewport;
  const top = (view?.offsetTop || 0) + 12;
  const bottom = top + (view?.height || innerHeight) - 24;
  const rect = anchor.getBoundingClientRect();
  picker.style.left = Math.max(12, Math.min(rect.left, innerWidth - picker.offsetWidth - 12)) + "px";
  const down = bottom - rect.bottom >= 210 || rect.top - top < 210;
  const room = down ? bottom - rect.bottom : rect.top - top;
  picker.style.maxHeight = Math.min(360, room < 210 ? bottom - top : room) + "px";
  picker.style.top = (room < 210 ? top : down ? rect.bottom : rect.top - picker.offsetHeight) + "px";
}

function setupLanguages() {
  const normalize = text => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const displayNames = new Map();
  function localName(locale, code) {
    try {
      if (!displayNames.has(locale)) displayNames.set(locale, new Intl.DisplayNames([locale], {type:"language"}));
      return displayNames.get(locale).of(code);
    } catch { return ""; }
  }
  const entries = languages.map(code => [code, names.of(code)]).sort((a, b) => a[1].localeCompare(b[1], "en"));
  const options = entries.map(([code, label]) => {
    const base = code;
    const aliases =
      [base, navigator.language, "ru"].map(locale => localName(locale, base));
    const row = document.createElement("div");
    row.role = "option";
    row.id = "choice-" + code;
    row.setAttribute("aria-label", label);
    const title = document.createElement("span");
    title.textContent = label;
    const tag = document.createElement("small");
    tag.textContent = code;
    row.append(title, tag);
    row.addEventListener("click", () => {
      if (anchor.value !== code) {
        setLanguage(anchor, code);
        schedule(0, anchor === from);
      }
      picker.hidePopover();
      anchor.focus({preventScroll:true});
    });
    row.addEventListener("pointermove", e => {
      if (e.pointerType === "mouse") activate(row, false);
    });
    const terms = [code, label, ...aliases].map(normalize);
    return {code, row, terms: [...terms, ...terms.flatMap(term => term.split(/[\s(_,\-]+/))]};
  });
  let active;
  function activate(row, scroll = true) {
    active?.classList.remove("active");
    active = row;
    if (!active) return search.removeAttribute("aria-activedescendant");
    active.classList.add("active");
    search.setAttribute("aria-activedescendant", active.id);
    if (scroll) active.scrollIntoView({block:"nearest"});
  }
  function filter() {
    const query = normalize(search.value.trim());
    const matches = options.filter(item => item.terms.some(term => term.startsWith(query)));
    if (query) matches.sort((a, b) => Number(b.terms.includes(query)) - Number(a.terms.includes(query)));
    for (const {code, row} of matches) row.setAttribute("aria-selected", String(code === anchor.value));
    choices.replaceChildren(...matches.map(item => item.row));
    $('no-match').hidden = matches.length > 0;
    choices.hidden = !matches.length;
    choices.scrollTop = 0;
    positionPicker();
    const preferred = matches.find(item => item.code.toLowerCase() === (query || anchor.value.toLowerCase()));
    activate((preferred || matches[0])?.row);
  }
  picker.addEventListener("beforetoggle", e => {
    if (e.newState !== "open") return;
    search.value = "";
    filter();
  });
  picker.addEventListener("toggle", e => {
    if (e.newState !== "open") return;
    positionPicker();
    active?.scrollIntoView({block:"nearest"});
  });
  search.addEventListener("input", filter);
  search.addEventListener("keydown", e => {
    if (!active || e.isComposing) return;
    if (e.key === "Enter") active.click();
    else if (e.key === "ArrowDown") activate(active.nextElementSibling || choices.firstElementChild);
    else if (e.key === "ArrowUp") activate(active.previousElementSibling || choices.lastElementChild);
    else return;
    e.preventDefault();
  });
}

setupLanguages();
window.addEventListener('resize', positionPicker);
window.addEventListener('scroll', positionPicker);
window.visualViewport?.addEventListener('resize', positionPicker);
window.visualViewport?.addEventListener('scroll', positionPicker);

const files = new Set(await (await fetch('./models.json')).json());
const local = { modelBaseUrl: './models/' };
const hasSpeech = ['en-ru-uk.tzf.gz', 'tinylid.bin.gz', 'silero_vad.onnx.gz', 'tinypar.tpar.gz'].every(f => files.has(f));
const options = { ...local, modelFiles: [...files] };
let recording, engine, transcript, subtitles, busy = false;
let catalog = [], hostedCopies = [], speechCatalog = [], speechCopies = [];
let revision = 0, activeRevision = 0, timer, pending = false;

function status(message, error = false) {
  $('status').classList.toggle('error', error);
  $('status').textContent = message;
}
function reset(clearAudio = true) {
  clearTimeout(timer);
  pending = false;
  revision++;
  if (clearAudio) transcript = null;
  subtitles = null;
  output.textContent = '';
  $('srt').hidden = $('vtt').hidden = true;
  status('');
}

// Keep at most one waiting translation, even if a model takes a while to load.
function schedule(delay = 300, clearAudio = true) {
  reset(clearAudio);
  if (!source.value.trim()) return;
  timer = setTimeout(() => {
    if (busy) pending = true;
    else run();
  }, delay);
}

$('swap').onclick = () => {
  const previous = from.value;
  setLanguage(from, to.value);
  setLanguage(to, previous);

  // While a translation is pending, keep the user's input and translate in the new direction.
  const translated = output.textContent;
  if (!translated) return schedule(0);
  reset();
  output.textContent = source.value;
  source.value = translated;
  source.scrollTop = output.scrollTop = 0;
};

function getTranslator() {
  return engine ??= new Translator({
    ...options,
    onModel: ({ cached }) => {
      if (!recording && !transcript && !cached && activeRevision === revision) status('Loading translation models…');
    },
    onProgress: ({ file, loaded, total }) => {
      const row = $('model-list').querySelector('[data-file="' + file + '"]');
      if (row) row.querySelector('.model-state').textContent =
        loaded === total ? 'Loaded' : Math.floor(100 * loaded / total) + '%';
    }
  });
}

async function run(file) {
  if (busy) return;
  if (file) reset();
  activeRevision = revision;
  const current = () => revision === activeRevision;
  setBusy(true, !file);
  try {
    if (file) {
      status('Detecting audio language…');
      const detected = await Speech.detectLanguage(file, hasSpeech ? local : {});
      if (!detected) throw new Error('No speech detected.');
      const code = languageForLocale(detected.language);
      if (!code) throw new Error('Unsupported language: ' + detected.language);
      status('Transcribing ' + names.of(code) + '…');
      const result = await Speech.transcribe(file, speechOptions(detected.language));
      if (!result.text.trim()) throw new Error('No speech detected.');
      transcript = result;
      setLanguage(from, code);
      source.value = result.text;
      setBusy(true, true);
    }
    status(transcript ? '' : 'Translating…');
    const translator = getTranslator();
    const translated = transcript
      ? await translator.translateSpeech(transcript, to.value)
      : await translator.translate(source.value, { from: from.value, to: to.value });
    if (!current()) return;
    output.textContent = translated;
    if (transcript) {
      const cues = await translateSubtitles({
        translate(text, pair) {
          if (!current()) throw new DOMException('Transcript changed', 'AbortError');
          return translator.translate(text, pair);
        }
      }, transcript, to.value);
      if (!current()) return;
      subtitles = cues;
      $('srt').hidden = $('vtt').hidden = false;
    }
    status('');
  } catch (error) {
    if (current()) status(error.message, true);
  } finally {
    await finish();
  }
}

function speechOptions(language) {
  const useLocal = hasSpeech && ['en', 'ru', 'uk'].includes(languageForLocale(language));
  return { ...(useLocal ? local : {}), language };
}

function micState(active) {
  mic.title = active ? 'Stop microphone' : 'Start microphone';
  mic.setAttribute('aria-label', mic.title);
  mic.setAttribute('aria-pressed', String(active));
}

function releaseMic() {
  recording.dispose();
  recording = undefined;
  micState(false);
}

async function stopMic(error) {
  const speech = recording;
  if (!speech) return;
  mic.disabled = true;
  try {
    if (error) throw error;
    if (speech.state === 'listening') {
      status('');
      const result = await speech.stop();
      if (recording !== speech) return;
      if (!result.text.trim()) throw new Error('No speech detected.');
      releaseMic();
      reset();
      transcript = result;
      source.value = result.text;
      setBusy(false);
      return run();
    }
    status('');
  } catch (reason) {
    if (recording !== speech) return;
    status(reason.code === 'PERMISSION' ? 'Allow microphone access in your browser to use voice input.' : reason.message, true);
  }
  releaseMic();
  await finish();
}

mic.onclick = async () => {
  if (recording) return stopMic();
  const language = speechCatalog.flatMap(pack => pack.languages).find(tag => languageForLocale(tag) === from.value);
  if (!language) return status('Voice input is unavailable for ' + names.of(from.value) + '.', true);
  const speech = recording = new Speech(speechOptions(language));
  micState(true);
  setBusy(true);
  status('Starting microphone…');
  let confirmed = '', receivedText = false;
  function showText(text) {
    if (!text.trim()) return;
    if (!receivedText) {
      reset();
      receivedText = true;
      if (speech.state === 'listening') status('Listening…');
    }
    source.value = text;
    source.scrollTop = source.scrollHeight;
  }
  speech.on('partial', segment => showText(confirmed + segment.text));
  speech.on('result', async segment => {
    if (!segment.text.trim()) return;
    confirmed += segment.text.trim() + ' ';
    showText(confirmed.trimEnd());
    try {
      const translation = await getTranslator().translateSpeech(segment, to.value);
      if (recording === speech) output.textContent += (output.textContent ? ' ' : '') + translation;
    } catch (error) {
      if (recording === speech) status(error.message, true);
    }
  });
  speech.on('error', error => {
    if (recording === speech) stopMic(error);
  });
  try {
    await speech.start();
    if (recording === speech) status('Listening…');
  } catch (error) {
    if (recording === speech) await stopMic(error);
  }
};
window.addEventListener('pagehide', () => {
  if (!recording) return;
  releaseMic();
  setBusy(false);
  status('');
});

source.oncompositionstart = () => reset();
source.oncompositionend = () => schedule();
source.oninput = event => {
  if (event.isComposing) reset();
  else schedule();
};
// Audio stays available through drop or paste without adding file controls to the editor.
function acceptAudio(event) {
  const data = event.dataTransfer ?? event.clipboardData;
  if (!data?.files.length) return;
  event.preventDefault();
  document.body.classList.remove('drop-target');
  if (busy) return;
  const file = data.files[0];
  if (!file.type.startsWith('audio/') && !/\.(wav|mp3|ogg|m4a|flac|webm|opus)$/i.test(file.name)) {
    status('Drop an audio file or paste text.', true);
    return;
  }
  run(file);
}
document.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
  if (!busy) document.body.classList.add('drop-target');
});
document.addEventListener('dragleave', event => {
  if (!event.relatedTarget) document.body.classList.remove('drop-target');
});
document.addEventListener('drop', acceptAudio);
document.addEventListener('paste', acceptAudio);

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

const formatSize = bytes => (bytes / 1048576).toFixed(1) + ' MiB';
const totalSize = items => formatSize(items.reduce((sum, item) => sum + item.size, 0));

function modelName(item) {
  if (item.id) {
    const labels = { 'silero-vad': 'Silero VAD', tinylid: 'TinyLID', tinypar: 'TinyPar' };
    return labels[item.id] ?? 'TinyASR · ' + item.id.toUpperCase();
  }
  if (item.file === 'core.ttpack.gz') return 'TinyTranslate core';
  const [code, role] = item.file.split(/[_.]/);
  const component = { in: 'encoder', out: 'decoder' }[role] ?? 'vocabulary';
  return names.of(code) + ' ' + component;
}

function modelRow(item) {
  const row = $('model-row').content.firstElementChild.cloneNode(true);
  row.dataset.file = item.file;
  row.title = item.file;
  row.querySelector('.model-name').textContent = modelName(item);
  row.querySelector('.model-size').textContent = formatSize(item.size);
  row.querySelector('.model-state').textContent = item.cached ? 'Saved' : 'Not saved';
  const button = row.querySelector('button');
  button.hidden = !item.cached;
  button.disabled = busy;
  button.title = 'Delete ' + modelName(item);
  button.setAttribute('aria-label', button.title);
  button.onclick = () => removeModels([item]);
  return row;
}

function renderModels() {
  if (!catalog.length) return;
  const a = from.value, b = to.value;
  const current = a === b ? [] : ['core', a, a + '_in', b, b + '_out'].map(name =>
    catalog.find(item => item.file === name + '.ttpack.gz'));
  const needed = current.filter(item => !item.cached);
  const translations = [...new Set([...current, ...catalog.filter(item => item.cached), ...hostedCopies])];
  // Detection chooses the actual language on audio import. Preview the selected input pack.
  const speechPack = speechCatalog.find(item => item.languages.some(tag => languageForLocale(tag) === a));
  const speech = [...speechCatalog.filter(item => !item.languages.length || item === speechPack || item.cached), ...speechCopies];
  $('model-message').textContent = !current.length ? 'No model needed for the same language.'
    : needed.length ? totalSize(needed) + ' will download automatically.'
    : 'Ready offline';
  const saved = [];
  for (const [prefix, items] of [['model', translations], ['speech', speech]]) {
    const cached = items.filter(item => item.cached);
    saved.push(...cached);
    $(prefix + '-list').replaceChildren(...items.map(modelRow));
    $(prefix + '-total').textContent = cached.length ? totalSize(cached) + ' saved' : '';
  }
  $('clear-models').hidden = !saved.length;
  $('clear-models').onclick = () => removeModels(saved);
}

async function updateModels() {
  const list = async (api, config) => (await api.list(config)).map(item => ({ ...item, api, config }));
  const [selected, hosted, localAudio, hostedAudio] = await Promise.all([
    list(models, options), list(models, {}), list(speechModels, local), list(speechModels, {})
  ]);
  catalog = selected;
  hostedCopies = hosted.filter(item => item.cached && files.has(item.file));
  // Local Speech reads the support files from the same directory as the language pack.
  speechCatalog = [];
  speechCopies = [];
  const localByFile = new Map(localAudio.map(item => [item.file, item]));
  for (const remote of hostedAudio) {
    const here = localByFile.get(remote.file);
    if (here.cached && remote.cached) speechCopies.push(remote);
    speechCatalog.push(here.cached || (!remote.cached && hasSpeech && files.has(remote.file)) ? here : remote);
  }
  renderModels();
}

async function removeModels(items) {
  const label = items.length === 1 ? modelName(items[0]) : 'all saved translation and speech models';
  if (busy || !confirm('Delete ' + label + ' from this browser?')) return;
  setBusy(true);
  try {
    engine?.dispose();
    engine = undefined;
    for (const item of items) await item.api.remove([item.file], item.config);
    status('Removed from this browser.');
  } catch (error) {
    status(error.message, true);
  } finally {
    await finish();
  }
}

function setBusy(value, editable = false) {
  busy = value;
  for (const el of document.querySelectorAll('button,textarea')) {
    const input = el === source || el.closest('.languages, #picker');
    el.disabled = value && !(editable && input) && !(el === mic && recording);
  }
  document.querySelector('.workspace').setAttribute('aria-busy', String(value));
}

async function finish() {
  try {
    await updateModels();
  } catch {
    $('model-message').textContent = 'Could not read browser storage.';
  } finally {
    setBusy(false);
    if (pending) {
      pending = false;
      run();
    }
  }
}

await finish();
