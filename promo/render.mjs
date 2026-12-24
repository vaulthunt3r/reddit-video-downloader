import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { landscape } from './landscape.js';

// An illustrated walkthrough with a fictional post. Render from the repository root.
const { createCanvas, Path2D } = createRequire(import.meta.url)('@napi-rs/canvas');
const ru = process.argv[2] === 'ru';
const preview = process.argv.includes('--preview');
const width = preview ? 960 : 1600;
const canvas = createCanvas(width, width * 9 / 16);
const c = canvas.getContext('2d');
const out = 'dist/promo';
mkdirSync(out, { recursive: true });
const orange = '#e33d09', ink = '#141b21', white = '#f8f9fa', gray = '#475660';
const clipTitle = 'Sunrise over the valley';
const paths = Object.fromEntries([...readFileSync('src/content.js','utf8')
  .matchAll(/(idle|busy|done): '(M[^']+|m[^']+)'/g)].map(m => [m[1], new Path2D(m[2])]));
const words = ru ? [
  ['Один клик.', 'Один MP4.', 'Нажмите стрелку рядом', 'с меню поста на Reddit.'],
  ['Видео', 'со звуком.', 'Firefox объединяет дорожки', 'без перекодирования.'],
  ['Готово', 'к просмотру.', 'Откройте файл MP4', 'в загрузках Firefox.'],
] : [
  ['One click.', 'One MP4.', 'Click the arrow next to the', 'three dots on a Reddit post.'],
  ['Keep the', 'sound.', 'Firefox joins video and audio', 'locally, without re-encoding.'],
  ['Ready', 'to play.', 'Find your MP4 in Firefox', 'Downloads.'],
];
const clamp = n => Math.min(1, Math.max(0, n));
const ease = n => (1 - Math.cos(Math.PI * clamp(n))) / 2;
const fade = (t, start, length) => ease((t - start) / length);
function text(value, x, y, size, weight, color, align = 'left') {
  c.font = weight + ' ' + size + 'px "Segoe UI", sans-serif';
  c.textAlign = align;
  c.fillStyle = color;
  c.fillText(value, x, y);
}
function rect(x, y, w, h, r, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function disc(x, y, r, fill) {
  c.fillStyle = fill;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
}
function line(path, color, w) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineJoin = c.lineCap = 'round';
  c.stroke(typeof path === 'string' ? new Path2D(path) : path);
}
function shadow(blur, dy, color) {
  c.shadowBlur = blur * width / 1600;
  c.shadowOffsetY = dy * width / 1600;
  c.shadowColor = color;
}
function mark(x, y, r) {
  c.save();
  c.translate(x, y);
  c.scale(r / 48, r / 48);
  rect(0, 0, 48, 48, 14, orange);
  line('M24 10v19m-8-8 8 8 8-8M12 30v4a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3v-4', '#fff', 3.5);
  c.restore();
}
function heading(t) {
  mark(88, 109, 60);
  text('Reddit Video Downloader', 166, 137, 29, 700, ink);
  text(ru ? 'для Firefox' : 'for Firefox', 166, 167, 23, 500, gray);
  const idx = t < 3.8 ? 0 : t < 8.55 ? 1 : 2;
  const enter = [0, 3.8, 8.55][idx], leave = [3.8, 8.55, 14][idx];
  const visibility = (idx === 0 ? 1 : fade(t, enter, .36)) * (1 - fade(t, leave - .24, .24));
  c.save();
  c.globalAlpha *= visibility;
  c.translate(0, (1 - visibility) * 14);
  const [a,b,d,e] = words[idx];
  const size = ru ? [92, 93, 78][idx] : 109;
  c.letterSpacing = '-3px';
  text(a, 84, 345, size, 800, ink);
  text(b, 84, 345 + size * 1.03, size, 800, orange);
  c.letterSpacing = '0px';
  text(d, 90, 537, 32, 400, gray);
  text(e, 90, 582, 32, 400, gray);
  c.restore();
  for (let i = 0; i < 3; i++) {
    const x = 90 + 66 * i;
    rect(x, 771, 54, 6, 3, '#d5d4cf');
    const v = clamp((t - [0, 3.8, 8.55][i]) / [3.8, 4.75, 3.2][i]);
    if (v > 0) rect(x, 771, 54 * v, 6, 3, orange);
  }
}
function player(t) {
  c.save();
  c.translate(30, 146);
  c.beginPath(); c.roundRect(0, 0, 800, 450, 17); c.clip();
  landscape(c, t);
  const g = c.createLinearGradient(0, 342, 0, 450);
  g.addColorStop(0, '#00000000');
  g.addColorStop(1, '#000000a8');
  c.fillStyle = g; c.fillRect(0, 342, 800, 108);
  rect(22, 384, 756, 4, 2, '#ffffff55');
  rect(22, 384, 756 * (t + 2) / 34, 4, 2, '#ff5c20');
  disc(22 + 756 * (t + 2) / 34, 386, 6, '#fff');
  rect(28, 407, 6, 19, 1, '#fff'); rect(39, 407, 6, 19, 1, '#fff');
  text('0:' + String(Math.floor(t + 2)).padStart(2, '0') + '  /  0:34', 67, 424, 20, 600, '#fff');
  line('M692 412h6l9-7v23l-9-7h-6z M713 410q6 6 0 12 M718 405q11 11 0 22', white, 2.6);
  line('M756 413v-7h7 M770 406h7v7 M756 420v7h7 M770 427h7v-7', white, 2.6);
  c.restore();
}
function post(t) {
  const hover = fade(t, 1.9, .22) * (1 - fade(t, 3.42, .36));
  const clicked = t >= 3.3, done = t >= 8.55;
  const pct = clamp((t - 3.68) / 3.56);
  c.save(); shadow(52, 22, '#32170440'); rect(0, 0, 860, 690, 32, '#141719'); c.restore();
  disc(55, 54, 25, '#456682');
  line('M37 62l12-17 8 10 5-7 10 14z', white, 2.4);
  disc(65, 42, 3.4, '#ffca6a');
  text('r/ValleyViews', 93, 62, 23, 700, white);
  text('·  2h ago', 254, 62, 21, 400, '#acb7bb');
  text(clipTitle, 30, 119, 33, 600, white);
  player(t);
  c.save();
  c.translate(738, 54);
  if (hover) disc(0, 0, 30, 'rgba(255,255,255,' + hover * .15 + ')');
  if (t < 3.8) {
    c.save();
    const ripple = ((t + .18) % 1.12) / 1.12;
    c.globalAlpha *= (1 - ripple) * .9 * (1 - fade(t, 3.35, .42));
    c.beginPath(); c.arc(0, 0, 23 + 25 * ripple, 0, Math.PI * 2);
    c.strokeStyle = '#ff7135'; c.lineWidth = 3; c.stroke(); c.restore();
  }
  c.save();
  if (clicked && !done) c.rotate((t - 3.3) * Math.PI * 2.4);
  c.scale(1.64, 1.64); c.translate(-12, -12);
  line(done ? paths.done : clicked ? paths.busy : paths.idle, done ? '#55dba5' : clicked ? '#ff6721' : white, 1.95);
  c.restore();
  if (pct > 0 && pct < 1) {
    rect(-22, 25, 44, 4, 2, '#ffffff26');
    rect(-22, 25, 44 * pct, 4, 2, '#ff6429');
  }
  c.restore();
  for (const x of [790, 802, 814]) disc(x, 54, 3.1, white);
  for (const [x,w] of [[30,151],[194,106],[315,54],[382,129]]) rect(x, 616, w, 52, 27, '#2b3438');
  line('M48 643l10-11 10 11h-6v9h-8v-9z M145 641l10 11 10-11h-6v-9h-8v9z', white, 2);
  text('1.2K', 83, 650, 21, 600, white);
  line('M220 633a10 10 0 1 1-4 19l-6 2 2-6a10 10 0 0 1 8-15z', white, 2.1);
  text('46', 246, 650, 21, 600, white);
  line('M336 647l-2 8 8-4 8 4-2-8 M342 630a9 9 0 1 1-0.1 0', white, 2);
  line('M400 651q1-14 13-15v-6l13 11-13 10v-6q-7-1-13 6z', white, 2.1);
  text('Share', 438, 649, 20, 600, white);
  if (t > 2.27 && t < 3.3) {
    c.save(); c.globalAlpha *= fade(t, 2.27, .15);
    rect(607, 96, 209, 48, 10, '#f7f7f7');
    text('Скачать видео', 711, 128, 22, 600, ink, 'center');
    c.restore();
  }
  if (clicked) {
    c.save();
    const v = fade(t, 3.3, .32);
    c.globalAlpha *= v;
    c.translate(182, (done ? 543 : 522) + (1 - v) * 34);
    shadow(26, 10, '#00000055');
    rect(0, 0, 496, done ? 112 : 134, 22, '#22262a');
    shadow(0, 0, 'transparent');
    c.strokeStyle = '#505860'; c.lineWidth = 1.3; c.stroke();
    const stage = t < 3.68 ? 'Подготовка видео…' : t < 7.24 ? 'Скачивание видео' :
      t < 8.07 ? 'Объединяем видео и звук…' : 'Сохраняем файл…';
    if (done) line('M28 38l8 8 16-17', '#63e0ab', 4.3);
    text(done ? 'Видео сохранено' : stage, done ? 67 : 27, 47, 26, 600, white);
    text(clipTitle, 27, 83, 22, 400, '#c5cbd0');
    if (!done) {
      rect(27, 102, 442, 7, 4, '#454a4e');
      if (pct > 0 && pct < 1) {
        text(Math.floor(100 * pct) + '%', 469, 47, 24, 600, '#ff956c', 'right');
        rect(27, 102, 442 * pct, 7, 4, '#ff7040');
      } else rect(27 + 280 * ease((t % .85) / .85), 102, 162, 7, 4, '#ff7040');
    }
    c.restore();
  }
  if (t < 4.2) {
    const travel = fade(t, .8, 1.38);
    const press = 1 - .22 * (1 - Math.abs(clamp((t - 3.2) / .24) * 2 - 1));
    c.save();
    c.translate(464 + 281 * travel + 74 * fade(t, 3.48, .67),
      368 - 306 * travel - Math.sin(travel * Math.PI) * 45 + 92 * fade(t, 3.48, .67));
    c.globalAlpha *= fade(t, .72, .4) * (1 - fade(t, 3.62, .4));
    c.scale(press, press);
    const cursor = new Path2D('M0 0L5 45 16 34 25 52 34 47 25 30 41 28Z');
    c.fillStyle = '#fff'; shadow(7, 2, '#00000068'); c.fill(cursor); line(cursor, '#181c22', 2.5);
    c.restore();
  }
}
function render(t) {
  c.save();
  c.scale(width / 1600, width / 1600);
  c.fillStyle = '#faf8f4'; c.fillRect(0, 0, 1600, 900);
  const glow = c.createRadialGradient(1335, 720, 40, 1335, 720, 945);
  glow.addColorStop(0, '#ffad77'); glow.addColorStop(.48, '#ffdcc3'); glow.addColorStop(1, '#faf8f4');
  c.fillStyle = glow; c.fillRect(0, 0, 1600, 900);
  const end = fade(t, 11.38, .55);
  c.save();
  c.globalAlpha = 1 - end;
  c.translate(-60 * end, 0);
  heading(t);
  c.restore();
  c.save();
  c.globalAlpha = 1 - end;
  c.translate(658 + 72 * end, 105);
  const zoom = 1 + .06 * fade(t, 1.2, 1.1) * (1 - fade(t, 3.36, .85));
  c.translate(736, 54); c.scale(zoom, zoom); c.translate(-736, -54);
  if (end < 1) post(t);
  c.restore();
  if (end) {
    c.save(); c.globalAlpha = end;
    c.translate(0, 30 * (1 - end));
    mark(734, 200, 132);
    c.letterSpacing = '-2.5px';
    text('Reddit Video Downloader', 800, 463, 82, 800, ink, 'center');
    c.letterSpacing = '0px';
    text(ru ? 'Скачайте расширение для Firefox' : 'Get the Firefox extension', 800, 554, 44, 600, orange, 'center');
    text('github.com/vaulthunt3r/reddit-video-downloader', 800, 662, 30, 500, gray, 'center');
    c.restore();
  }
  c.restore();
}
const lang = ru ? 'ru' : 'en';
if (preview) {
  for (const t of [2.6, 5.8, 9.4, 12.5]) {
    render(t);
    writeFileSync(out + '/frame-' + lang + '-' + t + '.png', canvas.toBuffer('image/png'));
  }
} else {
  const ff = spawn('ffmpeg', ['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba',
    '-s','1600x900','-framerate','30','-i','pipe:0','-an','-pix_fmt','yuv420p','-c:v','libx264',
    '-threads','4','-preset','fast','-crf','17','-movflags','+faststart',out + '/Reddit-Video-Downloader-' + lang + '.mp4'],
    { stdio: ['pipe','ignore','inherit'], windowsHide: true });
  const exit = once(ff,'close');
  for (let n = 0; n < 420; n++) {
    render(n / 30);
    if (!ff.stdin.write(canvas.data())) await once(ff.stdin, 'drain');
  }
  ff.stdin.end();
  const [status] = await exit;
  if (status !== 0) throw new Error('ffmpeg exited with ' + status);
}
