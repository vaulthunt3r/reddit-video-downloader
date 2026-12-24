import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { filename, isVideoURL, mediaURL, selectMedia } from '../src/media.js';
import { parseManifest } from '../src/dash.js';
import { prepareVideo, saveBlob } from '../src/download.js';

globalThis.DOMParser = new JSDOM('').window.DOMParser;
const root = 'https://v.redd.it/native123/';
const dash = root + 'DASHPlaylist.mpd';
const manifest = '<MPD xmlns="urn:mpeg:dash:schema:mpd:2011"><Period><AdaptationSet contentType="video">' +
  '<Representation width="480" height="270" bandwidth="150"><BaseURL>DASH_270.mp4</BaseURL></Representation>' +
  '<Representation width="1920" height="1080" bandwidth="3100"><BaseURL>CMAF_1080.mp4?x=1&amp;y=2</BaseURL></Representation>' +
  '<Representation width="4096" height="2160"><BaseURL>https://example.com/trick.mp4</BaseURL></Representation>' +
  '</AdaptationSet><AdaptationSet mimeType="audio/mp4">' +
  '<Representation bandwidth="64"><BaseURL>CMAF_AUDIO_64.mp4</BaseURL></Representation>' +
  '<Representation bandwidth="128"><BaseURL>CMAF_AUDIO_128.mp4</BaseURL></Representation>' +
  '</AdaptationSet></Period></MPD>';

test('DASH and CMAF keep query parameters and sort by resolution, then audio bandwidth', () => {
  assert.deepEqual(parseManifest(manifest, dash), {
    video: [root + 'CMAF_1080.mp4?x=1&y=2', root + 'DASH_270.mp4'],
    audio: [root + 'CMAF_AUDIO_128.mp4', root + 'CMAF_AUDIO_64.mp4'],
  });
  assert.throws(() => parseManifest('<html>Not a playlist</html>', dash));
  assert.throws(() => parseManifest(manifest.replaceAll('CMAF_AUDIO_', 'https://example.org/'), dash));
});

test('only HTTPS Reddit video URLs are accepted, and sources from different posts stay separate', () => {
  for (const url of ['https://v.redd.it.evil.org/abcd', 'http://v.redd.it/abcd', 'file:///a',
    'https://user:pass@v.redd.it/abcd', 'https://v.redd.it:3000/abcd', 'data:text/plain,foo']) {
    assert.equal(mediaURL(url), null);
  }
  assert.equal(isVideoURL('https://preview.redd.it/abcd.jpg?format=jpg'), false);
  assert.equal(isVideoURL('https://preview.redd.it/abcd.gif?format=mp4'), true);
  const direct = 'https://packaged-media.redd.it/native123/pb/m2-res_720p.mp4?s=signed';
  const result = selectMedia([root, 'https://v.redd.it/other/DASH_480.mp4', direct]);
  assert.equal(result.direct, direct);
  assert.deepEqual(result.manifests, [dash + '?f=hd', dash]);
});

test('safe readable filenames on Windows without path components, control characters or split emoji', () => {
  assert.equal(filename(' ../ Видео: "кот"? * <3  ', 'abc1'), 'Видео кот 3 [abc1].mp4');
  assert.equal(filename('CON', ''), '_CON.mp4');
  assert.equal(filename(null, '../'), 'Reddit.mp4');
  const long = filename('🎞'.repeat(100), 'abc');
  assert.ok(Buffer.byteLength(long) < 200);
  assert.equal(long.includes('�'), false);
});

test('crosspost JSON fallback, manifest without sound, lower quality after HTTP and HTML failures', async t => {
  const requests = [];
  const silent = manifest.replace(/<AdaptationSet mimeType="audio.*?<\/AdaptationSet>/, '');
  const fakeFile = '\x00\x00\x00\x18ftypisom';
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push(url);
    assert.equal(init.credentials, 'omit');
    if (url.includes('.json')) return Response.json([{ data: { children: [{ data: {
      crosspost_parent_list: [{ secure_media: { reddit_video: { dash_url: dash } } }],
    } }] } }]);
    if (url === dash + '?f=hd') return new Response(null, { status: 403 });
    if (url === dash) return new Response(silent);
    if (url.includes('1080.mp4')) return new Response('<html>Not available</html>');
    if (url.endsWith('270.mp4')) return new Response(fakeFile);
    throw new Error('Unhandled URL');
  });
  const { blob } = await prepareVideo({ id: 'xyz123', urls: [] });
  assert.equal(await blob.text(), fakeFile);
  assert.deepEqual(requests, ['https://www.reddit.com/comments/xyz123.json?raw_json=1&limit=1',
    dash + '?f=hd', dash, root + 'CMAF_1080.mp4?x=1&y=2', root + 'DASH_270.mp4']);
});

test('failed declared audio never produces a silent success', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('.mpd')) return new Response(manifest);
    if (url.includes('AUDIO')) return new Response(null, { status: 404 });
    return new Response('\x00\x00\x00\x18ftypisom');
  });
  await assert.rejects(prepareVideo({ urls: [root] }), /звук/);
});

test('streamed progress uses the byte count, missing sizes remain indeterminate', async t => {
  const silent = manifest.replace(/<AdaptationSet mimeType="audio.*?<\/AdaptationSet>/, '');
  let known = true;
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('.mpd')) return new Response(silent);
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(Buffer.from('0000ftyp'));
        controller.enqueue(Buffer.from('isom0000'));
        controller.close();
      },
    }), { headers: known ? { 'Content-Length': '16' } : {} });
  });
  const values = [];
  const report = (stage, value) => values.push(value);
  await prepareVideo({ urls: [root] }, report);
  assert.deepEqual(values, [0, 50, 100]);
  known = false;
  values.length = 0;
  await prepareVideo({ urls: [root] }, report);
  assert.deepEqual(values, [null]);
});

test('release the object URL only after completion or interruption, including already finished downloads', async () => {
  for (const finalState of ['complete', 'interrupted', 'already']) {
    const listeners = new Set();
    let objectURL;
    const downloads = {
      async download(options) {
        objectURL = options.url;
        assert.equal(options.conflictAction, 'uniquify');
        assert.equal(options.incognito, true);
        return 21;
      },
      onChanged: { addListener: cb => listeners.add(cb), removeListener: cb => listeners.delete(cb) },
      async search() {
        if (finalState === 'already') return [{ state: 'complete' }];
        assert.equal(await (await fetch(objectURL)).text(), 'sample');
        for (const cb of listeners) {
          cb({ id: 7, state: { current: 'interrupted' } });
          cb({ id: 21, state: { current: finalState } });
        }
        return [{ state: 'in_progress' }];
      },
    };
    const done = saveBlob(downloads, new Blob(['sample']), 'post.mp4', true);
    if (finalState === 'interrupted') await assert.rejects(done, /прервана/);
    else await done;
    assert.equal(listeners.size, 0);
    await assert.rejects(fetch(objectURL));
  }
});
