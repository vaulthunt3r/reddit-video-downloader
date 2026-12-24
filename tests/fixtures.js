import { spawnSync } from 'node:child_process';

function run(program, args, input) {
  const result = spawnSync(program, args, { input, windowsHide: true, timeout: 12000 });
  if (result.error) throw result.error;
  if (result.status) throw new Error(result.stderr.toString());
  return result.stdout;
}

// One second of blank frames and a separate track of zero samples. No external media.
export function fragments() {
  const end = ['-movflags', 'empty_moov+default_base_moof+frag_keyframe', '-f', 'mp4', 'pipe:1'];
  const video = run('ffmpeg', [
    '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s:v', '64x48', '-r', '25',
    '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-bf', '2', '-g', '10', ...end,
  ], Buffer.alloc(64 * 48 * 1.5 * 25, 128));
  const audio = run('ffmpeg', [
    '-v', 'error', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0',
    '-vn', '-c:a', 'aac', ...end,
  ], Buffer.alloc(48000 * 2 * 2));
  return { video, audio };
}

export function probe(file) {
  return JSON.parse(run('ffprobe', [
    '-v', 'error', '-of', 'json', '-show_entries',
    'stream=codec_name,duration:packet=stream_index,data_hash', '-show_data_hash', 'sha256', '-i', 'pipe:0',
  ], file));
}
