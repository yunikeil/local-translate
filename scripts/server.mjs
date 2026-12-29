import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';

const assets = new Map([
  ['/inter-latin-wght-normal.woff2', ['examples/inter-latin-wght-normal.woff2', 'font/woff2']],
  ['/inter-cyrillic-wght-normal.woff2', ['examples/inter-cyrillic-wght-normal.woff2', 'font/woff2']],
  ['/', ['examples/index.html', 'text/html; charset=utf-8']],
  ['/demo.js', ['examples/demo.js', 'text/javascript']],
  ['/style.css', ['examples/style.css', 'text/css']],
  ['/sample.wav', ['examples/sample.wav', 'audio/wav']],
  ['/translate.js', ['dist/index.js', 'text/javascript']],
  ['/speech.js', ['node_modules/@localruntime/speech/dist/index.js', 'text/javascript']]
]);

export async function serve(port = 0) {
  const files = (await readdir('models').catch(() => [])).filter(name => /^[a-z0-9._-]+\.gz$/.test(name));
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/models.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(files));
      return;
    }
    const asset = assets.get(path) ?? (path.startsWith('/models/') && files.includes(path.slice(8))
      ? [path.slice(1), 'application/octet-stream'] : undefined);
    if (!asset) return res.writeHead(404).end();
    try {
      const data = await readFile(asset[0]);
      res.writeHead(200, { 'Content-Type': asset[1], 'Cache-Control': 'no-store' }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return { server, url: 'http://127.0.0.1:' + server.address().port };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await serve(Number(process.env.PORT ?? 4174));
  console.log('Local Translate: ' + url);
}
