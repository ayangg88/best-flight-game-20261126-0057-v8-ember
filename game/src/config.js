// Ember Archipelago — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, seaY: 596 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Metres of altitude the screen can show, and metres of world per screen pixel of travel. */
export const ALT_MAX = 420;
export const WORLD = { startX: 0, length: 26000 };

export const PLANE = {
  cruiseSpeed: 46,
  maxSpeed: 78,
  minSpeed: 18,
  liftOffSpeed: 27,
  gravity: 9.5,
  lift: 0.0045,
  drag: 0.0032,
  pitchRate: 1.9,
  maxPitch: 0.45,
  fuelCapacity: 100,
  burnPerSecond: 0.22,
  hull: 3,
};

export const MISSIONS = [
  {
    id: 'hop',
    key: '1',
    name: 'ISLAND HOP',
    short: 'Hop',
    goal: 'Thread all 8 ember rings across the archipelago. Fastest time wins.',
    rings: 8,
    colour: '#ffb347',
  },
  {
    id: 'survey',
    key: '2',
    name: 'VOLCANO SURVEY',
    short: 'Survey',
    goal: 'Photograph 3 crater summits: fly level and steady over each peak.',
    craters: 3,
    colour: '#ff5e3a',
  },
  {
    id: 'rescue',
    key: '3',
    name: 'ASH-CLOUD RESCUE',
    short: 'Rescue',
    goal: 'Drop a supply crate onto each of 3 villages in the ash fall.',
    drops: 3,
    colour: '#7fe7d2',
  },
];

export const PALETTE = {
  skyTop: '#2b1b4d',
  skyMid: '#7a2e4d',
  skyLow: '#e2603a',
  horizon: '#ffb347',
  seaDeep: '#062a33',
  sea: '#0e5566',
  seaLight: '#1b7f8a',
  basalt: '#1a1216',
  basaltLight: '#2e2126',
  sand: '#241a18',
  lava: '#ff6a00',
  lavaHot: '#ffd23e',
  ember: '#ff9a3c',
  ash: '#8d7f88',
  foam: '#bfe8e2',
  planeOrange: '#ff7a1a',
  planeCream: '#ffe8c9',
  planeTeal: '#0e7d7a',
  glass: 'rgba(10, 22, 30, 0.55)',
  glassEdge: 'rgba(190, 232, 226, 0.35)',
  text: '#fff3e0',
  muted: '#d8b49a',
  danger: '#ff4d4d',
  ok: '#7fe7d2',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best time per mission is kept between visits (this browser only). */
export const BEST_KEY = 'ember-archipelago.best';
