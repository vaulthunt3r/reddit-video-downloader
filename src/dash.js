import { mediaURL } from './media.js';

function baseOf(node, fallback) {
  const base = [...node.children].find(child => child.localName === 'BaseURL');
  return base ? mediaURL(base.textContent.trim(), fallback)?.href : fallback;
}

export function parseManifest(xml, url) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const mpd = doc.documentElement;
  if (mpd.localName !== 'MPD') throw new Error('Некорректный манифест Reddit.');
  const video = [];
  const audio = [];
  let expectsAudio = false;
  for (const rep of doc.getElementsByTagNameNS('*', 'Representation')) {
    const set = rep.parentElement;
    const attr = key => rep.getAttribute(key) || set.getAttribute(key) || '';
    const kind = attr('contentType') || attr('mimeType').split('/')[0];
    if (kind === 'audio') expectsAudio = true;
    if (kind !== 'video' && kind !== 'audio') continue;

    // Reddit uses a complete MP4 per representation (DASH or CMAF), with byte ranges inside.
    const periodURL = baseOf(set.parentElement, baseOf(mpd, url));
    const setURL = baseOf(set, periodURL);
    const file = baseOf(rep, setURL);
    if (!file || !/\.mp4$/i.test(new URL(file).pathname)) continue;
    const track = {
      url: file,
      bandwidth: Number(attr('bandwidth')) || 0,
      pixels: (Number(attr('width')) || 1) * (Number(attr('height')) || 1),
    };
    (kind === 'video' ? video : audio).push(track);
  }
  if (!video.length || (expectsAudio && !audio.length)) {
    throw new Error('В манифесте нет доступных дорожек MP4.');
  }
  video.sort((a, b) => b.pixels - a.pixels || b.bandwidth - a.bandwidth);
  audio.sort((a, b) => b.bandwidth - a.bandwidth);
  return { video: video.map(track => track.url), audio: audio.map(track => track.url) };
}
