// MediaRecorder commonly produces WebM. Both Gnani speech APIs accept PCM WAV.
export function pcmWav(samples: Float32Array, rate = 16000) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const label = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  label(0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  label(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + 2 * i, Math.max(-32768, Math.min(32767, Math.round(v * 32768))), true));
  return new Blob([buffer], { type: "audio/wav" });
}

export async function recordingWav(clip: Blob) {
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const decoded = await ctx.decodeAudioData(await clip.arrayBuffer());
  // Browser encoders can pad a capped clip with a few extra frames.
  return pcmWav(decoded.getChannelData(0).subarray(0, 30 * decoded.sampleRate), decoded.sampleRate);
}

// Validate our canonical mono PCM16 format against the actual payload length.
// Do not trust a duration, file extension or content type supplied by the client.
export function consentSeconds(data: ArrayBuffer): number | null {
  if (data.byteLength < 44 || data.byteLength % 2) return null;
  const v = new DataView(data);
  const label = (offset: number, n: number) => String.fromCharCode(...new Uint8Array(data, offset, n));
  const rate = v.getUint32(24, true);
  if (label(0, 4) !== "RIFF" || label(8, 8) !== "WAVEfmt " || label(36, 4) !== "data" ||
      v.getUint32(4, true) !== data.byteLength - 8 || v.getUint32(40, true) !== data.byteLength - 44 ||
      v.getUint32(16, true) !== 16 || v.getUint16(20, true) !== 1 || v.getUint16(22, true) !== 1 ||
      rate < 8000 || rate > 96000 || v.getUint32(28, true) !== rate * 2 ||
      v.getUint16(32, true) !== 2 || v.getUint16(34, true) !== 16) return null;
  const seconds = (data.byteLength - 44) / (rate * 2);
  return seconds >= 5 && seconds <= 30 ? seconds : null;
}
