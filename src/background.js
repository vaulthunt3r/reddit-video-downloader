import { prepareVideo, saveBlob } from './download.js';
import { filename } from './media.js';

async function download({ post, requestId }, tab) {
  function report(stage, percent) {
    if (!requestId) return;
    // Closing the Reddit tab shouldn't interrupt a download already in progress.
    browser.tabs.sendMessage(tab.id, { type: 'video-progress', requestId, stage, percent },
      { frameId: 0 }).catch(() => {});
  }
  try {
    const { blob, warning } = await prepareVideo(post, report);
    report('save', null);
    await saveBlob(browser.downloads, blob, filename(post.title, post.id), tab.incognito);
    return { ok: true, warning };
  } catch (error) {
    const message = error.message;
    return { ok: false, error: /^[А-ЯЁ]/.test(message) ? message : 'Не удалось сохранить файл. Проверьте загрузки Firefox.' };
  }
}

const matches = browser.runtime.getManifest().content_scripts[0].matches;
browser.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== 'download-video' || !sender.tab || sender.frameId !== 0) return;
  const { protocol, hostname } = new URL(sender.url);
  if (!matches.includes(protocol + '//' + hostname + '/*')) return;
  return download(message, sender.tab);
});
