// Tiny WebAudio sound kit: every sound is synthesised, no audio files.
// Browsers only allow audio after a gesture, so the context is created
// lazily on the first user action.

export class SoundKit {
  constructor() {
    this.context = null;
    this.enabled = true;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      this.context = new AudioCtor();
    }
    if (this.context.state === "suspended") this.context.resume();
    return this.context;
  }

  tone(frequency, seconds, type, volume, slideTo) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type || "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume || 0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  noiseBurst(seconds, volume, lowpassHz) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = lowpassHz || 700;
    const gain = ctx.createGain();
    gain.gain.value = volume || 0.1;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  step() { this.noiseBurst(0.07, 0.05, 520); }
  bump() { this.tone(92, 0.12, "triangle", 0.16, 58); this.noiseBurst(0.08, 0.08, 300); }
  shard() { this.tone(1320, 0.16, "sine", 0.1, 1980); }
  oil() { this.tone(420, 0.22, "sine", 0.12, 760); }
  key() {
    this.tone(880, 0.14, "triangle", 0.14);
    setTimeout(() => this.tone(1318, 0.24, "triangle", 0.14), 110);
  }
  locked() { this.tone(196, 0.16, "square", 0.06, 147); }
  hint() { this.tone(1046, 0.3, "sine", 0.08, 1568); }
  click() { this.tone(660, 0.07, "triangle", 0.08); }
  win() {
    [523, 659, 784, 1046].forEach((note, i) => {
      setTimeout(() => this.tone(note, 0.34, "triangle", 0.14), i * 130);
    });
  }
  flameOut() { this.tone(392, 0.7, "sine", 0.12, 98); }
}
