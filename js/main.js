// IRON VEIL — application bootstrap and fixed-cap render loop.
import { DEFAULT_SETTINGS } from './data.js';
import { AudioEngine } from './audio.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { renderGame } from './render.js';

const bootError = (err, ui) => {
  console.error('IRON VEIL fatal:', err);
  if (ui && ui.showError) ui.showError(err?.message || String(err));
  else {
    const el = document.getElementById('boot-error');
    if (el) {
      el.hidden = false;
      el.textContent = `IRON VEIL // SYSTEM FAULT\n\n${err?.message || err}\n\nReload the page or update your browser.`;
    }
  }
};

function loadSettings() {
  try {
    const raw = localStorage.getItem('ironveil.settings.v1');
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch { /* storage may be unavailable */ }
  return { ...DEFAULT_SETTINGS };
}

function boot() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) throw new Error('Game canvas missing from document.');

  const settings = loadSettings();
  const audio = new AudioEngine();
  audio.setSettings(settings);

  const game = new Game(canvas, audio, settings);
  const ui = new UI(game, audio, settings);
  game.setUI(ui);
  if (game.input) game.input.setSettings(ui.settings);

  try {
    const info = game.renderer.glInfo || 'WEBGL2';
    const el = document.getElementById('settings-renderer');
    if (el) el.textContent = String(info).slice(0, 42).toUpperCase();
  } catch { /* debug renderer info is optional */ }

  document.addEventListener('contextmenu', (e) => e.preventDefault(), { capture: true });
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

  let last = performance.now();
  let fps = 60;
  let running = true;

  const frame = (now) => {
    if (!running) return;
    requestAnimationFrame(frame);

    const cap = ui.settings.fpsCap;
    const interval = cap >= 120 ? 1000 / 120 : 1000 / Math.max(30, cap || 60);
    const elapsed = now - last;
    if (elapsed < interval * 0.88) return;
    const dt = Math.min(elapsed / 1000, 0.075);
    last = now;

    const instant = 1 / Math.max(dt, 0.0001);
    fps = fps + (instant - fps) * 0.075;

    try {
      game.update(dt);
      renderGame(game);
      ui.setFPS(fps);
      if (game.mode === 'match' && game.matchActive) {
        ui.updateHUD(game, dt);
        ui.updateMarkers(game, dt);
      } else if (game.mode === 'score') {
        ui.updateMarkers(game, dt);
      }
      game.updatePerformance(fps, dt);
    } catch (err) {
      running = false;
      bootError(err, ui);
    }
  };

  requestAnimationFrame(frame);

  // Test / debug hook. The game remains fully playable without it.
  window.__IRON_VEIL__ = { game, ui, audio, renderGame };
}

try {
  boot();
} catch (err) {
  bootError(err, null);
}
