import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createPreviewServer } from '../scripts/serve.mjs';
import { publicFiles, root } from '../scripts/site-files.mjs';

let server;
let url;
before(async () => {
  server = createPreviewServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('site/ includes exactly the approved assets with byte-identical outputs', async () => {
  const entries = await readdir(join(root, 'site'), { recursive: true, withFileTypes: true });
  assert.equal(entries.filter((e) => e.isFile()).length, publicFiles.length);
  for (const path of publicFiles) {
    const [source, deploy] = await Promise.all([
      readFile(join(root, 'app', path)), readFile(join(root, 'site', path)),
    ]);
    assert.deepEqual(deploy, source, path);
  }
});

test('home and every asset return 200 with the configured Vercel headers', async () => {
  const config = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));
  for (const path of ['/', ...publicFiles.map((p) => `/${p}`)]) {
    const response = await fetch(url + path);
    assert.equal(response.status, 200, path);
    for (const { key, value } of config.headers[0].headers) assert.equal(response.headers.get(key), value, path);
    if (path.endsWith('.js')) assert.match(response.headers.get('content-type'), /^text\/javascript/);
    await response.arrayBuffer();
  }
});

test('preview HEAD sends no body and does not expose development files', async () => {
  const head = await fetch(`${url}/`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  for (const path of ['/README.md', '/vercel.json', '/app/index.html', '/scripts/build.mjs', '/test/scales.test.js']) {
    const response = await fetch(url + path);
    assert.equal(response.status, 404);
    await response.text();
  }
  const post = await fetch(`${url}/`, { method: 'POST' });
  assert.equal(post.status, 405);
  await post.text();
});
