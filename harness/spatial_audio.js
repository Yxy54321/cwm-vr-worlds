import * as THREE from '../vendor/three/three.module.min.js';

/**
 * CWM-Harness Universal Procedural HRTF 3D Spatial Audio Engine (Zero External Files)
 *
 * Designed for Meta Quest WebXR + Desktop Browsers:
 *  - Real binaural 3D positioning using Web Audio `PannerNode` (`panningModel = 'HRTF'`)
 *  - Tracks active camera / Meta Quest 6-DoF head position, forward & up vectors every frame
 *  - Real-time procedural sound synthesis grounded directly in continuous physics state:
 *      * Material-aware ballistic impact & bounce acoustics (`playImpact`)
 *      * Continuous spatialized loops (water flow/spray, drain vortex, fire crackle,
 *        wind draft, drum wash/spin turbine, cavern stream, crystal shimmer)
 *      * Mechanical & causal one-shots (clicks, switches, match sparks, door latch,
 *        rock avalanche, bat chirps, crystal chimes, water drips, appliance completion chime)
 *  - Auto-unlocks cleanly on first click, touch, ENTER VR tap, or Quest controller press
 */
export class SpatialAudioEngine {
  constructor({ renderer, camera } = {}) {
    this.renderer = renderer;
    this.camera = camera;
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.unlocked = false;
    this.loops = new Map();

    this._tmpPos = new THREE.Vector3();
    this._tmpFwd = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();

    this._bindUnlockGestures();
    this._mountAudioToggleButton();
  }

  _bindUnlockGestures() {
    const unlock = (e) => {
      if (e && this._btn && (e.target === this._btn || this._btn.contains(e.target))) return;
      this.unlock();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    if (this.renderer?.xr) {
      this.renderer.xr.addEventListener('sessionstart', () => this.unlock());
    }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0.0 : 0.88;
      this.masterGain.connect(this.ctx.destination);
      this._createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    this._updateButtonLabel();
    // Lazily materialize any registered continuous loops once context is live
    for (const loop of this.loops.values()) {
      if (!loop.initialized) this._initLoopNode(loop);
    }
    return true;
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0 : 0.88, this.ctx.currentTime, 0.04);
    }
    this._updateButtonLabel();
  }

  _mountAudioToggleButton() {
    const btn = document.createElement('button');
    btn.id = 'cwm-audio-btn';
    Object.assign(btn.style, {
      position: 'fixed', top: '12px', left: '12px', zIndex: '10000',
      padding: '6px 12px', borderRadius: '999px',
      border: '1px solid rgba(255,255,255,0.16)', background: 'rgba(12, 16, 24, 0.78)',
      color: '#dce7f5', font: '600 11.5px -apple-system, BlinkMacSystemFont, sans-serif',
      cursor: 'pointer', backdropFilter: 'blur(8px)'
    });
    btn.textContent = '3D Audio: Tap to Enable';
    btn.onclick = (e) => {
      e.stopPropagation();
      if (!this.unlocked) { this.unlock(); return; }
      this.setMuted(!this.muted);
    };
    document.body.appendChild(btn);
    this._btn = btn;
  }

  _updateButtonLabel() {
    if (!this._btn) return;
    if (!this.unlocked) this._btn.textContent = '3D Audio: Tap to Enable';
    else this._btn.textContent = this.muted ? '3D Audio: Muted' : '3D HRTF Audio: ON';
  }

  _createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _createPanner(pos = [0, 0, 0], { refDistance = 0.7, maxDistance = 18, rolloffFactor = 1.4 } = {}) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDistance;
    p.maxDistance = maxDistance;
    p.rolloffFactor = rolloffFactor;
    this._setPannerPos(p, pos);
    p.connect(this.masterGain);
    return p;
  }

  _setPannerPos(panner, pos) {
    if (!panner || !this.ctx) return;
    const x = Array.isArray(pos) ? pos[0] : pos.x;
    const y = Array.isArray(pos) ? pos[1] : pos.y;
    const z = Array.isArray(pos) ? pos[2] : pos.z;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const t = this.ctx.currentTime;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(x, t);
      panner.positionY.setValueAtTime(y, t);
      panner.positionZ.setValueAtTime(z, t);
    } else if (panner.setPosition) {
      panner.setPosition(x, y, z);
    }
  }

  /**
   * Call once per frame! Synchronizes Web Audio HRTF Listener with Meta Quest 6-DoF head pose!
   */
  updateListener() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const cam = (this.renderer?.xr?.isPresenting) ? this.renderer.xr.getCamera() : this.camera;
    if (!cam) return;

    cam.getWorldPosition(this._tmpPos);
    cam.getWorldQuaternion(this._tmpQuat);
    this._tmpFwd.set(0, 0, -1).applyQuaternion(this._tmpQuat).normalize();
    this._tmpUp.set(0, 1, 0).applyQuaternion(this._tmpQuat).normalize();

    const L = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (L.positionX) {
      L.positionX.setValueAtTime(this._tmpPos.x, t);
      L.positionY.setValueAtTime(this._tmpPos.y, t);
      L.positionZ.setValueAtTime(this._tmpPos.z, t);
      L.forwardX.setValueAtTime(this._tmpFwd.x, t);
      L.forwardY.setValueAtTime(this._tmpFwd.y, t);
      L.forwardZ.setValueAtTime(this._tmpFwd.z, t);
      L.upX.setValueAtTime(this._tmpUp.x, t);
      L.upY.setValueAtTime(this._tmpUp.y, t);
      L.upZ.setValueAtTime(this._tmpUp.z, t);
    } else if (L.setPosition) {
      L.setPosition(this._tmpPos.x, this._tmpPos.y, this._tmpPos.z);
      L.setOrientation(this._tmpFwd.x, this._tmpFwd.y, this._tmpFwd.z, this._tmpUp.x, this._tmpUp.y, this._tmpUp.z);
    }
  }

  // ==========================================================================
  // CONTINUOUS SPATIALIZED PHYSICS LOOPS (water, fire, wind, motor, stream...)
  // ==========================================================================
  registerContinuousLoop(id, { type = 'filtered_noise', filterType = 'bandpass', freq = 800, Q = 1.2, pos = [0, 0, 0], refDistance = 0.8 } = {}) {
    const loop = {
      id, type, filterType, freq, Q, pos: [...pos], refDistance,
      gainTarget: 0, freqTarget: freq, initialized: false,
      panner: null, gain: null, filter: null, osc: null, src: null
    };
    this.loops.set(id, loop);
    if (this.ctx) this._initLoopNode(loop);
    return loop;
  }

  _initLoopNode(loop) {
    if (!this.ctx || loop.initialized) return;
    const panner = this._createPanner(loop.pos, { refDistance: loop.refDistance });
    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;
    gain.connect(panner);

    if (loop.type === 'osc_motor') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = loop.freq;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = loop.freq * 2.8;
      filter.Q.value = 2.0;
      osc.connect(filter);
      filter.connect(gain);
      osc.start();
      loop.osc = osc; loop.filter = filter;
    } else if (loop.type === 'harmonic_pad') {
      const osc1 = this.ctx.createOscillator(); osc1.type = 'sine'; osc1.frequency.value = loop.freq;
      const osc2 = this.ctx.createOscillator(); osc2.type = 'triangle'; osc2.frequency.value = loop.freq * 1.5;
      osc1.connect(gain); osc2.connect(gain);
      osc1.start(); osc2.start();
      loop.osc = osc1; loop.osc2 = osc2;
    } else {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = loop.filterType;
      filter.frequency.value = loop.freq;
      filter.Q.value = loop.Q;
      src.connect(filter);
      filter.connect(gain);
      src.start();
      loop.src = src; loop.filter = filter;
    }

    loop.panner = panner;
    loop.gain = gain;
    loop.initialized = true;
  }

  updateLoop(id, { volume = 0, freq = null, Q = null, pos = null } = {}) {
    const loop = this.loops.get(id);
    if (!loop) return;
    if (pos) loop.pos = Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z];
    if (!loop.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    loop.gain.gain.setTargetAtTime(Math.max(0.0001, Math.min(1.0, volume)), t, 0.06);
    if (freq !== null && Number.isFinite(freq)) {
      if (loop.osc) loop.osc.frequency.setTargetAtTime(Math.max(25, freq), t, 0.07);
      if (loop.filter) loop.filter.frequency.setTargetAtTime(Math.max(40, Math.min(14000, freq)), t, 0.07);
    }
    if (Q !== null && loop.filter) {
      loop.filter.Q.setTargetAtTime(Math.max(0.2, Q), t, 0.08);
    }
    if (pos) this._setPannerPos(loop.panner, loop.pos);
  }

  // ==========================================================================
  // UNIVERSAL PROCEDURAL ONE-SHOT SOUND EFFECTS (HRTF 3D POSITIONED)
  // ==========================================================================

  /**
   * Material-grounded rigid-body impact / bounce sound (called automatically on VR grab/toss!)
   */
  playImpact(pos, impactSpeed = 1.0, material = 'generic') {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const v = Math.min(1.0, Math.max(0.08, impactSpeed / 4.2));
    const mat = (material || 'generic').toLowerCase();
    const t = this.ctx.currentTime;
    const panner = this._createPanner(pos, { refDistance: 0.75 });

    let baseFreq = 190, decay = 0.14, noiseAmt = 0.35, ring = false;
    if (mat.includes('metal') || mat.includes('steel') || mat.includes('brass') || mat.includes('alum')) {
      baseFreq = 560; decay = 0.28; noiseAmt = 0.18; ring = true;
    } else if (mat.includes('ceramic') || mat.includes('glass') || mat.includes('crystal') || mat.includes('quartz')) {
      baseFreq = 920; decay = 0.32; noiseAmt = 0.12; ring = true;
    } else if (mat.includes('plastic') || mat.includes('hdpe') || mat.includes('pp')) {
      baseFreq = 310; decay = 0.11; noiseAmt = 0.25;
    } else if (mat.includes('wood') || mat.includes('oak') || mat.includes('walnut')) {
      baseFreq = 165; decay = 0.13; noiseAmt = 0.32;
    } else if (mat.includes('rock') || mat.includes('stone') || mat.includes('limestone')) {
      baseFreq = 135; decay = 0.16; noiseAmt = 0.55;
    } else if (mat.includes('cloth') || mat.includes('cotton') || mat.includes('wool') || mat.includes('fabric') || mat.includes('paper')) {
      baseFreq = 95; decay = 0.09; noiseAmt = 0.65;
    }

    // Body resonance thud / metallic clink
    const osc = this.ctx.createOscillator();
    osc.type = ring ? 'triangle' : 'sine';
    const jitter = 0.92 + Math.random() * 0.16;
    osc.frequency.setValueAtTime(baseFreq * jitter, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, baseFreq * 0.45 * jitter), t + decay);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(v * 0.42, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + decay);
    osc.connect(g); g.connect(panner);
    osc.start(t); osc.stop(t + decay + 0.02);

    if (ring) {
      const ov = this.ctx.createOscillator(); ov.type = 'sine';
      ov.frequency.setValueAtTime(baseFreq * 2.38 * jitter, t);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(v * 0.16, t); og.gain.exponentialRampToValueAtTime(0.0005, t + decay * 1.15);
      ov.connect(og); og.connect(panner);
      ov.start(t); ov.stop(t + decay * 1.2);
    }

    // Contact scrape transient
    const nSrc = this.ctx.createBufferSource(); nSrc.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'bandpass';
    filt.frequency.value = baseFreq * 2.5; filt.Q.value = 1.4;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(v * noiseAmt * 0.32, t);
    ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.065);
    nSrc.connect(filt); filt.connect(ng); ng.connect(panner);
    nSrc.start(t); nSrc.stop(t + 0.08);
  }

  /** Crisp mechanical switch / lever / button / latch click */
  playClick(pos, { pitch = 950, volume = 0.25 } = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const t = this.ctx.currentTime;
    const panner = this._createPanner(pos, { refDistance: 0.65 });
    const osc = this.ctx.createOscillator(); osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.35, t + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
    osc.connect(g); g.connect(panner); osc.start(t); osc.stop(t + 0.06);
  }

  /** Filtered noise burst (match strike, air puff, soap squirt, foliage rustle, rock crumble) */
  playNoiseBurst(pos, { freq = 1800, Q = 1.5, duration = 0.25, volume = 0.35, filterType = 'bandpass' } = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const t = this.ctx.currentTime;
    const panner = this._createPanner(pos, { refDistance: 0.9 });
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter(); filt.type = filterType;
    filt.frequency.setValueAtTime(freq, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.45), t + duration);
    filt.Q.value = Q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(volume, t + Math.min(0.03, duration * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0005, t + duration);
    src.connect(filt); filt.connect(g); g.connect(panner);
    src.start(t); src.stop(t + duration + 0.03);
  }

  /** Resonant musical chime / crystal ring / water drip plink / washer completion melody */
  playTone(pos, { freq = 660, duration = 0.45, volume = 0.24, type = 'sine', slideTo = null } = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const t = this.ctx.currentTime;
    const panner = this._createPanner(pos, { refDistance: 1.0 });
    const osc = this.ctx.createOscillator(); osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, t + duration);
    osc.connect(g); g.connect(panner);
    osc.start(t); osc.stop(t + duration + 0.02);
  }

  /** Cave stalactite water drip plink (classic upward pitch sweep!) */
  playWaterDrip(pos, volume = 0.22) {
    const f = 780 + Math.random() * 480;
    this.playTone(pos, { freq: f, slideTo: f * 1.85, duration: 0.14, volume, type: 'sine' });
  }

  /** Pleasant 3-note appliance chime (e.g. washing cycle complete!) */
  playChimeSequence(pos, freqs = [523.25, 659.25, 783.99], stepSec = 0.14) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    freqs.forEach((f, idx) => {
      setTimeout(() => this.playTone(pos, { freq: f, duration: 0.45, volume: 0.22, type: 'triangle' }), idx * stepSec * 1000);
    });
  }

  /** Bubbling liquid pour into cup/basin/drawer */
  playPour(pos, { pitch = 520, duration = 0.75, volume = 0.28 } = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    this.playNoiseBurst(pos, { freq: pitch * 2.1, Q: 2.2, duration, volume: volume * 0.72, filterType: 'bandpass' });
    const bubbles = Math.max(3, Math.floor(duration * 9));
    for (let i = 0; i < bubbles; i++) {
      setTimeout(() => {
        const f = pitch * (0.78 + (i / bubbles) * 0.55 + Math.random() * 0.25);
        this.playTone(pos, { freq: f, slideTo: f * 1.55, duration: 0.08, volume: volume * 0.35, type: 'sine' });
      }, i * (duration * 1000 / bubbles));
    }
  }

  /** Wet sponge / cloth scrubbing sound */
  playScrub(pos, { wet = true, volume = 0.28 } = {}) {
    this.playNoiseBurst(pos, { freq: wet ? 1450 : 2100, Q: wet ? 2.4 : 1.5, duration: 0.19, volume, filterType: 'bandpass' });
    setTimeout(() => this.playNoiseBurst(pos, { freq: wet ? 1680 : 2300, Q: 2.2, duration: 0.17, volume: volume * 0.85, filterType: 'bandpass' }), 180);
  }

  /** Sharp pressurized steam burst (steam iron, hot kettle, radiator valve) */
  playSteamBurst(pos, { duration = 0.55, volume = 0.32 } = {}) {
    this.playNoiseBurst(pos, { freq: 3400, Q: 0.9, duration, volume, filterType: 'highpass' });
  }

  /** Crisp glass / ceramic / teaspoon clink */
  playGlassClink(pos, { pitch = 2150, volume = 0.22 } = {}) {
    this.playTone(pos, { freq: pitch, duration: 0.32, volume, type: 'sine' });
    this.playTone(pos, { freq: pitch * 1.62, duration: 0.18, volume: volume * 0.45, type: 'sine' });
  }

  /** Crisp paper page flip / towel tear / origami fold */
  playPaperRustle(pos, { volume = 0.24 } = {}) {
    this.playNoiseBurst(pos, { freq: 2600, Q: 1.1, duration: 0.18, volume, filterType: 'bandpass' });
  }

  /** Mechanical clock escapement tick-tock */
  playClockTick(pos, { loud = false, tock = false } = {}) {
    this.playClick(pos, { pitch: tock ? 1420 : 1780, volume: loud ? 0.18 : 0.09 });
  }

  /** Metallic kitchen timer / mantel clock bell ring */
  playBellRing(pos, { pitch = 1920, duration = 1.25, volume = 0.28 } = {}) {
    this.playTone(pos, { freq: pitch, duration, volume, type: 'sine' });
    this.playTone(pos, { freq: pitch * 2.01, duration: duration * 0.65, volume: volume * 0.4, type: 'sine' });
    this.playTone(pos, { freq: pitch * 2.98, duration: duration * 0.4, volume: volume * 0.22, type: 'sine' });
  }

  /** Sharp knife chop on wooden cutting board */
  playKnifeChop(pos, { volume = 0.30 } = {}) {
    this.playImpact(pos, 1.8, 'wood');
    this.playNoiseBurst(pos, { freq: 2800, Q: 2.0, duration: 0.08, volume: volume * 0.6, filterType: 'bandpass' });
  }

  /** Trigger spray bottle mist burst */
  playSpray(pos, { volume = 0.28 } = {}) {
    this.playClick(pos, { pitch: 1350, volume: volume * 0.55 });
    this.playNoiseBurst(pos, { freq: 4200, Q: 0.9, duration: 0.16, volume, filterType: 'highpass' });
  }

  /** Wooden drawer / cabinet door / appliance latch thud */
  playDoorThud(pos, { pitch = 190, volume = 0.28 } = {}) {
    this.playTone(pos, { freq: pitch, slideTo: pitch * 0.55, duration: 0.14, volume, type: 'triangle' });
    this.playNoiseBurst(pos, { freq: 520, Q: 1.0, duration: 0.09, volume: volume * 0.5, filterType: 'lowpass' });
  }

  /** Water splash impact */
  playWaterSplash(pos, { intensity = 0.7 } = {}) {
    const v = Math.min(0.45, Math.max(0.08, intensity * 0.36));
    this.playNoiseBurst(pos, { freq: 1150, Q: 0.85, duration: 0.34, volume: v, filterType: 'bandpass' });
    this.playWaterDrip(pos, v * 0.65);
  }

  /** Crisp wall electrical rocker / GFCI switch snap */
  playSwitchSnap(pos, { heavy = false } = {}) {
    this.playClick(pos, { pitch: heavy ? 640 : 1280, volume: heavy ? 0.32 : 0.22 });
    setTimeout(() => this.playClick(pos, { pitch: heavy ? 420 : 960, volume: heavy ? 0.24 : 0.16 }), 28);
  }
}
