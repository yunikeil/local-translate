import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const upstream = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/444b8ff30da9237f4b0e9532bf483d158dde40cb/models/';
const files = {
  "en-ru-uk.tzf.gz": "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53",
  "tinylid.bin.gz": "40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876",
  "tinypar.tpar.gz": "cc84c450dd4e4fd84932e09f1e4154cced22ce2026a2e949d26ceeca072a4d50",
  "silero_vad.onnx.gz": "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13"
};

await mkdir('models', { recursive: true });
for (const [file, hash] of Object.entries(files)) {
  const path = 'models/' + file;
  const matches = data => createHash('sha256').update(data).digest('hex') === hash;
  const existing = await readFile(path).catch(() => undefined);
  if (!existing || !matches(existing)) {
    const response = await fetch(upstream + file);
    if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
    const data = Buffer.from(await response.arrayBuffer());
    if (!matches(data)) throw new Error('Unexpected SHA-256 for ' + file);
    await writeFile(path, data);
  }
  console.log(file, 'verified');
}
