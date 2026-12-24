const MEDIA_HOSTS = new Set([
  'v.redd.it', 'packaged-media.redd.it', 'preview.redd.it', 'external-preview.redd.it',
]);

// Both DOM attributes and MPD contents are untrusted. Validate again in the background page.
export function mediaURL(value, base) {
  if (typeof value !== 'string' || !value || value.length > 8192) return null;
  const url = URL.parse(value.replaceAll('&amp;', '&'), base);
  if (!url || url.protocol !== 'https:' || url.port || url.username || url.password ||
      !MEDIA_HOSTS.has(url.hostname)) return null;
  url.hash = '';
  return url;
}

function videoId(url) {
  if (url.hostname !== 'v.redd.it' && url.hostname !== 'packaged-media.redd.it') return null;
  return /^\/([a-z0-9]{4,64})(?:\/|$)/i.exec(url.pathname)?.[1];
}

function isPreview(url) {
  return url.hostname.endsWith('preview.redd.it') &&
    (/\.mp4$/i.test(url.pathname) || url.searchParams.get('format') === 'mp4');
}

export function isVideoURL(value) {
  const url = mediaURL(value);
  return !!url && (!!videoId(url) || isPreview(url));
}

// Player metadata varies between old and new posts, including nested playback variants.
export function collectURLs(data, result, depth = 0) {
  if (depth > 8 || result.size >= 50) return;
  if (typeof data === 'string') {
    if (isVideoURL(data)) result.add(data);
  } else if (data && typeof data === 'object') {
    for (const child of Object.values(data)) collectURLs(child, result, depth + 1);
  }
}

export function selectMedia(values) {
  const urls = values.map(value => mediaURL(value)).filter(Boolean);
  const id = urls.map(videoId).find(Boolean);
  if (!id) {
    const preview = urls.find(isPreview);
    return preview && { direct: preview.href, manifests: [] };
  }

  const matching = urls.filter(url => videoId(url) === id);
  const root = 'https://v.redd.it/' + id + '/';
  const manifests = new Set([root + 'DASHPlaylist.mpd?f=hd']);
  for (const url of matching) {
    if (/\.mpd$/i.test(url.pathname)) manifests.add(url.href);
  }
  manifests.add(root + 'DASHPlaylist.mpd');

  const files = matching.filter(url => /\.mp4$/i.test(url.pathname));
  const audio = files.find(url => /audio/i.test(url.pathname));
  const videos = files.filter(url => !/audio/i.test(url.pathname));
  const direct = videos.find(url => url.hostname === 'packaged-media.redd.it') ?? videos[0];
  return { manifests: [...manifests], direct: direct?.href, audio: audio?.href };
}

export function filename(title, postId) {
  const clean = String(title || '').normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^\.+/, '').trim();
  // Keep the entire component below common filesystem limits, even for emoji.
  const encoder = new TextEncoder();
  let name = '';
  for (const char of clean) {
    if (encoder.encode(name + char).length > 170) break;
    name += char;
  }
  name = name.replace(/[. ]+$/, '') || 'Reddit';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) name = '_' + name;
  const suffix = /^[a-z0-9]{3,16}$/i.test(postId || '') ? ' [' + postId + ']' : '';
  return name + suffix + '.mp4';
}
