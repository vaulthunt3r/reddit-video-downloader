import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

const outdir = 'dist/firefox';
const files = {
  'manifest.json': await readFile('src/manifest.json'),
  'icon.svg': await readFile('src/icon.svg'),
  'LICENSE-mediabunny.txt': await readFile('node_modules/mediabunny/LICENSE'),
};
const { version } = JSON.parse(files['manifest.json']);
const result = await build({
  entryPoints: ['src/content.js', 'src/background.js'],
  target: 'firefox140',
  platform: 'browser',
  bundle: true,
  format: 'iife',
  loader: { '.css': 'text' },
  outdir,
  write: false,
});
for (const file of result.outputFiles) files[basename(file.path)] = file.contents;

await mkdir(outdir, { recursive: true });
for (const [name, data] of Object.entries(files)) await writeFile(join(outdir, name), data);

const archive = `dist/reddit-video-downloader-${version}.xpi`;
const bytes = zipSync(files, { level: 9, mtime: new Date(2025, 0, 1) });
// Firefox may keep the temporary XPI open. Leave identical builds untouched.
const previous = await readFile(archive).catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
if (!previous?.equals(bytes)) await writeFile(archive, bytes);
console.log(`Готово: ${outdir}/manifest.json, ${archive}`);
