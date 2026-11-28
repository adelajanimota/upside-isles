// The isle's voice: a short spoken line when a shard is found, built from the browser's own speech
// synthesis. No audio file and no request is involved, and a browser without the API simply stays
// quiet. The mute choice is kept for the next visit.
import { VOICE_KEY } from './config.js';

export function createVoice() {
  const available = typeof window !== 'undefined'
    && 'speechSynthesis' in window
    && 'SpeechSynthesisUtterance' in window;
  let muted = false;
  try {
    muted = window.localStorage.getItem(VOICE_KEY) === '1';
  } catch {
    muted = false;
  }

  function say(text) {
    if (!available || muted || !text) return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const line = new window.SpeechSynthesisUtterance(text);
      line.rate = 1.03;
      line.pitch = 0.92;
      line.volume = 0.72;
      synth.speak(line);
    } catch {
      // A refused utterance is silence, not a crash.
    }
  }

  function toggle() {
    muted = !muted;
    if (muted && available) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Nothing is speaking.
      }
    }
    try {
      window.localStorage.setItem(VOICE_KEY, muted ? '1' : '0');
    } catch {
      // The choice lasts for this visit.
    }
    return muted;
  }

  return {
    say,
    toggle,
    get muted() {
      return muted;
    },
    get available() {
      return available;
    },
  };
}

/** What the staged screenshot scenes and headless checks speak with: nothing. */
export function createSilentVoice() {
  return { say() {}, toggle() { return true; }, muted: true, available: false };
}
