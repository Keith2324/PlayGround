// IRON VEIL — true multi-touch pointer input. One finger, one identity.
import { clamp } from './math.js';

export class TouchControls {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.move = { x: 0, y: 0, mag: 0 };
    this.sprint = false;
    this.settings = null;
    this.hud = document.getElementById('hud');
    this.lookEl = document.getElementById('look-surface');
    this.joyZone = document.getElementById('joystick-zone');
    this.joyBase = document.getElementById('joystick-base');
    this.joyKnob = document.getElementById('joystick-knob');
    this.lookId = null;
    this.lookLast = { x: 0, y: 0 };
    this.joyId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.joyRadius = 58;
    this.btnPointers = new Map();
    this.leanActive = 0;
    this.adsToggled = false;
    this.firePointer = null;
    this.fireLast = { x: 0, y: 0 };
    this.fireDragging = false;
    this.crouchHeld = false;
    this.gyroHandler = null;
    this.attach();
  }

  setSettings(s) {
    this.settings = s;
    this.applyHud();
  }

  setActive(v) {
    this.active = v;
    if (!v) this.releaseAll();
    document.body.classList.toggle('in-match', v);
    if (v) this.applyHud();
  }

  applyHud() {
    if (!this.settings) return;
    document.documentElement.style.setProperty('--hud-opacity', this.settings.hudOpacity);
    document.documentElement.style.setProperty('--hud-scale', this.settings.hudScale);
  }

  attach() {
    // Browser gesture suppression — mandatory on Android.
    const stop = (e) => { e.preventDefault(); };
    const opts = { passive: false };
    const canvas = document.getElementById('game-canvas');
    for (const el of [canvas, this.hud]) {
      el.addEventListener('touchstart', stop, opts);
      el.addEventListener('touchmove', stop, opts);
      el.addEventListener('contextmenu', stop, opts);
      el.addEventListener('gesturestart', stop, opts);
      el.addEventListener('dblclick', stop, opts);
    }
    // HUD uses pointer events exclusively. Kill synthetic click duplicates.
    this.hud.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); }, true);
    this.hud.addEventListener('mousedown', (e) => { if (e.pointerType !== 'mouse') e.preventDefault(); }, { capture: true });

    this.lookEl.addEventListener('pointerdown', (e) => this.onLookDown(e));
    this.lookEl.addEventListener('pointermove', (e) => this.onLookMove(e));
    this.lookEl.addEventListener('pointerup', (e) => this.onLookUp(e));
    this.lookEl.addEventListener('pointercancel', (e) => this.onLookUp(e));
    this.lookEl.addEventListener('lostpointercapture', (e) => this.onLookUp(e));

    this.joyZone.addEventListener('pointerdown', (e) => this.onJoyDown(e));
    this.joyZone.addEventListener('pointermove', (e) => this.onJoyMove(e));
    this.joyZone.addEventListener('pointerup', (e) => this.onJoyUp(e));
    this.joyZone.addEventListener('pointercancel', (e) => this.onJoyUp(e));
    this.joyZone.addEventListener('lostpointercapture', (e) => this.onJoyUp(e));

    this.hud.querySelectorAll('[data-act]').forEach(btn => {
      btn.addEventListener('pointerdown', (e) => this.onActionDown(e, btn));
      btn.addEventListener('pointermove', (e) => this.onActionMove(e, btn));
      btn.addEventListener('pointerup', (e) => this.onActionUp(e, btn, false));
      btn.addEventListener('pointercancel', (e) => this.onActionUp(e, btn, true));
      btn.addEventListener('lostpointercapture', (e) => this.onActionUp(e, btn, true));
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    document.getElementById('pause-btn')?.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); this.releaseAll(); this.game.togglePause();
    });
    document.getElementById('view-toggle')?.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); this.game.toggleView();
    });

    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    window.addEventListener('pagehide', () => this.releaseAll());
    // Physical mouse drag for desktop test / accessibility. No keyboard binds.
    this.lookEl.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  }

  capture(el, id) {
    try { el.setPointerCapture(id); } catch { /* already captured */ }
  }

  onLookDown(e) {
    if (!this.active) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    if (this.lookId !== null) return;
    this.lookId = e.pointerId;
    this.lookLast.x = e.clientX; this.lookLast.y = e.clientY;
    this.capture(this.lookEl, e.pointerId);
    this.lookEl.setAttribute('data-aiming', '');
  }

  onLookMove(e) {
    if (!this.active || e.pointerId !== this.lookId) return;
    e.preventDefault();
    const dx = e.clientX - this.lookLast.x;
    const dy = e.clientY - this.lookLast.y;
    this.lookLast.x = e.clientX; this.lookLast.y = e.clientY;
    if (dx || dy) this.game.onLook(dx, dy, false);
  }

  onLookUp(e) {
    if (e.pointerId !== this.lookId) return;
    this.lookId = null;
    this.lookEl.removeAttribute('data-aiming');
    try { this.lookEl.releasePointerCapture(e.pointerId); } catch {}
  }

  onJoyDown(e) {
    if (!this.active) return;
    e.preventDefault(); e.stopPropagation();
    if (this.joyId !== null) return;
    this.joyId = e.pointerId;
    const zr = this.joyZone.getBoundingClientRect();
    const baseSize = this.joyBase.getBoundingClientRect().width;
    // Floating anchor inside the left thumb zone: the ring rises to the thumb.
    const x = clamp(e.clientX - zr.left, baseSize * .55, zr.width - baseSize * .55);
    const y = clamp(e.clientY - zr.top, baseSize * .55, zr.height - baseSize * .55);
    this.joyBase.style.left = `${x - baseSize / 2}px`;
    this.joyBase.style.bottom = `${zr.height - y - baseSize / 2}px`;
    const br = this.joyBase.getBoundingClientRect();
    this.joyCenter.x = br.left + br.width / 2;
    this.joyCenter.y = br.top + br.height / 2;
    this.joyRadius = br.width * .42;
    this.joyBase.classList.add('active');
    this.capture(this.joyZone, e.pointerId);
    this.updateJoy(e.clientX, e.clientY);
  }

  onJoyMove(e) {
    if (!this.active || e.pointerId !== this.joyId) return;
    e.preventDefault();
    this.updateJoy(e.clientX, e.clientY);
  }

  updateJoy(cx, cy) {
    let dx = cx - this.joyCenter.x;
    let dy = cy - this.joyCenter.y;
    const d = Math.hypot(dx, dy);
    const max = this.joyRadius;
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    let nx = dx / max, ny = dy / max;
    const mag = Math.hypot(nx, ny);
    const dead = .14;
    if (mag < dead) { nx = 0; ny = 0; this.move.mag = 0; }
    else {
      const adjusted = (mag - dead) / (1 - dead);
      nx = nx / mag * adjusted; ny = ny / mag * adjusted;
      this.move.mag = clamp(mag, 0, 1);
    }
    this.move.x = nx; this.move.y = -ny; // y positive = forward
    this.sprint = this.move.mag > .85;
  }

  onJoyUp(e) {
    if (e.pointerId !== this.joyId) return;
    this.joyId = null;
    this.move.x = this.move.y = this.move.mag = 0;
    this.sprint = false;
    this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.joyBase.classList.remove('active');
    this.joyBase.style.left = '';
    this.joyBase.style.bottom = '';
    try { this.joyZone.releasePointerCapture(e.pointerId); } catch {}
  }

  onActionDown(e, btn) {
    if (!this.active) return;
    e.preventDefault(); e.stopPropagation();
    const act = btn.dataset.act;
    if (this.btnPointers.has(act)) return;
    this.btnPointers.set(act, e.pointerId);
    this.capture(btn, e.pointerId);
    btn.classList.add('active');
    switch (act) {
      case 'fire':
        this.firePointer = e.pointerId;
        this.fireLast.x = e.clientX; this.fireLast.y = e.clientY;
        this.fireDragging = false;
        this.game.beginFire();
        break;
      case 'ads':
        if (this.settings?.stanceMode === 'hold') this.game.setADSHold(true);
        else { this.adsToggled = !this.adsToggled; this.game.setADS(this.adsToggled); this.syncAdsButton(); }
        break;
      case 'crouch':
        if (this.settings?.stanceMode === 'hold') { this.crouchHeld = true; this.game.setCrouchHeld(true); }
        else this.game.cycleStance();
        break;
      case 'reload': this.game.reload(); break;
      case 'grenade': this.game.throwGrenade(); break;
      case 'firemode': this.game.cycleFireMode(); break;
      case 'leanL': this.setLean(-1); break;
      case 'leanR': this.setLean(1); break;
      case 'jump': this.game.jump(); break;
      case 'secondary': this.game.toggleSecondary(); break;
    }
  }

  onActionMove(e, btn) {
    if (e.pointerId !== this.firePointer || btn.dataset.act !== 'fire') return;
    e.preventDefault();
    const dx = e.clientX - this.fireLast.x;
    const dy = e.clientY - this.fireLast.y;
    this.fireLast.x = e.clientX; this.fireLast.y = e.clientY;
    if (!this.fireDragging && (Math.abs(dx) + Math.abs(dy) > 4)) this.fireDragging = true;
    if (this.fireDragging) this.game.onLook(dx, dy, true);
  }

  onActionUp(e, btn, cancelled) {
    const act = btn.dataset.act;
    if (this.btnPointers.get(act) !== e.pointerId) return;
    e.preventDefault();
    this.btnPointers.delete(act);
    btn.classList.remove('active');
    try { btn.releasePointerCapture(e.pointerId); } catch {}
    if (act === 'fire') {
      this.firePointer = null;
      this.fireDragging = false;
      this.game.endFire();
    } else if (act === 'ads' && this.settings?.stanceMode === 'hold') {
      this.game.setADSHold(false);
    } else if (act === 'crouch' && this.crouchHeld) {
      this.crouchHeld = false;
      this.game.setCrouchHeld(false);
    } else if (act === 'leanL' || act === 'leanR') {
      const dir = act === 'leanL' ? -1 : 1;
      if (this.leanActive === dir) this.setLean(0);
    }
  }

  setLean(dir) {
    this.leanActive = dir;
    this.game.setLean(dir);
    this.hud.querySelectorAll('.lean-btn').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.act === 'leanL' && dir < 0) || (btn.dataset.act === 'leanR' && dir > 0));
    });
  }

  syncAdsButton() {
    const btn = this.hud.querySelector('[data-act="ads"]');
    if (btn) btn.classList.toggle('active', this.adsToggled || this.game.ads);
  }

  syncStance() {
    const label = document.getElementById('crouch-label');
    if (!label) return;
    label.textContent = this.game.player?.stance === 0 ? 'C' : this.game.player?.stance === 1 ? 'C' : 'P';
  }

  releaseAll() {
    this.move.x = this.move.y = this.move.mag = 0;
    this.sprint = false;
    this.joyId = null;
    this.lookId = null;
    this.firePointer = null;
    this.fireDragging = false;
    this.btnPointers.clear();
    this.adsToggled = false;
    this.crouchHeld = false;
    this.leanActive = 0;
    if (this.joyBase) {
      this.joyKnob.style.transform = 'translate(0px, 0px)';
      this.joyBase.classList.remove('active');
      this.joyBase.style.left = '';
      this.joyBase.style.bottom = '';
    }
    this.hud?.querySelectorAll('.act-btn.active').forEach(b => b.classList.remove('active'));
    this.game.endFire();
    this.game.setADSHold(false);
    this.game.setADS(false);
    this.game.setCrouchHeld(false);
    this.game.setLean(0);
    this.game.clearAutoFire?.();
  }

  toggleGyro(on) {
    if (on) {
      const attach = () => {
        this.gyroHandler = (ev) => {
          if (!this.active || ev.alpha == null) return;
          this.game.onGyro(ev.alpha, ev.beta, ev.gamma);
        };
        window.addEventListener('deviceorientation', this.gyroHandler, true);
      };
      if (window.DeviceOrientationEvent?.requestPermission) {
        window.DeviceOrientationEvent.requestPermission().then(v => { if (v === 'granted') attach(); }).catch(() => {});
      } else attach();
    } else if (this.gyroHandler) {
      window.removeEventListener('deviceorientation', this.gyroHandler, true);
      this.gyroHandler = null;
    }
  }
}
