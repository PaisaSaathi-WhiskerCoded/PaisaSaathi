// Voice layer: Gnani when the server has a key, the browser's built-in voice otherwise.
import { WavRecorder } from "./recorder.js";

const BrowserSR = window.SpeechRecognition || window.webkitSpeechRecognition;

export function createVoice({ useGnani, lang = "hi", onStatus = () => {} }) {
  let gnaniOn = useGnani;
  const locale = () => `${lang === "hn" ? "hi" : lang}-IN`; // "hi" -> "hi-IN"; Hinglish is spoken Hindi
  const recorder = new WavRecorder();

  // Falls back to the browser for the rest of the session if Gnani fails.
  function dropToBrowser(reason) {
    if (!gnaniOn) return;
    gnaniOn = false;
    onStatus(`${reason}. Using browser voice instead.`);
  }

  async function gnaniListen({ onListening, waitForStop }) {
    await recorder.start();
    onListening();
    await waitForStop(recorder);
    const { blob, seconds } = await recorder.stop();
    if (seconds < 0.4) throw new Error("Too short, please speak again");
    const r = await fetch(`/api/stt?lang=${lang}`, { method: "POST", headers: { "Content-Type": "audio/wav" }, body: blob });
    const data = await r.json();
    if (!r.ok) {
      const err = new Error(data.error || "Speech service failed");
      err.fallback = data.fallback === "browser";
      throw err;
    }
    return { transcript: data.transcript, engine: "gnani" };
  }

  function browserListen({ onListening, registerStop }) {
    return new Promise((resolve, reject) => {
      if (!BrowserSR) return reject(new Error("Voice input needs Chrome or Edge"));
      const rec = new BrowserSR();
      rec.lang = locale();
      rec.interimResults = false;
      let heard = "";
      rec.onresult = (e) => (heard = Array.from(e.results).map((x) => x[0].transcript).join(" "));
      rec.onerror = (e) => reject(new Error(e.error === "no-speech" ? "Kuch sunai nahi diya" : `Mic error: ${e.error}`));
      rec.onend = () => (heard ? resolve({ transcript: heard.trim(), engine: "browser" }) : reject(new Error("Kuch sunai nahi diya")));
      rec.start();
      registerStop?.(() => rec.stop()); // the big "Bas" button ends listening here too
      onListening();
    });
  }

  async function listen(opts) {
    if (gnaniOn) {
      try {
        return await gnaniListen(opts);
      } catch (err) {
        if (!err.fallback) throw err;
        // The user already spoke; switch engines and ask them to repeat
        // rather than silently starting a second recording.
        dropToBrowser(err.message);
        throw new Error("Maaf kijiye, dobara boliye (please say it again)");
      }
    }
    return browserListen(opts);
  }

  async function fetchAudio(text, slow) {
    const r = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, slow, lang }),
    });
    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      throw new Error(data.error || "Voice reply failed");
    }
    return URL.createObjectURL(await r.blob());
  }

  // A tap or new request stops the current reply; speakId lets an old reply notice it was cut off.
  let speakId = 0;
  let audio = null;
  let endPlay = null;
  function stopSpeaking() {
    speakId++;
    audio?.pause();
    endPlay?.();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  const play = (url) => new Promise((resolve) => {
    audio = new Audio(url);
    endPlay = () => { URL.revokeObjectURL(url); audio = null; endPlay = null; resolve(); };
    audio.onended = audio.onerror = endPlay;
    audio.play().catch(endPlay);
  });

  async function speak(text, { slow = false } = {}) {
    stopSpeaking();
    const id = speakId;
    if (gnaniOn) {
      try {
        // Play the first sentence while the next one is generated: long replies start as fast as short ones.
        // One request at a time, since some Gnani plans allow only one active request.
        const sentences = text.split(/(?<=[.?!।])\s+/).filter(Boolean);
        let next = fetchAudio(sentences[0], slow);
        for (let i = 0; i < sentences.length; i++) {
          const url = await next;
          if (id !== speakId) return URL.revokeObjectURL(url);
          next = i + 1 < sentences.length ? fetchAudio(sentences[i + 1], slow) : null;
          await play(url);
          if (id !== speakId) return;
        }
        return;
      } catch (err) {
        dropToBrowser(err.message);
      }
    }
    if (!("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = locale();
    u.rate = slow ? 0.75 : 0.9; // a little slower for older listeners
    const voice = speechSynthesis.getVoices().find((v) => v.lang === locale());
    if (voice) u.voice = voice;
    await new Promise((resolve) => {
      u.onend = u.onerror = resolve;
      speechSynthesis.speak(u);
    });
  }

  return { listen, speak, stopSpeaking, setLang: (l) => (lang = l), get engine() { return gnaniOn ? "gnani" : "browser"; } };
}
