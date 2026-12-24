import { watchPosts } from './posts.js';
import { downloadVideo } from './feedback.js';
import css from './button.css';

const paths = {
  idle: 'M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
  busy: 'M21 12a9 9 0 1 1-9-9',
  done: 'm4 12 5 5L20 6',
  error: 'M12 7v6m0 4h.01M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0',
};

function createControl(read) {
  const host = document.createElement('span');
  host.className = 'rvd-download';
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  const button = document.createElement('button');
  button.type = 'button';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  svg.append(path);
  button.append(svg);
  const progress = document.createElement('progress');
  progress.max = 100;
  progress.setAttribute('aria-hidden', 'true');
  root.append(style, button, progress);

  let timer;
  function state(value, label = 'Скачать видео', percent = null) {
    clearTimeout(timer);
    button.dataset.state = value;
    button.title = percent == null ? label : label + ' · ' + percent + '%';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-busy', String(value === 'busy'));
    path.setAttribute('d', paths[value] ?? paths.error);
    progress.hidden = percent == null;
    if (percent != null) progress.value = percent;
    if (value !== 'idle' && value !== 'busy') {
      timer = setTimeout(() => state('idle'), value === 'done' ? 3000 : 6000);
    }
  }
  state('idle');

  for (const type of ['pointerdown', 'mousedown', 'keydown', 'keyup']) {
    button.addEventListener(type, event => event.stopPropagation());
  }
  button.addEventListener('click', async event => {
    event.preventDefault();
    event.stopPropagation();
    if (!event.isTrusted || button.dataset.state === 'busy') return;
    await downloadVideo(read(), state);
  });
  return host;
}

// Firefox can inject a script again into the same isolated world.
globalThis.__rvdObserver ??= watchPosts(document, createControl);
