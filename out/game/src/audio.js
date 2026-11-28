// Every sound in Upfall Isle, built with WebAudio the first time it is needed: short tones from an
// oscillator and optional filtered noise, nothing fetched and no files. The context is only opened
// once a real gesture has unlocked it, as browsers require.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;

  function open() {
    if (!ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.34;
      master.connect(ctx.destination);
      const frames = Math.floor(ctx.sampleRate * 0.25);
      noise = ctx.createBuffer(1, frames, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(from, to, seconds, shape = 'sine', volume = 0.25, delay = 0) {
    if (!open()) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = shape;
    osc.frequency.setValueAtTime(from, start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  function burst(seconds = 0.12, volume = 0.18, cutoff = 900, delay = 0) {
    if (!open()) return;
    const start = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    src.buffer = noise;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    src.connect(filter).connect(gain).connect(master);
    src.start(start);
    src.stop(start + seconds + 0.02);
  }

  return {
    unlock: open,
    mine(pitch = 0) {
      burst(0.08, 0.16, 700 + pitch * 120);
      tone(120 + pitch * 12, 70, 0.1, 'triangle', 0.1);
    },
    place() {
      burst(0.07, 0.13, 1400);
      tone(220, 180, 0.09, 'square', 0.06);
    },
    breakBlock() {
      burst(0.16, 0.2, 520);
    },
    land() {
      burst(0.05, 0.08, 420);
      tone(96, 58, 0.09, 'sine', 0.06);
    },
    shard() {
      [880, 1174, 1568, 2093].forEach((f, i) => tone(f, f * 1.01, 0.3, 'triangle', 0.14, i * 0.06));
    },
    jump() {
      tone(330, 520, 0.12, 'sine', 0.08);
    },
    flip() {
      tone(660, 160, 0.34, 'sine', 0.12);
      tone(220, 880, 0.24, 'triangle', 0.07, 0.03);
      burst(0.18, 0.08, 2400);
    },
    repair() {
      [392, 587, 784].forEach((f, i) => tone(f, f * 1.01, 0.22, 'triangle', 0.11, i * 0.05));
      burst(0.1, 0.1, 1800);
    },
    hurt() {
      tone(190, 55, 0.45, 'sawtooth', 0.2);
      burst(0.3, 0.16, 300);
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.5, 'triangle', 0.16, i * 0.12));
    },
  };
}
