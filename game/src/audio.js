// Procedural WebAudio: no sound files, everything is synthesised — engine hum
// from detuned oscillators, wind from filtered noise, and small chimes for
// rings, photos and drops. Audio starts on the first user gesture.

let context = null;
let engineOsc = null;
let engineOsc2 = null;
let engineGain = null;
let windSource = null;
let windGain = null;
let windFilter = null;
let muted = false;

/** Create the audio graph on first call (must be inside a user gesture). */
export function ensureAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return;
  }
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  context = new AudioContext();

  engineGain = context.createGain();
  engineGain.gain.value = 0;
  engineGain.connect(context.destination);
  engineOsc = context.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 52;
  engineOsc2 = context.createOscillator();
  engineOsc2.type = 'square';
  engineOsc2.frequency.value = 104;
  const engineFilter = context.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineOsc.connect(engineFilter);
  engineOsc2.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineOsc.start();
  engineOsc2.start();

  const noiseLength = context.sampleRate * 2;
  const buffer = context.createBuffer(1, noiseLength, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
  windSource = context.createBufferSource();
  windSource.buffer = buffer;
  windSource.loop = true;
  windFilter = context.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 480;
  windFilter.Q.value = 0.6;
  windGain = context.createGain();
  windGain.gain.value = 0;
  windSource.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(context.destination);
  windSource.start();
}

/** Continuous engine + wind levels from throttle, speed and gust strength. */
export function setEngine(throttle, speed, gust) {
  if (!context || muted) return;
  const now = context.currentTime;
  engineGain.gain.setTargetAtTime(0.05 + throttle * 0.09, now, 0.1);
  engineOsc.frequency.setTargetAtTime(46 + throttle * 66 + speed * 0.35, now, 0.1);
  engineOsc2.frequency.setTargetAtTime(92 + throttle * 132 + speed * 0.7, now, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.0016 + Math.abs(gust) * 0.012), now, 0.2);
  windFilter.frequency.setTargetAtTime(380 + speed * 9, now, 0.2);
}

/** A short two-note chime; pitch rises with the combo (ring streak, photo, drop). */
export function chime(step = 0) {
  if (!context || muted) return;
  const base = 523 * Math.pow(1.122, step);
  [0, 0.09].forEach((delay, i) => {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = base * (i === 0 ? 1 : 1.5);
    gain.gain.setValueAtTime(0.0001, context.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.22, context.currentTime + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + delay + 0.5);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(context.currentTime + delay);
    osc.stop(context.currentTime + delay + 0.55);
  });
}

/** A low thud for a hard touchdown or a hull hit. */
export function thud() {
  if (!context || muted) return;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120, context.currentTime);
  osc.frequency.exponentialRampToValueAtTime(38, context.currentTime + 0.18);
  gain.gain.setValueAtTime(0.3, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.25);
  osc.connect(gain);
  gain.connect(context.destination);
  osc.start();
  osc.stop(context.currentTime + 0.3);
}

/** Toggle mute; returns the new muted state. */
export function toggleMute() {
  muted = !muted;
  if (context) {
    const now = context.currentTime;
    engineGain.gain.setTargetAtTime(muted ? 0 : 0.08, now, 0.05);
    windGain.gain.setTargetAtTime(muted ? 0 : 0.05, now, 0.05);
  }
  return muted;
}
