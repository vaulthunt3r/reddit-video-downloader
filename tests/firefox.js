import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { cmd } from 'web-ext';
import { build } from 'esbuild';
import { fragments, probe } from './fixtures.js';

// A disposable extension copy runs only on a local fixture in a new headless profile.
// No UI automation, real Reddit traffic, production test hooks or existing Firefox profile.
const { video, audio } = fragments();
const target = await mkdtemp(resolve('dist', 'firefox-test-'));
const sourceDir = join(target, 'extension');
const downloadDir = join(target, 'files');
await mkdir(sourceDir);
await mkdir(downloadDir);

const card = '<shreddit-post post-type="video" content-href="https://v.redd.it/testclip/">' +
  '<span slot="credit-bar" style="display:flex;align-items:center">' +
  '<span style="margin-right:auto">r/example</span><shreddit-async-loader>' +
  '<shreddit-post-overflow-menu><button>···</button></shreddit-post-overflow-menu>' +
  '</shreddit-async-loader></span></shreddit-post>';
const playlist = '<MPD><Period><AdaptationSet contentType="video"><Representation>' +
  '<BaseURL>DASH_720.mp4</BaseURL></Representation></AdaptationSet><AdaptationSet contentType="audio">' +
  '<Representation><BaseURL>DASH_AUDIO_128.mp4</BaseURL></Representation></AdaptationSet></Period></MPD>';

const { resolve: report, promise: done } = Promise.withResolvers();
const server = createServer((req, res) => {
  if (req.url === '/') {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<!doctype html><main>' + card + '</main><aside>' + card + '</aside>');
  } else if (req.url.startsWith('/testclip/DASHPlaylist.mpd')) {
    res.end(playlist);
  } else if (req.url === '/testclip/DASH_720.mp4') {
    res.setHeader('content-length', video.length);
    res.write(video.subarray(0, 512));
    setTimeout(() => res.end(video.subarray(512)), 150);
  } else if (req.url === '/testclip/DASH_AUDIO_128.mp4') {
    res.end(audio);
  } else if (req.url === '/report' && req.method === 'POST') {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => { res.end('ok'); report(JSON.parse(data)); });
  } else {
    res.writeHead(404).end();
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;

function startFixture(base) {
  const request = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (url, options) => request(url.replace('https://v.redd.it/', base + '/'), options);
  browser.tabs.create({ url: base + '/' });
}

async function checkFixture(downloadVideo) {
  let result;
  try {
    const host = document.querySelector('main .rvd-download');
    const control = host.shadowRoot.querySelector('button');
    const menu = document.querySelector('main shreddit-post-overflow-menu button');
    const rect = control.getBoundingClientRect();
    const gap = menu.getBoundingClientRect().left - rect.right;
    if (rect.width < 30 || gap < 0 || gap > 5 || document.querySelector('aside .rvd-download')) {
      throw new Error('Unexpected control position. Width ' + rect.width + ', gap ' + gap);
    }
    const url = host.closest('shreddit-post').getAttribute('content-href');
    const updates = [];
    await downloadVideo({ id: 'demo', title: 'Video', urls: [url] }, (state, label, percent) => {
      updates.push({ state, label, percent });
    });
    const notice = document.querySelector('.rvd-notices').shadowRoot;
    const status = notice.querySelector('[role="status"]').textContent;
    result = {
      ok: status === 'Видео сохранено' && !notice.querySelector('progress') &&
        updates.some(item => item.percent > 0 && item.percent < 100) &&
        updates.some(item => item.label.includes('Объединяем')) &&
        updates.some(item => item.label.includes('Сохраняем')),
      error: JSON.stringify(updates),
    };
  } catch (error) {
    result = { ok: false, error: error.message };
  }
  await fetch('/report', { method: 'POST', body: JSON.stringify(result ?? { ok: false, error: 'No response' }) });
}

let runner;
let timer;
try {
  const manifest = JSON.parse(await readFile('dist/firefox/manifest.json'));
  manifest.host_permissions = ['http://127.0.0.1/*'];
  manifest.content_scripts[0].matches = manifest.host_permissions;
  manifest.content_scripts[0].js.push('check.js');
  manifest.background.scripts.push('fixture.js');
  for (const file of ['background.js', 'content.js', 'icon.svg']) {
    await copyFile(join('dist/firefox', file), join(sourceDir, file));
  }
  await writeFile(join(sourceDir, 'manifest.json'), JSON.stringify(manifest));
  await writeFile(join(sourceDir, 'fixture.js'), '(' + startFixture + ')(' + JSON.stringify(base) + ');');
  await build({
    stdin: {
      contents: "import { downloadVideo } from './src/feedback.js'; (" + checkFixture + ")(downloadVideo);",
      resolveDir: process.cwd(),
    },
    bundle: true, loader: { '.css': 'text' }, outfile: join(sourceDir, 'check.js'),
  });
  runner = await cmd.run({
    sourceDir, noReload: true, noInput: true, args: ['-headless'],
    firefox: process.env.FIREFOX_BINARY,
    pref: {
      'browser.download.folderList': 2,
      // firefox-profile emits the pref as a JavaScript string without escaping backslashes.
      'browser.download.dir': downloadDir.replaceAll('\\', '\\\\'),
      'browser.download.useDownloadDir': true,
    },
  });
  timer = setTimeout(() => report({ ok: false, error: 'Firefox fixture timed out' }), 30000);
  const result = await done;
  assert.equal(result.ok, true, result.error);
  const file = await readFile(join(downloadDir, 'Video [demo].mp4'));
  assert.deepEqual(probe(file).streams.map(item => item.codec_name), ['h264', 'aac']);
  console.log('Firefox verified placement, sidebar exclusion, progress, notification and MP4:', file.byteLength, 'bytes');
} finally {
  clearTimeout(timer);
  if (runner) {
    const closed = new Promise(resolve => runner.registerCleanup(resolve));
    await runner.exit();
    await closed;
  }
  server.close();
  if (dirname(target) === resolve('dist') && target.startsWith(resolve('dist/firefox-test-'))) {
    await rm(target, { recursive: true, maxRetries: 3 });
  }
}
