/**
 * 音频引擎
 * ------------------------------------------------------------------
 * 双通道设计，保证「有资源用资源，没资源也能响」：
 *   1) 优先加载 assets/audio/*.wav（20 个音效 + 4 段 BGM，由 tools/gen_audio.py 程序合成）；
 *   2) 加载失败（file:// 直开、资源缺失）→ 自动退回 WebAudio 实时合成，功能不缺失。
 *
 * 所有播放都必须经过 unlock()（浏览器要求首次用户手势后才能出声）。
 */

const SFX_KEYS = [
  "shoot_rifle", "shoot_shotgun", "shoot_minigun", "shoot_launcher", "shoot_flamer",
  "reload", "hitmarker", "enemy_die", "ragdoll_impact", "enemy_shoot", "player_hurt",
  "stim", "turret_deploy", "mine_plant", "explosion", "rage",
  "coin", "level_clear", "boss_alarm", "wave_start", "ui_click"
];

const BGM_KEYS = ["bgm_menu", "bgm_battle", "bgm_boss", "bgm_victory"];

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  constructor(opts) {
    this.basePath = (opts && opts.basePath) || "assets/audio/";
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.buffers = new Map();
    this.muted = false;
    this.musicName = null;
    this._musicSrc = null;
    this._musicTimer = null;
    this._procedural = null;
    this._lastPlay = Object.create(null);
    this.loadedCount = 0;
    this.totalCount = SFX_KEYS.length + BGM_KEYS.length;
  }

  /* ------------------------------ 基础 ------------------------------ */
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(this.ctx.destination);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.32;
      this.musicBus.connect(this.master);
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  unlock() {
    this.ensure();
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
  }

  /** 预加载 WAV；失败的静默跳过（后续走合成兜底） */
  async preload(onProgress) {
    this.ensure();
    const keys = SFX_KEYS.concat(BGM_KEYS);
    let done = 0;
    await Promise.all(
      keys.map(async (key) => {
        try {
          const res = await fetch(this.basePath + key + ".wav", { cache: "force-cache" });
          if (!res.ok) throw new Error("http " + res.status);
          const buf = await res.arrayBuffer();
          const audio = await this.ctx.decodeAudioData(buf);
          this.buffers.set(key, audio);
          this.loadedCount++;
        } catch (e) {
          /* 走合成兜底 */
        } finally {
          done++;
          if (onProgress) onProgress(done, keys.length);
        }
      })
    );
    return this.loadedCount;
  }

  /* ------------------------------ 播放 ------------------------------ */
  play(name, opts) {
    const o = opts || {};
    if (!this.ctx) return;
    if (this.muted && !o.force) return;
    // 同名音效 30ms 内不叠加（霰弹枪一次 8 颗弹丸时避免爆音）
    const now = performance.now();
    const minGap = o.minGap != null ? o.minGap : 28;
    if (this._lastPlay[name] && now - this._lastPlay[name] < minGap) return;
    this._lastPlay[name] = now;

    const buf = this.buffers.get(name);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = o.rate || 1;
      const g = this.ctx.createGain();
      g.gain.value = o.vol == null ? 1 : o.vol;
      src.connect(g);
      g.connect(this.sfxBus);
      src.start();
      return;
    }
    this._synth(name, o);
  }

  /* ------------------------------ BGM ------------------------------ */
  playMusic(name, opts) {
    if (!this.ctx) return;
    if (this.musicName === name && (this._musicSrc || this._musicTimer)) return;
    this.stopMusic(true);
    this.musicName = name;

    const buf = this.buffers.get(name);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(1, this.ctx.currentTime, 0.35);
      src.connect(g);
      g.connect(this.musicBus);
      src.start();
      this._musicSrc = src;
      this._musicGain = g;
      return;
    }
    this._startProcedural(name);
  }

  stopMusic(immediate) {
    if (this._musicSrc) {
      try {
        if (this._musicGain) {
          this._musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
        }
        const src = this._musicSrc;
        setTimeout(() => {
          try { src.stop(); } catch (e) { /* ignore */ }
        }, immediate ? 0 : 400);
      } catch (e) {
        /* ignore */
      }
      this._musicSrc = null;
      this._musicGain = null;
    }
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
    this._procedural = null;
    this.musicName = null;
  }

  /* -------------------- 合成兜底：一次性音效 -------------------- */
  _env(gainNode, t, peak, dur, attack) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (attack || 0.008));
    g.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  _tone(freqA, freqB, dur, type, vol, when) {
    const ctx = this.ctx;
    const t = when || ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freqA, t);
    if (freqB && freqB !== freqA) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t + dur);
    this._env(g, t, vol == null ? 0.2 : vol, dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    return { osc, g, t, dur };
  }

  _noise(dur, vol, hp, when) {
    const ctx = this.ctx;
    const t = when || ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    this._env(g, t, vol == null ? 0.2 : vol, dur, 0.004);
    let node = src;
    if (hp) {
      const f = ctx.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = hp;
      src.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    return src;
  }

  _synth(name, opts) {
    const v = (opts && opts.vol) || 1;
    const r = (opts && opts.rate) || 1;
    switch (name) {
      case "shoot_rifle":
        this._tone(520 * r, 130, 0.1, "square", 0.17 * v);
        this._noise(0.05, 0.13 * v, 1400);
        break;
      case "shoot_shotgun":
        this._tone(170 * r, 55, 0.24, "sawtooth", 0.26 * v);
        this._noise(0.18, 0.24 * v, 650);
        break;
      case "shoot_minigun":
        this._tone(600 * r, 200, 0.045, "square", 0.1 * v);
        this._noise(0.03, 0.09 * v, 1900);
        break;
      case "shoot_launcher":
        this._tone(240, 90, 0.3, "triangle", 0.2 * v);
        this._noise(0.12, 0.12 * v, 500);
        break;
      case "shoot_flamer":
        this._noise(0.14, 0.07 * v, 900);
        break;
      case "explosion":
        this._tone(95, 30, 0.6, "sine", 0.34 * v);
        this._noise(0.45, 0.28 * v, 130);
        break;
      case "mine_plant":
        this._tone(360, 300, 0.07, "square", 0.1 * v);
        setTimeout(() => this.ctx && this._tone(300, 260, 0.06, "square", 0.09 * v), 110);
        break;
      case "turret_deploy":
        this._tone(220, 440, 0.18, "square", 0.12 * v);
        setTimeout(() => this.ctx && this._tone(440, 620, 0.14, "square", 0.1 * v), 150);
        break;
      case "stim":
        this._tone(520, 980, 0.22, "sine", 0.14 * v);
        setTimeout(() => this.ctx && this._tone(700, 1200, 0.18, "sine", 0.12 * v), 90);
        break;
      case "rage":
        this._tone(130, 260, 0.5, "sawtooth", 0.2 * v);
        this._noise(0.4, 0.1 * v, 300);
        break;
      case "reload":
        this._tone(320, 220, 0.05, "square", 0.1 * v);
        setTimeout(() => this.ctx && this._tone(260, 420, 0.06, "square", 0.1 * v), 140);
        break;
      case "hitmarker":
        this._tone(1500 * r, 1500 * r, 0.035, "square", 0.09 * v);
        break;
      case "enemy_die":
        this._tone(300 * r, 80, 0.24, "sawtooth", 0.16 * v);
        break;
      case "ragdoll_impact":
        this._tone(140 * r, 50, 0.14, "sine", 0.2 * v);
        this._noise(0.1, 0.14 * v, 350);
        break;
      case "enemy_shoot":
        this._tone(440 * r, 150, 0.1, "triangle", 0.1 * v);
        break;
      case "player_hurt":
        this._tone(180, 90, 0.25, "sawtooth", 0.24 * v);
        this._noise(0.18, 0.18 * v, 300);
        break;
      case "coin":
        this._tone(1180, 1180, 0.06, "square", 0.1 * v);
        setTimeout(() => this.ctx && this._tone(1760, 1760, 0.09, "square", 0.09 * v), 55);
        break;
      case "level_clear":
        [0, 140, 280].forEach((d, i) => {
          setTimeout(() => this.ctx && this._tone([523, 659, 784][i], 0, 0.4, "triangle", 0.16 * v), d);
        });
        break;
      case "wave_start":
        this._tone(220, 220, 0.14, "square", 0.12 * v);
        setTimeout(() => this.ctx && this._tone(330, 330, 0.16, "square", 0.12 * v), 150);
        break;
      case "boss_alarm":
        for (let i = 0; i < 3; i++) {
          setTimeout(() => this.ctx && this._tone(660, 880, 0.22, "sawtooth", 0.14 * v), i * 340);
        }
        break;
      case "ui_click":
        this._tone(760, 980, 0.05, "square", 0.08 * v);
        break;
      default:
        this._tone(440, 440, 0.06, "triangle", 0.08 * v);
    }
  }

  /* -------------------- 合成兜底：BGM 小片段 -------------------- */
  _startProcedural(name) {
    const ctx = this.ctx;
    const patterns = {
      bgm_menu: {
        bpm: 76, bass: [45, 45, 48, 43], arp: [69, 72, 76, 72], type: "triangle",
        drums: [1, 0, 0, 0, 0, 0, 1, 0]
      },
      bgm_battle: {
        bpm: 132, bass: [40, 40, 43, 45], arp: [64, 67, 71, 67], type: "square",
        drums: [1, 0, 1, 0, 1, 0, 1, 1]
      },
      bgm_boss: {
        bpm: 150, bass: [38, 38, 41, 36], arp: [62, 65, 69, 65], type: "sawtooth",
        drums: [1, 1, 0, 1, 1, 0, 1, 1]
      },
      bgm_victory: {
        bpm: 104, bass: [48, 48, 52, 55], arp: [72, 76, 79, 84], type: "triangle",
        drums: [1, 0, 0, 1, 0, 0, 1, 0]
      }
    };
    const p = patterns[name] || patterns.bgm_menu;
    const stepDur = 60 / p.bpm / 2;
    let nextTime = ctx.currentTime + 0.12;
    let step = 0;
    const schedule = () => {
      while (nextTime < ctx.currentTime + 0.3) {
        const bar = Math.floor(step / 8) % 4;
        const beat = step % 8;
        const bassNote = p.bass[bar];
        // 低音
        if (beat === 0 || beat === 4) {
          this._musicTone(midi(bassNote - 12), stepDur * 1.8, "sine", 0.18, nextTime);
        }
        // 琶音
        const arpNote = p.arp[step % p.arp.length];
        this._musicTone(midi(arpNote), stepDur * 0.9, p.type, 0.055, nextTime);
        // 打击
        if (p.drums[beat]) {
          if (beat === 0 || beat === 4) this._musicKick(nextTime);
          else this._musicHat(nextTime);
        }
        nextTime += stepDur;
        step++;
      }
    };
    schedule();
    this._musicTimer = setInterval(schedule, 60);
  }

  _musicTone(freq, dur, type, vol, when) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  _musicKick(when) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, when);
    osc.frequency.exponentialRampToValueAtTime(48, when + 0.12);
    g.gain.setValueAtTime(0.18, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(when);
    osc.stop(when + 0.18);
  }

  _musicHat(when) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 0.03);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 6000;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    src.start(when);
  }
}

export { SFX_KEYS, BGM_KEYS };
export default AudioEngine;
