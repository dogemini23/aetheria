/* =====================================================================
 * 에테리아 연대기: 잔불의 성배 — audio.js
 * Web Audio API 100% 절차 합성: SFX + 지역별 하프풍 BGM 시퀀서
 * ===================================================================== */
(function () {
  const A = {};
  let ctx = null, master = null, sfxBus = null, musicBus = null;
  let muted = false;
  let musicTimer = null, currentTrack = null, nextNoteTime = 0, stepIndex = 0, currentBpm = 0;
  let noiseBuf = null;

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.52; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.30; musicBus.connect(master);
    // 따뜻한 홀 잔향 (짧은 딜레이 + 저역 통과 피드백) — raw 삐소리를 부드럽게 감싸는 역할
    try {
      const revIn = ctx.createGain(); revIn.gain.value = 1;
      const d1 = ctx.createDelay(1.2); d1.delayTime.value = 0.23;
      const d2 = ctx.createDelay(1.2); d2.delayTime.value = 0.37;
      const fb = ctx.createGain(); fb.gain.value = 0.26;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180;
      const wet = ctx.createGain(); wet.gain.value = 0.24;
      revIn.connect(d1); d1.connect(lp); lp.connect(d2); d2.connect(hp); hp.connect(fb); fb.connect(d1); hp.connect(wet); wet.connect(master);
      const sfxSend = ctx.createGain(); sfxSend.gain.value = 0.20; sfxBus.connect(sfxSend); sfxSend.connect(revIn);
      const musSend = ctx.createGain(); musSend.gain.value = 0.34; musicBus.connect(musSend); musSend.connect(revIn);
    } catch (e) { /* optional */ }
    // shared white-noise buffer
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function resume() {
    if (!ctx) init();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  A.resume = function () {
    if (!ctx) init();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  };
  A.setMuted = function (m) {
    muted = !!m;
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.03);
  };
  A.isMuted = () => muted;
  A.toggleMute = () => { A.setMuted(!muted); return muted; };

  /* ---------- 기본 합성 유틸 ---------- */
  function envGain(bus, time, vol, attack, decay, sustain, hold, release) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + attack);
    if (sustain !== undefined) {
      g.gain.linearRampToValueAtTime(vol * sustain, time + attack + decay);
      g.gain.setValueAtTime(vol * sustain, time + attack + decay + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay + hold + release);
    } else {
      g.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
    }
    g.connect(bus || sfxBus);
    return g;
  }

  function osc(bus, type, freq, time, dur, vol, opts) {
    opts = opts || {};
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, time);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), time + (opts.slideDur || dur));
    if (opts.detune) o.detune.setValueAtTime(opts.detune, time);
    let node = o;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = opts.filter; f.frequency.setValueAtTime(opts.freq || 900, time);
      if (opts.freqTo) f.frequency.exponentialRampToValueAtTime(opts.freqTo, time + dur);
      f.Q.value = opts.q || 1;
      o.connect(f); node = f;
    }
    const g = envGain(bus, time, vol, opts.attack || 0.005, opts.decay || dur, opts.sustain, opts.hold || 0, opts.release || 0.03);
    node.connect(g);
    o.start(time); o.stop(time + dur + (opts.release || 0.05) + 0.05);
    return o;
  }

  function noise(bus, time, dur, vol, opts) {
    opts = opts || {};
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = opts.filter || 'bandpass';
    f.frequency.setValueAtTime(opts.freq || 1200, time);
    if (opts.freqTo) f.frequency.exponentialRampToValueAtTime(opts.freqTo, time + dur);
    f.Q.value = opts.q || 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + (opts.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    s.connect(f); f.connect(g); g.connect(bus || sfxBus);
    s.start(time, Math.random() * 0.5); s.stop(time + dur + 0.05);
  }

  /* ---------- SFX ---------- */
  const SFX = {
    ui() { osc(sfxBus, 'triangle', 560, ctx.currentTime, 0.06, 0.10, { filter: 'lowpass', freq: 2200, decay: 0.06 }); },
    uiBuy() { const t = ctx.currentTime; osc(sfxBus, 'triangle', 587, t, 0.09, 0.16, { filter: 'lowpass', freq: 2800 }); osc(sfxBus, 'sine', 880, t + 0.07, 0.14, 0.14); },
    deny() { const t = ctx.currentTime; osc(sfxBus, 'triangle', 196, t, 0.1, 0.13, { filter: 'lowpass', freq: 700 }); osc(sfxBus, 'triangle', 156, t + 0.11, 0.14, 0.12, { filter: 'lowpass', freq: 640 }); },
    swing() { const t = ctx.currentTime; noise(sfxBus, t, 0.16, 0.30, { filter: 'bandpass', freq: 1500, freqTo: 420, q: 1.1 }); osc(sfxBus, 'triangle', 300, t, 0.12, 0.05, { to: 150, filter: 'lowpass', freq: 1200 }); },
    swingHeavy() { const t = ctx.currentTime; noise(sfxBus, t, 0.24, 0.38, { filter: 'bandpass', freq: 1000, freqTo: 240, q: 0.9 }); osc(sfxBus, 'triangle', 210, t, 0.18, 0.08, { to: 85, filter: 'lowpass', freq: 900 }); },
    hit() { const t = ctx.currentTime; noise(sfxBus, t, 0.09, 0.42, { filter: 'lowpass', freq: 1400, freqTo: 280 }); osc(sfxBus, 'sine', 185, t, 0.12, 0.36, { to: 68 }); },
    crit() { const t = ctx.currentTime; noise(sfxBus, t, 0.12, 0.46, { filter: 'lowpass', freq: 2200, freqTo: 380 }); osc(sfxBus, 'sine', 235, t, 0.15, 0.38, { to: 70 }); osc(sfxBus, 'sine', 1320, t, 0.26, 0.18, { to: 1040 }); osc(sfxBus, 'triangle', 1980, t + 0.02, 0.22, 0.08); },
    enemyHit() { const t = ctx.currentTime; noise(sfxBus, t, 0.07, 0.26, { filter: 'bandpass', freq: 820, freqTo: 380 }); osc(sfxBus, 'triangle', 155, t, 0.07, 0.08, { to: 90, filter: 'lowpass', freq: 620 }); },
    enemyDie() { const t = ctx.currentTime; noise(sfxBus, t, 0.30, 0.34, { filter: 'lowpass', freq: 1700, freqTo: 140 }); osc(sfxBus, 'triangle', 330, t, 0.32, 0.20, { to: 72 }); },
    hurt() { const t = ctx.currentTime; osc(sfxBus, 'triangle', 250, t, 0.24, 0.20, { to: 84, filter: 'lowpass', freq: 900 }); noise(sfxBus, t, 0.18, 0.24, { filter: 'lowpass', freq: 820 }); },
    arrow() { const t = ctx.currentTime; noise(sfxBus, t, 0.10, 0.26, { filter: 'highpass', freq: 1800, freqTo: 3200 }); osc(sfxBus, 'triangle', 760, t, 0.1, 0.15, { to: 260 }); },
    fireball() { const t = ctx.currentTime; noise(sfxBus, t, 0.26, 0.32, { filter: 'bandpass', freq: 800, freqTo: 300, q: 0.8 }); osc(sfxBus, 'sawtooth', 300, t, 0.22, 0.14, { to: 110, filter: 'lowpass', freq: 1500 }); },
    explosion() { const t = ctx.currentTime; noise(sfxBus, t, 0.5, 0.6, { filter: 'lowpass', freq: 1400, freqTo: 90 }); osc(sfxBus, 'sine', 110, t, 0.45, 0.5, { to: 34 }); },
    lightning() { const t = ctx.currentTime; noise(sfxBus, t, 0.2, 0.38, { filter: 'highpass', freq: 2000 }); osc(sfxBus, 'triangle', 110, t, 0.26, 0.22, { to: 58, filter: 'lowpass', freq: 1800 }); osc(sfxBus, 'triangle', 820, t, 0.08, 0.10, { to: 220, filter: 'lowpass', freq: 3200 }); },
    thunder() { const t = ctx.currentTime; noise(sfxBus, t, 0.26, 0.32, { filter: 'bandpass', freq: 1700, freqTo: 300, q: 0.7 }); osc(sfxBus, 'triangle', 92, t, 0.42, 0.28, { to: 40, filter: 'lowpass', freq: 700 }); },
    justDodge() { const t = ctx.currentTime; [784, 988, 1175, 1568].forEach((f, i) => { osc(sfxBus, 'sine', f, t + i * 0.035, 0.42, 0.14, { attack: 0.01 }); osc(sfxBus, 'triangle', f * 2, t + i * 0.035, 0.22, 0.05); }); noise(sfxBus, t, 0.28, 0.16, { filter: 'highpass', freq: 3600, freqTo: 2400 }); },
    blessing() { const t = ctx.currentTime; [392, 494, 587, 784, 988].forEach((f, i) => { osc(sfxBus, 'triangle', f, t + i * 0.06, 1.0, 0.12, { attack: 0.03 }); osc(sfxBus, 'sine', f * 2, t + i * 0.06, 0.7, 0.05, { attack: 0.05 }); }); noise(sfxBus, t, 0.7, 0.10, { filter: 'bandpass', freq: 3600, freqTo: 1800, q: 0.5 }); },
    resonance() { const t = ctx.currentTime; osc(sfxBus, 'sine', 196, t, 1.4, 0.24, { attack: 0.02 }); osc(sfxBus, 'sine', 293.7, t + 0.05, 1.2, 0.14, { attack: 0.05 }); osc(sfxBus, 'sine', 392, t + 0.12, 1.0, 0.10, { attack: 0.06 }); bellSoft(sfxBus, 587, t + 0.1, 1.3, 0.12); },
    runeUnlock() { const t = ctx.currentTime; noise(sfxBus, t, 0.5, 0.34, { filter: 'lowpass', freq: 420, freqTo: 120 }); osc(sfxBus, 'sine', 82, t, 0.5, 0.32, { to: 40 }); [440, 554, 659, 880, 1109].forEach((f, i) => osc(sfxBus, 'triangle', f, t + 0.18 + i * 0.07, 0.7, 0.13, { attack: 0.02 })); },
    achievement() { const t = ctx.currentTime; osc(sfxBus, 'triangle', 659, t, 0.4, 0.14); osc(sfxBus, 'triangle', 988, t + 0.12, 0.6, 0.14); bellSoft(sfxBus, 1319, t + 0.14, 0.8, 0.08); },
    emberMeteor() { const t = ctx.currentTime; noise(sfxBus, t, 1.1, 0.22, { filter: 'bandpass', freq: 500, freqTo: 2400, q: 0.6 }); osc(sfxBus, 'sine', 240, t, 1.1, 0.10, { to: 640, attack: 0.25 }); bellSoft(sfxBus, 784, t + 0.7, 1.2, 0.09); },
    frost() { const t = ctx.currentTime; noise(sfxBus, t, 0.4, 0.35, { filter: 'highpass', freq: 2600, freqTo: 800 }); osc(sfxBus, 'sine', 1560, t, 0.32, 0.16, { to: 2100 }); osc(sfxBus, 'sine', 1170, t + 0.05, 0.36, 0.14, { to: 880 }); },
    holy() { const t = ctx.currentTime; [523, 659, 784, 1046].forEach((f, i) => osc(sfxBus, 'sine', f, t + i * 0.02, 0.55, 0.16, { attack: 0.02 })); noise(sfxBus, t, 0.4, 0.24, { filter: 'bandpass', freq: 3200, freqTo: 1600, q: 0.6 }); osc(sfxBus, 'sine', 140, t, 0.4, 0.35, { to: 50 }); },
    ward() { const t = ctx.currentTime; osc(sfxBus, 'sine', 300, t, 0.5, 0.22, { to: 900 }); osc(sfxBus, 'triangle', 450, t, 0.6, 0.12, { to: 1350 }); },
    roll() { const t = ctx.currentTime; noise(sfxBus, t, 0.22, 0.32, { filter: 'bandpass', freq: 500, freqTo: 1500, q: 0.7 }); },
    trap() { const t = ctx.currentTime; osc(sfxBus, 'square', 880, t, 0.05, 0.12); noise(sfxBus, t + 0.05, 0.2, 0.3, { filter: 'bandpass', freq: 1400, freqTo: 500 }); },
    coin() { const t = ctx.currentTime; osc(sfxBus, 'triangle', 1320, t, 0.07, 0.14); osc(sfxBus, 'triangle', 1760, t + 0.06, 0.14, 0.14); },
    potion() { const t = ctx.currentTime; [420, 520, 640, 760].forEach((f, i) => osc(sfxBus, 'sine', f, t + i * 0.05, 0.12, 0.16, { to: f * 1.25 })); },
    chest() { const t = ctx.currentTime; noise(sfxBus, t, 0.3, 0.24, { filter: 'bandpass', freq: 300, freqTo: 900 }); [523, 659, 784, 1046].forEach((f, i) => osc(sfxBus, 'triangle', f, t + 0.18 + i * 0.06, 0.3, 0.16)); },
    shatter() { const t = ctx.currentTime; noise(sfxBus, t, 0.3, 0.4, { filter: 'highpass', freq: 1200 }); osc(sfxBus, 'triangle', 1200, t, 0.12, 0.12, { to: 600 }); osc(sfxBus, 'triangle', 900, t + 0.04, 0.16, 0.1, { to: 380 }); },
    levelup() { const t = ctx.currentTime; [523, 659, 784, 1046, 1318].forEach((f, i) => { osc(sfxBus, 'triangle', f, t + i * 0.09, 0.5, 0.2); osc(sfxBus, 'sine', f * 2, t + i * 0.09, 0.3, 0.06); }); },
    quest() { const t = ctx.currentTime; [784, 1046, 1318].forEach((f, i) => osc(sfxBus, 'triangle', f, t + i * 0.11, 0.45, 0.18)); },
    portal() { const t = ctx.currentTime; noise(sfxBus, t, 0.6, 0.35, { filter: 'bandpass', freq: 300, freqTo: 2400, q: 0.8 }); [392, 523, 659].forEach((f, i) => osc(sfxBus, 'sine', f, t + 0.1 + i * 0.06, 0.5, 0.14)); },
    bossroar() { const t = ctx.currentTime; osc(sfxBus, 'sawtooth', 86, t, 1.0, 0.34, { to: 42, filter: 'lowpass', freq: 700, freqTo: 220 }); osc(sfxBus, 'sawtooth', 92, t, 1.0, 0.24, { to: 46, filter: 'lowpass', freq: 600 }); noise(sfxBus, t, 1.0, 0.42, { filter: 'lowpass', freq: 600, freqTo: 120 }); },
    phase2() { const t = ctx.currentTime; noise(sfxBus, t, 1.3, 0.6, { filter: 'lowpass', freq: 1800, freqTo: 80 }); osc(sfxBus, 'sine', 70, t, 1.3, 0.55, { to: 30 }); [220, 261, 311, 466].forEach((f, i) => osc(sfxBus, 'sawtooth', f, t + 0.15, 1.2, 0.1, { filter: 'lowpass', freq: 1400 })); },
    slam() { const t = ctx.currentTime; noise(sfxBus, t, 0.4, 0.55, { filter: 'lowpass', freq: 500, freqTo: 70 }); osc(sfxBus, 'sine', 90, t, 0.4, 0.5, { to: 30 }); },
    teleport() { const t = ctx.currentTime; osc(sfxBus, 'sine', 900, t, 0.22, 0.15, { to: 200 }); noise(sfxBus, t, 0.22, 0.2, { filter: 'bandpass', freq: 1800, freqTo: 400 }); },
    shrine() { const t = ctx.currentTime; [440, 554, 659, 880].forEach((f, i) => osc(sfxBus, 'sine', f, t + i * 0.07, 0.7, 0.14, { attack: 0.03 })); noise(sfxBus, t, 0.5, 0.16, { filter: 'highpass', freq: 4000 }); },
    bossDie() { const t = ctx.currentTime; noise(sfxBus, t, 1.6, 0.7, { filter: 'lowpass', freq: 2000, freqTo: 60 }); osc(sfxBus, 'sine', 120, t, 1.5, 0.5, { to: 28 }); [392, 523, 659, 784, 1046].forEach((f, i) => osc(sfxBus, 'triangle', f, t + 0.5 + i * 0.1, 0.8, 0.2)); },
    sealed() { const t = ctx.currentTime; osc(sfxBus, 'triangle', 120, t, 0.22, 0.16, { filter: 'lowpass', freq: 520 }); osc(sfxBus, 'triangle', 96, t + 0.16, 0.3, 0.16, { filter: 'lowpass', freq: 460 }); },
    unlock() { const t = ctx.currentTime; noise(sfxBus, t, 0.5, 0.4, { filter: 'bandpass', freq: 300, freqTo: 1600 }); [330, 440, 660, 880].forEach((f, i) => osc(sfxBus, 'triangle', f, t + 0.15 + i * 0.08, 0.6, 0.18)); }
  };
  A.sfx = function (name) {
    if (!init()) return;
    if (!SFX[name]) return;
    try { SFX[name](); } catch (e) { /* ignore audio errors */ }
  };

  /* ---------- BGM 시퀀서 ---------- */
  // midi -> freq
  const mf = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // chord = [rootMidi, 'maj'|'min'|'dom'|'sus']
  const CH = { maj: [0, 4, 7], min: [0, 3, 7], dom: [0, 4, 7], sus: [0, 5, 7], dim: [0, 3, 6] };

  const TRACKS = {
    title: {
      bpm: 82, steps: 16, vol: 1.0,
      chords: [[50, 'maj'], [57, 'min'], [47, 'maj'], [55, 'maj']],
      arp: [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 5, 4, 2], arpVol: 0.16, arpType: 'triangle', arpDecay: 0.55,
      pad: true, padVol: 0.055, bass: [0, null, null, null, null, null, null, null, 0, null, null, null, null, null, null, null], bassVol: 0.16,
      bell: [null, null, null, null, 7, null, null, null, null, null, null, null, 4, null, null, null], bellVol: 0.07
    },
    village: {
      bpm: 96, steps: 16, vol: 1.0,
      chords: [[50, 'maj'], [57, 'maj'], [59, 'min'], [55, 'maj']],
      arp: [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 5, 4, 2], arpVol: 0.17, arpType: 'triangle', arpDecay: 0.5,
      pad: true, padVol: 0.045, bass: [0, null, null, null, 0, null, null, null, 0, null, null, null, 0, null, null, null], bassVol: 0.12,
      melody: [74, null, null, 78, null, 76, null, null, 74, null, null, 71, null, null, 69, null], melodyVol: 0.06
    },
    forest: {
      bpm: 84, steps: 16, vol: 1.0,
      chords: [[57, 'min'], [52, 'maj'], [50, 'maj'], [55, 'maj']],
      arp: [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 4, 5, 4, 2], arpVol: 0.15, arpType: 'triangle', arpDecay: 0.7,
      pad: true, padVol: 0.06, bass: [0, null, null, null, null, null, 0, null, 0, null, null, null, null, null, 0, null], bassVol: 0.13,
      bell: [null, null, null, null, 4, null, null, null, null, null, 7, null, null, null, null, null], bellVol: 0.075,
      melody: [69, null, null, null, 72, null, 71, null, null, null, 69, null, null, 67, null, null], melodyVol: 0.065
    },
    catacombs: {
      bpm: 70, steps: 16, vol: 1.0,
      chords: [[50, 'min'], [46, 'min'], [48, 'maj'], [45, 'min']],
      arp: [0, null, 2, null, 1, null, null, 3, null, null, 2, null, 1, null, 0, null], arpVol: 0.14, arpType: 'sine', arpDecay: 1.0,
      pad: true, padVol: 0.085, padType: 'sawtooth', bass: [0, null, null, null, null, null, null, null, 0, null, null, null, null, null, null, null], bassVol: 0.20,
      bell: [null, null, null, null, null, null, null, 7, null, null, null, null, null, 4, null, null], bellVol: 0.10,
      drone: [0, -5], droneVol: 0.07
    },
    citadel: {
      bpm: 116, steps: 16, vol: 1.0,
      chords: [[52, 'min'], [52, 'min'], [48, 'maj'], [50, 'maj']],
      arp: [0, 1, 2, 1, 0, 1, 2, 3, 0, 1, 2, 1, 3, 2, 1, 0], arpVol: 0.13, arpType: 'square', arpDecay: 0.25,
      pad: true, padVol: 0.07, padType: 'sawtooth', bass: [0, 0, null, 0, 0, null, 0, 0, 0, 0, null, 0, 0, null, 0, 7], bassVol: 0.20,
      hat: [null, null, 1, null, null, null, 1, null, null, null, 1, null, null, null, 1, 1], hatVol: 0.10,
      kick: [1, null, null, null, null, null, null, null, 1, null, null, null, null, null, 1, null], kickVol: 0.30,
      melody: [64, null, null, null, 67, null, 66, null, 64, null, null, 62, null, null, 64, null], melodyVol: 0.07
    },
    boss: {
      bpm: 140, steps: 16, vol: 1.0,
      chords: [[52, 'min'], [55, 'maj'], [52, 'min'], [48, 'maj']],
      arp: [0, 2, 1, 3, 2, 4, 3, 5, 4, 3, 2, 1, 0, 2, 1, 3], arpVol: 0.14, arpType: 'square', arpDecay: 0.2,
      pad: true, padVol: 0.08, padType: 'sawtooth', bass: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 7, 7, 7], bassVol: 0.22,
      hat: [1, null, 1, null, 1, null, 1, null, 1, null, 1, null, 1, null, 1, 1], hatVol: 0.11,
      kick: [1, null, null, 1, null, null, 1, null, 1, null, null, 1, null, null, 1, null], kickVol: 0.34,
      melody: [76, null, 74, null, 72, null, 71, null, 72, null, 74, null, 76, 79, 78, null], melodyVol: 0.08
    }
  };

  function chordTone(root, type, idx) {
    const t = CH[type] || CH.maj;
    const oct = Math.floor(idx / 3);
    const n = t[idx % 3] + oct * 12;
    return root + n;
  }

  function scheduleStep(track, step, t) {
    const bar = Math.floor(step / track.steps) % track.chords.length;
    const s = step % track.steps;
    const [root, type] = track.chords[bar];
    // arp — 사각파 대신 부드러운 하프/트라이앵글 톤 + 은은한 옥타브
    if (track.arp && track.arp[s] !== null && track.arp[s] !== undefined) {
      const n = chordTone(root + 12, type, track.arp[s]);
      const at = track.arpType === 'square' ? 'triangle' : (track.arpType || 'triangle');
      pluck(mf(n), t, track.arpDecay || 0.5, (track.arpVol || 0.15), at);
      if (track.arpType === 'square') pluck(mf(n + 12), t, (track.arpDecay || 0.4) * 0.55, (track.arpVol || 0.12) * 0.16, 'sine');
      if (at === 'triangle') pluck(mf(n + 12), t + 0.005, (track.arpDecay || 0.4) * 0.5, (track.arpVol || 0.12) * 0.10, 'sine');
    }
    // pad (at bar start)
    if (track.pad && s === 0) {
      const dur = (track.steps * 4 * 60) / track.bpm / 1000 * 1000 * 0.001 * track.steps / track.steps;
      const barDur = (60 / track.bpm) * (track.steps / 4);
      const tones = [0, 1, 2].map(i => mf(root + CH[type][i]));
      padChord(tones, t, barDur * 1.02, track.padVol || 0.05, track.padType === 'sawtooth' ? 'triangle' : (track.padType || 'triangle'));
    }
    // bass
    if (track.bass && track.bass[s] !== null && track.bass[s] !== undefined) {
      const n = root - 12 + (track.bass[s] === 7 ? 7 : 0);
      bassNote(mf(n), t, (60 / track.bpm) * 0.42, track.bassVol || 0.16);
    }
    // bell / melody
    if (track.bell && track.bell[s] !== null && track.bell[s] !== undefined) {
      const n = root + 24 + track.bell[s];
      bellNote(mf(n), t, 0.9, track.bellVol || 0.08);
    }
    if (track.melody && track.melody[s] !== null && track.melody[s] !== undefined) {
      const half = bar % 2 === 1 ? -2 : 0;
      fluteNote(musicBus, mf(track.melody[s] + half - 12), t, (60 / track.bpm) * 1.7, (track.melodyVol || 0.06) * 1.15);
    }
    // drums (부드러운 저역)
    if (track.hat && track.hat[s]) noise(musicBus, t, 0.05, (track.hatVol || 0.08) * 0.6, { filter: 'bandpass', freq: 5200, q: 0.8 });
    if (track.kick && track.kick[s]) {
      osc(musicBus, 'sine', 105, t, 0.2, (track.kickVol || 0.3) * 0.72, { to: 42, filter: 'lowpass', freq: 160 });
    }
    // drone (long low)
    if (track.drone && s === 0 && bar % 2 === 0) {
      const barDur = (60 / track.bpm) * (track.steps / 4);
      track.drone.forEach((d, i) => osc(musicBus, 'sawtooth', mf(root - 24 + d), t, barDur * 1.6, track.droneVol || 0.06, { attack: 0.5, decay: barDur * 1.5, filter: 'lowpass', freq: 320 }));
    }
  }

  function pluck(freq, t, decay, vol, type) {
    const o = ctx.createOscillator(); o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(Math.min(4200, freq * 3.4), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.1), t + decay);
    f.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(f); f.connect(g); g.connect(musicBus);
    o.start(t); o.stop(t + decay + 0.05);
  }
  // 플루트풍 멜로디 (부드러운 어택 + 비브라토 + 저역 통과)
  function fluteNote(bus, freq, t, dur, vol) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 5.1;
    const lg = ctx.createGain(); lg.gain.value = freq * 0.006; lfo.connect(lg); lg.connect(o.frequency);
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(freq, t); o2.detune.value = 4;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(2600, freq * 2.2);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.11); g.gain.setTargetAtTime(vol * 0.72, t + 0.14, 0.25); g.gain.setTargetAtTime(0.0001, t + Math.max(0.2, dur), 0.2);
    const g2 = ctx.createGain(); g2.gain.value = 0.28;
    o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(bus || musicBus);
    o.start(t); lfo.start(t); o2.start(t); o.stop(t + dur + 0.9); lfo.stop(t + dur + 0.9); o2.stop(t + dur + 0.9);
  }
  function bellSoft(bus, freq, t, dur, vol) {
    [1, 2.01].forEach((m, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * m;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol / (1 + i * 1.2), t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (1 + i * 0.7));
      o.connect(g); g.connect(bus || sfxBus); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  function padChord(freqs, t, dur, vol, type) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.setValueAtTime(vol, t + dur * 0.72);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 760; f.Q.value = 0.5;
    freqs.forEach((fr, i) => {
      [0, 5].forEach((det, j) => {
        const o = ctx.createOscillator(); o.type = type || 'triangle';
        o.frequency.value = fr;
        o.detune.value = (i - 1) * 4 + det - 2;
        const gg = ctx.createGain(); gg.gain.value = j === 0 ? 0.7 : 0.32;
        o.connect(gg); gg.connect(f); o.start(t); o.stop(t + dur + 0.05);
      });
    });
    f.connect(g); g.connect(musicBus);
  }
  function bassNote(freq, t, dur, vol) {
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    o.connect(f); f.connect(g); g.connect(musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function bellNote(freq, t, dur, vol) {
    [1, 2.01, 3.02].forEach((m, i) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = freq * m;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol / (1 + i * 1.4), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (1 + i * 0.8));
      o.connect(g); g.connect(musicBus);
      o.start(t); o.stop(t + dur + 0.05);
    });
  }

  function scheduler() {
    if (!ctx || !currentTrack) return;
    const tr = TRACKS[currentTrack];
    const stepDur = (60 / tr.bpm) / 4;
    while (nextNoteTime < ctx.currentTime + 0.22) {
      try { scheduleStep(tr, stepIndex, Math.max(nextNoteTime, ctx.currentTime + 0.01)); } catch (e) {}
      nextNoteTime += stepDur;
      stepIndex++;
    }
  }

  A.setBgm = function (name) {
    if (!init()) return;
    if (name === currentTrack) return;
    currentTrack = name && TRACKS[name] ? name : null;
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (!currentTrack) return;
    stepIndex = 0;
    nextNoteTime = ctx.currentTime + 0.12;
    musicTimer = setInterval(scheduler, 55);
  };
  A.currentTrack = () => currentTrack;

  RPG.Audio = A;
})();
