// Ember Archipelago — main loop: screens, input wiring, the fixed-step
// simulation, best-time saving and the ?shot= screenshot scenes.

import { FIELD, STEP, BEST_KEY, MISSIONS } from './config.js';
import { createState, resetState, stepWorld, autopilotInput, EVENT_RING, EVENT_PHOTO, EVENT_DROP_OK, EVENT_HIT, EVENT_DONE, EVENT_OVER } from './world.js';
import { draw, missionCards, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_OVER, SCREEN_DONE } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, setEngine, chime, thud, toggleMute } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 20261128) || 20261128;

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    return {};
  }
}
function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    /* private mode: best times just do not persist */
  }
}

let best = loadBest();
let state = createState(seed, 'hop');
let screen = SCREEN_TITLE;
let view = 'chase';
let muted = false;
const input = createInput(canvas);

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

/** Fit the fixed 1280x720 field into the window, keeping the aspect ratio. */
function resize() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

// Screenshot scenes: ?shot=takeoff|cruise|landing|cockpit draws one fixed frame.
const shotName = params.get('shot');
if (shotName) {
  const staged = stageShot(shotName, state, seed);
  screen = staged.screen;
  view = staged.view;
  best = staged.best;
  draw(ctx, state, screen, view, best);
  window.__emberReady = true;
}

/** Start a fresh run of the selected mission. */
function startMission(missionId) {
  state = createState(seed, missionId);
  screen = SCREEN_PLAY;
  view = 'chase';
  ensureAudio();
  announce(`${state.mission.name}. ${state.mission.goal}`);
}

/** Record a finished mission's time if it beats the saved best. */
function recordBest() {
  const id = state.mission.id;
  if (!best[id] || state.time < best[id]) {
    best[id] = state.time;
    saveBest(best);
    return true;
  }
  return false;
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (shotName) return; // a screenshot scene is a single frozen frame
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  accumulator += dt;

  // --- Global keys -----------------------------------------------------------
  if (input.wasPressed('mute')) muted = toggleMute();
  if (screen === SCREEN_TITLE) {
    if (input.wasPressed('mission1')) state.mission = MISSIONS[0];
    if (input.wasPressed('mission2')) state.mission = MISSIONS[1];
    if (input.wasPressed('mission3')) state.mission = MISSIONS[2];
    if (input.wasPressed('click')) {
      const p = input.pointer();
      const scale = canvas.width / canvas.getBoundingClientRect().width;
      const x = p.x * scale;
      const y = p.y * scale;
      for (const card of missionCards()) {
        if (x >= card.x && x <= card.x + card.w && y >= card.y && y <= card.y + card.h) {
          startMission(card.mission.id);
        }
      }
    }
    if (input.wasPressed('start')) startMission(state.mission.id);
  } else if (screen === SCREEN_PLAY) {
    if (input.wasPressed('pause')) screen = SCREEN_PAUSE;
    if (input.wasPressed('view')) view = view === 'chase' ? 'cockpit' : 'chase';
    if (input.wasPressed('restart')) {
      resetState(state);
      announce('Restarted.');
    }
  } else if (screen === SCREEN_PAUSE) {
    if (input.wasPressed('pause')) screen = SCREEN_PLAY;
    if (input.wasPressed('restart')) {
      resetState(state);
      screen = SCREEN_PLAY;
    }
  } else if (screen === SCREEN_OVER || screen === SCREEN_DONE) {
    if (input.wasPressed('restart')) {
      resetState(state);
      screen = SCREEN_PLAY;
    }
    if (input.wasPressed('mission1')) startMission('hop');
    if (input.wasPressed('mission2')) startMission('survey');
    if (input.wasPressed('mission3')) startMission('rescue');
  }

  // --- Simulation -------------------------------------------------------------
  if (screen === SCREEN_PLAY) {
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const pointer = input.pointer();
      // Mouse steering: pointer height maps to target altitude.
      let mouseAlt = null;
      if (pointer.active && pointer.down) {
        const rect = canvas.getBoundingClientRect();
        const ly = (pointer.y / rect.height) * FIELD.height;
        mouseAlt = Math.max(0, (FIELD.seaY - ly) / 1.15);
      }
      const simInput = {
        throttleUp: input.held('throttleUp'),
        throttleDown: input.held('throttleDown'),
        pitchUp: input.held('pitchUp'),
        pitchDown: input.held('pitchDown'),
        drop: input.wasPressed('drop') || input.wasPressed('click'),
        steerY: mouseAlt,
      };
      const events = stepWorld(state, simInput, STEP);
      if (events & EVENT_RING) chime(state.ringsPassed);
      if (events & EVENT_PHOTO) chime(state.photosTaken + 2);
      if (events & EVENT_DROP_OK) chime(state.dropsDone + 2);
      if (events & EVENT_HIT) thud();
      if (events & EVENT_DONE) {
        recordBest();
        screen = SCREEN_DONE;
        announce(`Mission complete in ${state.time.toFixed(1)} seconds, ${state.score} points.`);
      }
      if (events & EVENT_OVER) {
        screen = SCREEN_OVER;
        announce('Flight over.');
      }
      setEngine(state.throttle, state.speed, state.gust);
    }
  } else {
    accumulator = 0;
  }

  draw(ctx, state, screen, view, best);
  input.endFrame();
}

if (!shotName) requestAnimationFrame(frame);
