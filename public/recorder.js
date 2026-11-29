// Records the microphone and returns a 16 kHz mono 16-bit WAV Blob.
// Gnani accepts WAV/MP3/OGG/FLAC/AAC/M4A but not WebM (Chrome's MediaRecorder default),
// so we capture raw samples and build the WAV ourselves.

const TARGET_RATE = 16000;
export const MAX_SECONDS = 25; // Gnani rejects audio longer than 30 s

export class WavRecorder {
  constructor() {
    this.chunks = [];
    this.stream = null;
    this.ctx = null;
    this.node = null;
    this.source = null;
    this.timer = null;
    this.onAutoStop = null;
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    this.ctx = new AudioContext();
    this.source = this.ctx.createMediaStreamSource(this.stream);
    // ScriptProcessorNode is deprecated but works in every browser without a separate worklet file.
    this.node = this.ctx.createScriptProcessor(4096, 1, 1);
    this.chunks = [];
    this.node.onaudioprocess = (e) => this.chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    this.source.connect(this.node);
    this.node.connect(this.ctx.destination);
    this.timer = setTimeout(() => this.onAutoStop?.(), MAX_SECONDS * 1000);
  }

  async stop() {
    clearTimeout(this.timer);
    this.node?.disconnect();
    this.source?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    const rate = this.ctx?.sampleRate || 48000;
    await this.ctx?.close();
    const result = toWav(merge(this.chunks), rate);
    this.chunks = [];
    return result;
  }
}

// Exported so the WAV path can be checked without a microphone.
export function toWav(samples, fromRate) {
  const out = downsample(samples, fromRate, TARGET_RATE);
  return { blob: encodeWav(out, TARGET_RATE), seconds: out.length / TARGET_RATE };
}

function merge(chunks) {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

// Averages neighbouring samples, which also acts as a simple low-pass filter.
function downsample(input, fromRate, toRate) {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), input.length);
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

function encodeWav(samples, rate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true); // PCM chunk size
  v.setUint16(20, 1, true); // PCM format
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); // byte rate
  v.setUint16(32, 2, true); // block align
  v.setUint16(34, 16, true); // bits per sample
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}
