// AAC-LC with one ADTS header per packet, the format accepted by the chat.
// https://www.w3.org/TR/webcodecs-aac-codec-registration/
type Aac = AudioEncoderConfig & { aac: { format: 'adts' } };
const profiles: Aac[] = [[24000, 48000], [48000, 96000], [44100, 96000], [48000, 64000]].map(([sampleRate, bitrate]) =>
  ({ codec: 'mp4a.40.2', numberOfChannels: 1, sampleRate, bitrate, aac: { format: 'adts' } }));
async function choose() {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined' || typeof OfflineAudioContext === 'undefined') return;
  for (const config of profiles) {
    try { if ((await AudioEncoder.isConfigSupported(config)).supported) return config; }
    catch { /* This platform lacks the requested codec or sample rate. */ }
  }
}

let available: ReturnType<typeof choose> | undefined;
export function voiceFormat() { return available ??= choose(); }

export async function encodeVoice(clip: Blob) {
  const config = await voiceFormat();
  if (!config) throw new Error('Este navegador não tem o codificador AAC necessário para enviar áudio.');
  const sampleRate = config.sampleRate;
  const decoder = new OfflineAudioContext(1, sampleRate, sampleRate);
  const decoded = await decoder.decodeAudioData(await clip.arrayBuffer());
  if (decoded.duration <= 0 || decoded.duration > 65) throw new Error('Grave uma mensagem de até um minuto.');
  const length = Math.min(decoded.length, sampleRate * 60);
  const context = new OfflineAudioContext(1, length, sampleRate);
  const source = context.createBufferSource();
  source.buffer = decoded;
  source.connect(context.destination);
  source.start();
  const samples = (await context.startRendering()).getChannelData(0);
  const packets: Uint8Array<ArrayBuffer>[] = [];
  let failure: Error | undefined;
  const encoder = new AudioEncoder({
    output(chunk) {
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      packets.push(bytes);
    },
    error(error) { failure = error; },
  });
  try {
    encoder.configure(config);
    const stride = 4096;
    for (let i = 0; i < samples.length; i += stride) {
      const data = samples.subarray(i, i + stride);
      const frame = new AudioData({ format: 'f32', sampleRate, numberOfChannels: 1, numberOfFrames: data.length,
        timestamp: Math.round(i * 1000000 / sampleRate), data });
      try { encoder.encode(frame); } finally { frame.close(); }
      if (failure) throw failure;
    }
    await encoder.flush();
    if (failure || !packets.length) throw failure || new Error('O áudio está vazio.');
    return new Blob(packets, { type: 'audio/aac' });
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}
