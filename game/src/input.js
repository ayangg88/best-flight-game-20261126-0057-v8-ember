// Keyboard + mouse input. Keys are read as a live set so holding works;
// clicks on the canvas steer toward the pointer (mouse flight) and drop crates.

const keys = new Set();
let pointer = { x: 0, y: 0, down: false, active: false };
let pressed = new Set();

const KEYMAP = {
  ArrowUp: 'pitchUp',
  KeyW: 'throttleUp',
  ArrowDown: 'pitchDown',
  KeyS: 'throttleDown',
  Space: 'drop',
  KeyC: 'view',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  Digit1: 'mission1',
  Digit2: 'mission2',
  Digit3: 'mission3',
  Enter: 'start',
};

/** Attach listeners to the window and canvas; returns the live input state. */
export function createInput(canvas) {
  window.addEventListener('keydown', (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(action);
    keys.add(action);
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action) keys.delete(action);
  });
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top, down: pointer.down, active: true };
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top, down: true, active: true };
    pressed.add('click');
  });
  canvas.addEventListener('pointerup', () => {
    pointer.down = false;
  });
  return {
    held(action) {
      return keys.has(action);
    },
    /** True once for each fresh press; consumed by the caller each frame. */
    wasPressed(action) {
      return pressed.has(action);
    },
    pointer() {
      return pointer;
    },
    endFrame() {
      pressed.clear();
    },
  };
}
