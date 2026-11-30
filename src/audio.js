// Audio conversion for WhatsApp voice notes, using ffmpeg.
// WhatsApp sends voice notes as OGG/Opus; Gnani speech-to-text wants 16 kHz mono WAV.
// Gnani replies as WAV; WhatsApp only shows a voice-note bubble for OGG/Opus.
import { spawn } from "node:child_process";

const FFMPEG = "ffmpeg";
let available;

export function hasFfmpeg() {
  if (available === undefined) {
    available = new Promise((resolve) => {
      const p = spawn(FFMPEG, ["-version"], { stdio: "ignore" });
      p.on("error", () => resolve(false));
      p.on("close", (code) => resolve(code === 0));
    });
  }
  return available;
}

function run(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", ...args, "pipe:1"]);
    const out = [];
    const err = [];
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => err.push(d));
    p.on("error", reject);
    p.on("close", (code) =>
      code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`ffmpeg: ${Buffer.concat(err).toString().trim().slice(0, 200)}`)));
    p.stdin.on("error", () => {}); // ffmpeg may close stdin early on bad input; the exit code reports it
    p.stdin.end(input);
  });
}

// A WAV header written by hand: ffmpeg can't go back and fill in sizes when writing to a pipe.
function wav(pcm, rate = 16000) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16); // fmt chunk size
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); // bytes per second
  h.writeUInt16LE(2, 32); // block align
  h.writeUInt16LE(16, 34); // bits per sample
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** Any audio ffmpeg can read (OGG/Opus, WebM, MP3, WAV) → 16 kHz mono WAV for speech-to-text. */
export async function toWav16k(input) {
  return wav(await run(["-ac", "1", "-ar", "16000", "-f", "s16le", "-acodec", "pcm_s16le"], input));
}

/** WAV (or any audio) → OGG/Opus mono, the format WhatsApp plays as a voice note. */
export function toVoiceNote(input) {
  return run(["-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "24k", "-application", "voip", "-f", "ogg"], input);
}
