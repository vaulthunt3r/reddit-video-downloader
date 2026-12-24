import css from './feedback.css';

const labels = {
  download: 'Скачивание видео',
  audio: 'Скачивание звука',
  merge: 'Объединяем видео и звук…',
  save: 'Сохраняем файл…',
};

let stack;
function makeNotice(title) {
  // Keep the notice visible if Reddit unloads the original post during scrolling.
  if (!stack?.isConnected) {
    const host = document.createElement('div');
    host.className = 'rvd-notices';
    stack = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = css;
    stack.append(style);
    document.body.append(host);
  }
  const item = document.createElement('div');
  const status = document.createElement('strong');
  status.setAttribute('role', 'status');
  const amount = document.createElement('span');
  const name = document.createElement('small');
  name.textContent = title || '';
  const bar = document.createElement('progress');
  bar.max = 100;
  item.append(status, amount, name, bar);
  stack.append(item);

  return (state, label, percent) => {
    item.dataset.state = state;
    if (status.textContent !== label) status.textContent = label;
    amount.textContent = percent == null ? '' : percent + '%';
    bar.setAttribute('aria-label', label);
    if (percent == null) bar.removeAttribute('value');
    else bar.value = percent;
    if (state !== 'busy') {
      bar.remove();
      setTimeout(() => {
        item.remove();
        if (!stack.querySelector('div')) stack.host.remove();
      }, state === 'done' ? 3000 : 6000);
    }
  };
}

export async function downloadVideo(post, updateButton) {
  const requestId = crypto.randomUUID();
  const notify = makeNotice(post.title);
  function update(state, label, percent = null) {
    updateButton(state, label, percent);
    notify(state, label, percent);
  }
  function onMessage(message) {
    if (message?.type === 'video-progress' && message.requestId === requestId) {
      update('busy', labels[message.stage], message.percent);
    }
  }
  update('busy', 'Подготовка видео…');
  browser.runtime.onMessage.addListener(onMessage);
  try {
    const result = await browser.runtime.sendMessage({ type: 'download-video', requestId, post });
    if (!result.ok) update('error', result.error);
    else if (result.warning) update('warning', result.warning);
    else update('done', 'Видео сохранено');
  } catch {
    update('error', 'Расширение недоступно. Обновите страницу Reddit.');
  } finally {
    browser.runtime.onMessage.removeListener(onMessage);
  }
}
