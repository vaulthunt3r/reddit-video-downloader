import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/feedback.js'], bundle: true, write: false,
  globalName: 'feedback', loader: { '.css': 'text' },
});

test('concurrent notices stay separate, wait for completion and clean up after errors', async t => {
  const { window } = new JSDOM('<body></body>', { url: 'https://www.reddit.com/', runScripts: 'outside-only' });
  t.after(() => window.close());
  const listeners = new Set();
  const jobs = [];
  const timers = [];
  window.setTimeout = fn => timers.push(fn);
  window.browser = {
    runtime: {
      onMessage: {
        addListener: fn => listeners.add(fn),
        removeListener: fn => listeners.delete(fn),
      },
      sendMessage({ requestId }) {
        const { promise, resolve } = Promise.withResolvers();
        jobs.push({
          finish: resolve,
          progress(stage, percent) {
            for (const fn of listeners) fn({ type: 'video-progress', requestId, stage, percent });
          },
        });
        return promise;
      },
    },
  };
  window.eval(outputFiles[0].text);
  const start = title => window.feedback.downloadVideo({ title }, () => {});
  const first = start('Один');
  const second = start('Два');
  const host = window.document.querySelector('.rvd-notices');
  const [one, two] = host.shadowRoot.querySelectorAll('div');
  jobs[0].progress('download', 36);
  jobs[1].progress('download', null);
  assert.equal(one.querySelector('progress').value, 36);
  assert.equal(one.querySelector('span').textContent, '36%');
  assert.equal(two.querySelector('progress').hasAttribute('value'), false);
  jobs[0].progress('save', null);
  assert.equal(one.dataset.state, 'busy');
  jobs[1].finish({ ok: false, error: 'Загрузка прервана.' });
  await second;
  assert.equal(two.dataset.state, 'error');
  assert.match(two.textContent, /Загрузка прервана/);
  assert.equal(listeners.size, 1);
  jobs[0].finish({ ok: true });
  await first;
  assert.equal(one.dataset.state, 'done');
  assert.match(one.textContent, /Видео сохранено/);
  assert.equal(one.querySelector('progress'), null);
  assert.equal(listeners.size, 0);
  for (const dismiss of timers) dismiss();
  assert.equal(host.isConnected, false);
});
