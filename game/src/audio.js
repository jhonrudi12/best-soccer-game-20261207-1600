// Sound, synthesised with WebAudio: no audio files are shipped, so the game stays
// offline and the dossier stays small. Every sound is a few oscillators or a burst of
// filtered noise, started on the first user gesture (browsers block audio before that).
export function createAudio() {
  let context = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  /** Call from any user gesture so later sounds are allowed to play. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(amp).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch { /* sound is decoration; never break the game */ }
  }

  function noise(dur, gain, freq) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      src.connect(filter).connect(amp).connect(ctx.destination);
      src.start();
    } catch { /* sound is decoration */ }
  }

  return {
    unlock,
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    /** A soft thump when a foot meets the ball. */
    kick(power) {
      tone(140, 0.09, 'sine', 0.25 + 0.35 * power, 55);
      noise(0.05, 0.12, 900);
    },
    /** The referee's whistle: one blast, or two for full time. */
    whistle(long) {
      tone(2350, long ? 0.55 : 0.22, 'square', 0.07);
      tone(2480, long ? 0.55 : 0.22, 'square', 0.05);
      if (long) setTimeout(() => tone(2350, 0.5, 'square', 0.07), 650);
    },
    /** The crowd erupts: noise swell plus a rising cheer tone. */
    cheer() {
      noise(1.6, 0.5, 1200);
      tone(520, 0.9, 'sine', 0.05, 880);
    },
    /** A glove on the ball: a save. */
    save() {
      tone(180, 0.12, 'triangle', 0.25, 90);
      noise(0.08, 0.15, 600);
    },
    /** Menu click. */
    click() { tone(660, 0.06, 'sine', 0.12); },
    /** A tackle connecting. */
    tackle() { noise(0.09, 0.2, 500); },
  };
}
