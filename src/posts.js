import { collectURLs, isVideoURL } from './media.js';

const POST = 'shreddit-post';
const PLAYER = 'shreddit-player, shreddit-player-2, [playback-media-json], video';
const NESTED_VIDEO = 'shreddit-post[post-type="video"], shreddit-post[content-href^="https://v.redd.it/"]';
const EXCLUDED = [
  POST, 'aside', 'nav', '[role="complementary"]', 'shreddit-comment',
  'shreddit-ad-post', '.right-sidebar', '.left-sidebar', '.sidebar', '.recent-posts',
  '[slot*="sidebar" i]', '[id*="sidebar" i]', '[id*="recent-post" i]',
  '[slot*="recent-post" i]', '[data-testid*="sidebar" i]', '[data-testid*="recent-post" i]',
  '[aria-label*="Recent Posts" i]', '[class*="recent-post" i]',
].join(',');
const MAIN = 'main, [role="main"], #main-content, shreddit-feed, [role="dialog"], dialog';
const MENU = [
  'shreddit-post-overflow-menu', '[slot="post-overflow-menu"]:not(.rvd-download)', '[data-testid="post-overflow-menu"]',
  'shreddit-async-loader[bundlename*="post-overflow" i]',
  'shreddit-async-loader[bundlename*="post_overflow" i]',
].join(',');

function inContent(post) {
  if (post.parentElement?.closest(EXCLUDED) || post.matches('[promoted], [is-promoted="true"]')) return false;
  for (let node = post.parentElement; node; node = node.parentElement) {
    if (/sidebar|recent(?:ly)?-(?:viewed|posts?)/i.test(node.localName)) return false;
  }
  return !!post.closest(MAIN) || !post.ownerDocument.querySelector('main, [role="main"], #main-content');
}

function hasVideo(post) {
  return post.getAttribute('post-type') === 'video' || isVideoURL(post.getAttribute('content-href')) ||
    post.querySelector(PLAYER + ', ' + NESTED_VIDEO) || post.shadowRoot?.querySelector(PLAYER);
}

function findMount(post) {
  let fallback;
  for (const root of [post, post.shadowRoot]) {
    if (!root) continue;
    const bar = root.querySelector(':is([slot="credit-bar"], [slot="post-header"], [data-testid="post-header"]):not(.rvd-download)');
    const menu = bar?.querySelector(MENU) || root.querySelector(MENU) ||
      bar?.querySelector('button[aria-haspopup="menu"], button[aria-label*="more options" i]');
    if (menu && (root !== post || menu.closest(POST) === post)) {
      // A loader may only display its own assigned children. Stay outside it and click trackers.
      let before = menu;
      while (before.parentElement?.matches('shreddit-async-loader, faceplate-tracker')) {
        before = before.parentElement;
      }
      return { parent: before.parentNode, before, slot: before.slot };
    }
    if (bar && !fallback && (root !== post || bar.closest(POST) === post)) {
      fallback = { parent: bar, before: null, slot: '' };
    }
  }
  return fallback;
}

export function readPost(post) {
  const urls = new Set();
  collectURLs(post.getAttribute('content-href'), urls);
  const roots = [post, post.shadowRoot].filter(Boolean);
  for (const root of roots) {
    for (const node of root.querySelectorAll(PLAYER + ', source, ' + NESTED_VIDEO)) {
      if (node.shadowRoot) roots.push(node.shadowRoot);
      if (node.matches(POST)) collectURLs(node.getAttribute('content-href'), urls);
      const json = node.getAttribute('playback-media-json');
      if (json) {
        try {
          collectURLs(JSON.parse(json), urls);
        } catch {
          // A not-yet-hydrated player may still expose a usable src or post ID.
        }
      }
      for (const value of [node.currentSrc, node.getAttribute('src'), node.getAttribute('data-src'),
        node.getAttribute('dash-url'), node.getAttribute('fallback-url')]) {
        collectURLs(value, urls);
      }
    }
  }

  const rawId = post.getAttribute('post-id') ||
    post.getAttribute('permalink')?.match(/\/comments\/([a-z0-9]+)/i)?.[1] || post.id;
  const id = /^(?:t3_)?([a-z0-9]{3,16})$/i.exec(rawId)?.[1];
  const title = post.getAttribute('post-title') || post.querySelector('[slot="title"],h1,h2')?.textContent;
  return { id, title: title?.trim().slice(0, 500), urls: [...urls] };
}

export function watchPosts(doc, createControl) {
  const controls = new WeakMap();
  const watched = new WeakSet();
  const options = {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ['post-type', 'content-href', 'playback-media-json', 'src', 'slot', 'post-id'],
  };

  function update(post) {
    if (!post.isConnected) return;
    const active = inContent(post);
    if (active && post.shadowRoot && !watched.has(post.shadowRoot)) {
      observer.observe(post.shadowRoot, options);
      watched.add(post.shadowRoot);
    }
    const mount = active && hasVideo(post) && findMount(post);
    let control = controls.get(post);
    // Rehydration can copy the header, including a previous extension's host.
    // Keep our live control and its listeners, even if the menu was replaced.
    for (const root of [post, post.shadowRoot]) {
      if (!root) continue;
      for (const node of root.querySelectorAll('span.rvd-download')) {
        if (node !== control && (node.closest(POST) || root.host) === post) node.remove();
      }
    }
    if (!mount) {
      control?.remove();
      controls.delete(post);
      return;
    }
    if (!control) {
      control = createControl(() => readPost(post));
      controls.set(post, control);
    }
    const { parent, before, slot } = mount;
    if (control.slot !== slot) control.slot = slot;
    if (control.parentNode !== parent || control.nextElementSibling !== before) {
      parent.insertBefore(control, before);
    }
  }

  // One pass per changed post, even when Reddit inserts a complete page of feed cards.
  const observer = new doc.defaultView.MutationObserver(records => {
    const dirty = new Set();
    for (const { target, addedNodes } of records) {
      let owner = target.closest?.(POST) || target.getRootNode().host;
      while (owner?.matches(POST)) {
        dirty.add(owner);
        owner = owner.parentElement?.closest(POST);
      }
      for (const node of addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches(POST)) dirty.add(node);
        for (const post of node.querySelectorAll(POST)) dirty.add(post);
      }
    }
    dirty.forEach(update);
  });
  observer.observe(doc, options);
  doc.querySelectorAll(POST).forEach(update);
  return observer;
}
