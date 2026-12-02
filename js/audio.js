// IRON VEIL — procedural WebAudio soundscape. No external assets.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfx = null;
    this.foot = null;
    this.noiseBuffer = null;
    this.enabled = false;
    this.settings = { masterVol: .8, sfxVol: .85, footVol: .55, hitSound: true };
    this.lastFoot = 0;
    this.wind = null;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.sfx = this.ctx.createGain();
    this.foot = this.ctx.createGain();
    this.master.gain.value = this.settings.masterVol;
    this.sfx.gain.value = this.settings.sfxVol;
    this.foot.gain.value = this.settings.footVol;
    this.sfx.connect(this.master);
    this.foot.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoise(2.0);
    this.enabled = true;
    this.startWind();
  }

  makeNoise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  setSettings(s) {
    this.settings = { ...this.settings, ...s };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.masterVol, t, .05);
    this.sfx.gain.setTargetAtTime(this.settings.sfxVol, t, .05);
    this.foot.gain.setTargetAtTime(this.settings.footVol, t, .05);
  }

  startWind() {
    if (!this.ctx || this.wind) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer; src.loop = true;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    const gain = this.ctx.createGain(); gain.gain.value = .035;
    src.connect(lp); lp.connect(gain); gain.connect(this.master);
    src.start();
    this.wind = { src, gain };
  }

  noiseBurst(dest, dur, gain, filterFreq, filterType = 'lowpass', delay = 0, q = .8) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = .8 + Math.random() * .5;
    const f = this.ctx.createBiquadFilter(); f.type = filterType; f.frequency.setValueAtTime(filterFreq, t); f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, gain), t + .006);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfx);
    src.start(t); src.stop(t + dur + .02);
    return { src, f, g, t };
  }

  tone(dest, type, f0, f1, dur, gain, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, gain), t + .008);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfx);
    o.start(t); o.stop(t + dur + .02);
  }

  shot(kind = 'rifle', suppressed = false, distant = false) {
    if (!this.ctx) return;
    const vol = distant ? .17 : 1;
    if (suppressed) {
      this.noiseBurst(this.sfx, .09, .15 * vol, 900, 'lowpass');
      this.tone(this.sfx, 'sine', 150, 55, .14, .15 * vol);
      this.noiseBurst(this.sfx, .04, .06 * vol, 2600, 'highpass', .01);
      return;
    }
    const conf = {
      rifle: [.15, .72, 190, 58], ak: [.18, .86, 165, 44], cqb: [.13, .67, 215, 62],
      battle: [.2, .95, 140, 38], smg: [.1, .54, 240, 70], sniper: [.3, 1.15, 115, 32],
      pistol: [.09, .5, 260, 80], machinepistol: [.075, .45, 280, 88], knife: [.06, .2, 500, 200],
    }[kind] || [.16, .7, 180, 55];
    const [dur, amp, f0, f1] = conf;
    this.noiseBurst(this.sfx, dur * (distant ? 1.4 : 1), amp * vol, distant ? 1200 : 4200, 'lowpass', 0, .7);
    this.noiseBurst(this.sfx, dur * .45, amp * .4 * vol, 920, 'bandpass', 0, 1.1);
    this.tone(this.sfx, 'triangle', f0, f1, dur * .8, amp * .72 * vol);
    this.tone(this.sfx, 'sine', 70, 33, dur * 1.5, amp * .34 * vol);
    if (distant) return;
    this.noiseBurst(this.sfx, .02, .07, 5200, 'highpass', .012);
  }

  footstep(volume = 1, surface = 'concrete') {
    if (!this.ctx) return;
    const now = performance.now();
    if (now - this.lastFoot < 85) return;
    this.lastFoot = now;
    const freq = surface === 'wood' ? 380 : surface === 'sand' ? 280 : 620;
    this.noiseBurst(this.foot, .055, .24 * volume, freq, 'lowpass', 0, .5);
    this.tone(this.foot, 'sine', 80, 45, .05, .08 * volume);
  }

  reload(stage = 1) {
    if (!this.ctx) return;
    this.noiseBurst(this.sfx, .035, .12, 1800, 'bandpass', 0, 2.5);
    this.tone(this.sfx, 'square', 220 * stage, 120, .025, .03);
  }

  hit(kill = false, head = false) {
    if (!this.ctx || !this.settings.hitSound) return;
    const f = kill ? 900 : head ? 1700 : 1300;
    this.tone(this.sfx, 'sine', f, f * 1.2, .045, .07);
    this.tone(this.sfx, 'triangle', f * 1.8, f * 1.5, .03, .035);
    if (kill) this.tone(this.sfx, 'sine', 700, 1100, .1, .06, .03);
  }

  explosion() {
    if (!this.ctx) return;
    this.noiseBurst(this.sfx, .65, .9, 480, 'lowpass', 0, .7);
    this.noiseBurst(this.sfx, .18, .5, 1900, 'lowpass', 0, .5);
    this.tone(this.sfx, 'sine', 95, 24, .55, .65);
    this.tone(this.sfx, 'triangle', 55, 20, .8, .38);
  }

  ui(kind = 'tap') {
    if (!this.ctx) return;
    if (kind === 'error') { this.tone(this.sfx, 'square', 160, 90, .12, .05); return; }
    if (kind === 'deploy') {
      this.tone(this.sfx, 'sine', 240, 440, .22, .08);
      this.tone(this.sfx, 'triangle', 120, 260, .3, .05, .05);
      return;
    }
    this.tone(this.sfx, 'sine', 700, 480, .04, .025);
  }

  hurt() {
    if (!this.ctx) return;
    this.tone(this.sfx, 'triangle', 130, 60, .18, .08);
    this.noiseBurst(this.sfx, .12, .1, 300, 'lowpass');
  }

  whizz(dist = 1) {
    if (!this.ctx) return;
    this.noiseBurst(this.sfx, .09, .07 / Math.max(1, dist * .2), 2800, 'bandpass', 0, 2.2);
  }

  objective(win = true) {
    if (!this.ctx) return;
    const notes = win ? [330, 440, 660] : [260, 220, 165];
    notes.forEach((f, i) => this.tone(this.sfx, 'sine', f, f * 1.02, .14, .045, i * .11));
  }
}
