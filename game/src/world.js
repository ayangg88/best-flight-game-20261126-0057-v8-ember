// Ember Archipelago world: the seeded island chain, the floatplane's flight
// model, the three missions, fuel, damage and the wind. Pure logic — no
// drawing here — so the same step runs in the browser and in a Node test.

import { FIELD, PLANE, STEP, MISSIONS, WORLD } from './config.js';
import { mulberry32, hashNoise, smoothstep } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_PHOTO = 2;
export const EVENT_DROP_OK = 4;
export const EVENT_DROP_MISS = 8;
export const EVENT_HIT = 16;
export const EVENT_REFUEL = 32;
export const EVENT_OVER = 64;
export const EVENT_DONE = 128;

const SEA = 0;

/** One island: a basalt cone with a crater, a beach and maybe a lava flow. */
function makeIsland(rng, x0, width) {
  const peak = 90 + rng() * 170;
  const crater = rng() < 0.62;
  const lake = crater && rng() < 0.55;
  const lava = rng() < 0.8;
  return {
    x0,
    x1: x0 + width,
    cx: x0 + width / 2,
    width,
    peak,
    crater,
    lake,
    lakeY: peak * (0.42 + rng() * 0.18),
    lava,
    flowSide: rng() < 0.5 ? -1 : 1,
    vent: rng() < 0.7,
    village: rng() < 0.6,
    villageX: x0 + width * (0.2 + rng() * 0.6),
  };
}

/** Build the archipelago: 7 islands over 26 km of sea, plus docks and rings. */
export function buildArchipelago(seed) {
  const rng = mulberry32(seed);
  const islands = [];
  let x = 900;
  while (x < WORLD.length - 1600) {
    const width = 1400 + rng() * 1600;
    islands.push(makeIsland(rng, x, width));
    x += width + 900 + rng() * 1500;
  }
  // Floating refuel docks on open water between islands — nudged until the
  // water is actually open, never buried inside an island.
  const docks = [];
  let dockX = 2600;
  while (dockX < WORLD.length - 1000) {
    let dx = dockX;
    while (dx < WORLD.length - 200 && groundHeightAt(islands, dx) > 0) dx += 120;
    if (dx < WORLD.length - 200) docks.push({ x: dx, lit: true });
    dockX += 5200 + rng() * 1800;
  }
  const volcanoes = islands.filter((island) => island.crater);
  // Rings for Island Hop: one high over each gap, one low over each beach.
  const rings = [];
  for (let i = 0; i < 8; i += 1) {
    const rx = 1800 + i * 2300 + rng() * 500;
    // Rings always clear the local terrain by a wide margin.
    const clearance = groundHeightAt(islands, rx) + 60 + rng() * 60;
    rings.push({ x: rx, alt: clearance, radius: 40, passed: false, index: i });
  }
  const craters = volcanoes.slice(0, 3).map((island, i) => ({
    x: island.cx,
    alt: island.peak + 26,
    progress: 0,
    done: false,
    index: i,
    island,
  }));
  const villages = islands
    .filter((island) => island.village)
    .slice(0, 3)
    .map((island, i) => ({
      x: island.villageX,
      alt: groundHeightAt(islands, island.villageX),
      done: false,
      missed: false,
      index: i,
    }));
  return { islands, docks, rings, craters, villages, seed };
}

/** Ground height (m above sea) at world x; 0 is open sea. */
export function groundHeightAt(islands, x) {
  for (const island of islands) {
    if (x < island.x0 || x > island.x1) continue;
    const t = (x - island.x0) / island.width; // 0..1 across the island
    const cone = Math.sin(Math.PI * Math.pow(t, 0.8));
    let height = island.peak * Math.pow(cone, 1.25);
    if (island.crater) {
      const dip = smoothstep(0.38, 0.5, t) * (1 - smoothstep(0.5, 0.62, t));
      height -= island.peak * 0.34 * dip;
      if (island.lake && dip > 0.45) height = Math.max(height, island.lakeY);
    }
    // Flat black-sand beach at each foot.
    const beach = smoothstep(0, 0.07, t) * (1 - smoothstep(0.93, 1, t));
    return height * (0.25 + 0.75 * beach) + 2 * beach;
  }
  return SEA;
}

/** Is there crater-lake water to land on at world x? Returns the lake surface or null. */
export function lakeAt(islands, x) {
  for (const island of islands) {
    if (!island.crater || !island.lake) continue;
    if (x < island.x0 || x > island.x1) continue;
    const t = (x - island.x0) / island.width;
    if (t > 0.38 && t < 0.62) return island.lakeY;
  }
  return null;
}

/** Wind gust (m/s, positive is a tailwind) at world x and time. */
export function windAt(x, time) {
  return (
    3.2 * Math.sin(time * 0.21 + x * 0.0011) +
    2.1 * Math.sin(time * 0.53 + x * 0.0037) +
    1.4 * hashNoise(7, Math.floor(x / 900) + Math.floor(time * 0.5))
  );
}

/** Fresh state for a mission. */
export function createState(seed, missionId) {
  const archipelago = buildArchipelago(seed);
  const mission = MISSIONS.find((m) => m.id === missionId) || MISSIONS[0];
  return {
    seed,
    mission,
    archipelago,
    time: 0,
    x: 300,
    alt: 0,
    speed: 0,
    vy: 0,
    pitch: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    hull: PLANE.hull,
    score: 0,
    ringsPassed: 0,
    photosTaken: 0,
    dropsDone: 0,
    cratesLeft: 3,
    crates: [],
    onWater: true,
    airborne: false,
    crashed: false,
    complete: false,
    refuelling: false,
    spray: 0,
    gust: 0,
    heading: 90,
    events: EVENT_NONE,
    message: '',
    messageTime: 0,
  };
}

/** Reset a state in place for a new run of the same mission. */
export function resetState(state) {
  const fresh = createState(state.seed, state.mission.id);
  Object.keys(fresh).forEach((key) => {
    state[key] = fresh[key];
  });
}

/** Heading in degrees: east is 090, drifting with climb, wind and pitch. */
function headingOf(state) {
  const drift = Math.round(Math.max(-14, Math.min(14, state.vy * 0.9 + state.gust * 0.8)));
  return 90 + drift;
}

/**
 * One fixed physics + mission step. `input` is { throttleUp, throttleDown,
 * pitchUp, pitchDown, drop, steerY } where steerY is a mouse target altitude
 * (null when the mouse is not steering). Returns the event bitmask.
 */
export function stepWorld(state, input, dt = STEP) {
  let events = EVENT_NONE;
  state.events = EVENT_NONE;
  if (state.crashed || state.complete) return events;
  state.time += dt;

  // --- Controls -------------------------------------------------------------
  if (input.throttleUp) state.throttle = Math.min(1, state.throttle + dt * 0.7);
  if (input.throttleDown) state.throttle = Math.max(0, state.throttle - dt * 0.9);
  let pitchTarget = 0;
  if (input.pitchUp) pitchTarget = PLANE.maxPitch;
  if (input.pitchDown) pitchTarget = -PLANE.maxPitch;
  if (input.steerY !== null && input.steerY !== undefined) {
    const want = (input.steerY - state.alt) / 120;
    pitchTarget = Math.max(-PLANE.maxPitch, Math.min(PLANE.maxPitch, want));
  }
  const gustNow = windAt(state.x, state.time);
  state.gust = gustNow;
  state.pitch += (pitchTarget - state.pitch) * Math.min(1, dt * 2.4);
  // Turbulence near volcanoes and inside ash clouds shakes the nose.
  const overVolcano = state.archipelago.islands.some(
    (island) => island.crater && Math.abs(state.x - island.cx) < island.width * 0.6 && state.alt < island.peak + 120,
  );
  if (overVolcano) state.pitch += Math.sin(state.time * 7.3) * 0.006 + hashNoise(3, Math.floor(state.time * 9)) * 0.004;

  // --- Flight model ----------------------------------------------------------
  const thrust = state.throttle * 26;
  const lift = PLANE.lift * state.speed * state.speed * Math.cos(state.pitch);
  const drag = PLANE.drag * state.speed * state.speed + (state.onWater ? 6.5 : 0);
  state.speed += (thrust - drag + gustNow * 0.35) * dt;
  state.speed = Math.max(0, Math.min(PLANE.maxSpeed, state.speed));
  state.vy += (lift - PLANE.gravity + Math.sin(state.pitch) * state.speed * 0.28) * dt;
  state.vy *= 1 - 1.1 * dt;
  state.vy = Math.max(-12, Math.min(12, state.vy));
  state.alt += state.vy * dt;
  state.x += (state.speed + gustNow * 0.4) * dt;
  state.heading = headingOf(state);

  // --- Fuel ------------------------------------------------------------------
  if (state.throttle > 0.05 && state.fuel > 0) {
    state.fuel = Math.max(0, state.fuel - PLANE.burnPerSecond * (0.35 + state.throttle) * dt);
    if (state.fuel === 0) state.throttle = 0;
  }

  // --- Water, ground and docks ------------------------------------------------
  const ground = groundHeightAt(state.archipelago.islands, state.x);
  const lake = lakeAt(state.archipelago.islands, state.x);
  const surface = lake !== null ? lake : SEA;
  const nearDock = state.archipelago.docks.find((dock) => Math.abs(state.x - dock.x) < 90);

  if (state.alt <= ground && ground > 0 && state.alt > surface) {
    // Flying into a mountainside above the waterline: a hard hit costs hull.
    if (state.vy < -7 || state.speed > 55) {
      state.hull -= 1;
      events |= EVENT_HIT;
      state.message = state.hull > 0 ? 'HULL HIT — basalt!' : 'CRASHED into the volcano';
      state.messageTime = 2.2;
      state.alt = ground + 2;
      state.vy = Math.abs(state.vy) * 0.3;
      state.speed *= 0.45;
    } else {
      state.alt = ground + 1;
      state.vy = Math.abs(state.vy) * 0.25;
    }
  } else if (state.alt <= surface) {
    // Touching water / lake / beach.
    if (ground > 4 && lake === null) {
      // Solid ground: a hard hit costs hull, a gentle one bounces off.
      if (state.vy < -7 || state.speed > 55) {
        state.hull -= 1;
        events |= EVENT_HIT;
        state.message = state.hull > 0 ? 'HULL HIT — basalt!' : 'CRASHED into the volcano';
        state.messageTime = 2.2;
        state.alt = ground + 2;
        state.vy = Math.abs(state.vy) * 0.3;
        state.speed *= 0.45;
      } else {
        state.alt = ground + 1;
        state.vy = Math.abs(state.vy) * 0.25;
      }
    } else {
      // Water landing: gentle is a landing, fast and steep is a crash.
      if (state.vy < -11) {
        state.hull -= 1;
        events |= EVENT_HIT;
        state.message = state.hull > 0 ? 'HARD WATER LANDING!' : 'DITCHED — hull broken';
        state.messageTime = 2.2;
        state.speed *= 0.4;
      }
      state.alt = surface;
      state.vy = 0;
      state.onWater = true;
      state.airborne = false;
      state.spray = Math.min(1, state.speed / 40);
      if (state.speed < PLANE.liftOffSpeed && state.throttle < 0.3) state.speed = Math.max(0, state.speed - 14 * dt);
    }
  } else {
    state.onWater = false;
    if (state.speed > PLANE.liftOffSpeed) state.airborne = true;
    state.spray = Math.max(0, state.spray - dt * 2);
  }
  // Stall: too slow in the air means sinking, not flying.
  if (state.airborne && state.speed < PLANE.minSpeed) state.vy -= 6 * dt;

  // Refuel: slow on the water beside a floating dock.
  state.refuelling = false;
  if (nearDock && state.onWater && state.speed < 9 && state.fuel < PLANE.fuelCapacity) {
    state.fuel = Math.min(PLANE.fuelCapacity, state.fuel + 26 * dt);
    state.refuelling = true;
    if (state.fuel >= PLANE.fuelCapacity - 0.5) {
      events |= EVENT_REFUEL;
      state.message = 'TANKS FULL — cast off!';
      state.messageTime = 2;
    }
  }

  // --- Missions ---------------------------------------------------------------
  const { mission } = state;
  if (mission.id === 'hop') {
    for (const ring of state.archipelago.rings) {
      if (ring.passed) continue;
      const dx = state.x - ring.x;
      const dy = state.alt - ring.alt;
      if (Math.abs(dx) < 26 && Math.abs(dy) < ring.radius && state.airborne) {
        ring.passed = true;
        state.ringsPassed += 1;
        state.score += 250 + Math.round(state.speed);
        events |= EVENT_RING;
        state.message = `RING ${state.ringsPassed}/8 — +${250 + Math.round(state.speed)}`;
        state.messageTime = 1.8;
      }
    }
    if (state.ringsPassed >= 8) {
      state.complete = true;
      const bonus = Math.max(0, Math.round(9000 - state.time * 30));
      state.score += bonus;
      events |= EVENT_DONE;
    }
  } else if (mission.id === 'survey') {
    for (const crater of state.archipelago.craters) {
      if (crater.done) continue;
      const over = Math.abs(state.x - crater.x) < 200;
      const level = Math.abs(state.pitch) < 0.25 && Math.abs(state.vy) < 4;
      const near = Math.abs(state.alt - crater.alt) < 70;
      if (over && level && near && state.airborne) {
        crater.progress += dt;
        if (crater.progress >= 1.5) {
          crater.done = true;
          state.photosTaken += 1;
          state.score += 600;
          events |= EVENT_PHOTO;
          state.message = `CRATER PHOTO ${state.photosTaken}/3 — +600`;
          state.messageTime = 1.8;
        }
      } else if (!over) {
        crater.progress = Math.max(0, crater.progress - dt * 0.5);
      }
    }
    if (state.photosTaken >= 3) {
      state.complete = true;
      state.score += Math.max(0, Math.round(6000 - state.time * 20));
      events |= EVENT_DONE;
    }
  } else if (mission.id === 'rescue') {
    if (input.drop && state.cratesLeft > 0 && state.airborne) {
      state.cratesLeft -= 1;
      state.crates.push({ x: state.x, alt: state.alt, vy: 0, vx: state.speed, done: false });
    }
    for (const crate of state.crates) {
      if (crate.done) continue;
      crate.vy += 14 * dt;
      crate.vx *= 1 - 0.3 * dt;
      crate.alt -= crate.vy * dt;
      crate.x += crate.vx * dt;
      const groundAtCrate = groundHeightAt(state.archipelago.islands, crate.x);
      if (crate.alt <= groundAtCrate) {
        crate.done = true;
        const zone = state.archipelago.villages.find((village) => !village.done && Math.abs(crate.x - village.x) < 85);
        if (zone) {
          zone.done = true;
          state.dropsDone += 1;
          state.score += 700;
          events |= EVENT_DROP_OK;
          state.message = `SUPPLIES DELIVERED ${state.dropsDone}/3 — +700`;
          state.messageTime = 1.8;
        } else {
          events |= EVENT_DROP_MISS;
          state.message = 'Crate lost in the ash…';
          state.messageTime = 1.6;
        }
      }
    }
    if (state.dropsDone >= 3) {
      state.complete = true;
      state.score += Math.max(0, Math.round(6000 - state.time * 20));
      events |= EVENT_DONE;
    }
  }

  // --- End of run ---------------------------------------------------------------
  if (state.hull <= 0 && !state.crashed) {
    state.crashed = true;
    events |= EVENT_OVER;
  }
  if (state.x > WORLD.length - 200 && !state.complete) {
    state.complete = state.ringsPassed >= 8 || state.photosTaken >= 3 || state.dropsDone >= 3;
    if (!state.complete) {
      state.crashed = true;
      state.message = 'Out of archipelago — run over';
      events |= EVENT_OVER;
    }
  }
  if (state.fuel <= 0 && state.onWater && state.speed < 2 && !nearDock) {
    state.message = 'Out of fuel — drifting. Restart (R) or refuel at a dock.';
    state.messageTime = 3;
  }
  state.messageTime = Math.max(0, state.messageTime - dt);
  state.events = events;
  return events;
}

/** Next objective: where the pilot (human or autopilot) should head. */
export function nextTarget(state) {
  const { mission } = state;
  if (mission.id === 'hop') {
    const ring = state.archipelago.rings.find((r) => !r.passed);
    return ring ? { x: ring.x, alt: ring.alt } : { x: state.x + 800, alt: 180 };
  }
  if (mission.id === 'survey') {
    const crater = state.archipelago.craters.find((c) => !c.done);
    return crater ? { x: crater.x, alt: crater.alt } : { x: state.x + 800, alt: 180 };
  }
  const village = state.archipelago.villages.find((v) => !v.done);
  return village ? { x: village.x, alt: Math.max(90, village.alt + 110) } : { x: state.x + 800, alt: 180 };
}

/** Simple autopilot for screenshots and the Node smoke test. */
export function autopilotInput(state) {
  const input = {
    throttleUp: false,
    throttleDown: false,
    pitchUp: false,
    pitchDown: false,
    drop: false,
    steerY: null,
  };
  // Take off: full throttle on the water until airborne.
  if (!state.airborne && state.onWater) {
    // Sitting at a dock refuelling: stay put until the tanks are full.
    if (state.refuelling || (state.fuel < 95 && state.fuel > 0 && state.speed < 9)) {
      const dock = state.archipelago.docks.find((d) => Math.abs(state.x - d.x) < 90);
      if (dock && state.fuel < 95) {
        input.throttleDown = true;
        return input;
      }
    }
    input.throttleUp = true;
    input.pitchUp = state.speed > PLANE.liftOffSpeed - 4;
    return input;
  }
  // Low fuel: divert to the next floating dock, land on the water, refuel.
  if (state.fuel < 32) {
    const dock = state.archipelago.docks.find((d) => d.x > state.x - 50);
    if (dock) {
      const dx = dock.x - state.x;
      const wantAlt = dx > 600 ? 80 : dx > 200 ? 30 : 2;
      const desiredSpeed = dx > 600 ? 50 : dx > 200 ? 34 : 18;
      input.steerY = wantAlt;
      input.throttleUp = state.speed < desiredSpeed - 3;
      input.throttleDown = state.speed > desiredSpeed + 3;
      return input;
    }
  }
  const target = nextTarget(state);
  const dx = target.x - state.x;
  const wantAlt = Math.max(24, target.alt);
  // Survey: slow down near a crater so the photo pass stays level.
  let desiredSpeed = dx < 300 ? 30 : 56;
  if (state.mission.id === 'survey' && dx < 500) desiredSpeed = 38;
  input.steerY = wantAlt;
  input.throttleUp = state.speed < desiredSpeed - 3;
  input.throttleDown = state.speed > desiredSpeed + 3;
  if (state.mission.id === 'rescue') {
    const village = state.archipelago.villages.find((v) => !v.done);
    if (village && state.cratesLeft > 0 && state.x < village.x) {
      // Lead the drop: the crate drifts forward while it falls.
      const fallTime = Math.sqrt((2 * Math.max(20, state.alt - village.alt)) / 14);
      const landX = state.x + state.speed * fallTime * 0.75;
      if (Math.abs(landX - village.x) < 50) input.drop = true;
    }
  }
  return input;
}

/** Seconds formatted as M:SS.t for the HUD and results. */
export function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}
