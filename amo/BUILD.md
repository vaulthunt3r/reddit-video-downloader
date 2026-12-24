# Reddit Video Downloader {{version}} — AMO source

The AMO upload `{{addonName}}` and `{{xpiName}}` are byte-identical. The Firefox extension ID is `{{id}}`.

## Rebuild from this archive

The release was built on Windows 11 x64 using Node.js 24.19.0 and npm 12.0.2. The commands also use portable Node.js scripts. Use those tool versions in a clean environment. The AMO default Node 24.14 is older than the version required by our test dependencies.

1. Install [Node.js 24.19.0](https://nodejs.org/dist/v24.19.0/) for your platform. With nvm, run `nvm install 24.19.0` followed by `nvm use 24.19.0`.
2. Check `node --version` and `npm --version`. If needed, install [npm 12.0.2](https://www.npmjs.com/package/npm/v/12.0.2) in that Node environment with `npm install -g npm@12.0.2`.
3. Extract this archive into an empty directory. From the directory containing this README and `package-lock.json`, run the following commands.

```sh
npm ci --include=dev --include=optional --ignore-scripts --no-audit --no-fund
npm run build
```

The first command needs access to the public npm registry. Optional packages provide the native esbuild executable. The build itself runs locally. No credentials, signing keys, Firefox installation or FFmpeg installation are needed for these steps.

Compare the contents of `dist/firefox/` with the unpacked submission. The unsigned package is `dist/reddit-video-downloader-{{version}}.xpi`. The upload differs only in filename. Its SHA-256 is

```text
{{xpiHash}}
```

## Build and dependency map

- `scripts/build.js` bundles `src/content.js` and `src/background.js` with esbuild, embeds the two CSS files as strings, and copies the manifest, icon and Mediabunny license. It uses fflate to create the XPI with fixed timestamps. The JavaScript is unminified.
- [Mediabunny {{mediaVersion}}](https://www.npmjs.com/package/mediabunny/v/{{mediaVersion}}) is the only bundled third-party library. The [official npm archive](https://registry.npmjs.org/mediabunny/-/mediabunny-{{mediaVersion}}.tgz) includes TypeScript sources in `src/`. The lockfile pins the release and its integrity hash. The code in `src/mp4.js` copies compressed packets into an MP4 container. The license is MPL-2.0.
- `scripts/amo.js` and `amo/` prepare the submission files only. The files in `tests/` are optional local tests and are excluded from the XPI.
- Optional checks are `npm run lint` after building and `npm test`. The media integration test uses FFmpeg with libx264 and ffprobe. The separate `npm run test:firefox` test uses a temporary headless Firefox profile, local fixtures, FFmpeg and ffprobe.
