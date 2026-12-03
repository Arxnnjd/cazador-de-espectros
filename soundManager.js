export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rainGain = null;
    this.rainSource = null;
    this.stepCooldown = 0;
    this.muteBtn = null;
    this.buildMuteButton();
  }

  buildMuteButton() {
    if (document.getElementById("audio-toggle-btn")) return;

    const btn = document.createElement("button");
    btn.id = "audio-toggle-btn";
    btn.type = "button";
    btn.textContent = "🔊 Audio ON";
    Object.assign(btn.style, {
      position: "fixed",
      bottom: "16px",
      right: "16px",
      zIndex: "10001",
      padding: "7px 12px",
      borderRadius: "8px",
      border: "1px solid rgba(148, 163, 184, 0.35)",
      background: "rgba(15, 23, 42, 0.85)",
      color: "#f8fafc",
      fontSize: "12px",
      fontWeight: "600",
      cursor: "pointer",
      fontFamily: "system-ui, -apple-system, sans-serif",
    });

    btn.addEventListener("click", () => {
      this.toggleMute();
    });

    document.body.appendChild(btn);
    this.muteBtn = btn;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muteBtn) {
      this.muteBtn.textContent = this.muted ? "🔇 Mute" : "🔊 Audio ON";
    }
    if (this.muted) {
      this.stopRainAmbience();
    } else {
      this.ensureContext();
    }
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playAssetOrSynth(fileName, synthFn) {
    if (this.muted) return;
    if (fileName) {
      const audio = new Audio(`./assets/audio/${fileName}`);
      audio.volume = 0.45;
      audio.play().catch(() => {
        synthFn();
      });
      return;
    }
    synthFn();
  }

  playTone(freq = 320, duration = 0.14, type = "sine", volume = 0.08) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, freq * 0.65),
      now + duration
    );

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playNoiseBurst(duration = 0.18, filterFreq = 900, volume = 0.09) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime);
    filter.Q.setValueAtTime(1.4, ctx.currentTime);

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now);
    src.stop(now + duration + 0.01);
  }

  startRainAmbience() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || this.rainSource) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(750, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.025, ctx.currentTime);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.rainSource = src;
    this.rainGain = gain;
  }

  stopRainAmbience() {
    if (this.rainSource) {
      try {
        this.rainSource.stop();
        this.rainSource.disconnect();
      } catch (_) {}
      this.rainSource = null;
      this.rainGain = null;
    }
  }

  playFootstep(dt = 0.016, isIndoor = false) {
    this.stepCooldown -= dt;
    if (this.stepCooldown > 0) return;
    this.stepCooldown = isIndoor ? 0.34 : 0.38;

    this.playAssetOrSynth("paso.mp3", () => {
      this.playNoiseBurst(0.07, isIndoor ? 620 : 1200, isIndoor ? 0.06 : 0.08);
      this.playTone(isIndoor ? 105 : 140, 0.06, "triangle", 0.04);
    });
  }

  playDoorOpen() {
    this.playAssetOrSynth("puerta.mp3", () => {
      this.playTone(135, 0.45, "sawtooth", 0.05);
      this.playNoiseBurst(0.32, 340, 0.07);
    });
  }

  playThunder() {
    this.playAssetOrSynth("trueno.mp3", () => {
      this.playNoiseBurst(0.75, 220, 0.16);
      this.playTone(68, 0.65, "sine", 0.09);
    });
  }

  playShot(mode = 1) {
    this.playAssetOrSynth(
      mode === 2 ? "disparo_dispersor.mp3" : "disparo_pulso.mp3",
      () => {
        if (mode === 2) {
          this.playTone(520, 0.16, "sawtooth", 0.08);
          this.playNoiseBurst(0.14, 1500, 0.08);
        } else {
          this.playTone(740, 0.1, "square", 0.06);
        }
      }
    );
  }

  playSwitch() {
    this.playAssetOrSynth("interruptor.mp3", () => {
      this.playTone(440, 0.08, "triangle", 0.07);
      setTimeout(() => this.playTone(660, 0.1, "triangle", 0.07), 70);
    });
  }

  playPickup() {
    this.playAssetOrSynth("item.mp3", () => {
      this.playTone(580, 0.12, "sine", 0.07);
      setTimeout(() => this.playTone(820, 0.14, "sine", 0.07), 85);
    });
  }

  playGhostHit() {
    this.playAssetOrSynth("impacto_espectro.mp3", () => {
      this.playTone(260, 0.14, "sawtooth", 0.07);
    });
  }
}