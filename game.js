// North Pole Dash — Pure Vanilla JS Game (Sponsored by Red Bull)
// Single self-contained module: audio synth, decibel voice engine, physics, Canvas renderer & UI.

(() => {
  'use strict';

  /* -------------------- Constants -------------------- */
  const DIFFICULTIES = {
    cozy: {
      id: 'cozy',
      label: 'Cozy',
      description: 'Gentle winds & wider chimneys',
      baseSpeed: 185,
      maxSpeed: 330,
      speedRampPerLevel: 14,
      chimneyMinWidth: 68,
      chimneyMaxWidth: 88,
      houseGapMin: 68,
      houseGapMax: 135,
      hazardIntervalMin: 3.4,
      hazardIntervalMax: 5.2,
      snowballSpeedMult: 1.32,
      scoreMultiplier: 1,
      startingHearts: 4,
      maxHearts: 4,
      dropCooldown: 0.22,
    },
    festive: {
      id: 'festive',
      label: 'Festive',
      description: 'Classic sleigh-run arcade pace',
      baseSpeed: 235,
      maxSpeed: 420,
      speedRampPerLevel: 18,
      chimneyMinWidth: 58,
      chimneyMaxWidth: 78,
      houseGapMin: 56,
      houseGapMax: 118,
      hazardIntervalMin: 2.3,
      hazardIntervalMax: 3.9,
      snowballSpeedMult: 1.48,
      scoreMultiplier: 1.25,
      startingHearts: 3,
      maxHearts: 3,
      dropCooldown: 0.2,
    },
    blizzard: {
      id: 'blizzard',
      label: 'Blizzard',
      description: 'Fast gusts & higher score bonus',
      baseSpeed: 290,
      maxSpeed: 500,
      speedRampPerLevel: 22,
      chimneyMinWidth: 50,
      chimneyMaxWidth: 68,
      houseGapMin: 48,
      houseGapMax: 105,
      hazardIntervalMin: 1.65,
      hazardIntervalMax: 2.9,
      snowballSpeedMult: 1.65,
      scoreMultiplier: 1.6,
      startingHearts: 3,
      maxHearts: 3,
      dropCooldown: 0.18,
    },
  };

  const DELIVERIES_PER_LEVEL = 8;
  const GRAVITY = 880;
  const GIFT_FORWARD_RATIO = 0.55;
  const MAX_COMBO_MULTIPLIER = 5;
  const DB_MIN = -65;
  const DB_MAX = -10;
  const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

  const STORAGE_BEST = 'north_pole_dash_best_v1';
  const STORAGE_MUTE = 'north_pole_dash_muted_v1';
  const STORAGE_DB_THRESH = 'north_pole_dash_db_threshold_v1';

  const HOUSE_WALLS = ['#1D2D44', '#263850', '#2E293A', '#1F333B', '#2C3448'];
  const HOUSE_ROOFS = ['#111B2B', '#182235', '#231D2B', '#13242B'];
  const GIFT_STYLES = [
    { box: '#DC2626', ribbon: '#FCD34D' },
    { box: '#10B981', ribbon: '#FEF3C7' },
    { box: '#2563EB', ribbon: '#FDE68A' },
    { box: '#F59E0B', ribbon: '#B91C1C' },
    { box: '#E11D48', ribbon: '#F8FAFC' },
    { box: '#0D9488', ribbon: '#FCD34D' },
  ];

  const randRange = (min, max) => min + Math.random() * (max - min);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function loadBestScores() {
    try {
      const raw = localStorage.getItem(STORAGE_BEST);
      if (!raw) return { cozy: 0, festive: 0, blizzard: 0 };
      const p = JSON.parse(raw);
      return {
        cozy: typeof p.cozy === 'number' ? p.cozy : 0,
        festive: typeof p.festive === 'number' ? p.festive : 0,
        blizzard: typeof p.blizzard === 'number' ? p.blizzard : 0,
      };
    } catch {
      return { cozy: 0, festive: 0, blizzard: 0 };
    }
  }

  function saveBestScores(scores) {
    try {
      localStorage.setItem(STORAGE_BEST, JSON.stringify(scores));
    } catch {}
  }

  function loadMuted() {
    try {
      return localStorage.getItem(STORAGE_MUTE) === '1';
    } catch {
      return false;
    }
  }

  function saveMuted(muted) {
    try {
      localStorage.setItem(STORAGE_MUTE, muted ? '1' : '0');
    } catch {}
  }

  function loadThresholdDb() {
    try {
      const raw = localStorage.getItem(STORAGE_DB_THRESH);
      const val = Number(raw);
      return Number.isFinite(val) && raw !== null ? clamp(val, -56, -20) : -38;
    } catch {
      return -38;
    }
  }

  function saveThresholdDb(db) {
    try {
      localStorage.setItem(STORAGE_DB_THRESH, String(Math.round(db)));
    } catch {}
  }

  /* -------------------- Web Audio Festive Synth -------------------- */
  class FestiveAudio {
    constructor(initialMuted) {
      this.muted = initialMuted;
      this.ctx = null;
    }
    isMuted() {
      return this.muted;
    }
    toggleMute() {
      this.muted = !this.muted;
      saveMuted(this.muted);
      return this.muted;
    }
    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }
    getCtx() {
      if (this.muted) return null;
      if (!this.ctx) this.unlock();
      if (!this.ctx || this.ctx.state === 'suspended') return null;
      return this.ctx;
    }
    tone(freq, dur, type, vol, delay = 0, freqEnd) {
      const ctx = this.getCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
    bell(freq, dur, vol, delay = 0) {
      this.tone(freq, dur, 'sine', vol, delay);
      this.tone(freq * 2, dur * 0.55, 'triangle', vol * 0.35, delay);
      this.tone(freq * 3, dur * 0.3, 'sine', vol * 0.14, delay);
    }
    playDrop() {
      this.tone(440, 0.11, 'sine', 0.08, 0, 210);
      this.tone(660, 0.06, 'triangle', 0.04, 0, 320);
    }
    playDelivery(combo, perfect, golden) {
      const root = PENTATONIC_HZ[Math.min(Math.max(0, combo - 1), PENTATONIC_HZ.length - 1)];
      this.bell(root, 0.38, 0.14, 0);
      this.bell(root * 1.25, 0.42, 0.11, 0.055);
      if (perfect) {
        this.bell(root * 1.5, 0.5, 0.13, 0.11);
        this.bell(root * 2, 0.45, 0.09, 0.16);
      }
      if (golden) {
        this.bell(1046.5, 0.52, 0.12, 0.14);
        this.bell(1318.51, 0.58, 0.12, 0.21);
        this.bell(1567.98, 0.65, 0.1, 0.28);
      }
    }
    playGroundThud() {
      this.tone(135, 0.16, 'triangle', 0.09, 0, 62);
    }
    playHit(shielded) {
      if (shielded) {
        this.bell(880, 0.28, 0.11, 0);
        this.tone(520, 0.25, 'sine', 0.1, 0.04, 260);
        return;
      }
      this.tone(180, 0.28, 'sawtooth', 0.085, 0, 68);
      this.tone(120, 0.32, 'triangle', 0.12, 0.02, 48);
    }
    playPickup(kind) {
      if (kind === 'redbull') {
        this.bell(783.99, 0.26, 0.1, 0);
        this.bell(1046.5, 0.34, 0.11, 0.06);
      } else if (kind === 'starlight') {
        this.bell(659.25, 0.32, 0.1, 0);
        this.bell(880, 0.35, 0.1, 0.06);
        this.bell(1174.66, 0.4, 0.11, 0.12);
        this.bell(1567.98, 0.48, 0.1, 0.18);
      } else {
        this.bell(523.25, 0.32, 0.1, 0);
        this.bell(659.25, 0.32, 0.1, 0.07);
        this.bell(783.99, 0.42, 0.12, 0.14);
      }
    }
    playLevelUp() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => this.bell(n, 0.42, 0.1, i * 0.075));
    }
    playStart() {
      this.bell(523.25, 0.25, 0.1, 0);
      this.bell(659.25, 0.28, 0.1, 0.07);
      this.bell(783.99, 0.38, 0.12, 0.14);
    }
    playGameOver() {
      [587.33, 523.25, 440, 349.23].forEach((n, i) => this.tone(n, 0.45, 'triangle', 0.09, i * 0.11, n * 0.96));
    }
  }

  /* -------------------- Voice Controller (Real dB + Commands) -------------------- */
  class VoiceController {
    constructor(onAction, onSnapshot) {
      this.onAction = onAction;
      this.onSnapshot = onSnapshot;
      this.active = false;
      this.mode = 'lift';
      this.speechSupported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
      this.micSupported = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
      this.error = null;
      this.lastCommand = '';
      this.lastCmdTimer = null;
      this.stream = null;
      this.audioCtx = null;
      this.analyser = null;
      this.freqData = null;
      this.timeData = null;
      this.rafId = null;
      this.recognition = null;
      this.shouldRestartSpeech = false;
      this.lastProcessedCmdAt = 0;
      this.lastInterimSig = '';
      this.decibels = DB_MIN;
      this.thresholdDb = loadThresholdDb();
      this.level = 0;
      this.prevDb = DB_MIN;
      this.lastSpikeAt = 0;
      this.bars = [0.08, 0.08, 0.08, 0.08, 0.08];
      this.snapThrottle = 0;
    }

    getSnapshot() {
      return {
        active: this.active,
        mode: this.mode,
        speechSupported: this.speechSupported,
        micSupported: this.micSupported,
        level: this.level,
        decibels: Math.round(this.decibels),
        thresholdDb: this.thresholdDb,
        bars: this.bars.slice(),
        lastCommand: this.lastCommand,
        error: this.error,
      };
    }

    getVerticalDrive() {
      if (!this.active) return 0;
      const deadZone = 1.6;
      const diff = this.decibels - this.thresholdDb;
      if (Math.abs(diff) <= deadZone) return 0;
      if (diff > 0) {
        const span = Math.max(8, DB_MAX - this.thresholdDb - deadZone);
        return 0.18 + Math.min(1, (diff - deadZone) / span) * 0.82;
      }
      const span = Math.max(8, this.thresholdDb - DB_MIN - deadZone);
      return -(0.16 + Math.min(1, (-diff - deadZone) / span) * 0.72);
    }

    setThresholdDb(db) {
      this.thresholdDb = clamp(Math.round(db), -56, -20);
      saveThresholdDb(this.thresholdDb);
      this.emit(true);
    }

    setMode(mode) {
      this.mode = mode;
      if (this.active) {
        if (mode === 'commands' && this.speechSupported) this.startSpeech();
        else this.stopSpeech();
      }
      this.emit(true);
    }

    async toggle() {
      if (this.active) this.stop();
      else await this.start();
    }

    async start() {
      if (this.active) return;
      this.error = null;
      if (!this.micSupported) {
        this.error = 'Microphone not supported in this browser.';
        this.emit(true);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
          },
        });
        this.stream = stream;
        this.active = true;

        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          this.audioCtx = new AC();
          if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
          const src = this.audioCtx.createMediaStreamSource(stream);
          this.analyser = this.audioCtx.createAnalyser();
          this.analyser.fftSize = 256;
          this.analyser.smoothingTimeConstant = 0.55;
          src.connect(this.analyser);
          this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
          this.timeData = new Uint8Array(this.analyser.fftSize);
          this.startLoop();
        }

        if (this.mode === 'commands' && this.speechSupported) this.startSpeech();
        else if (this.mode === 'commands' && !this.speechSupported) {
          this.mode = 'lift';
          this.lastCommand = 'Decibel Flight active';
        }
        this.emit(true);
      } catch (err) {
        const msg = (err && err.message ? err.message : '').toLowerCase();
        this.error = msg.includes('denied') || msg.includes('permission')
          ? 'Microphone access denied. Allow mic to steer with voice decibels.'
          : 'Could not access microphone.';
        this.active = false;
        this.emit(true);
      }
    }

    stop() {
      this.active = false;
      this.shouldRestartSpeech = false;
      this.level = 0;
      this.decibels = DB_MIN;
      this.prevDb = DB_MIN;
      this.bars = [0.08, 0.08, 0.08, 0.08, 0.08];
      this.stopSpeech();
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach((t) => t.stop());
        this.stream = null;
      }
      if (this.audioCtx) {
        this.audioCtx.close().catch(() => {});
        this.audioCtx = null;
      }
      this.analyser = null;
      this.freqData = null;
      this.timeData = null;
      if (this.lastCmdTimer) {
        clearTimeout(this.lastCmdTimer);
        this.lastCmdTimer = null;
      }
      this.lastCommand = '';
      this.emit(true);
    }

    startLoop() {
      const tick = (ts) => {
        if (!this.active || !this.analyser) return;
        this.analyser.getByteTimeDomainData(this.timeData);
        let sumSq = 0;
        for (let i = 0; i < this.timeData.length; i++) {
          const c = (this.timeData[i] - 128) / 128;
          sumSq += c * c;
        }
        const rms = Math.sqrt(sumSq / this.timeData.length);
        const rawDb = clamp(20 * Math.log10(Math.max(rms, 0.0005)), DB_MIN, DB_MAX);
        const alpha = rawDb > this.decibels ? 0.38 : 0.16;
        this.decibels += (rawDb - this.decibels) * alpha;
        this.level = clamp((this.decibels - DB_MIN) / (DB_MAX - DB_MIN), 0, 1);

        this.analyser.getByteFrequencyData(this.freqData);
        const startBin = 1;
        const endBin = Math.min(this.freqData.length, 32);
        const slice = Math.max(1, Math.floor((endBin - startBin) / 5));
        for (let b = 0; b < 5; b++) {
          let bs = 0;
          const from = startBin + b * slice;
          const to = Math.min(endBin, from + slice);
          for (let i = from; i < to; i++) bs += this.freqData[i];
          this.bars[b] = clamp((bs / (Math.max(1, to - from) * 255)) * 1.75, 0.08, 1);
        }

        if (this.mode === 'lift') {
          const dbJump = rawDb - this.prevDb;
          if (dbJump > 15 && rawDb > Math.max(this.thresholdDb + 12, -24) && ts - this.lastSpikeAt > 420) {
            this.lastSpikeAt = ts;
            this.flash('Loud Pop · Drop!');
            this.onAction('drop');
          }
          this.prevDb += (rawDb - this.prevDb) * 0.25;
        }

        if (ts - this.snapThrottle >= 55) {
          this.snapThrottle = ts;
          this.emit(false);
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    startSpeech() {
      const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Ctor || this.recognition) return;
      this.shouldRestartSpeech = true;
      try {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.maxAlternatives = 3;
        rec.onresult = (ev) => {
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const res = ev.results[i];
            const best = (res[0] && res[0].transcript ? res[0].transcript : '').trim().toLowerCase();
            if (!best) continue;
            const sig = `${i}:${best}`;
            if (!res.isFinal && sig === this.lastInterimSig) continue;
            this.lastInterimSig = sig;
            const combined = [
              best,
              res[1] && res[1].transcript ? res[1].transcript.toLowerCase() : '',
              res[2] && res[2].transcript ? res[2].transcript.toLowerCase() : '',
            ].join(' | ');
            const tail = best.split(/\s+/).slice(-2).join(' ');
            const hit = this.matchCommand(tail) || this.matchCommand(combined);
            if (hit) {
              const now = performance.now();
              if (now - this.lastProcessedCmdAt < 260) continue;
              this.lastProcessedCmdAt = now;
              this.flash(hit.label);
              this.onAction(hit.action);
            }
          }
        };
        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            this.error = 'Speech recognition blocked — using Decibel Flight.';
            this.mode = 'lift';
            this.shouldRestartSpeech = false;
            this.emit(true);
          }
        };
        rec.onend = () => {
          this.recognition = null;
          if (this.active && this.mode === 'commands' && this.shouldRestartSpeech) {
            setTimeout(() => {
              if (this.active && this.mode === 'commands' && !this.recognition) this.startSpeech();
            }, 180);
          }
        };
        this.recognition = rec;
        rec.start();
      } catch {
        this.recognition = null;
      }
    }

    stopSpeech() {
      this.shouldRestartSpeech = false;
      if (this.recognition) {
        try {
          this.recognition.abort();
        } catch {}
        this.recognition = null;
      }
    }

    matchCommand(text) {
      const t = ` ${text.replace(/[^a-z\s]/g, ' ')} `;
      if (/\b(drop|gift|present|give|fire|send|throw|release|ho|boom|deliver|yes|go|now)\b/.test(t)) return { action: 'drop', label: 'Drop!' };
      if (/\b(up|rise|fly|higher|climb|lift|sky|top)\b/.test(t)) return { action: 'up', label: 'Up' };
      if (/\b(high|ceiling)\b/.test(t)) return { action: 'high', label: 'High' };
      if (/\b(down|lower|dive|sink|bottom|dip)\b/.test(t)) return { action: 'down', label: 'Down' };
      if (/\b(low)\b/.test(t)) return { action: 'low', label: 'Low' };
      if (/\b(left|back|slow)\b/.test(t)) return { action: 'left', label: 'Back' };
      if (/\b(right|forward|ahead|fast)\b/.test(t)) return { action: 'right', label: 'Forward' };
      if (/\b(stop|hold|stay|center|middle|steady|hover|wait)\b/.test(t)) return { action: 'hover', label: 'Steady' };
      if (/\b(pause|freeze)\b/.test(t)) return { action: 'pause', label: 'Pause' };
      if (/\b(resume|continue|unpause)\b/.test(t)) return { action: 'resume', label: 'Resume' };
      if (/\b(restart|again|replay|retry)\b/.test(t)) return { action: 'restart', label: 'Play Again' };
      if (/\b(start|begin|play)\b/.test(t)) return { action: 'start', label: 'Start' };
      return null;
    }

    flash(label) {
      this.lastCommand = label;
      if (this.lastCmdTimer) clearTimeout(this.lastCmdTimer);
      this.lastCmdTimer = setTimeout(() => {
        this.lastCommand = '';
        this.emit(true);
      }, 1150);
      this.emit(true);
    }

    emit(force) {
      if (!force && !this.active) return;
      this.onSnapshot(this.getSnapshot());
    }
  }

  /* -------------------- DOM Bindings -------------------- */
  const $ = (id) => document.getElementById(id);
  const canvas = $('gameCanvas');
  const ctx = canvas.getContext('2d');

  const ui = {
    hud: $('hud'),
    hudScore: $('hudScore'),
    hudStage: $('hudStage'),
    hudComboSep: $('hudComboSep'),
    hudCombo: $('hudCombo'),
    hudLevelBar: $('hudLevelBar'),
    hudHearts: $('hudHearts'),
    hudHeartsText: $('hudHeartsText'),
    hudShieldWrap: $('hudShieldWrap'),
    hudStarWrap: $('hudStarWrap'),
    hudStarBar: $('hudStarBar'),
    hudVoiceBtn: $('hudVoiceBtn'),
    hudVoiceText: $('hudVoiceText'),
    hudVoiceBars: $('hudVoiceBars'),
    hudBest: $('hudBest'),
    hudMuteBtn: $('hudMuteBtn'),
    hudVolOn: $('hudVolOn'),
    hudVolOff: $('hudVolOff'),
    hudPauseBtn: $('hudPauseBtn'),
    hudPauseIcon: $('hudPauseIcon'),
    hudPlayIcon: $('hudPlayIcon'),
    hudVoiceStrip: $('hudVoiceStrip'),
    hudDbMeter: $('hudDbMeter'),
    hudDbVal: $('hudDbVal'),
    hudDbFill: $('hudDbFill'),
    hudDbThreshold: $('hudDbThreshold'),
    hudDbDir: $('hudDbDir'),
    hudWordsHint: $('hudWordsHint'),
    hudLastCmdWrap: $('hudLastCmdWrap'),
    hudLastCmd: $('hudLastCmd'),
    hudModeSwitch: $('hudModeSwitch'),
    hudVoiceErrorWrap: $('hudVoiceErrorWrap'),
    hudVoiceError: $('hudVoiceError'),
    bottomTip: $('bottomTip'),
    titleOverlay: $('titleOverlay'),
    difficultyGroup: $('difficultyGroup'),
    difficultyDesc: $('difficultyDesc'),
    startBtn: $('startBtn'),
    titleVoiceBtn: $('titleVoiceBtn'),
    titleVoiceBars: $('titleVoiceBars'),
    titleVoiceLabel: $('titleVoiceLabel'),
    titleMuteBtn: $('titleMuteBtn'),
    titleVolOn: $('titleVolOn'),
    titleVolOff: $('titleVolOff'),
    titleVoicePanel: $('titleVoicePanel'),
    modeLiftBtn: $('modeLiftBtn'),
    modeCmdBtn: $('modeCmdBtn'),
    titleLiftArea: $('titleLiftArea'),
    titleCmdArea: $('titleCmdArea'),
    titleLastCmd: $('titleLastCmd'),
    titleDbVal: $('titleDbVal'),
    titleDbFill: $('titleDbFill'),
    titleDbThreshold: $('titleDbThreshold'),
    titleDbDir: $('titleDbDir'),
    thresholdSlider: $('thresholdSlider'),
    thresholdReadout: $('thresholdReadout'),
    titleVoiceError: $('titleVoiceError'),
    titleBestWrap: $('titleBestWrap'),
    titleBest: $('titleBest'),
    pauseOverlay: $('pauseOverlay'),
    pauseMeta: $('pauseMeta'),
    resumeBtn: $('resumeBtn'),
    pauseRestartBtn: $('pauseRestartBtn'),
    pauseTitleBtn: $('pauseTitleBtn'),
    gameOverOverlay: $('gameOverOverlay'),
    gameOverTitle: $('gameOverTitle'),
    gameOverReason: $('gameOverReason'),
    finalScore: $('finalScore'),
    finalBestLine: $('finalBestLine'),
    statDelivered: $('statDelivered'),
    statPerfect: $('statPerfect'),
    statStreak: $('statStreak'),
    playAgainBtn: $('playAgainBtn'),
    changeModeBtn: $('changeModeBtn'),
  };

  /* -------------------- Game State -------------------- */
  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = 1;
  let groundY = 640;

  let gameState = 'TITLE_MENU';
  let difficulty = 'festive';
  let bestScores = loadBestScores();
  const audio = new FestiveAudio(loadMuted());

  let time = 0;
  let scrollX = 0;
  let speed = 110;
  let nextId = 1;
  let score = 0;
  let combo = 0;
  let bestCombo = 0;
  let level = 1;
  let hearts = 3;
  let delivered = 0;
  let perfectDrops = 0;
  let isNewBest = false;
  let endReason = '';

  let shakeMag = 0;
  let hazardTimer = 2.6;
  let collectibleTimer = 4.0;
  let shootingStarTimer = 3.2;
  let hudThrottle = 0;

  let voiceImpulseY = 0;
  let voiceImpulseX = 0;
  let voiceImpulseTimer = 0;
  let voiceTargetYNorm = null;

  let stars = [];
  let shootingStars = [];
  let snowflakes = [];
  let bokehOrbs = [];
  let houses = [];
  let gifts = [];
  let hazards = [];
  let collectibles = [];
  let particles = [];
  let floatingTexts = [];
  let sleighTrail = [];
  let sleigh = null;

  const keys = new Set();
  let pointerActive = false;
  let pointerY = null;

  const voice = new VoiceController(
    (action) => handleVoiceAction(action),
    (snap) => updateVoiceUI(snap)
  );

  function createSleigh() {
    return {
      x: Math.max(130, Math.min(240, width * 0.2)),
      y: Math.max(150, height * 0.3),
      vx: 0,
      vy: 0,
      tilt: 0,
      invulnTimer: 0,
      dropCooldown: 0,
      starlightTimer: 0,
      hasShield: false,
      recoil: 0,
      gallopPhase: 0,
      scarfPhase: 0,
    };
  }

  function initBackdrop() {
    stars = [];
    for (let i = 0; i < 86; i++) {
      stars.push({
        x: Math.random(),
        y: Math.random(),
        radius: 0.7 + Math.random() * 1.45,
        phase: Math.random() * Math.PI * 2,
        speed: 1 + Math.random() * 2.2,
        brightness: 0.45 + Math.random() * 0.55,
      });
    }
    snowflakes = [];
    for (let i = 0; i < 115; i++) {
      const layer = i < 50 ? 0 : i < 92 ? 1 : 2;
      snowflakes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: layer === 0 ? randRange(1, 1.9) : layer === 1 ? randRange(1.8, 3) : randRange(2.6, 4.3),
        speedY: layer === 0 ? randRange(26, 44) : layer === 1 ? randRange(48, 76) : randRange(78, 118),
        driftX: layer === 0 ? randRange(-14, -4) : layer === 1 ? randRange(-26, -10) : randRange(-40, -18),
        phase: Math.random() * Math.PI * 2,
        layer,
        alpha: layer === 0 ? randRange(0.32, 0.56) : layer === 1 ? randRange(0.5, 0.78) : randRange(0.66, 0.92),
      });
    }
    bokehOrbs = [];
    const orbCols = ['rgba(253, 224, 71, ALPHA)', 'rgba(110, 231, 183, ALPHA)', 'rgba(186, 230, 253, ALPHA)'];
    for (let i = 0; i < 11; i++) {
      bokehOrbs.push({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: randRange(36, 78),
        speedX: randRange(-18, -7),
        speedY: randRange(-6, 6),
        phase: Math.random() * Math.PI * 2,
        alpha: randRange(0.055, 0.1),
        color: orbCols[i % orbCols.length],
      });
    }
  }

  function spawnHouse(x, allowGolden) {
    const cfg = DIFFICULTIES[difficulty];
    const w = randRange(148, 232);
    const h = randRange(108, 168);
    const roofH = randRange(38, 60);
    const styles = ['gable', 'hip', 'steep'];
    const roofStyle = styles[Math.floor(Math.random() * styles.length)];

    const windows = [];
    const cols = w > 195 ? 3 : 2;
    const rows = h > 135 ? 2 : 1;
    const winW = 22;
    const winH = 26;
    const marginX = 24;
    const spanX = w - marginX * 2 - winW;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const rx = marginX + (c / (cols - 1)) * spanX;
        const ry = 22 + r * 48;
        if (ry + winH > h - 18) continue;
        windows.push({
          rx,
          ry,
          w: winW,
          h: winH,
          lit: Math.random() < 0.74,
          arched: r === 0 && roofStyle === 'gable' && Math.random() < 0.45,
        });
      }
    }

    const isGolden = allowGolden && Math.random() < 0.16;
    const isWide = !isGolden && Math.random() < 0.24;
    const baseW = randRange(cfg.chimneyMinWidth, cfg.chimneyMaxWidth);
    const chimneyW = isWide ? baseW + 16 : baseW;

    return {
      id: nextId++,
      x,
      width: w,
      height: h,
      roofHeight: roofH,
      roofStyle,
      wallColor: HOUSE_WALLS[Math.floor(Math.random() * HOUSE_WALLS.length)],
      roofColor: HOUSE_ROOFS[Math.floor(Math.random() * HOUSE_ROOFS.length)],
      windows,
      chimney: {
        offsetX: randRange(chimneyW * 0.65, w - chimneyW * 0.65),
        width: chimneyW,
        height: randRange(30, 44),
        kind: isGolden ? 'golden' : isWide ? 'wide' : 'standard',
        delivered: false,
        missed: false,
        celebrateTimer: 1,
        smokeTimer: Math.random() * 0.6,
      },
      tree: Math.random() < 0.42
        ? {
            offsetX: Math.random() < 0.5 ? -20 : w + 20,
            height: randRange(66, 98),
            width: randRange(44, 58),
            hasLights: Math.random() < 0.68,
          }
        : null,
      hasStringLights: Math.random() < 0.88,
      hasDoor: Math.random() < 0.72,
      hasLamppost: Math.random() < 0.54,
      lamppostSide: Math.random() < 0.5 ? 'left' : 'right',
      icicleSeed: Math.random() * 10,
      lightPhase: Math.random() * Math.PI * 2,
    };
  }

  function seedInitialHouses() {
    houses = [];
    let cx = -60;
    while (cx < width + 420) {
      const h = spawnHouse(cx, false);
      houses.push(h);
      cx += h.width + randRange(58, 112);
    }
  }

  function getChimneyTop(house) {
    if (!house.chimney) return null;
    const topY = groundY - house.height;
    const baseY = topY - house.roofHeight * 0.55;
    const cx = house.x + house.chimney.offsetX;
    return {
      cx,
      left: cx - house.chimney.width / 2,
      right: cx + house.chimney.width / 2,
      lipY: baseY - house.chimney.height,
    };
  }

  /* -------------------- Actions -------------------- */
  function startGame(nextDiff) {
    if (nextDiff) difficulty = nextDiff;
    const cfg = DIFFICULTIES[difficulty];
    audio.unlock();
    audio.playStart();
    gameState = 'PLAYING';
    score = 0;
    combo = 0;
    bestCombo = 0;
    level = 1;
    hearts = cfg.startingHearts;
    delivered = 0;
    perfectDrops = 0;
    isNewBest = false;
    endReason = '';
    speed = cfg.baseSpeed;
    shakeMag = 0;
    gifts = [];
    hazards = [];
    collectibles = [];
    particles = [];
    floatingTexts = [];
    sleighTrail = [];
    voiceImpulseY = 0;
    voiceImpulseX = 0;
    voiceImpulseTimer = 0;
    voiceTargetYNorm = null;
    hazardTimer = 2.6;
    collectibleTimer = 3.2;
    sleigh = createSleigh();
    sleigh.x = Math.max(130, Math.min(250, width * 0.21));
    sleigh.y = Math.max(130, groundY * 0.32);

    houses = [];
    let cx = width * 0.38;
    while (cx < width + 420) {
      const h = spawnHouse(cx, true);
      houses.push(h);
      cx += h.width + randRange(cfg.houseGapMin, cfg.houseGapMax);
    }
    syncUI();
  }

  function pauseGame() {
    if (gameState !== 'PLAYING') return;
    gameState = 'PAUSED';
    keys.clear();
    syncUI();
  }

  function resumeGame() {
    if (gameState !== 'PAUSED') return;
    gameState = 'PLAYING';
    syncUI();
  }

  function returnToTitle() {
    gameState = 'TITLE_MENU';
    keys.clear();
    gifts = [];
    hazards = [];
    collectibles = [];
    floatingTexts = [];
    sleigh = createSleigh();
    seedInitialHouses();
    syncUI();
  }

  function dropGift() {
    if (gameState !== 'PLAYING' || sleigh.dropCooldown > 0) return;
    const cfg = DIFFICULTIES[difficulty];
    const style = GIFT_STYLES[Math.floor(Math.random() * GIFT_STYLES.length)];
    sleigh.dropCooldown = cfg.dropCooldown;
    sleigh.recoil = 1;
    gifts.push({
      id: nextId++,
      x: sleigh.x - 10,
      y: sleigh.y + 18,
      vx: speed * GIFT_FORWARD_RATIO * 0.42,
      vy: Math.max(60, sleigh.vy * 0.25 + 65),
      rotation: randRange(-0.18, 0.18),
      vRot: randRange(-2.4, 2.4),
      size: 22,
      boxColor: style.box,
      ribbonColor: style.ribbon,
      active: true,
      homing: sleigh.starlightTimer > 0,
      trail: [],
    });
    for (let i = 0; i < 4; i++) {
      particles.push({
        x: sleigh.x - 10,
        y: sleigh.y + 18,
        vx: randRange(-40, 20),
        vy: randRange(-20, 40),
        size: randRange(2, 4),
        alpha: 0.9,
        life: 0.35,
        maxLife: 0.35,
        color: sleigh.starlightTimer > 0 ? '#FCD34D' : '#F8FAFC',
        shape: 'circle',
        rotation: 0,
        vRot: 0,
        gravity: 30,
      });
    }
    audio.unlock();
    audio.playDrop();
  }

  function handleVoiceAction(action) {
    if (action === 'start') {
      if (gameState === 'TITLE_MENU' || gameState === 'GAME_OVER') startGame();
      else if (gameState === 'PAUSED') resumeGame();
      return;
    }
    if (action === 'restart') {
      if (gameState !== 'TITLE_MENU') startGame();
      return;
    }
    if (action === 'pause') return pauseGame();
    if (action === 'resume') return resumeGame();
    if (gameState !== 'PLAYING') return;

    if (action === 'drop') dropGift();
    else if (action === 'up') {
      voiceTargetYNorm = null;
      voiceImpulseY = -1;
      voiceImpulseTimer = 0.72;
    } else if (action === 'down') {
      voiceTargetYNorm = null;
      voiceImpulseY = 1;
      voiceImpulseTimer = 0.72;
    } else if (action === 'high') voiceTargetYNorm = 0.14;
    else if (action === 'low') voiceTargetYNorm = 0.88;
    else if (action === 'hover') {
      voiceTargetYNorm = null;
      voiceImpulseY = 0;
      voiceImpulseX = 0;
      voiceImpulseTimer = 0;
    } else if (action === 'left') {
      voiceImpulseX = -1;
      voiceImpulseTimer = 0.65;
    } else if (action === 'right') {
      voiceImpulseX = 1;
      voiceImpulseTimer = 0.65;
    }
  }

  function checkBestScore() {
    if (score > bestScores[difficulty]) {
      bestScores[difficulty] = score;
      isNewBest = true;
      saveBestScores(bestScores);
    }
  }

  /* -------------------- Simulation Update -------------------- */
  function update(dt) {
    if (gameState === 'PAUSED') return;
    time += dt;
    shakeMag = Math.max(0, shakeMag - dt * 28);

    const cfg = DIFFICULTIES[difficulty];
    if (gameState === 'PLAYING') {
      const targetSpeed = Math.min(cfg.maxSpeed, cfg.baseSpeed + (level - 1) * cfg.speedRampPerLevel);
      speed += (targetSpeed - speed) * Math.min(1, dt * 2.5);
    } else if (gameState === 'TITLE_MENU') {
      speed = 110;
    } else {
      speed = Math.max(42, speed - dt * 95);
    }
    scrollX += speed * dt;

    for (const f of snowflakes) {
      f.y += f.speedY * dt;
      f.x += (f.driftX - speed * (0.08 + f.layer * 0.08)) * dt + Math.sin(time * 1.6 + f.phase) * 14 * dt;
      if (f.y > height + 10) {
        f.y = -10;
        f.x = Math.random() * (width + 80);
      }
      if (f.x < -16) f.x = width + 12;
    }

    for (const orb of bokehOrbs) {
      orb.x += (orb.speedX - speed * 0.14) * dt;
      orb.y += orb.speedY * dt + Math.sin(time * 0.9 + orb.phase) * 6 * dt;
      if (orb.x < -orb.radius * 2) {
        orb.x = width + orb.radius;
        orb.y = Math.random() * height;
      }
    }

    shootingStarTimer -= dt;
    if (shootingStarTimer <= 0) {
      shootingStarTimer = randRange(4.8, 9.5);
      shootingStars.push({
        x: randRange(width * 0.25, width * 0.92),
        y: randRange(24, groundY * 0.26),
        vx: -randRange(320, 480),
        vy: randRange(120, 210),
        life: 0.95,
        maxLife: 0.95,
        length: randRange(75, 130),
      });
    }
    for (const s of shootingStars) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    shootingStars = shootingStars.filter((s) => s.life > 0);

    updateSleigh(dt);
    updateHouses(dt);

    if (gameState === 'PLAYING') {
      updateGifts(dt);
      updateHazards(dt);
      updateCollectibles(dt);
      spawnTickers(dt);
    } else if (gifts.length > 0) {
      updateGifts(dt);
    }

    for (const p of particles) {
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    }
    particles = particles.filter((p) => p.life > 0);

    for (const ft of floatingTexts) {
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.25, dt);
    }
    floatingTexts = floatingTexts.filter((ft) => ft.life > 0);

    hudThrottle += dt;
    if (hudThrottle >= 0.08 && gameState === 'PLAYING') {
      hudThrottle = 0;
      syncUI();
    }
  }

  function updateSleigh(dt) {
    sleigh.gallopPhase += dt * (gameState === 'PLAYING' ? 11.5 : 7.5);
    sleigh.scarfPhase += dt * 11;
    sleigh.dropCooldown = Math.max(0, sleigh.dropCooldown - dt);
    sleigh.invulnTimer = Math.max(0, sleigh.invulnTimer - dt);
    sleigh.starlightTimer = Math.max(0, sleigh.starlightTimer - dt);
    sleigh.recoil = Math.max(0, sleigh.recoil - dt * 5.2);

    const minY = 96;
    const maxY = Math.max(minY + 80, groundY - 265);
    const minX = 95;
    const maxX = Math.max(minX + 120, Math.min(width * 0.44, 480));

    for (const pt of sleighTrail) {
      pt.x -= speed * dt;
      pt.alpha = Math.max(0, pt.alpha - dt * 1.75);
    }
    sleighTrail.push({ x: sleigh.x - 30, y: sleigh.y + 18, alpha: 0.95 });
    if (sleighTrail.length > 24) sleighTrail.shift();
    sleighTrail = sleighTrail.filter((pt) => pt.alpha > 0.02);

    if (gameState === 'TITLE_MENU') {
      const targetX = width * 0.28;
      const targetY = Math.max(130, groundY * 0.27) + Math.sin(time * 1.15) * 24;
      sleigh.x += (targetX - sleigh.x) * dt * 2;
      sleigh.vy = (targetY - sleigh.y) * 3.5;
      sleigh.y += (targetY - sleigh.y) * dt * 3;
      sleigh.tilt = clamp(sleigh.vy * 0.0022, -0.14, 0.14);
      return;
    }

    if (gameState !== 'PLAYING') {
      sleigh.vy *= 0.94;
      sleigh.tilt *= 0.94;
      return;
    }

    if (voiceImpulseTimer > 0) {
      voiceImpulseTimer = Math.max(0, voiceImpulseTimer - dt);
      if (voiceImpulseTimer === 0) {
        voiceImpulseY = 0;
        voiceImpulseX = 0;
      }
    }

    let inputY = 0;
    let inputX = 0;
    if (keys.has('ArrowUp') || keys.has('KeyW')) inputY -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) inputY += 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) inputX -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) inputX += 1;

    const maxVy = 430;
    const maxVx = 310;

    if (inputY !== 0) {
      pointerActive = false;
      voiceTargetYNorm = null;
      sleigh.vy += (inputY * maxVy - sleigh.vy) * Math.min(1, dt * 11);
    } else if (voice.active && voice.mode === 'lift') {
      const drive = voice.getVerticalDrive();
      const targetVy = -drive * (drive >= 0 ? 410 : 320);
      sleigh.vy += (targetVy - sleigh.vy) * Math.min(1, dt * (drive > 0 ? 9.5 : 5.5));
    } else if (voiceImpulseY !== 0) {
      sleigh.vy += (voiceImpulseY * (maxVy * 0.72) - sleigh.vy) * Math.min(1, dt * 9);
    } else if (voiceTargetYNorm !== null) {
      const target = minY + voiceTargetYNorm * (maxY - minY);
      sleigh.vy = clamp((target - sleigh.y) * 5.5, -maxVy * 0.85, maxVy * 0.85);
    } else if (pointerActive && pointerY !== null) {
      const target = clamp(pointerY, minY, maxY);
      sleigh.vy = clamp((target - sleigh.y) * 8.5, -maxVy, maxVy);
    } else {
      sleigh.vy *= Math.pow(0.015, dt);
    }

    if (inputX !== 0) sleigh.vx += (inputX * maxVx - sleigh.vx) * Math.min(1, dt * 10);
    else if (voiceImpulseX !== 0) sleigh.vx += (voiceImpulseX * (maxVx * 0.72) - sleigh.vx) * Math.min(1, dt * 8);
    else sleigh.vx *= Math.pow(0.02, dt);

    sleigh.x = clamp(sleigh.x + sleigh.vx * dt, minX, maxX);
    sleigh.y = clamp(sleigh.y + sleigh.vy * dt, minY, maxY);
    const targetTilt = clamp(sleigh.vy * 0.00072 + sleigh.vx * 0.00022, -0.22, 0.22);
    sleigh.tilt += (targetTilt - sleigh.tilt) * Math.min(1, dt * 10);

    if (Math.random() < (sleigh.starlightTimer > 0 ? 0.82 : 0.36)) {
      particles.push({
        x: sleigh.x - 32,
        y: sleigh.y + 18 + randRange(-3, 3),
        vx: -speed * 0.35 + randRange(-20, 10),
        vy: randRange(-14, 14),
        size: sleigh.starlightTimer > 0 ? randRange(3.2, 5.8) : randRange(2.0, 3.4),
        alpha: sleigh.starlightTimer > 0 ? 0.94 : 0.55,
        life: randRange(0.36, 0.62),
        maxLife: 0.62,
        color: sleigh.starlightTimer > 0 ? '#FCD34D' : '#FEF3C7',
        shape: sleigh.starlightTimer > 0 ? 'star' : 'circle',
        rotation: Math.random() * Math.PI,
        vRot: randRange(-3, 3),
        gravity: 8,
      });
    }
  }

  function updateHouses(dt) {
    const cfg = DIFFICULTIES[difficulty];
    let rightMost = 0;
    for (const house of houses) {
      house.x -= speed * dt;
      rightMost = Math.max(rightMost, house.x + house.width);
      if (!house.chimney) continue;
      if (house.chimney.delivered && house.chimney.celebrateTimer > 0) {
        house.chimney.celebrateTimer = Math.max(0, house.chimney.celebrateTimer - dt * 1.1);
      }
      house.chimney.smokeTimer -= dt;
      if (house.chimney.smokeTimer <= 0) {
        house.chimney.smokeTimer = randRange(0.24, 0.44);
        const top = getChimneyTop(house);
        if (top && top.cx > -40 && top.cx < width + 60) {
          particles.push({
            x: top.cx + randRange(-8, 8),
            y: top.lipY - 4,
            vx: -speed * 0.28 + randRange(-12, 16),
            vy: randRange(-48, -28),
            size: randRange(6, 11),
            alpha: house.chimney.delivered ? 0.52 : 0.32,
            life: randRange(1.1, 1.7),
            maxLife: 1.7,
            color: house.chimney.kind === 'golden' ? '#FEF3C7' : '#E2E8F0',
            shape: 'smoke',
            rotation: 0,
            vRot: 0,
            gravity: -10,
          });
        }
      }
      if (gameState === 'PLAYING' && !house.chimney.delivered && !house.chimney.missed) {
        const top = getChimneyTop(house);
        if (top && top.right < -20) {
          house.chimney.missed = true;
          if (combo > 0) {
            combo = 0;
            syncUI();
          }
        }
      }
    }
    houses = houses.filter((h) => h.x + h.width + 80 > 0);
    while (rightMost < width + 420) {
      const h = spawnHouse(rightMost + randRange(cfg.houseGapMin, cfg.houseGapMax), gameState === 'PLAYING');
      houses.push(h);
      rightMost = h.x + h.width;
    }
  }

  function updateGifts(dt) {
    for (const gift of gifts) {
      if (!gift.active) continue;
      gift.trail.push({ x: gift.x, y: gift.y, alpha: 0.9 });
      if (gift.trail.length > 9) gift.trail.shift();
      for (const pt of gift.trail) pt.alpha = Math.max(0, pt.alpha - dt * 3.8);

      if (gift.homing) {
        let bestX = null;
        let bestDist = Infinity;
        for (const h of houses) {
          if (!h.chimney || h.chimney.delivered || h.chimney.missed) continue;
          const top = getChimneyTop(h);
          if (!top || top.lipY < gift.y - 10) continue;
          const dx = Math.abs(top.cx - gift.x);
          if (dx < 210 && dx < bestDist) {
            bestDist = dx;
            bestX = top.cx;
          }
        }
        if (bestX !== null) {
          gift.vx += (clamp((bestX - gift.x) * 5.2, -320, 320) - gift.vx) * Math.min(1, dt * 8);
        }
      }

      gift.vy += GRAVITY * dt;
      gift.x += gift.vx * dt;
      gift.y += gift.vy * dt;
      gift.rotation += gift.vRot * dt;

      let landed = false;
      for (const house of houses) {
        if (!house.chimney || house.chimney.delivered) continue;
        const top = getChimneyTop(house);
        if (!top) continue;
        if (gift.x >= top.left - 16 && gift.x <= top.right + 16 && gift.vy > 0 && gift.y >= top.lipY - 10 && gift.y <= top.lipY + 26) {
          handleGiftDelivered(house, top.cx, top.lipY, gift.x);
          gift.active = false;
          landed = true;
          break;
        }
      }
      if (landed) continue;

      if (gift.y >= groundY - 4) {
        gift.active = false;
        audio.playGroundThud();
        for (let i = 0; i < 6; i++) {
          particles.push({
            x: gift.x,
            y: groundY - 4,
            vx: randRange(-70, 70),
            vy: randRange(-110, -30),
            size: randRange(3, 5.5),
            alpha: 0.85,
            life: 0.45,
            maxLife: 0.45,
            color: '#F1F5F9',
            shape: 'circle',
            rotation: 0,
            vRot: 0,
            gravity: 280,
          });
        }
      }
    }
    gifts = gifts.filter((g) => g.active && g.x > -60 && g.x < width + 120);
  }

  function handleGiftDelivered(house, cx, lipY, giftX) {
    const ch = house.chimney;
    ch.delivered = true;
    ch.missed = false;
    ch.celebrateTimer = 1.6;

    const cfg = DIFFICULTIES[difficulty];
    delivered += 1;
    combo += 1;
    bestCombo = Math.max(bestCombo, combo);
    const isPerfect = Math.abs(giftX - cx) <= ch.width * 0.28;
    const isGolden = ch.kind === 'golden';
    if (isPerfect) perfectDrops += 1;

    const mult = Math.min(MAX_COMBO_MULTIPLIER, 1 + Math.floor((combo - 1) / 2));
    const pts = Math.round(((isGolden ? 250 : 100) + (isPerfect ? 50 : 0)) * mult * cfg.scoreMultiplier);
    score += pts;

    let healed = false;
    if (isGolden && hearts < cfg.maxHearts) {
      hearts += 1;
      healed = true;
    }

    const newLevel = 1 + Math.floor(delivered / DELIVERIES_PER_LEVEL);
    if (newLevel > level) {
      level = newLevel;
      audio.playLevelUp();
      floatingTexts.push({
        x: width * 0.5,
        y: Math.max(115, height * 0.24),
        vy: -24,
        text: `Stage ${level}`,
        subtext: 'Faster sleigh winds',
        color: '#FCD34D',
        life: 1.45,
        maxLife: 1.45,
        scale: 1.25,
      });
    }

    audio.playDelivery(combo, isPerfect, isGolden);
    particles.push({
      x: cx,
      y: lipY,
      vx: 0,
      vy: 0,
      size: 24,
      alpha: 0.9,
      life: 0.45,
      maxLife: 0.45,
      color: isGolden ? '#FCD34D' : isPerfect ? '#34D399' : '#FDE68A',
      shape: 'ring',
      rotation: 0,
      vRot: 0,
      gravity: 0,
    });

    const cols = ['#FCD34D', '#EF4444', '#10B981', '#F8FAFC', '#38BDF8'];
    const count = isGolden ? 18 : isPerfect ? 14 : 9;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: cx,
        y: lipY - 4,
        vx: randRange(-155, 155),
        vy: randRange(-260, -80),
        size: randRange(4, 7),
        alpha: 1,
        life: randRange(0.65, 1.05),
        maxLife: 1.05,
        color: cols[i % cols.length],
        shape: i % 3 === 0 ? 'star' : 'confetti',
        rotation: Math.random() * Math.PI,
        vRot: randRange(-8, 8),
        gravity: 340,
      });
    }

    const subs = [];
    if (isGolden) subs.push(healed ? 'Golden · +1 Heart' : 'Golden');
    else if (isPerfect) subs.push('Perfect');
    if (mult > 1) subs.push(`×${mult}`);
    floatingTexts.push({
      x: cx,
      y: lipY - 34,
      vy: -56,
      text: `+${pts}`,
      subtext: subs.join(' · ') || '',
      color: isGolden ? '#FCD34D' : isPerfect ? '#6EE7B7' : '#FFFFFF',
      life: 0.95,
      maxLife: 0.95,
      scale: isGolden ? 1.15 : isPerfect ? 1.06 : 0.96,
    });

    checkBestScore();
    syncUI();
  }

  function spawnTickers(dt) {
    const cfg = DIFFICULTIES[difficulty];
    hazardTimer -= dt;
    if (hazardTimer <= 0) {
      const levelBoost = Math.max(0.55, 1 - (level - 1) * 0.06);
      hazardTimer = randRange(cfg.hazardIntervalMin, cfg.hazardIntervalMax) * levelBoost;
      const maxFlyY = Math.max(150, groundY - 265);
      if (Math.random() < 0.62) {
        const y = clamp(sleigh.y + randRange(-120, 120), 96, maxFlyY);
        hazards.push({
          id: nextId++,
          kind: 'snowball',
          x: width + 240,
          y,
          baseY: y,
          vx: speed * cfg.snowballSpeedMult,
          radius: randRange(18, 24),
          width: 44,
          height: 44,
          phase: Math.random() * Math.PI * 2,
          rotation: 0,
          hit: false,
        });
      } else {
        const y = randRange(110, maxFlyY - 10);
        hazards.push({
          id: nextId++,
          kind: 'storm_cloud',
          x: width + 95,
          y,
          baseY: y,
          vx: speed * 0.92,
          radius: 34,
          width: 78,
          height: 44,
          phase: Math.random() * Math.PI * 2,
          rotation: 0,
          hit: false,
        });
      }
    }

    collectibleTimer -= dt;
    if (collectibleTimer <= 0) {
      collectibleTimer = randRange(4.4, 7.2);
      const roll = Math.random();
      let kind = 'redbull';
      if (roll < 0.22 && sleigh.starlightTimer <= 1) kind = 'starlight';
      else if (roll < 0.42 && !sleigh.hasShield) kind = 'shield';
      const baseY = randRange(110, Math.max(175, groundY - 285));
      collectibles.push({
        id: nextId++,
        kind,
        x: width + 60,
        y: baseY,
        baseY,
        phase: Math.random() * Math.PI * 2,
        radius: 20,
        collected: false,
      });
    }
  }

  function updateHazards(dt) {
    const sx = sleigh.x + 16;
    const sy = sleigh.y + 1;
    for (const h of hazards) {
      h.x -= h.vx * dt;
      if (h.kind === 'snowball') h.rotation -= dt * 7.5;
      else h.y = h.baseY + Math.sin(time * 2.1 + h.phase) * 18;
      if (h.hit || sleigh.invulnTimer > 0) continue;
      const hitW = h.kind === 'snowball' ? 42 + h.radius * 0.8 : 42 + h.width * 0.36;
      const hitH = h.kind === 'snowball' ? 20 + h.radius * 0.78 : 20 + h.height * 0.38;
      if (Math.abs(sx - h.x) < hitW && Math.abs(sy - h.y) < hitH) {
        h.hit = true;
        handlePlayerHit(h.x, h.y);
      }
    }
    hazards = hazards.filter((h) => h.x > -140 && !h.hit);
  }

  function handlePlayerHit(hx, hy) {
    if (sleigh.hasShield) {
      sleigh.hasShield = false;
      sleigh.invulnTimer = 1.1;
      shakeMag = 6;
      audio.playHit(true);
      particles.push({ x: sleigh.x + 18, y: sleigh.y, vx: 0, vy: 0, size: 62, alpha: 0.9, life: 0.4, maxLife: 0.4, color: '#7DD3FC', shape: 'ring', rotation: 0, vRot: 0, gravity: 0 });
      floatingTexts.push({ x: sleigh.x + 16, y: sleigh.y - 36, vy: -42, text: 'Blocked', subtext: '', color: '#7DD3FC', life: 0.85, maxLife: 0.85, scale: 1 });
      syncUI();
      return;
    }
    hearts -= 1;
    combo = 0;
    sleigh.invulnTimer = 1.6;
    shakeMag = 12;
    audio.playHit(false);
    for (let i = 0; i < 16; i++) {
      particles.push({
        x: hx,
        y: hy,
        vx: randRange(-170, 170),
        vy: randRange(-160, 140),
        size: randRange(3, 6),
        alpha: 1,
        life: randRange(0.45, 0.8),
        maxLife: 0.8,
        color: i % 2 === 0 ? '#F1F5F9' : '#7DD3FC',
        shape: 'circle',
        rotation: 0,
        vRot: 0,
        gravity: 160,
      });
    }
    if (hearts <= 0) {
      hearts = 0;
      gameState = 'GAME_OVER';
      endReason = 'Sleigh grounded by winter storm';
      checkBestScore();
      audio.playGameOver();
    }
    syncUI();
  }

  function updateCollectibles(dt) {
    const sx = sleigh.x + 22;
    const sy = sleigh.y - 2;
    for (const item of collectibles) {
      if (item.collected) continue;
      item.x -= speed * 0.96 * dt;
      item.y = item.baseY + Math.sin(time * 3.1 + item.phase) * 12;
      if (Math.hypot(sx - item.x, sy - item.y) < item.radius + 54) {
        item.collected = true;
        audio.playPickup(item.kind);
        if (item.kind === 'redbull') {
          const pts = Math.round(100 * DIFFICULTIES[difficulty].scoreMultiplier);
          score += pts;
          floatingTexts.push({ x: item.x, y: item.y - 22, vy: -48, text: `+${pts}`, subtext: 'Red Bull', color: '#93C5FD', life: 0.95, maxLife: 0.95, scale: 1 });
        } else if (item.kind === 'starlight') {
          sleigh.starlightTimer = 6.5;
          score += 150;
          floatingTexts.push({ x: item.x, y: item.y - 22, vy: -46, text: 'Starlight Guide', subtext: 'Auto-aim drops · 6s', color: '#FCD34D', life: 1.25, maxLife: 1.25, scale: 1.05 });
        } else {
          sleigh.hasShield = true;
          score += 75;
          floatingTexts.push({ x: item.x, y: item.y - 22, vy: -46, text: 'Frost Shield', subtext: 'Blocks next hit', color: '#7DD3FC', life: 1.15, maxLife: 1.15, scale: 1.02 });
        }
        const bCol = item.kind === 'starlight' ? '#FCD34D' : item.kind === 'shield' ? '#7DD3FC' : '#60A5FA';
        for (let i = 0; i < 10; i++) {
          particles.push({
            x: item.x,
            y: item.y,
            vx: randRange(-120, 120),
            vy: randRange(-120, 120),
            size: randRange(3, 6),
            alpha: 1,
            life: randRange(0.4, 0.7),
            maxLife: 0.7,
            color: bCol,
            shape: 'star',
            rotation: Math.random() * Math.PI,
            vRot: randRange(-6, 6),
            gravity: 20,
          });
        }
        checkBestScore();
        syncUI();
      }
    }
    collectibles = collectibles.filter((c) => !c.collected && c.x > -80);
  }

  /* -------------------- Renderer -------------------- */
  function render() {
    const shakeX = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag : 0;
    const shakeY = shakeMag > 0.2 ? (Math.random() - 0.5) * shakeMag : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // Polar sky
    const sky = ctx.createLinearGradient(0, 0, 0, groundY);
    sky.addColorStop(0, '#050B18');
    sky.addColorStop(0.32, '#0B1B36');
    sky.addColorStop(0.66, '#153156');
    sky.addColorStop(1, '#2B4E73');
    ctx.fillStyle = sky;
    ctx.fillRect(-16, -16, width + 32, height + 32);

    drawStars();
    drawShootingStars();
    drawAurora();
    drawMoon();
    drawMountainLayer(scrollX * 0.06, 195, 0.7, '#11233D', '#3B6491', 0.25);
    drawMountainLayer(scrollX * 0.14, 134, 0.8, '#17304F', '#527CA8', 0.45);

    const mist = ctx.createLinearGradient(0, groundY - 170, 0, groundY);
    mist.addColorStop(0, 'rgba(148,197,232,0)');
    mist.addColorStop(1, 'rgba(186,214,240,0.16)');
    ctx.fillStyle = mist;
    ctx.fillRect(-16, groundY - 170, width + 32, 170);

    drawDistantVillage(scrollX * 0.24);
    drawTreeRidge(scrollX * 0.36, '#0E2136');
    drawSnowflakes(0);
    drawSnowflakes(1);
    drawSnowGround();
    houses.forEach(drawHouse);
    drawSnowForegroundRim();
    if (gameState === 'PLAYING') drawDropPreview();
    collectibles.forEach((c) => { if (!c.collected) drawCollectible(c); });
    gifts.forEach(drawGift);
    hazards.forEach(drawHazard);
    drawSleighRibbonTrail();
    drawSleighTeam();
    drawParticles();
    drawSnowflakes(2);
    drawBokehOrbs();
    drawFloatingTexts();
    drawPolarVignette();

    ctx.restore();
  }

  function drawStars() {
    const sh = groundY * 0.72;
    for (const s of stars) {
      const a = s.brightness * (0.48 + 0.52 * Math.sin(time * s.speed + s.phase));
      const x = s.x * width;
      const y = s.y * sh;
      ctx.fillStyle = s.phase > 4.2 ? `rgba(254,240,199,${a})` : `rgba(224,242,254,${a})`;
      ctx.beginPath();
      ctx.arc(x, y, s.radius, 0, Math.PI * 2);
      ctx.fill();
      if (s.radius > 1.55) {
        const arm = s.radius * 3.1;
        ctx.strokeStyle = `rgba(255,248,220,${a * 0.62})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - arm, y);
        ctx.lineTo(x + arm, y);
        ctx.moveTo(x, y - arm);
        ctx.lineTo(x, y + arm);
        ctx.stroke();
      }
    }
  }

  function drawShootingStars() {
    for (const s of shootingStars) {
      const a = Math.sin((s.life / s.maxLife) * Math.PI);
      const len = Math.hypot(s.vx, s.vy);
      const tx = s.x - (s.vx / len) * s.length;
      const ty = s.y - (s.vy / len) * s.length;
      const g = ctx.createLinearGradient(tx, ty, s.x, s.y);
      g.addColorStop(0, 'rgba(255,248,220,0)');
      g.addColorStop(0.7, `rgba(253,224,71,${a * 0.45})`);
      g.addColorStop(1, `rgba(255,255,255,${a * 0.95})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,252,232,${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawAurora() {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const ribbons = [
      { y: groundY * 0.22, h: 112, a: 26, f: 0.0038, sp: 0.32, c0: 'rgba(167,139,250,0)', c1: 'rgba(52,211,153,0.22)', c2: 'rgba(45,212,191,0)' },
      { y: groundY * 0.3, h: 92, a: 20, f: 0.0052, sp: -0.25, c0: 'rgba(192,132,252,0.06)', c1: 'rgba(56,189,248,0.18)', c2: 'rgba(52,211,153,0)' },
      { y: groundY * 0.17, h: 70, a: 16, f: 0.0064, sp: 0.18, c0: 'rgba(244,114,182,0)', c1: 'rgba(244,114,182,0.1)', c2: 'rgba(167,243,208,0)' },
    ];
    for (const r of ribbons) {
      const g = ctx.createLinearGradient(0, r.y - r.h * 0.4, 0, r.y + r.h);
      g.addColorStop(0, r.c0);
      g.addColorStop(0.45, r.c1);
      g.addColorStop(1, r.c2);
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const px = (i / 32) * width;
        const py = r.y + Math.sin(px * r.f + time * r.sp) * r.a + Math.cos(px * r.f * 0.65 - time * 0.22) * r.a * 0.42;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = 32; i >= 0; i--) {
        const px = (i / 32) * width;
        ctx.lineTo(px, r.y + r.h + Math.sin(px * r.f + time * r.sp + 0.9) * r.a * 0.72);
      }
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 14; i++) {
      const rx = ((i + 0.5) / 14) * width + Math.sin(time * 0.4 + i * 1.9) * 32;
      const ry = groundY * 0.1 + Math.cos(time * 0.35 + i) * 18;
      const rh = 115 + Math.sin(time * 0.9 + i * 2.1) * 28;
      const a = 0.03 + 0.03 * Math.sin(time * 1.2 + i * 1.7);
      const rg = ctx.createLinearGradient(rx, ry, rx, ry + rh);
      rg.addColorStop(0, 'rgba(52,211,153,0)');
      rg.addColorStop(0.5, `rgba(110,231,183,${a})`);
      rg.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(rx - 14, ry, 28, rh);
    }
    ctx.restore();
  }

  function drawMoon() {
    const mx = width * 0.83;
    const my = Math.max(84, groundY * 0.21);
    const r = Math.min(42, Math.max(28, width * 0.032));
    const halo = ctx.createRadialGradient(mx, my, r * 0.6, mx, my, r * 4.4 * (1 + 0.03 * Math.sin(time * 0.8)));
    halo.addColorStop(0, 'rgba(255,248,214,0.32)');
    halo.addColorStop(0.32, 'rgba(219,234,254,0.12)');
    halo.addColorStop(1, 'rgba(255,244,196,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, r * 4.5, 0, Math.PI * 2);
    ctx.fill();

    const disc = ctx.createRadialGradient(mx - r * 0.2, my - r * 0.2, r * 0.1, mx, my, r);
    disc.addColorStop(0, '#FFFDF2');
    disc.addColorStop(0.7, '#FEF3C7');
    disc.addColorStop(1, '#E7D5A0');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(210,190,138,0.34)';
    ctx.beginPath();
    ctx.arc(mx - r * 0.28, my - r * 0.14, r * 0.21, 0, Math.PI * 2);
    ctx.arc(mx + r * 0.3, my + r * 0.22, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMountainLayer(offset, peakH, baseFactor, fill, snowEdge, seed) {
    const segW = 195;
    const startIdx = Math.floor(offset / segW) - 1;
    const count = Math.ceil(width / segW) + 3;
    const baseY = groundY * baseFactor + (groundY - groundY * baseFactor) * 0.52;
    const peaks = [];
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-20, groundY + 10);
    for (let i = 0; i <= count; i++) {
      const idx = startIdx + i;
      const x = idx * segW - offset;
      const y = baseY - peakH * (0.45 + 0.55 * Math.abs(Math.sin(idx * 1.37 + seed * 10) * Math.cos(idx * 0.61 + seed * 3)));
      peaks.push({ x, y });
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width + 40, groundY + 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = snowEdge;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < peaks.length - 1; i++) {
      if (peaks[i].y < peaks[i + 1].y - 12) {
        ctx.moveTo(peaks[i].x, peaks[i].y);
        ctx.lineTo((peaks[i].x + peaks[i + 1].x) * 0.56, (peaks[i].y + peaks[i + 1].y) * 0.56);
      }
    }
    ctx.stroke();
  }

  function drawDistantVillage(offset) {
    const slotW = 86;
    const startIdx = Math.floor(offset / slotW) - 1;
    const count = Math.ceil(width / slotW) + 3;
    for (let i = 0; i < count; i++) {
      const idx = startIdx + i;
      const x = idx * slotW - offset;
      const hash = Math.abs(Math.sin(idx * 12.9898) * 43758.5453) % 1;
      const isSteeple = idx % 7 === 0;
      const h = isSteeple ? 78 : 28 + hash * 28;
      const w = isSteeple ? 30 : 34 + hash * 20;
      const baseY = groundY - 4;
      ctx.fillStyle = '#122742';
      ctx.fillRect(x, baseY - h, w, h + 6);
      if (isSteeple) {
        ctx.beginPath();
        ctx.moveTo(x - 3, baseY - h);
        ctx.lineTo(x + w / 2, baseY - h - 42);
        ctx.lineTo(x + w + 3, baseY - h);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(253,224,71,0.72)';
        ctx.beginPath();
        ctx.arc(x + w / 2, baseY - h * 0.58, 4.5, Math.PI, 0, false);
        ctx.lineTo(x + w / 2 + 4.5, baseY - h * 0.25);
        ctx.lineTo(x + w / 2 - 4.5, baseY - h * 0.25);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(x - 3, baseY - h);
        ctx.lineTo(x + w / 2, baseY - h - 14);
        ctx.lineTo(x + w + 3, baseY - h);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = `rgba(253,224,71,${0.55 * (0.65 + 0.35 * Math.sin(time * 2.1 + idx))})`;
        ctx.fillRect(x + w * 0.24, baseY - h + 8, 5, 6);
        if (w > 40) ctx.fillRect(x + w * 0.62, baseY - h + 8, 5, 6);
      }
    }
  }

  function drawTreeRidge(offset, color) {
    const spacing = 38;
    const startIdx = Math.floor(offset / spacing) - 1;
    const count = Math.ceil(width / spacing) + 3;
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const idx = startIdx + i;
      const x = idx * spacing - offset;
      const h = 34 + 26 * Math.abs(Math.sin(idx * 2.13));
      const w = 17 + 8 * Math.abs(Math.cos(idx * 1.7));
      ctx.beginPath();
      ctx.moveTo(x, groundY - h);
      ctx.lineTo(x - w * 0.6, groundY - h * 0.35);
      ctx.lineTo(x - w * 0.3, groundY - h * 0.38);
      ctx.lineTo(x - w * 0.78, groundY + 2);
      ctx.lineTo(x + w * 0.78, groundY + 2);
      ctx.lineTo(x + w * 0.3, groundY - h * 0.38);
      ctx.lineTo(x + w * 0.6, groundY - h * 0.35);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawSnowGround() {
    const g = ctx.createLinearGradient(0, groundY - 4, 0, height);
    g.addColorStop(0, '#E7EFF8');
    g.addColorStop(0.28, '#CDDCEB');
    g.addColorStop(1, '#9CB5D0');
    ctx.fillStyle = g;
    ctx.fillRect(-16, groundY - 4, width + 32, height - groundY + 32);

    ctx.fillStyle = '#F2F7FD';
    ctx.beginPath();
    ctx.moveTo(-20, groundY + 12);
    const seg = 95;
    const start = Math.floor((scrollX * 0.9) / seg) - 1;
    const count = Math.ceil(width / seg) + 3;
    for (let i = 0; i <= count; i++) {
      const idx = start + i;
      const x = idx * seg - scrollX * 0.9;
      const y = groundY - 2 + Math.sin(idx * 1.4) * 5;
      ctx.quadraticCurveTo(x - seg * 0.5, y - 5, x, y);
    }
    ctx.lineTo(width + 20, groundY + 18);
    ctx.closePath();
    ctx.fill();
  }

  function drawSnowForegroundRim() {
    ctx.fillStyle = 'rgba(244,248,254,0.94)';
    ctx.beginPath();
    ctx.moveTo(-16, height + 16);
    ctx.lineTo(-16, groundY + 6);
    const seg = 110;
    const start = Math.floor((scrollX * 1.04) / seg) - 1;
    const count = Math.ceil(width / seg) + 3;
    for (let i = 0; i <= count; i++) {
      const idx = start + i;
      const x = idx * seg - scrollX * 1.04;
      const y = groundY + 5 + Math.cos(idx * 2.1) * 4;
      ctx.quadraticCurveTo(x - seg * 0.5, y - 4, x, y);
    }
    ctx.lineTo(width + 24, height + 16);
    ctx.closePath();
    ctx.fill();
  }

  function drawHouse(house) {
    const { x, width: w, height: h, roofHeight: rh, roofStyle, wallColor, roofColor, chimney, tree } = house;
    const topY = groundY - h;
    const ridgeY = topY - rh;

    if (tree) drawYardTree(x + tree.offsetX, tree.height, tree.width, tree.hasLights);
    if (house.hasLamppost) drawLamppost(house.lamppostSide === 'left' ? x - 14 : x + w + 14, time + house.lightPhase);
    if (chimney) drawChimney(x + chimney.offsetX, topY - rh * 0.55, chimney);

    const wallGrad = ctx.createLinearGradient(x, topY, x + w, groundY);
    wallGrad.addColorStop(0, wallColor);
    wallGrad.addColorStop(1, '#121D30');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(x, topY, w, h + 8);
    ctx.fillStyle = 'rgba(5,10,22,0.34)';
    ctx.fillRect(x + w - 18, topY, 18, h + 8);

    const pool = ctx.createRadialGradient(x + w * 0.5, groundY + 4, 8, x + w * 0.5, groundY + 4, w * 0.65);
    pool.addColorStop(0, 'rgba(253,224,71,0.2)');
    pool.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, groundY + 4, w * 0.65, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    if (house.hasDoor) {
      const dx = x + w * 0.5 - 15;
      const dy = groundY - 40;
      ctx.fillStyle = '#5C1E1C';
      ctx.beginPath();
      ctx.roundRect(dx, dy, 30, 44, [14, 14, 0, 0]);
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(dx + 15, dy + 13, 6.5, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(dx + 15, dy + 24, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(dx + 15, dy + 19, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FCD34D';
      ctx.beginPath();
      ctx.arc(dx + 23, dy + 31, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const win of house.windows) {
      const wx = x + win.rx;
      const wy = topY + win.ry;
      if (house.hasDoor && wy + win.h > groundY - 46 && Math.abs(wx + win.w / 2 - (x + w / 2)) < 26) continue;
      if (win.lit) {
        const fl = 0.9 + 0.1 * Math.sin(time * 2.2 + win.rx * 0.1 + house.lightPhase);
        const glow = ctx.createRadialGradient(wx + win.w * 0.5, wy + win.h * 0.5, 2, wx + win.w * 0.5, wy + win.h * 0.5, win.w * 1.4);
        glow.addColorStop(0, `rgba(253,224,71,${0.34 * fl})`);
        glow.addColorStop(1, 'rgba(253,224,71,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(wx + win.w * 0.5, wy + win.h * 0.5, win.w * 1.4, 0, Math.PI * 2);
        ctx.fill();
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + win.h);
        wg.addColorStop(0, '#FEF9C3');
        wg.addColorStop(0.55, '#FDE047');
        wg.addColorStop(1, '#F59E0B');
        ctx.fillStyle = wg;
      } else {
        ctx.fillStyle = '#172338';
      }
      ctx.beginPath();
      if (win.arched) {
        ctx.arc(wx + win.w / 2, wy + win.w / 2, win.w / 2, Math.PI, 0, false);
        ctx.lineTo(wx + win.w, wy + win.h);
        ctx.lineTo(wx, wy + win.h);
        ctx.closePath();
      } else {
        ctx.rect(wx, wy, win.w, win.h);
      }
      ctx.fill();
      ctx.strokeStyle = '#0B1324';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(wx + win.w * 0.5, wy);
      ctx.lineTo(wx + win.w * 0.5, wy + win.h);
      ctx.moveTo(wx, wy + win.h * 0.52);
      ctx.lineTo(wx + win.w, wy + win.h * 0.52);
      ctx.stroke();
      ctx.fillStyle = '#E8F0FA';
      ctx.beginPath();
      ctx.roundRect(wx - 3.5, wy + win.h - 1, win.w + 7, 4.5, 2);
      ctx.fill();
    }

    const over = 11;
    const drawRoofPath = (inset = 0) => {
      ctx.beginPath();
      if (roofStyle === 'gable') {
        ctx.moveTo(x - over + inset, topY + (inset ? 0 : 2));
        ctx.lineTo(x + w * 0.5, ridgeY);
        ctx.lineTo(x + w + over - inset, topY + (inset ? 0 : 2));
      } else if (roofStyle === 'steep') {
        ctx.moveTo(x - over + inset, topY + (inset ? 0 : 2));
        ctx.lineTo(x + w * 0.36, ridgeY - 6);
        ctx.lineTo(x + w * 0.64, ridgeY - 6);
        ctx.lineTo(x + w + over - inset, topY + (inset ? 0 : 2));
      } else {
        ctx.moveTo(x - over + inset, topY + (inset ? 0 : 2));
        ctx.lineTo(x + 18, ridgeY + 6);
        ctx.lineTo(x + w - 18, ridgeY + 6);
        ctx.lineTo(x + w + over - inset, topY + (inset ? 0 : 2));
      }
    };

    ctx.fillStyle = roofColor;
    drawRoofPath(0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 11;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    drawRoofPath(2);
    ctx.stroke();

    ctx.fillStyle = '#C7D8EB';
    ctx.fillRect(x - over + 2, topY + 2, w + over * 2 - 4, 4);

    // Icicles
    ctx.fillStyle = 'rgba(224,242,254,0.8)';
    for (let ix = x - 4; ix < x + w + 4; ix += 17) {
      const ih = 5 + 8 * Math.abs(Math.sin(ix * 0.13 + house.icicleSeed));
      ctx.beginPath();
      ctx.moveTo(ix, topY + 5);
      ctx.lineTo(ix + 2.8, topY + 5 + ih);
      ctx.lineTo(ix + 5.6, topY + 5);
      ctx.closePath();
      ctx.fill();
    }

    // String lights
    if (house.hasStringLights) {
      const cols = ['#FF6B6B', '#FCD34D', '#34D399', '#60A5FA', '#F472B6'];
      const n = Math.max(6, Math.floor(w / 20));
      ctx.strokeStyle = 'rgba(15,23,42,0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const bx = x + (i / n) * w;
        const by = topY + 8 + Math.sin((i / n) * Math.PI) * 8;
        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.stroke();
      for (let i = 1; i < n; i++) {
        const bx = x + (i / n) * w;
        const by = topY + 8 + Math.sin((i / n) * Math.PI) * 8;
        const p = 0.72 + 0.28 * Math.sin(time * 4 + i * 1.15 + house.lightPhase);
        ctx.fillStyle = cols[i % cols.length];
        ctx.globalAlpha = p * 0.34;
        ctx.beginPath();
        ctx.arc(bx, by + 2.5, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = p;
        ctx.beginPath();
        ctx.arc(bx, by + 2.5, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawLamppost(x, phase) {
    const topY = groundY - 62;
    const fl = 0.9 + 0.1 * Math.sin(phase * 3.1);
    const halo = ctx.createRadialGradient(x, topY, 3, x, topY, 44);
    halo.addColorStop(0, `rgba(253,224,71,${0.45 * fl})`);
    halo.addColorStop(0.5, `rgba(251,191,36,${0.16 * fl})`);
    halo.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, topY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, groundY + 2);
    ctx.lineTo(x, topY + 6);
    ctx.stroke();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(x, topY + 14, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.roundRect(x - 5, topY - 4, 10, 11, 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(x - 7, topY - 4);
    ctx.lineTo(x, topY - 11);
    ctx.lineTo(x + 7, topY - 4);
    ctx.closePath();
    ctx.fill();
  }

  function drawYardTree(cx, h, w, hasLights) {
    ctx.fillStyle = '#4A2F23';
    ctx.fillRect(cx - 4, groundY - 12, 8, 16);
    for (let i = 0; i < 3; i++) {
      const t = i / 3;
      const top = groundY - h + t * h * 0.45;
      const bot = groundY - 10 - (1 - t) * h * 0.34;
      const hw = w * (0.36 + t * 0.3);
      ctx.fillStyle = i % 2 === 0 ? '#0D463A' : '#125949';
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.lineTo(cx - hw, bot);
      ctx.lineTo(cx + hw, bot);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#E8F0FA';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.65, top + (bot - top) * 0.72);
      ctx.lineTo(cx, top + 2);
      ctx.lineTo(cx + hw * 0.65, top + (bot - top) * 0.72);
      ctx.stroke();
    }
    if (hasLights) {
      drawMiniStar(cx, groundY - h - 2, 5.5, '#FCD34D');
      const cols = ['#FCD34D', '#FF6B6B', '#60A5FA', '#34D399'];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = cols[i % cols.length];
        ctx.globalAlpha = 0.72 + 0.28 * Math.sin(time * 4.2 + i);
        ctx.beginPath();
        ctx.arc(cx + (i % 2 === 0 ? -1 : 1) * (w * 0.2 - i * 1.4), groundY - h * (0.24 + i * 0.14), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawChimney(cx, baseY, ch) {
    const w = ch.width;
    const h = ch.height;
    const left = cx - w / 2;
    const lipY = baseY - h;
    const isGold = ch.kind === 'golden';
    if (!ch.delivered && !ch.missed && gameState === 'PLAYING') {
      const p = 0.78 + 0.22 * Math.sin(time * 4.5 + cx * 0.02);
      const bh = isGold ? 96 : 58;
      const g = ctx.createLinearGradient(cx, lipY, cx, lipY - bh);
      g.addColorStop(0, isGold ? `rgba(252,211,77,${0.5 * p})` : `rgba(251,146,60,${0.34 * p})`);
      g.addColorStop(1, 'rgba(252,211,77,0)');
      ctx.fillStyle = g;
      ctx.fillRect(left + 3, lipY - bh, w - 6, bh);
    }
    const sg = ctx.createLinearGradient(left, lipY, left + w, lipY);
    if (isGold) {
      sg.addColorStop(0, '#B45309');
      sg.addColorStop(0.5, '#FBBF24');
      sg.addColorStop(1, '#92400E');
    } else {
      sg.addColorStop(0, '#8F302D');
      sg.addColorStop(0.7, '#8F302D');
      sg.addColorStop(1, '#691F1E');
    }
    ctx.fillStyle = sg;
    ctx.fillRect(left + 3, lipY, w - 6, h + 60);
    ctx.fillStyle = isGold ? '#FDE047' : '#6B2120';
    ctx.fillRect(left - 3, lipY - 2, w + 6, 11);
    ctx.fillStyle = '#070C17';
    ctx.fillRect(left + 5, lipY - 2, w - 10, 6);
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(left - 4, lipY - 5, 11, 8, 3);
    ctx.roundRect(left + w - 7, lipY - 5, 11, 8, 3);
    ctx.fill();
    if (isGold) {
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, lipY + 24, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(cx, lipY + 14, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!ch.delivered && !ch.missed && gameState === 'PLAYING') {
      const my = lipY - (isGold ? 28 : 22) + Math.sin(time * 5 + cx * 0.03) * 4;
      if (isGold) drawMiniStar(cx, my, 10, '#FCD34D', '#92400E');
      else {
        ctx.strokeStyle = 'rgba(253,224,71,0.9)';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 7, my - 3);
        ctx.lineTo(cx, my + 4);
        ctx.lineTo(cx + 7, my - 3);
        ctx.stroke();
      }
    } else if (ch.delivered) {
      const a = clamp(ch.celebrateTimer, 0.35, 1);
      const cy = lipY - 18 - (1 - a) * 8;
      ctx.strokeStyle = isGold ? `rgba(252,211,77,${a})` : `rgba(52,211,153,${a})`;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy);
      ctx.lineTo(cx - 2, cy + 6);
      ctx.lineTo(cx + 8, cy - 6);
      ctx.stroke();
    }
  }

  function drawDropPreview() {
    const sx = sleigh.x - 10;
    const sy = sleigh.y + 18;
    const vx = speed * GIFT_FORWARD_RATIO * 0.42;
    const vy = Math.max(60, sleigh.vy * 0.25 + 65);
    for (let i = 1; i <= 9; i++) {
      const t = i * 0.08;
      const px = sx + vx * t;
      const py = sy + vy * t + 0.5 * GRAVITY * t * t;
      if (py > groundY - 8) break;
      const a = (1 - i / 10) * (sleigh.starlightTimer > 0 ? 0.9 : 0.48);
      ctx.fillStyle = sleigh.starlightTimer > 0 ? `rgba(252,211,77,${a})` : `rgba(248,250,252,${a})`;
      ctx.beginPath();
      ctx.arc(px, py, (sleigh.starlightTimer > 0 ? 3.5 : 2.6) * (1 + 0.15 * Math.sin(time * 6 - i * 0.6)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGift(gift) {
    for (const pt of gift.trail) {
      ctx.fillStyle = gift.homing ? `rgba(252,211,77,${pt.alpha * 0.85})` : `rgba(248,250,252,${pt.alpha * 0.55})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, gift.homing ? 3.6 : 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(gift.x, gift.y);
    ctx.rotate(gift.rotation);
    const s = gift.size;
    const h = s / 2;
    if (gift.homing) {
      ctx.shadowColor = '#FCD34D';
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = gift.boxColor;
    ctx.beginPath();
    ctx.roundRect(-h, -h, s, s, 4);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(15,23,42,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = gift.ribbonColor;
    ctx.fillRect(-3, -h, 6, s);
    ctx.fillRect(-h, -3, s, 6);
    ctx.beginPath();
    ctx.ellipse(-4.5, -h - 2.5, 4.5, 3, -0.35, 0, Math.PI * 2);
    ctx.ellipse(4.5, -h - 2.5, 4.5, 3, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCollectible(item) {
    const pulse = 1 + 0.08 * Math.sin(time * 5 + item.phase);
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.scale(pulse, pulse);

    const glowCol = item.kind === 'starlight'
      ? 'rgba(252,211,77,0.44)'
      : item.kind === 'shield'
      ? 'rgba(56,189,248,0.4)'
      : 'rgba(59,130,246,0.45)';
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, item.radius * 2.2);
    g.addColorStop(0, glowCol);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, item.radius * 2.2, 0, Math.PI * 2);
    ctx.fill();

    if (item.kind === 'redbull') {
      // Gleaming Red Bull Energy Can
      ctx.rotate(-0.18 + Math.sin(time * 3 + item.phase) * 0.12);
      const cw = 20;
      const ch = 34;
      const left = -cw / 2;
      const top = -ch / 2;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(left, top + 2, cw, ch - 4, 3);
      ctx.clip();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(left, top, cw, ch);
      ctx.fillStyle = '#0B2B6B';
      ctx.fillRect(left, top, cw / 2, ch / 2);
      ctx.fillRect(0, 0, cw / 2, ch / 2);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(left, -7, cw, 14);
      ctx.fillStyle = '#FCD34D';
      ctx.beginPath();
      ctx.arc(0, -1, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.ellipse(-4.8, -0.5, 4.1, 2.1, -0.18, 0, Math.PI * 2);
      ctx.ellipse(4.8, -0.5, 4.1, 2.1, 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(left + 3, 3.8, cw - 6, 1.6);
      const sheen = ctx.createLinearGradient(left, 0, left + cw, 0);
      sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
      sheen.addColorStop(0.28, 'rgba(255,255,255,0.48)');
      sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
      sheen.addColorStop(1, 'rgba(15,23,42,0.26)');
      ctx.fillStyle = sheen;
      ctx.fillRect(left, top, cw, ch);
      ctx.restore();

      ctx.strokeStyle = 'rgba(248,250,252,0.72)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(left, top + 2, cw, ch - 4, 3);
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.roundRect(left - 0.5, top, cw + 1, 4, 2);
      ctx.roundRect(left - 0.5, top + ch - 4, cw + 1, 4, 2);
      ctx.fill();
      ctx.fillStyle = '#1E40AF';
      ctx.fillRect(-3, top + 1, 6, 1.5);
    } else if (item.kind === 'starlight') {
      ctx.rotate(Math.sin(time * 2.5 + item.phase) * 0.22);
      drawMiniStar(0, 0, 16, '#FCD34D', '#B45309');
    } else {
      ctx.fillStyle = '#0EA5E9';
      ctx.beginPath();
      ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(0, 8);
      ctx.moveTo(-8, 0); ctx.lineTo(8, 0);
      ctx.moveTo(-5.5, -5.5); ctx.lineTo(5.5, 5.5);
      ctx.moveTo(5.5, -5.5); ctx.lineTo(-5.5, 5.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHazard(h) {
    if (h.kind === 'snowball' && h.x > width + 6) {
      const wy = Math.max(84, h.y);
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 16);
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.roundRect(width - 42, wy - 15, 32, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', width - 26, wy + 1);
      ctx.restore();
      return;
    }
    if (h.kind === 'snowball') {
      const tg = ctx.createLinearGradient(h.x, h.y, h.x + h.radius * 3.8, h.y);
      tg.addColorStop(0, 'rgba(186,230,253,0.58)');
      tg.addColorStop(1, 'rgba(186,230,253,0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y - h.radius * 0.85);
      ctx.lineTo(h.x + h.radius * 3.8, h.y);
      ctx.lineTo(h.x, h.y + h.radius * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rotation);
      const r = h.radius;
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.65, '#CBD5E1');
      g.addColorStop(1, '#64748B');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      [[-22, 4, 19], [-6, -10, 22], [16, -6, 20], [26, 6, 16], [2, 8, 20]].forEach(([ox, oy, r]) => {
        ctx.moveTo(ox + r, oy);
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
      });
      ctx.fill();
      if (Math.sin(time * 9 + h.phase) > 0.65) {
        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 16); ctx.lineTo(-7, 27); ctx.lineTo(2, 27); ctx.lineTo(-4, 38);
        ctx.stroke();
      }
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.arc(-8, 2, 2.8, 0, Math.PI * 2);
      ctx.arc(8, 2, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawSleighRibbonTrail() {
    if (sleighTrail.length < 3) return;
    ctx.save();
    ctx.lineCap = 'round';
    const star = sleigh.starlightTimer > 0;
    for (let i = 1; i < sleighTrail.length; i++) {
      const p = sleighTrail[i - 1];
      const c = sleighTrail[i];
      const t = i / sleighTrail.length;
      ctx.strokeStyle = star ? `rgba(252,211,77,${c.alpha * t * 0.55})` : `rgba(253,230,138,${c.alpha * t * 0.34})`;
      ctx.lineWidth = 1.5 + t * (star ? 6.5 : 4.2);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSleighTeam() {
    if (sleigh.invulnTimer > 0 && Math.floor(sleigh.invulnTimer * 14) % 2 === 0) return;
    ctx.save();
    ctx.translate(sleigh.x, sleigh.y - sleigh.recoil * 5);
    ctx.rotate(sleigh.tilt);

    if (voice.active && voice.level > 0.08) {
      const vr = 58 + voice.level * 44;
      const vg = ctx.createRadialGradient(28, 0, 16, 28, 0, vr);
      vg.addColorStop(0, `rgba(110,231,183,${0.22 * voice.level})`);
      vg.addColorStop(1, 'rgba(110,231,183,0)');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.arc(28, 0, vr, 0, Math.PI * 2);
      ctx.fill();
    }

    if (sleigh.starlightTimer > 0) {
      const r = 98 * (1 + 0.08 * Math.sin(time * 10));
      const a = ctx.createRadialGradient(30, 0, 14, 30, 0, r);
      a.addColorStop(0, 'rgba(252,211,77,0.36)');
      a.addColorStop(1, 'rgba(252,211,77,0)');
      ctx.fillStyle = a;
      ctx.beginPath();
      ctx.arc(30, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rudolph headlight cone
    const cone = ctx.createLinearGradient(132, -11, 290, -11);
    cone.addColorStop(0, 'rgba(248,113,113,0.32)');
    cone.addColorStop(0.45, 'rgba(252,211,77,0.08)');
    cone.addColorStop(1, 'rgba(252,211,77,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(132, -12);
    ctx.lineTo(290, -48);
    ctx.lineTo(290, 26);
    ctx.closePath();
    ctx.fill();

    // Reins
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18, -2);
    ctx.quadraticCurveTo(36, 4, 52, -2);
    ctx.quadraticCurveTo(68, 4, 80, -3);
    ctx.quadraticCurveTo(96, 2, 108, -4);
    ctx.stroke();

    // Three reindeer team
    drawReindeer(48, 5, sleigh.gallopPhase + 2.0, false);
    drawReindeer(78, 1, sleigh.gallopPhase + 1.0, false);
    drawReindeer(108, -3, sleigh.gallopPhase, true);

    // Borderless hyper-realistic waving Red Bull flag behind Santa!
    drawRedBullFlag(-33, -10);

    // Warm rear lantern
    const lg = ctx.createRadialGradient(-42, -2, 2, -42, -2, 26);
    lg.addColorStop(0, 'rgba(253,224,71,0.65)');
    lg.addColorStop(1, 'rgba(245,158,11,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(-42, -2, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.roundRect(-45.5, -7, 7, 10, 2);
    ctx.fill();

    // Toy sack
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.ellipse(-26, -10, 15, 13, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FCD34D'; ctx.fillRect(-23, -24, 9, 9);
    ctx.fillStyle = '#10B981'; ctx.fillRect(-31, -22, 8, 8);
    ctx.fillStyle = '#EC4899'; ctx.fillRect(-27, -27, 7, 7);

    // Santa & scarf
    const wave = Math.sin(sleigh.scarfPhase) * 4.5;
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, -14);
    ctx.quadraticCurveTo(-24, -15 + wave, -38, -10 - wave * 0.7);
    ctx.stroke();

    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.ellipse(-6, -11, 10, 11, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A'; ctx.fillRect(-15, -7, 17, 4);
    ctx.fillStyle = '#FCD34D'; ctx.fillRect(-7, -7.5, 5, 5);
    ctx.fillStyle = '#FDE2C8'; ctx.beginPath(); ctx.arc(-4, -23, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F8FAFC'; ctx.beginPath(); ctx.arc(-1, -18, 6.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath(); ctx.moveTo(-11, -26); ctx.lineTo(-2, -37); ctx.lineTo(4, -26); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, -36); ctx.quadraticCurveTo(-13, -34 + wave * 0.5, -19, -28 + wave * 0.5); ctx.lineWidth = 5; ctx.strokeStyle = '#DC2626'; ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-12, -28, 16, 4.5);
    ctx.beginPath(); ctx.arc(-19, -28 + wave * 0.5, 3.8, 0, Math.PI * 2); ctx.fill();

    // Sleigh body
    const bg = ctx.createLinearGradient(-36, -8, 26, 16);
    bg.addColorStop(0, '#991B1B');
    bg.addColorStop(0.5, '#DC2626');
    bg.addColorStop(1, '#7F1D1D');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-36, -6);
    ctx.quadraticCurveTo(-38, 12, -16, 13);
    ctx.lineTo(14, 13);
    ctx.quadraticCurveTo(28, 12, 27, -2);
    ctx.quadraticCurveTo(21, -7, 15, -2);
    ctx.quadraticCurveTo(11, 2, 0, 2);
    ctx.lineTo(-20, 2);
    ctx.quadraticCurveTo(-30, 0, -36, -6);
    ctx.closePath();
    ctx.fill();

    // Gold trim + side Red Bull crest
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-34, -5);
    ctx.quadraticCurveTo(-24, 2, -10, 2);
    ctx.lineTo(6, 2);
    ctx.quadraticCurveTo(16, 2, 22, -4);
    ctx.stroke();

    ctx.fillStyle = '#0C2340';
    ctx.beginPath();
    ctx.roundRect(-14, 4.5, 22, 6.5, 2);
    ctx.fill();
    ctx.fillStyle = '#FCD34D';
    ctx.beginPath();
    ctx.arc(-3, 7.8, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.ellipse(-5.5, 7.8, 2, 1.1, -0.2, 0, Math.PI * 2);
    ctx.ellipse(-0.5, 7.8, 2, 1.1, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Gold runners
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-30, 19); ctx.lineTo(22, 19); ctx.quadraticCurveTo(33, 19, 32, 9);
    ctx.moveTo(-18, 12); ctx.lineTo(-18, 19);
    ctx.moveTo(10, 12); ctx.lineTo(10, 19);
    ctx.stroke();

    if (sleigh.hasShield) {
      ctx.strokeStyle = `rgba(125,211,252,${0.76 + 0.2 * Math.sin(time * 6)})`;
      ctx.fillStyle = 'rgba(56,189,248,0.14)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(38, -4, 96, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRedBullFlag(mountX, mountY) {
    const poleBottomX = mountX + 2;
    const poleBottomY = mountY + 12;
    const poleTopX = mountX - 10;
    const poleTopY = mountY - 70;
    const flagLen = 136;
    const flagH = 54;

    const waveAt = (t) => {
      const env = Math.pow(t, 1.05);
      return Math.sin(sleigh.scarfPhase * 1.35 - t * 5.6) * (1.2 + env * 13.5) + Math.sin(time * 7.2 - t * 9.8) * (env * 3.1);
    };
    const waveSlopeAt = (t) => {
      const eps = 0.01;
      return (waveAt(Math.min(1, t + eps)) - waveAt(Math.max(0, t - eps))) / (2 * eps);
    };

    const segments = 36;
    const topPts = [];
    const botPts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = poleTopX - t * flagLen;
      const wy = waveAt(t);
      const h = flagH * (1 + t * 0.05);
      topPts.push({ x, y: poleTopY + 5 + wy });
      botPts.push({ x, y: poleTopY + 5 + h + wy * 1.08 });
    }

    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y);
      for (let i = 1; i <= segments; i++) ctx.lineTo(topPts[i].x, topPts[i].y);
      for (let i = segments; i >= 0; i--) ctx.lineTo(botPts[i].x, botPts[i].y);
      ctx.closePath();
    };

    ctx.save();

    // Flowing wind wisps whipping off trailing edge
    const tailTop = topPts[segments];
    const tailBot = botPts[segments];
    for (let w = 0; w < 3; w++) {
      const sx = tailTop.x;
      const sy = tailTop.y + (tailBot.y - tailTop.y) * (0.18 + w * 0.32);
      const len = 32 + 18 * Math.sin(time * 9 + w * 2.1);
      const wg = ctx.createLinearGradient(sx, sy, sx - len, sy);
      wg.addColorStop(0, w === 1 ? 'rgba(252,211,77,0.38)' : 'rgba(186,230,253,0.42)');
      wg.addColorStop(1, 'rgba(186,230,253,0)');
      ctx.strokeStyle = wg;
      ctx.lineWidth = w === 1 ? 2.2 : 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx - len * 0.5, sy + Math.sin(time * 10 + w * 1.7) * 5, sx - len, sy + Math.cos(time * 8 + w) * 3);
      ctx.stroke();
    }

    // Sky-blue luminous rim glow behind banner
    ctx.save();
    ctx.shadowColor = 'rgba(125,211,252,0.52)';
    ctx.shadowBlur = 18;
    trace();
    ctx.fillStyle = '#0A204A';
    ctx.fill();
    ctx.restore();

    // Borderless edge-to-edge cloth mesh (ZERO red border!)
    ctx.save();
    trace();
    ctx.clip();
    for (let i = 0; i < segments; i++) {
      const midT = (i + 0.5) / segments;
      const lx = topPts[i + 1].x - 0.8;
      const rx = topPts[i].x + 0.8;
      const ty0 = topPts[i].y;
      const ty1 = topPts[i + 1].y;
      const h0 = botPts[i].y - ty0;
      const h1 = botPts[i + 1].y - ty1;

      const fillBand = (v0, v1, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(rx, ty0 + h0 * v0);
        ctx.lineTo(lx, ty1 + h1 * v0);
        ctx.lineTo(lx, ty1 + h1 * v1);
        ctx.lineTo(rx, ty0 + h0 * v1);
        ctx.closePath();
        ctx.fill();
      };

      if (midT <= 0.5) {
        fillBand(0, 0.27, '#0B2351');
        fillBand(0.27, 0.76, '#F1F5F9');
        fillBand(0.76, 1.0, '#DCE4EE');
      } else {
        fillBand(0, 0.27, '#DCE4EE');
        fillBand(0.27, 0.76, '#F1F5F9');
        fillBand(0.76, 1.0, '#0B2351');
      }
      if (midT < 0.055) fillBand(0, 1, '#081838');
    }

    // Silk fold highlights & shadows
    const lg = ctx.createLinearGradient(poleTopX, poleTopY, poleTopX - flagLen, poleTopY);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const shade = clamp(waveSlopeAt(t) / 14, -1, 1);
      lg.addColorStop(t, shade >= 0 ? `rgba(255,255,255,${shade * 0.36})` : `rgba(3,10,26,${-shade * 0.48})`);
    }
    ctx.fillStyle = lg;
    ctx.fillRect(poleTopX - flagLen - 10, poleTopY - 36, flagLen + 20, flagH + 88);

    const sg = ctx.createLinearGradient(0, poleTopY - 8, 0, poleTopY + flagH + 18);
    sg.addColorStop(0, 'rgba(224,242,254,0.22)');
    sg.addColorStop(0.5, 'rgba(255,255,255,0)');
    sg.addColorStop(1, 'rgba(4,11,28,0.28)');
    ctx.fillStyle = sg;
    ctx.fillRect(poleTopX - flagLen - 10, poleTopY - 36, flagLen + 20, flagH + 88);

    // Emblem riding fabric tangent
    const cx = poleTopX - 0.5 * flagLen;
    const cy = (topPts[segments / 2].y + botPts[segments / 2].y) * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(waveSlopeAt(0.5), -flagLen) * 0.85);
    const sunY = -4.5;
    const sunG = ctx.createRadialGradient(-2, sunY - 2, 1, 0, sunY, 11.5);
    sunG.addColorStop(0, '#FEF08A');
    sunG.addColorStop(0.7, '#FBBF24');
    sunG.addColorStop(1, '#F59E0B');
    ctx.fillStyle = sunG;
    ctx.beginPath();
    ctx.arc(0, sunY, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#C81E1E';
    ctx.beginPath();
    ctx.moveTo(-24, sunY - 2); ctx.quadraticCurveTo(-17, sunY - 7, -9, sunY - 2.5);
    ctx.lineTo(-4, sunY - 6.8); ctx.lineTo(-2.5, sunY - 1.5);
    ctx.quadraticCurveTo(-9, sunY + 5, -18, sunY + 3.8); ctx.lineTo(-25, sunY + 5);
    ctx.quadraticCurveTo(-21, sunY + 1, -24, sunY - 2); ctx.closePath(); ctx.fill();

    ctx.beginPath();
    ctx.moveTo(24, sunY - 2); ctx.quadraticCurveTo(17, sunY - 7, 9, sunY - 2.5);
    ctx.lineTo(4, sunY - 6.8); ctx.lineTo(2.5, sunY - 1.5);
    ctx.quadraticCurveTo(9, sunY + 5, 18, sunY + 3.8); ctx.lineTo(25, sunY + 5);
    ctx.quadraticCurveTo(21, sunY + 1, 24, sunY - 2); ctx.closePath(); ctx.fill();

    ctx.font = '800 14.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(248,250,252,0.85)';
    ctx.strokeText('Red Bull', 0, 10.5);
    ctx.fillStyle = '#DC2626';
    ctx.fillText('Red Bull', 0, 10.5);
    ctx.restore();

    ctx.restore();

    trace();
    ctx.strokeStyle = 'rgba(226,232,240,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Flagpole, mount bracket, grommets & brass finial
    const pg = ctx.createLinearGradient(poleTopX - 2, 0, poleBottomX + 2, 0);
    pg.addColorStop(0, '#94A3B8');
    pg.addColorStop(0.5, '#F8FAFC');
    pg.addColorStop(1, '#475569');
    ctx.strokeStyle = pg;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(poleBottomX, poleBottomY);
    ctx.lineTo(poleTopX, poleTopY);
    ctx.stroke();

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(mountX - 3, mountY + 2, 9, 6, 2);
    ctx.fill();
    ctx.fillStyle = '#FCD34D';
    ctx.beginPath();
    ctx.arc(poleTopX - 1, topPts[0].y + 4, 2.3, 0, Math.PI * 2);
    ctx.arc(poleTopX - 3, botPts[0].y - 5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    const fg = ctx.createRadialGradient(poleTopX - 1.5, poleTopY - 2, 1, poleTopX, poleTopY, 5.2);
    fg.addColorStop(0, '#FEF08A');
    fg.addColorStop(0.65, '#F59E0B');
    fg.addColorStop(1, '#92400E');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(poleTopX, poleTopY, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawReindeer(x, y, phase, isRudolph) {
    const bob = Math.sin(phase) * 3.2;
    const fl = Math.sin(phase) * 7;
    const bl = Math.sin(phase + Math.PI) * 7;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, 4); ctx.lineTo(-12 - bl * 0.6, 14);
    ctx.moveTo(-4, 4); ctx.lineTo(-6 - bl * 0.4, 14);
    ctx.moveTo(8, 3); ctx.lineTo(13 + fl * 0.7, 13);
    ctx.moveTo(10, 3); ctx.lineTo(14 + fl * 0.5, 11);
    ctx.stroke();

    ctx.fillStyle = isRudolph ? '#92400E' : '#7C3E18';
    ctx.beginPath(); ctx.ellipse(0, 0, 13.5, 7.2, -0.08, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F8FAFC'; ctx.beginPath(); ctx.arc(-12.5, -2, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isRudolph ? '#92400E' : '#7C3E18'; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(9, -2); ctx.lineTo(15, -10.5); ctx.stroke();
    ctx.fillStyle = isRudolph ? '#92400E' : '#7C3E18';
    ctx.beginPath(); ctx.ellipse(18, -11.5, 6.8, 4.5, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#DFC49C'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(14, -15); ctx.lineTo(10, -25); ctx.moveTo(12, -20); ctx.lineTo(7, -21);
    ctx.moveTo(16, -15); ctx.lineTo(16, -25); ctx.moveTo(16, -21); ctx.lineTo(21, -23); ctx.stroke();
    ctx.strokeStyle = '#DC2626'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(8, -5); ctx.lineTo(14, -1.5); ctx.stroke();
    ctx.fillStyle = '#FCD34D'; ctx.beginPath(); ctx.arc(12, -0.5, 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0F172A'; ctx.beginPath(); ctx.arc(18.8, -12.5, 1.3, 0, Math.PI * 2); ctx.fill();
    if (isRudolph) {
      const h = ctx.createRadialGradient(25, -10.5, 2, 25, -10.5, 20);
      h.addColorStop(0, `rgba(239,68,68,${0.88 * (0.72 + 0.28 * Math.sin(time * 9))})`);
      h.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = h; ctx.beginPath(); ctx.arc(25, -10.5, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FF4D4D'; ctx.beginPath(); ctx.arc(25, -10.5, 3.2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#1E293B'; ctx.beginPath(); ctx.arc(24.5, -10.5, 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawSnowflakes(layer) {
    for (const f of snowflakes) {
      if (f.layer !== layer) continue;
      ctx.fillStyle = `rgba(241,245,249,${f.alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBokehOrbs() {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const o of bokehOrbs) {
      const a = o.alpha * (0.65 + 0.35 * Math.sin(time * 1.1 + o.phase));
      const g = ctx.createRadialGradient(o.x, o.y, 1, o.x, o.y, o.radius);
      g.addColorStop(0, o.color.replace('ALPHA', a.toFixed(3)));
      g.addColorStop(1, o.color.replace('ALPHA', '0'));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      const r = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha * r);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      if (p.shape === 'smoke' || p.shape === 'circle') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.shape === 'smoke' ? p.size * (1.7 - r * 0.7) : p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'confetti') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
      } else if (p.shape === 'star') {
        drawMiniStar(0, 0, p.size, p.color);
      } else if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * r;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1.9 - r * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawFloatingTexts() {
    for (const ft of floatingTexts) {
      const r = Math.max(0, ft.life / ft.maxLife);
      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.scale(ft.scale * (r > 0.82 ? 1 + (r - 0.82) * 1.4 : 1), ft.scale * (r > 0.82 ? 1 + (r - 0.82) * 1.4 : 1));
      ctx.globalAlpha = Math.min(1, r * 1.5);
      ctx.font = '700 20px "Fraunces", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8,18,36,0.85)';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      if (ft.subtext) {
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        ctx.strokeText(ft.subtext, 0, 18);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(ft.subtext, 0, 18);
      }
      ctx.restore();
    }
  }

  function drawPolarVignette() {
    const outerR = Math.max(width, height) * 0.78;
    const g = ctx.createRadialGradient(width * 0.5, height * 0.45, outerR * 0.42, width * 0.5, height * 0.45, outerR);
    g.addColorStop(0, 'rgba(5,11,24,0)');
    g.addColorStop(1, 'rgba(5,11,24,0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(-16, -16, width + 32, height + 32);
  }

  function drawMiniStar(cx, cy, outerR, fill, stroke) {
    const innerR = outerR * 0.44;
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  /* -------------------- UI Sync -------------------- */
  function syncUI() {
    const cfg = DIFFICULTIES[difficulty];
    const inTitle = gameState === 'TITLE_MENU';
    const inPause = gameState === 'PAUSED';
    const inOver = gameState === 'GAME_OVER';
    const mult = combo >= 3 ? Math.min(MAX_COMBO_MULTIPLIER, 1 + Math.floor((combo - 1) / 2)) : 1;

    ui.hud.classList.toggle('hidden', inTitle);
    ui.titleOverlay.classList.toggle('hidden', !inTitle);
    ui.pauseOverlay.classList.toggle('hidden', !inPause);
    ui.gameOverOverlay.classList.toggle('hidden', !inOver);
    ui.bottomTip.classList.toggle('hidden', !(gameState === 'PLAYING' && delivered < 3 && !voice.active));

    ui.hudScore.textContent = score.toLocaleString();
    ui.hudStage.textContent = `Stage ${level}`;
    ui.hudComboSep.classList.toggle('hidden', mult <= 1);
    ui.hudCombo.classList.toggle('hidden', mult <= 1);
    ui.hudCombo.textContent = `×${mult}`;
    ui.hudLevelBar.style.transform = `scaleX(${(delivered % DELIVERIES_PER_LEVEL) / DELIVERIES_PER_LEVEL})`;
    ui.hudBest.textContent = bestScores[difficulty].toLocaleString();

    let hHtml = '';
    for (let i = 0; i < cfg.maxHearts; i++) {
      const fill = i < hearts ? '#EF4444' : 'none';
      const stroke = i < hearts ? '#F87171' : '#64748B';
      hHtml += `<svg class="heart-svg" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
    }
    ui.hudHearts.innerHTML = hHtml;
    ui.hudHearts.setAttribute('aria-label', `Hearts: ${hearts} of ${cfg.maxHearts}`);
    ui.hudHeartsText.textContent = `${hearts}/${cfg.maxHearts}`;

    ui.hudShieldWrap.classList.toggle('hidden', !sleigh.hasShield);
    ui.hudStarWrap.classList.toggle('hidden', sleigh.starlightTimer <= 0);
    ui.hudStarBar.style.transform = `scaleX(${clamp(sleigh.starlightTimer / 6.5, 0, 1)})`;

    const muted = audio.isMuted();
    ui.hudVolOn.classList.toggle('hidden', muted);
    ui.hudVolOff.classList.toggle('hidden', !muted);
    ui.titleVolOn.classList.toggle('hidden', muted);
    ui.titleVolOff.classList.toggle('hidden', !muted);
    ui.hudMuteBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    ui.titleMuteBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');

    ui.hudPauseIcon.classList.toggle('hidden', inPause);
    ui.hudPlayIcon.classList.toggle('hidden', !inPause);

    ui.difficultyGroup.querySelectorAll('button').forEach((btn) => {
      const act = btn.dataset.difficulty === difficulty;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-pressed', String(act));
    });
    ui.difficultyDesc.textContent = `${cfg.description}${cfg.scoreMultiplier > 1 ? ` · ${cfg.scoreMultiplier}× score` : ''}`;

    const best = bestScores[difficulty];
    ui.titleBestWrap.classList.toggle('hidden', best <= 0);
    ui.titleBest.textContent = `Best ${best.toLocaleString()}`;

    ui.pauseMeta.textContent = `Stage ${level} · ${delivered} gifts delivered`;

    ui.gameOverTitle.textContent = isNewBest ? 'New High Score' : 'Run Complete';
    ui.gameOverReason.textContent = endReason || 'Every roof waited for your sleigh.';
    ui.finalScore.textContent = score.toLocaleString();
    ui.finalBestLine.textContent = `Best on ${cfg.label}: ${best.toLocaleString()}`;
    ui.statDelivered.textContent = String(delivered);
    ui.statPerfect.textContent = String(perfectDrops);
    ui.statStreak.textContent = String(bestCombo);

    updateVoiceUI(voice.getSnapshot());
  }

  function updateVoiceUI(snap) {
    const active = snap.active;
    const isLift = snap.mode === 'lift';

    ui.hudVoiceBtn.classList.toggle('active', active);
    ui.hudVoiceBtn.setAttribute('aria-pressed', String(active));
    ui.hudVoiceBtn.setAttribute('aria-label', active ? 'Disable voice control' : 'Enable voice control');
    ui.hudVoiceText.classList.toggle('hidden', active);
    ui.hudVoiceBars.classList.toggle('hidden', !active);

    ui.titleVoiceBtn.classList.toggle('listening', active);
    ui.titleVoiceBtn.setAttribute('aria-pressed', String(active));
    ui.titleVoiceBars.classList.toggle('hidden', !active);
    ui.titleVoiceLabel.textContent = active ? 'Listening' : 'Enable Voice';

    const updateBars = (el) => {
      const spans = el.querySelectorAll('span');
      for (let i = 0; i < spans.length; i++) {
        spans[i].style.transform = `scaleY(${clamp(snap.bars[i] || 0.08, 0.22, 1).toFixed(2)})`;
      }
    };
    if (active) {
      updateBars(ui.hudVoiceBars);
      updateBars(ui.titleVoiceBars);
    }

    const fillRatio = clamp((snap.decibels - DB_MIN) / (DB_MAX - DB_MIN), 0, 1);
    const threshPct = clamp((snap.thresholdDb - DB_MIN) / (DB_MAX - DB_MIN), 0, 1) * 100;
    const isUp = snap.decibels > snap.thresholdDb + 1.6;
    const isDown = snap.decibels < snap.thresholdDb - 1.6;
    const dirLabel = isUp ? '↑ Up' : isDown ? '↓ Down' : '— Hold';
    const textCls = isUp ? 'is-up' : isDown ? 'is-down' : '';
    const fillCls = isUp ? 'fill-up' : isDown ? 'fill-down' : 'fill-hold';

    [
      [ui.hudDbVal, ui.hudDbFill, ui.hudDbThreshold, ui.hudDbDir],
      [ui.titleDbVal, ui.titleDbFill, ui.titleDbThreshold, ui.titleDbDir],
    ].forEach(([valEl, fillEl, thEl, dirEl]) => {
      valEl.textContent = `${snap.decibels} dB`;
      valEl.className = `db-value mono-nums ${textCls}`;
      fillEl.style.transform = `scaleX(${fillRatio.toFixed(3)})`;
      fillEl.className = `db-fill ${fillCls}`;
      thEl.style.left = `${threshPct.toFixed(1)}%`;
      dirEl.textContent = dirLabel;
      dirEl.className = `db-dir ${textCls}`;
    });

    ui.thresholdSlider.value = String(snap.thresholdDb);
    ui.thresholdReadout.textContent = `${snap.thresholdDb} dB`;

    ui.titleVoicePanel.classList.toggle('hidden', !active);
    ui.titleLiftArea.classList.toggle('hidden', !isLift);
    ui.titleCmdArea.classList.toggle('hidden', isLift);
    ui.modeLiftBtn.classList.toggle('active', isLift);
    ui.modeLiftBtn.setAttribute('aria-pressed', String(isLift));
    ui.modeCmdBtn.classList.toggle('active', !isLift);
    ui.modeCmdBtn.setAttribute('aria-pressed', String(!isLift));
    ui.modeCmdBtn.disabled = !snap.speechSupported;
    ui.titleLastCmd.textContent = snap.lastCommand ? ` · Heard: ${snap.lastCommand}` : '';

    ui.hudVoiceStrip.classList.toggle('hidden', !(active && gameState === 'PLAYING'));
    ui.hudDbMeter.classList.toggle('hidden', !isLift);
    ui.hudWordsHint.classList.toggle('hidden', isLift);
    ui.hudModeSwitch.textContent = isLift ? 'Switch to Words' : 'Switch to dB';
    ui.hudLastCmdWrap.classList.toggle('hidden', !snap.lastCommand);
    ui.hudLastCmd.textContent = snap.lastCommand;

    ui.titleVoiceError.classList.toggle('hidden', !snap.error);
    ui.titleVoiceError.textContent = snap.error || '';
    ui.hudVoiceErrorWrap.classList.toggle('hidden', !snap.error);
    ui.hudVoiceError.textContent = snap.error || '';
  }

  /* -------------------- Events & Loop -------------------- */
  function handleResize() {
    width = Math.max(320, Math.floor(window.innerWidth));
    height = Math.max(420, Math.floor(window.innerHeight));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    groundY = Math.round(height - Math.max(46, Math.min(72, height * 0.085)));
    if (sleigh) {
      sleigh.y = clamp(sleigh.y, 96, Math.max(180, groundY - 265));
      sleigh.x = clamp(sleigh.x, 95, Math.max(215, Math.min(width * 0.44, 480)));
    }
  }

  ui.startBtn.addEventListener('click', () => startGame());
  ui.playAgainBtn.addEventListener('click', () => startGame());
  ui.pauseRestartBtn.addEventListener('click', () => startGame());
  ui.resumeBtn.addEventListener('click', () => resumeGame());
  ui.pauseTitleBtn.addEventListener('click', () => returnToTitle());
  ui.changeModeBtn.addEventListener('click', () => returnToTitle());
  ui.hudPauseBtn.addEventListener('click', () => (gameState === 'PLAYING' ? pauseGame() : resumeGame()));
  ui.hudMuteBtn.addEventListener('click', () => { audio.toggleMute(); syncUI(); });
  ui.titleMuteBtn.addEventListener('click', () => { audio.toggleMute(); syncUI(); });
  ui.hudVoiceBtn.addEventListener('click', () => voice.toggle());
  ui.titleVoiceBtn.addEventListener('click', () => voice.toggle());
  ui.modeLiftBtn.addEventListener('click', () => voice.setMode('lift'));
  ui.modeCmdBtn.addEventListener('click', () => voice.setMode('commands'));
  ui.hudModeSwitch.addEventListener('click', () => voice.setMode(voice.mode === 'lift' ? 'commands' : 'lift'));
  ui.thresholdSlider.addEventListener('input', (e) => voice.setThresholdDb(Number(e.target.value)));

  ui.difficultyGroup.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      difficulty = btn.dataset.difficulty;
      syncUI();
    });
  });

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyM' && !e.repeat) {
      audio.toggleMute();
      syncUI();
      return;
    }
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
      if (gameState === 'PLAYING') pauseGame();
      else if (gameState === 'PAUSED') resumeGame();
      return;
    }
    keys.add(e.code);
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      if (gameState === 'PLAYING') dropGift();
      else if (gameState === 'TITLE_MENU' || gameState === 'GAME_OVER') startGame();
    }
  }, { passive: false });

  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('resize', handleResize);

  canvas.addEventListener('pointermove', (e) => {
    if (gameState !== 'PLAYING') return;
    pointerY = e.clientY;
    pointerActive = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (gameState !== 'PLAYING' || e.button === 2) return;
    pointerY = e.clientY;
    pointerActive = true;
    dropGift();
  });

  /* -------------------- Boot -------------------- */
  sleigh = createSleigh();
  handleResize();
  initBackdrop();
  seedInitialHouses();
  syncUI();

  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
