import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { upstream, requireLanguage } from '../src/catalog.ts';
import hashes from '../src/packs.json' with { type: 'json' };

const args = process.argv.slice(2);
const languages = new Set((args.length ? args : ['en', 'zh', 'ru']).map(requireLanguage));
const packs = ['core', ...Array.from(languages).flatMap(code => [code, code + '_in', code + '_out'])];
await mkdir('models', { recursive: true });

for (const pack of packs) {
  const file = pack + '.ttpack.gz';
  const path = 'models/' + file;
  const matches = data => createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex') === hashes[file];
  const existing = await readFile(path).catch(() => undefined);
  if (!existing || !matches(existing)) {
    const response = await fetch(upstream + file);
    if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
    const data = Buffer.from(await response.arrayBuffer());
    if (!matches(data)) throw new Error('Unexpected Git blob for ' + file);
    await writeFile(path, data);
  }
  console.log(file, 'verified');
}
