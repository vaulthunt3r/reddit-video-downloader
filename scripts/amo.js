import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { unzipSync, zipSync } from 'fflate';

const pkg = JSON.parse(await readFile('package.json'));
const manifest = JSON.parse(await readFile('src/manifest.json'));
const { version } = manifest;
assert.equal(pkg.version, version);
const release = pkg.name + '-' + version;
const directory = join('dist', 'amo', version);
const xpi = await readFile('dist/' + release + '.xpi');
const extension = unzipSync(xpi);
assert.deepEqual(JSON.parse(Buffer.from(extension['manifest.json'])), manifest);
assert.deepEqual(Object.keys(extension).sort(), (await readdir('dist/firefox')).sort());
for (const [name, bytes] of Object.entries(extension)) {
  assert.ok((await readFile(join('dist/firefox', name))).equals(bytes), name + ' differs from the linted build');
}

const digest = data => createHash('sha256').update(data).digest('hex');
const zip = entries => zipSync(entries, { level: 9, mtime: new Date(2025, 0, 1) });
const xpiName = '01-' + release + '.xpi';
const addonName = '01-ADDON-' + release + '.zip';
const sourceName = '02-' + release + '-source.zip';
const fields = {
  version, xpiName, addonName, sourceName, id: manifest.browser_specific_settings.gecko.id,
  xpiHash: digest(xpi), mediaVersion: pkg.dependencies.mediabunny,
};
async function render(name) {
  const template = await readFile('amo/' + name, 'utf8');
  return Buffer.from(template.replace(/{{(\w+)}}/g, (_, key) => {
    assert.ok(Object.hasOwn(fields, key), 'Unknown field ' + key);
    return fields[key];
  }));
}

// Package only project sources. Never walk the checkout, home directory or dependency tree.
const source = { 'README.md': await render('BUILD.md') };
for (const file of ['package.json', 'package-lock.json', 'scripts/build.js', 'scripts/amo.js',
  'amo/BUILD.md', 'amo/START-RU.txt', 'amo/REVIEWER-NOTES.txt']) {
  source[file] = await readFile(file);
}
for (const folder of ['src', 'tests']) {
  for (const name of (await readdir(folder)).sort()) {
    if (!/^[\w.-]+\.(js|css|svg)$/.test(name) && name !== 'manifest.json') continue;
    const path = folder + '/' + name;
    source[path] = await readFile(path);
  }
}
const kit = {
  'START-RU.txt': await render('START-RU.txt'),
  [xpiName]: xpi,
  [sourceName]: zip(source),
  'REVIEWER-NOTES.txt': await render('REVIEWER-NOTES.txt'),
};
kit['SHA256SUMS.txt'] = Buffer.from(Object.entries(kit)
  .map(([name, data]) => digest(data) + '  ' + name + '\n').join(''));
await mkdir(directory, { recursive: true });
for (const [name, data] of Object.entries(kit)) await writeFile(join(directory, name), data);
const bundle = 'dist/' + release + '-amo-kit.zip';
await writeFile(bundle, zip(kit));

// The AMO file picker accepts ZIP. Use the XPI bytes directly, without a wrapper.
const upload = join(directory, 'upload');
await mkdir(upload, { recursive: true });
await writeFile(join(upload, addonName), xpi);
await writeFile(join(upload, sourceName), kit[sourceName]);
console.log('AMO upload: 1.', join(upload, addonName), '\nSource: 2.', join(upload, sourceName));
console.log('Local kit only:', bundle);
