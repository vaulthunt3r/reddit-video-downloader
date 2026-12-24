import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { fragments, probe } from './fixtures.js';
import { prepareVideo } from '../src/download.js';
import { hasAudio } from '../src/mp4.js';

globalThis.DOMParser = new JSDOM('').window.DOMParser;

test('separate fragmented H.264 and AAC files become one MP4 without changing the packets', async t => {
  let files;
  try {
    files = fragments();
  } catch (error) {
    if (error.code === 'ENOENT') return t.skip('ffmpeg not installed');
    throw error;
  }
  const { video, audio } = files;
  const root = 'https://v.redd.it/abcd1234/';
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('CMAF_720.mp4')) return new Response(video, { headers: { 'Content-Length': video.length } });
    if (url.endsWith('CMAF_AUDIO_128.mp4')) return new Response(audio, { headers: { 'Content-Length': audio.length } });
    return new Response('<MPD><Period><AdaptationSet contentType="video"><Representation>' +
      '<BaseURL>CMAF_720.mp4</BaseURL></Representation></AdaptationSet>' +
      '<AdaptationSet contentType="audio"><Representation>' +
      '<BaseURL>CMAF_AUDIO_128.mp4</BaseURL></Representation></AdaptationSet></Period></MPD>');
  });
  const updates = [];
  const { blob } = await prepareVideo({ urls: [root] }, (...args) => updates.push(args));
  const total = video.length + audio.length;
  assert.ok(updates.some(([stage, percent]) => stage === 'download' &&
    [video, audio].some(file => percent === Math.floor(100 * file.length / total))));
  assert.deepEqual(updates.slice(-2), [['download', 100], ['merge', null]]);
  assert.equal(blob.type, 'video/mp4');
  assert.equal(await hasAudio(blob), true);
  const output = probe(Buffer.from(await blob.arrayBuffer()));
  assert.deepEqual(output.streams.map(item => item.codec_name), ['h264', 'aac']);
  for (const [index, file] of [video, audio].entries()) {
    const packets = output.packets.filter(item => item.stream_index === index);
    const source = probe(file);
    assert.ok(packets.length >= 25);
    assert.deepEqual(packets.map(item => item.data_hash), source.packets.map(item => item.data_hash));
    assert.ok(Math.abs(Number(output.streams[index].duration) - 1) < 0.15);
  }
});
