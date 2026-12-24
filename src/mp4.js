import {
  BlobSource, BufferTarget, EncodedAudioPacketSource, EncodedPacketSink, EncodedVideoPacketSource,
  Input, MP4, Mp4OutputFormat, Output,
} from 'mediabunny';

function open(blob) {
  return new Input({ formats: [MP4], source: new BlobSource(blob) });
}

async function copyPackets(track, source) {
  const decoderConfig = await track.getDecoderConfig();
  let first = true;
  for await (const packet of new EncodedPacketSink(track).packets()) {
    await source.add(packet, first ? { decoderConfig } : undefined);
    first = false;
  }
  if (first) throw new Error('Пустая дорожка MP4.');
  source.close();
}

export async function hasAudio(blob) {
  const input = open(blob);
  try {
    return !!await input.getPrimaryAudioTrack();
  } finally {
    input.dispose();
  }
}

// Copy compressed packets in decode order, preserving timestamps, rotation and original quality.
export async function mux(videoBlob, audioBlob) {
  const image = open(videoBlob);
  const sound = open(audioBlob);
  try {
    const video = await image.getPrimaryVideoTrack();
    const audio = await sound.getPrimaryAudioTrack();
    if (!video || !audio) throw new Error('Дорожка MP4 не найдена.');
    const videoSource = new EncodedVideoPacketSource(await video.getCodec());
    const audioSource = new EncodedAudioPacketSource(await audio.getCodec());
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target });
    output.addVideoTrack(videoSource, { rotation: await video.getRotation() });
    output.addAudioTrack(audioSource);
    await output.start();
    await Promise.all([copyPackets(video, videoSource), copyPackets(audio, audioSource)]);
    await output.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    image.dispose();
    sound.dispose();
  }
}
