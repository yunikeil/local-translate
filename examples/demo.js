import { Translator, languages, languageForLocale, translateSubtitles } from '/translate.js';

const $ = id => document.getElementById(id);
const source = $('source'), output = $('output'), from = $('from'), to = $('to');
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
        reset(anchor === from);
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
  status('');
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
      setLanguage(from, code);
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
    await updateModels();
  }
}

source.oninput = () => reset();
$('translate').onclick = () => run();
$('swap').onclick = () => {
  const previous = from.value;
  setLanguage(from, to.value);
  setLanguage(to, previous);
  const original = source.value, translated = output.textContent;
  source.value = translated || original;
  reset();
  if (translated) {
    output.textContent = original;
    $('copy').disabled = false;
  }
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
for (const id of ['translate', 'open', 'sample']) $(id).disabled = false;
void updateModels();

async function updateModels() {
  const list = $('model-list'), message = $('model-message'), total = $('model-total');
  const clear = $('clear-models');
  try {
    const cache = await caches.open('localruntime-translate-v1');
    const groups = new Map();
    const files = await cache.keys();
    for (const request of files) {
      const file = new URL(request.url).pathname.split('/').pop();
      const code = file.split(/[_.]/)[0];
      const name = languages.includes(code) ? names.of(code) : 'Translation core';
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(request);
    }
    const count = n => n + (n === 1 ? ' file' : ' files');
    async function remove(requests, name) {
      if (busy || !confirm('Delete ' + name + ' from this browser?')) return;
      engine?.dispose();
      engine = undefined;
      try {
        await Promise.all(requests.map(request => cache.delete(request)));
      } catch {
        status('Could not delete the selected models.', true);
      }
      await updateModels();
    }
    list.replaceChildren();
    for (const [name, requests] of groups) {
      const item = $('model-row').content.firstElementChild.cloneNode(true);
      item.querySelector('.model-name').textContent = name;
      item.querySelector('.model-size').textContent = count(requests.length);
      const button = item.querySelector('button');
      button.title = 'Delete ' + name;
      button.setAttribute('aria-label', button.title);
      button.disabled = busy;
      button.onclick = () => remove(requests, name);
      list.append(item);
    }
    total.textContent = count(files.length);
    message.hidden = files.length > 0;
    message.textContent = 'No translation models saved in this browser.';
    clear.hidden = !files.length;
    clear.onclick = () => remove(files, 'all downloaded translation models');
  } catch {
    clear.hidden = true;
    list.replaceChildren();
    total.textContent = '';
    message.hidden = false;
    message.textContent = 'Browser storage is unavailable.';
  }
}
