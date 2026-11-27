// The screenshot scenes behind ?shot=takeoff|cruise|landing|cockpit.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by the autopilot, so the frame is what a short
// game really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { autopilotInput, createState, stepWorld } from './world.js';
import { SCREEN_PLAY } from './render.js';

const SAMPLES = {
  takeoff: { seconds: 5.5, mission: 'hop' },
  cruise: { seconds: 46, mission: 'hop' },
  landing: { seconds: 30, mission: 'hop', descend: true },
  cockpit: { seconds: 38, mission: 'hop' },
};

/**
 * Set `state` to the named scene and return the screen and view to draw.
 * Any unknown name is the takeoff scene.
 */
export function stageShot(name, state, seed) {
  const spec = SAMPLES[name] || SAMPLES.takeoff;
  const fresh = createState(seed, spec.mission);
  Object.keys(fresh).forEach((key) => {
    state[key] = fresh[key];
  });
  // Landing: start the plane already over the archipelago, low on final to
  // the crater lake of the third island (centre 11274, lake surface 67 m),
  // descending on final — the autopilot holds the descent.
  if (spec.descend) {
    state.x = 10200;
    state.alt = 110;
    state.speed = 36;
    state.vy = -4;
    state.throttle = 0.3;
    state.airborne = true;
    state.onWater = false;
  }
  const steps = Math.round(spec.seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilotInput(state);
    if (spec.descend) {
      // Final to the crater lake (surface 67 m): hold 30 m/s, glide to 72 m.
      input.steerY = 72;
      input.throttleUp = state.speed < 30;
      input.throttleDown = state.speed > 34;
      input.pitchUp = false;
      input.pitchDown = false;
    }
    stepWorld(state, input, STEP);
    if (state.crashed || state.complete) break;
  }
  return { screen: SCREEN_PLAY, view: name === 'cockpit' ? 'cockpit' : 'chase', best: {} };
}
