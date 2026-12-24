import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
import { readPost } from '../src/posts.js';

const { outputFiles } = await build({
  entryPoints: ['src/content.js'], bundle: true, write: false, loader: { '.css': 'text' },
});
const menu = '<shreddit-post-overflow-menu></shreddit-post-overflow-menu>';
const bar = '<span slot="credit-bar"><span>r/examples</span><shreddit-async-loader>' +
  menu + '</shreddit-async-loader></span>';
const card = '<shreddit-post post-type="video" post-id="t3_abcd" content-href="https://v.redd.it/abcd1234">' +
  bar + '</shreddit-post>';
const nextChange = () => new Promise(resolve => setTimeout(resolve, 0));

function page(t, html, beforeLoad) {
  const dom = new JSDOM(html, { url: 'https://www.reddit.com/', runScripts: 'outside-only' });
  t.after(() => dom.window.close());
  const doc = dom.window.document;
  beforeLoad?.(doc);
  dom.window.eval(outputFiles[0].text);
  return doc;
}

test('one control before the overflow menu per main video, none on images, ads, comments or recent posts', t => {
  const doc = page(t,
    '<main><shreddit-feed><article>' + card + '</article>' + card +
    '<shreddit-post post-type="image">' + bar + '</shreddit-post>' +
    '<shreddit-post promoted post-type="video">' + bar + '</shreddit-post>' +
    '</shreddit-feed><aside>' + card + '</aside><shreddit-recent-posts>' + card +
    '</shreddit-recent-posts><div id="right-sidebar-container">' + card +
    '</div><shreddit-comment>' + card + '</shreddit-comment></main>' +
    '<div role="complementary">' + card + '</div><div>' + card + '</div>');
  const controls = doc.querySelectorAll('.rvd-download');
  assert.equal(controls.length, 2);
  for (const control of controls) {
    assert.ok(control.closest('shreddit-feed'));
    assert.equal(control.nextElementSibling.localName, 'shreddit-async-loader');
    const button = control.shadowRoot.querySelector('button');
    assert.equal(button.getAttribute('aria-label'), 'Скачать видео');
    assert.equal(button.type, 'button');
    let navigated = false;
    control.closest('shreddit-post').onclick = () => { navigated = true; };
    button.click();
    assert.equal(navigated, false);
    assert.equal(button.dataset.state, 'idle', 'untrusted page clicks do not start a download');
  }
});

test('late video, replaced header, recycled card, infinite feed and moving into Recent Posts', async t => {
  const doc = page(t, '<main><shreddit-post>' + bar + '</shreddit-post></main><aside></aside>');
  const post = doc.querySelector('shreddit-post');
  assert.equal(doc.querySelector('.rvd-download'), null);
  post.setAttribute('post-type', 'video');
  await nextChange();
  const control = post.querySelector('.rvd-download');
  assert.ok(control);
  post.innerHTML = bar;
  await nextChange();
  assert.equal(post.querySelector('.rvd-download'), control);
  post.setAttribute('post-type', 'image');
  await nextChange();
  assert.equal(post.querySelector('.rvd-download'), null);
  doc.querySelector('main').insertAdjacentHTML('beforeend', card + card);
  await nextChange();
  assert.equal(doc.querySelectorAll('.rvd-download').length, 2);
  doc.querySelector('aside').append(doc.querySelector('main').lastElementChild);
  await nextChange();
  assert.equal(doc.querySelectorAll('.rvd-download').length, 1);
  assert.equal(doc.querySelector('aside .rvd-download'), null);
});

test('post detail, slotted menu and shadow header, including a later menu upgrade', async t => {
  const doc = page(t, '<main><shreddit-post post-type="video"><span slot="post-overflow-menu">' +
    menu + '</span></shreddit-post><shreddit-post post-type="video"></shreddit-post></main>', doc => {
    doc.querySelector('main').lastElementChild.attachShadow({ mode: 'open' });
  });
  const control = doc.querySelector('.rvd-download');
  assert.equal(control.slot, 'post-overflow-menu');
  assert.equal(control.nextElementSibling.slot, control.slot);
  const root = doc.querySelector('main').lastElementChild.shadowRoot;
  root.innerHTML = bar;
  await nextChange();
  assert.equal(root.querySelectorAll('.rvd-download').length, 1);
});

test('source discovery reads nested player metadata, not the blob URL or a different post', t => {
  const doc = page(t, '<main><shreddit-post id="t3_abc12" post-title="Ролик">' + bar +
    '<shreddit-player-2></shreddit-player-2></shreddit-post>' + card + '</main>', doc => {
    const player = doc.querySelector('shreddit-player-2');
    player.setAttribute('playback-media-json', JSON.stringify({
      playback: { dashUrl: 'https://v.redd.it/firstVideo/DASHPlaylist.mpd?f=hd&amp;x=1' },
      external: 'https://another.example/query.mp4',
    }));
    player.attachShadow({ mode: 'open' }).innerHTML =
      '<video src="blob:https://www.reddit.com/example"><source src="https://v.redd.it/firstVideo/CMAF_720.mp4"></video>';
  });
  const first = doc.querySelector('shreddit-post');
  assert.ok(first.querySelector('.rvd-download'));
  assert.deepEqual(readPost(first), {
    id: 'abc12', title: 'Ролик',
    urls: ['https://v.redd.it/firstVideo/DASHPlaylist.mpd?f=hd&amp;x=1', 'https://v.redd.it/firstVideo/CMAF_720.mp4'],
  });
});

test('video inside a crosspost uses the outer menu only', t => {
  const doc = page(t, '<main><shreddit-post post-type="crosspost">' + bar +
    '<shreddit-post>' + bar + '<shreddit-player src="https://v.redd.it/shared/DASH_720.mp4">' +
    '</shreddit-player></shreddit-post></shreddit-post></main>');
  assert.equal(doc.querySelectorAll('.rvd-download').length, 1);
  assert.equal(doc.querySelector('.rvd-download').closest('shreddit-post').getAttribute('post-type'), 'crosspost');
});

test('a lazy crosspost exposes its video URL before the player is mounted', async t => {
  const doc = page(t, '<main><shreddit-post post-type="crosspost">' + bar +
    '<shreddit-post></shreddit-post></shreddit-post></main>');
  const post = doc.querySelector('shreddit-post');
  assert.equal(post.querySelector('.rvd-download'), null);
  post.querySelector('shreddit-post').setAttribute('content-href', 'https://v.redd.it/crosspost');
  await nextChange();
  assert.equal(doc.querySelectorAll('.rvd-download').length, 1);
  assert.deepEqual(readPost(post).urls, ['https://v.redd.it/crosspost']);
});

test('reinjection, stale controls and copied headers leave one working button per post', async t => {
  const doc = page(t, '<main>' + card + card + '</main>', doc => {
    doc.querySelector('[slot="credit-bar"]').insertAdjacentHTML('beforeend',
      '<span class="rvd-download"></span><span class="rvd-download"></span>');
  });
  const post = doc.querySelector('shreddit-post');
  const live = post.querySelector('.rvd-download');
  assert.ok(live.shadowRoot.querySelector('button'));
  assert.equal(post.querySelectorAll('.rvd-download').length, 1);
  doc.defaultView.eval(outputFiles[0].text);
  const bar = post.querySelector('[slot="credit-bar"]');
  bar.replaceWith(bar.cloneNode(true));
  await nextChange();
  assert.equal(post.querySelector('.rvd-download'), live);
  assert.equal(doc.querySelectorAll('.rvd-download').length, 2);
  post.attachShadow({ mode: 'open' }).innerHTML = '<span class="rvd-download"></span>';
  post.append(live.cloneNode(true));
  await nextChange();
  assert.equal(post.shadowRoot.querySelector('.rvd-download'), null);
  assert.equal(post.querySelectorAll('.rvd-download').length, 1);
  assert.equal(live.nextElementSibling.localName, 'shreddit-async-loader');
});
