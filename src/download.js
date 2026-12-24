import { collectURLs, selectMedia, mediaURL } from './media.js';
import { parseManifest } from './dash.js';
import { hasAudio, mux } from './mp4.js';

async function request(url, timeout = 15000) {
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
  });
  if (response.status !== 200) throw new Error('HTTP ' + response.status);
  return response;
}

async function fromPost(id) {
  if (!/^[a-z0-9]{3,16}$/i.test(id || '')) return;
  const response = await request('https://www.reddit.com/comments/' + id + '.json?raw_json=1&limit=1');
  const data = (await response.json())?.[0]?.data?.children?.[0]?.data;
  const urls = new Set();
  for (const post of [data, data?.crosspost_parent_list?.[0]]) {
    if (!post) continue;
    collectURLs([
      post.secure_media?.reddit_video, post.media?.reddit_video, post.url_overridden_by_dest,
      post.url, post.preview?.reddit_video_preview, post.preview?.images?.[0]?.variants?.mp4?.source,
    ], urls);
  }
  return selectMedia([...urls]);
}

async function getTracks(manifests) {
  for (const url of manifests) {
    try {
      const response = await request(url);
      return parseManifest(await response.text(), url);
    } catch {
      // Some posts only support the original playlist without the HD parameter.
    }
  }
}

// Report actual bytes across both responses. A missing length means indeterminate progress.
function transfer(report, count, stage) {
  const sizes = Array(count).fill(0);
  const bytes = Array(count).fill(0);
  let previous;
  return index => (received, total) => {
    sizes[index] = total;
    bytes[index] = received;
    const sum = values => values.reduce((a, b) => a + b, 0);
    const percent = sizes.every(size => size > 0)
      ? Math.min(100, Math.floor(100 * sum(bytes) / sum(sizes))) : null;
    if (percent !== previous) report(stage, percent);
    previous = percent;
  };
}

async function readFile(response, progress) {
  const size = Number(response.headers.get('content-length'));
  if (!response.body || !(size > 0) || response.headers.has('content-encoding')) {
    progress(0, 0);
    return response.blob();
  }
  let received = 0;
  progress(0, size);
  const stream = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      received += chunk.byteLength;
      progress(received, size);
      controller.enqueue(chunk);
    },
  }));
  return new Response(stream, { headers: { 'Content-Type': 'video/mp4' } }).blob();
}

async function firstFile(urls, progress) {
  for (const url of new Set(urls)) {
    if (!mediaURL(url)) continue;
    try {
      const response = await request(url, 240000);
      const blob = await readFile(response, progress);
      // CDN errors and login pages can have HTTP status 200. Never save them as video.
      if (await blob.slice(4, 8).text() === 'ftyp') return blob;
    } catch {
      // A stale top-quality representation need not prevent saving another quality.
    }
  }
}

function audioAlternatives(direct) {
  const url = new URL(direct);
  const prefix = /\/(DASH|CMAF)_\d+\.mp4$/i.exec(url.pathname)?.[1];
  if (!prefix || url.hostname !== 'v.redd.it') return [];
  return ['AUDIO_128.mp4', 'AUDIO_64.mp4', 'audio.mp4'].map(file => new URL(prefix + '_' + file, url).href);
}

export async function prepareVideo({ id, urls }, report = () => {}) {
  let media = selectMedia(urls);
  const tried = media?.manifests ?? [];
  let tracks = await getTracks(tried);
  if (!tracks && !media?.direct) {
    try {
      media = await fromPost(id);
    } catch {
      throw new Error('Не удалось получить данные поста. Откройте его и повторите попытку.');
    }
    if (!media) throw new Error('Не найдено видео на серверах Reddit.');
    tracks = await getTracks(media.manifests.filter(url => !tried.includes(url)));
  }

  const separate = !!tracks?.audio.length;
  const progress = transfer(report, separate ? 2 : 1, 'download');
  const [video, sound] = await Promise.all([
    firstFile(tracks ? [...tracks.video, media.direct] : [media.direct], progress(0)),
    separate ? firstFile(tracks.audio, progress(1)) : undefined,
  ]);
  if (!video) throw new Error('Видео недоступно. Обновите страницу и повторите попытку.');

  let audio = sound;
  if (!tracks) {
    if (await hasAudio(video)) return { blob: video };
    const audioURLs = media.audio ? [media.audio] : audioAlternatives(media.direct);
    if (!audioURLs.length) return { blob: video };
    audio = await firstFile(audioURLs, transfer(report, 1, 'audio')(0));
  } else if (!separate) {
    return { blob: video };
  }
  if (!audio) {
    if (!tracks && !media.audio) return { blob: video, warning: 'Видео сохранено. Звуковую дорожку найти не удалось.' };
    throw new Error('Не удалось загрузить звук. Повторите попытку.');
  }
  report('merge', null);
  try {
    return { blob: await mux(video, audio) };
  } catch {
    throw new Error('Не удалось объединить видео и звук в MP4.');
  }
}

// A tiny blob can finish before downloads.download resolves, so also check its initial state.
function waitUntilSaved(downloads, id) {
  return new Promise((resolve, reject) => {
    function finish(state) {
      if (state === 'in_progress') return;
      downloads.onChanged.removeListener(changed);
      if (state === 'complete') resolve();
      else reject(new Error('Загрузка прервана.'));
    }
    function changed(delta) {
      if (delta.id === id && delta.state) finish(delta.state.current);
    }
    downloads.onChanged.addListener(changed);
    downloads.search({ id }).then(items => finish(items[0]?.state), () => finish('interrupted'));
  });
}

export async function saveBlob(downloads, blob, filename, incognito) {
  const url = URL.createObjectURL(blob);
  try {
    const id = await downloads.download({ url, filename, conflictAction: 'uniquify', incognito });
    await waitUntilSaved(downloads, id);
  } finally {
    URL.revokeObjectURL(url);
  }
}
