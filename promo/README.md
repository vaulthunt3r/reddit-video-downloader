# 14-second illustrated walkthrough

The demo uses a fictional post and original animated artwork. The cursor, download timing and UI are illustrated. They show the workflow and do not measure network performance. The short videos are silent. English and Russian titles share the Russian controls from the extension.

Use Node.js, FFmpeg with libx264, and Segoe UI or a compatible system font. From the repository root run

```sh
npm install --prefix promo --ignore-scripts
node promo/render.mjs en
node promo/render.mjs ru
```

The 1600 × 900 MP4 files go to `dist/promo/`. Add `--preview` to either render command to generate four stills. The renderer reads the control icons from `src/content.js`. The landscape is drawn by `landscape.js` and uses no external footage.

To regenerate the README preview, run

```sh
ffmpeg -y -i dist/promo/Reddit-Video-Downloader-en.mp4 -filter_complex "fps=10,scale=800:450:flags=lanczos,split[a][b];[a]palettegen=stats_mode=full:max_colors=224[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" -loop 0 docs/media/demo.gif
```
