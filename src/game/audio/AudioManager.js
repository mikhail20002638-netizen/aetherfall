export class AudioManager {
  constructor(contextFactory = () => new AudioContext()) {
    if (typeof contextFactory !== 'function') {
      throw new TypeError('AudioManager requires an AudioContext factory');
    }
    this.contextFactory = contextFactory;
    this.context = null;
    this.masterGain = null;
    this.volume = 0.72;
    this.enabled = true;
    this.disposed = false;
    this.activeNodes = new Set();
  }

  setVolume(volume) {
    if (this.disposed || !Number.isFinite(volume)) return;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.context && this.context.state !== 'closed') {
      this.masterGain.gain.setValueAtTime(this.volume, this.context.currentTime);
    }
  }

  ensureMasterGain(context) {
    if (this.masterGain) return this.masterGain;
    const master = context.createGain();
    master.gain.setValueAtTime(this.volume, context.currentTime);
    master.connect(context.destination);
    this.masterGain = master;
    return master;
  }

  setEnabled(enabled) {
    if (this.disposed) return;
    this.enabled = Boolean(enabled);
    if (!this.context || this.context.state === 'closed') return;
    if (this.enabled) {
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
    } else if (this.context.state === 'running') {
      void this.context.suspend().catch(() => {});
    }
  }

  playTone(frequency, duration, waveform = 'sine') {
    if (!this.enabled || this.disposed) return false;
    if (!Number.isFinite(frequency) || frequency <= 0 ||
        !Number.isFinite(duration) || duration <= 0) return false;

    try {
      const context = this.context ?? this.contextFactory();
      this.context = context;
      if (context.state === 'suspended') void context.resume().catch(() => {});

      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = waveform;
      oscillator.frequency.setValueAtTime(frequency, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(45, frequency * 0.58),
        context.currentTime + duration,
      );
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.075, context.currentTime + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(this.ensureMasterGain(context));

      const activeNode = { oscillator, gain };
      this.activeNodes.add(activeNode);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
        this.activeNodes.delete(activeNode);
      };
      oscillator.start();
      oscillator.stop(context.currentTime + duration + 0.02);
      return true;
    } catch {
      this.setEnabled(false);
      return false;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    for (const { oscillator, gain } of this.activeNodes) {
      try { oscillator.stop(); } catch { /* The oscillator may already have stopped. */ }
      try { oscillator.disconnect(); } catch { /* A closed context may reject disconnection. */ }
      try { gain.disconnect(); } catch { /* A closed context may reject disconnection. */ }
    }
    this.activeNodes.clear();
    this.masterGain?.disconnect();
    this.masterGain = null;
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.context = null;
  }
}
