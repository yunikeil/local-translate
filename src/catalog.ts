export const revision = '7a5531ca12c0712394664dd7dc9f94d888c9a6c5';
export const upstream = 'https://raw.githubusercontent.com/dkaraush/tinytranslate/' + revision + '/models/';

export const languages: readonly string[] = Object.freeze(
  'af am ar as az ba be bg bn bs ca cs cy da de el en es et fa fi fr gl gu he hi hr hu hy id is it ja jv ka kk km kn ko ku ky lo lt lv mk ml mn mr ms mt my ne nl no or pa pl ps pt ro ru si sk sl so sq sr sv ta te tg th tk tl tr tt uk ur uz vi yue zh'.split(' ')
);

const aliases = new Map(Object.entries({
  nb: 'no', nn: 'no', kmr: 'ku', ckb: 'ku', fil: 'tl', iw: 'he', in: 'id', ory: 'or'
}));

/** Normalize Local Speech's script and dialect labels to the available base pack. */
export function languageForLocale(tag: string): string | undefined {
  if (typeof tag !== 'string' || !/^[a-z]{2,3}(?:[-_][a-z0-9å]+)*$/i.test(tag)) return;
  const base = tag.toLowerCase().split(/[-_]/)[0];
  const code = aliases.get(base) ?? base;
  return languages.includes(code) ? code : undefined;
}

export function requireLanguage(tag: string): string {
  const language = languageForLocale(tag);
  if (!language) throw new RangeError('Unsupported translation language: ' + tag);
  return language;
}
