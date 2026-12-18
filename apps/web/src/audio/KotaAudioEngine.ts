export class KotaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private parkGain: GainNode | null = null;
  private cityGain: GainNode | null = null;
  private chirpTimer: number | null = null;
  private muted = false;
  private volume = 0.35;
  private started = false;
  private lastX = 0;
  private lastZ = 0;

  public start(): void {
    if (this.started || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Create reusable 2-second white noise buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      // 1. Chambal River ambient water rush
      const riverSrc = ctx.createBufferSource();
      riverSrc.buffer = noiseBuffer;
      riverSrc.loop = true;
      const riverFilter = ctx.createBiquadFilter();
      riverFilter.type = 'bandpass';
      riverFilter.frequency.value = 460;
      riverFilter.Q.value = 0.7;
      const riverGain = ctx.createGain();
      riverGain.gain.value = 0.02;
      riverSrc.connect(riverFilter);
      riverFilter.connect(riverGain);
      riverGain.connect(master);
      riverSrc.start();
      this.riverGain = riverGain;

      // 2. Park foliage breeze
      const parkSrc = ctx.createBufferSource();
      parkSrc.buffer = noiseBuffer;
      parkSrc.loop = true;
      const parkFilter = ctx.createBiquadFilter();
      parkFilter.type = 'highpass';
      parkFilter.frequency.value = 1200;
      const parkGain = ctx.createGain();
      parkGain.gain.value = 0.015;
      parkSrc.connect(parkFilter);
      parkFilter.connect(parkGain);
      parkGain.connect(master);
      parkSrc.start();
      this.parkGain = parkGain;

      // 3. Distant city/traffic hum
      const citySrc = ctx.createBufferSource();
      citySrc.buffer = noiseBuffer;
      citySrc.loop = true;
      const cityFilter = ctx.createBiquadFilter();
      cityFilter.type = 'lowpass';
      cityFilter.frequency.value = 160;
      const cityGain = ctx.createGain();
      cityGain.gain.value = 0.08;
      citySrc.connect(cityFilter);
      cityFilter.connect(cityGain);
      cityGain.connect(master);
      citySrc.start();
      this.cityGain = cityGain;

      // Periodic subtle park bird chirp / distant street horn
      this.chirpTimer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
        const nearPark =
          Math.hypot(this.lastX + 158, this.lastZ + 148) < 55 ||
          Math.hypot(this.lastX - 45, this.lastZ - 126) < 55;
        if (nearPark) {
          this.playBirdChirp();
        } else if (Math.abs(this.lastX) < 30 || Math.abs(this.lastZ - 20) < 25) {
          if (Math.random() < 0.35) this.playDistantAutoHorn();
        }
      }, 4500);

      this.started = true;
    } catch {
      // AudioContext blocked until user interaction
    }
  }

  public unlock(): void {
    if (!this.started) {
      this.start();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public updateSpatial(x: number, z: number): void {
    this.lastX = x;
    this.lastZ = z;
    if (!this.ctx || !this.started) return;

    const now = this.ctx.currentTime;
    // Chambal riverfront proximity (z near 224)
    const riverDist = Math.max(0, 220 - z);
    const riverLevel = riverDist < 85 ? 0.16 * (1 - riverDist / 85) : 0.015;
    this.riverGain?.gain.setTargetAtTime(riverLevel, now, 0.25);

    // Park / garden proximity
    const parkDist = Math.min(Math.hypot(x + 158, z + 148), Math.hypot(x - 45, z - 126));
    const parkLevel = parkDist < 60 ? 0.06 * (1 - parkDist / 60) : 0.012;
    this.parkGain?.gain.setTargetAtTime(parkLevel, now, 0.25);

    // Main avenue traffic hum
    const roadDist = Math.min(Math.abs(x), Math.abs(z - 20), Math.abs(z + 90));
    const cityLevel = roadDist < 40 ? 0.11 * (1 - roadDist / 60) : 0.045;
    this.cityGain?.gain.setTargetAtTime(cityLevel, now, 0.25);
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1950, now);
    osc.frequency.exponentialRampToValueAtTime(2650, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(1750, now + 0.18);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  private playDistantAutoHorn(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.028, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playNoteCollectSound(rarity: 'normal' | 'rare' | 'golden' | 'legendary'): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    const sequences: Record<'normal' | 'rare' | 'golden' | 'legendary', number[]> = {
      normal: [523.25, 659.25],
      rare: [587.33, 739.99, 880],
      golden: [659.25, 830.61, 987.77, 1318.5],
      legendary: [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98],
    };

    const freqs = sequences[rarity];
    const step = rarity === 'legendary' ? 0.065 : 0.055;
    const oscType: OscillatorType =
      rarity === 'legendary' || rarity === 'golden' ? 'triangle' : 'sine';

    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + idx * step;
      const dur = rarity === 'legendary' ? 0.34 : 0.22;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(rarity === 'legendary' ? 0.22 : 0.16, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  public playActionRejectSound(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(130, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.07, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public dispose(): void {
    if (this.chirpTimer !== null) {
      window.clearInterval(this.chirpTimer);
      this.chirpTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.started = false;
  }
}
