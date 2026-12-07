// Keyboard and pointer input. Held keys give a steering vector; one-shot presses (pass,
// shoot, tackle, confirm, pause) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. The mouse aims: clicking
// the pitch shoots toward that spot, and clicking a teammate passes to them.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;
export const ACTION_TACKLE = 16;
export const ACTION_MUTE = 32;
/** Edge-triggered steps for menu navigation (a quick tap must never be missed). */
export const ACTION_MENU_UP = 64;
export const ACTION_MENU_DOWN = 128;
export const ACTION_MENU_LEFT = 256;
export const ACTION_MENU_RIGHT = 512;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const PASS = new Set(['KeyX', 'KeyJ']);
const SHOOT = new Set(['KeyZ', 'KeyK']);
const TACKLE = new Set(['KeyC', 'KeyL']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let mouseClicked = false;

  function keyDown(event) {
    if (UP.has(event.code)) { up = true; if (!event.repeat) actions |= ACTION_MENU_UP; }
    else if (DOWN.has(event.code)) { down = true; if (!event.repeat) actions |= ACTION_MENU_DOWN; }
    else if (LEFT.has(event.code)) { left = true; if (!event.repeat) actions |= ACTION_MENU_LEFT; }
    else if (RIGHT.has(event.code)) { right = true; if (!event.repeat) actions |= ACTION_MENU_RIGHT; }
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') sprint = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (PASS.has(event.code)) { if (!event.repeat) actions |= ACTION_PASS; }
    else if (SHOOT.has(event.code)) { if (!event.repeat) actions |= ACTION_SHOOT; }
    else if (TACKLE.has(event.code)) { if (!event.repeat) actions |= ACTION_TACKLE; }
    else if (MUTE.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else return;
    event.preventDefault();
  }

  function keyUp(event) {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') sprint = false;
  }

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', () => {
    up = false; down = false; left = false; right = false; sprint = false;
  });
  canvas.addEventListener('pointermove', pointer);
  canvas.addEventListener('pointerdown', (event) => {
    pointer(event);
    mouseDown = true;
    mouseClicked = true;
  });
  canvas.addEventListener('pointerup', () => { mouseDown = false; });

  return {
    /** Steering vector, -1..1 on each axis, normalised. */
    move() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.sqrt(x * x + y * y);
      return { x: x / len, y: y / len };
    },
    sprinting() { return sprint; },
    /** Mouse position in CSS pixels over the canvas. */
    mouse() { return { x: mouseX, y: mouseY, down: mouseDown }; },
    /** True once when the pointer was pressed since the last call. */
    takeClick() {
      const clicked = mouseClicked;
      mouseClicked = false;
      return clicked;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
