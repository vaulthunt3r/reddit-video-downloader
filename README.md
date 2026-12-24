# <img src="src/icon.svg" width="34" height="34" alt=""> Reddit Video Downloader

**One click. One MP4.** Save a Reddit video with its sound, straight from the post in Firefox.

**[Download the Mozilla-signed XPI · v1.1.0](https://github.com/vaulthunt3r/reddit-video-downloader/releases/download/v1.1.0/Reddit-Video-Downloader-v1.1.0-signed.xpi)** · [Release notes](https://github.com/vaulthunt3r/reddit-video-downloader/releases/tag/v1.1.0) · [Русская инструкция](README.ru.md)

[![An animated walkthrough showing the download arrow, progress and saved MP4](docs/media/demo.gif)](https://github.com/vaulthunt3r/reddit-video-downloader/releases/download/v1.1.0/Reddit-Video-Downloader-en.mp4)

**14-second illustrated demo** · [English MP4](https://github.com/vaulthunt3r/reddit-video-downloader/releases/download/v1.1.0/Reddit-Video-Downloader-en.mp4) · [Видео на русском](https://github.com/vaulthunt3r/reddit-video-downloader/releases/download/v1.1.0/Reddit-Video-Downloader-ru.mp4)

## Try it

1. Open the [signed extension](https://github.com/vaulthunt3r/reddit-video-downloader/releases/download/v1.1.0/Reddit-Video-Downloader-v1.1.0-signed.xpi) in **Firefox desktop 140+**. If Firefox saves the file, open `about:addons`, click the gear and choose **Install Add-on From File…**.
2. Refresh Reddit. In the feed or on an open video post, click the **down arrow next to the three dots**. The tooltip reads “Скачать видео”. You can leave the video paused.
3. Watch the progress bar. The green check and “Видео сохранено” appear when Firefox confirms the file was saved. Open Downloads to play it.

## Why the sound stays with the video

Reddit often serves video and audio as separate files. The extension picks the highest available resolution and audio bitrate, fetches both tracks in parallel and puts them in one MP4 in Firefox. It copies the compressed media directly, so the video keeps its original quality and skips a full re-encode.

- **Stay in the feed.** The arrow follows newly loaded posts and stays out of the Recent Posts sidebar.
- **See what is happening.** Each download has its own progress, merge and save status. When the server omits the size, the bar moves without a percentage.
- **Keep it local.** Only the selected post's media and metadata are requested from Reddit. No converter website, analytics or additional software is needed. [Privacy and permissions](PRIVACY.md)

The extension supports Reddit-hosted video in the modern desktop interface. Silent posts stay silent. External players such as YouTube and RedGIFs, live streams and old.reddit.com are outside its scope. Large files can use substantial memory. The extension UI is in Russian.

## Build and test

Use Node.js 24.19 and npm 12. From the repository root, run

```sh
npm ci --include=dev --include=optional --ignore-scripts
npm run check
npm run test:firefox
```

`npm run check` builds the unsigned extension, runs Mozilla's linter and tests the post controls, progress, filenames and media pipeline. The media test uses FFmpeg with libx264 and ffprobe. The Firefox test uses those tools and a disposable headless browser profile with a local test page. Set `FIREFOX_BINARY` if necessary.

For development, load `dist/firefox/manifest.json` at `about:debugging#/runtime/this-firefox`. The release XPI is signed separately by Mozilla. The release is self-distributed, so check [Releases](https://github.com/vaulthunt3r/reddit-video-downloader/releases) for updates.

[Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Demo source](promo/README.md) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

An independent project by [vaulthunt3r](https://github.com/vaulthunt3r). Reddit and Mozilla have no affiliation with this project.
