// Pure Web Gamepad API poller (zero DOM/Three.js dependencies, unit-testable).
//
// Standard Gamepad layout (W3C):
//   Axes:    0/1 = Left Stick, 2/3 = Right Stick
//   Buttons: 0 = A, 1 = B, 2 = X, 3 = Y, 4 = LB, 5 = RB, 9 = Start,
//            12 = D-Pad Up, 13 = D-Pad Down, 14 = D-Pad Left, 15 = D-Pad Right

export const DEADZONE = 0.2;
export const NAV_THRESHOLD = 0.5;
export const NAV_REPEAT_DELAY = 0.38;
export const NAV_REPEAT_INTERVAL = 0.14;
export const ORBIT_YAW_SPEED = 2.6;
export const ORBIT_PITCH_SPEED = 1.5;

export const GP_BUTTON = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  START: 9,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
};

/** True if a GamepadButton object (or numeric value) counts as pressed. */
export function isButtonPressed(btn) {
  if (!btn) return false;
  if (typeof btn === 'number') return btn > 0.5;
  return Boolean(btn.pressed || (typeof btn.value === 'number' && btn.value > 0.5));
}

/**
 * Radial deadzone with smooth 0..1 rescaling so light tilts stay smooth and
 * diagonal deflection never exceeds unit magnitude.
 */
export function applyRadialDeadzone(rawX, rawY, deadzone = DEADZONE) {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const mag = Math.hypot(x, y);
  if (mag <= deadzone) return { x: 0, y: 0, mag: 0 };
  const span = Math.max(1e-6, 1 - deadzone);
  const scaled = Math.min(1, (mag - deadzone) / span);
  return {
    x: (x / mag) * scaled,
    y: (y / mag) * scaled,
    mag: scaled,
  };
}

/** Pick the first connected gamepad, preferring `mapping === 'standard'`. */
export function pickGamepad(gamepads) {
  if (!gamepads) return null;
  let fallback = null;
  for (let i = 0; i < gamepads.length; i++) {
    const gp = gamepads[i];
    if (!gp || gp.connected === false) continue;
    if (gp.mapping === 'standard') return gp;
    if (!fallback) fallback = gp;
  }
  return fallback;
}

function defaultGetGamepads() {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
  return navigator.getGamepads() || [];
}

export class GamepadPoller {
  constructor({
    deadzone = DEADZONE,
    navThreshold = NAV_THRESHOLD,
    navRepeatDelay = NAV_REPEAT_DELAY,
    navRepeatInterval = NAV_REPEAT_INTERVAL,
    getGamepads = defaultGetGamepads,
  } = {}) {
    this.deadzone = deadzone;
    this.navThreshold = navThreshold;
    this.navRepeatDelay = navRepeatDelay;
    this.navRepeatInterval = navRepeatInterval;
    this._getGamepads = getGamepads;
    this._prevButtons = [];
    this._navDir = 0;
    this._navTimer = 0;
    this._navXDir = 0;
    this._navXTimer = 0;
  }

  reset() {
    this._prevButtons = [];
    this._navDir = 0;
    this._navTimer = 0;
    this._navXDir = 0;
    this._navXTimer = 0;
  }

  _stepNav(intent, dt, dirKey, timerKey) {
    if (intent === 0) {
      this[dirKey] = 0;
      this[timerKey] = 0;
      return 0;
    }
    if (intent !== this[dirKey]) {
      this[dirKey] = intent;
      this[timerKey] = this.navRepeatDelay;
      return intent;
    }
    this[timerKey] -= Math.max(0, dt || 0);
    if (this[timerKey] <= 0) {
      this[timerKey] += this.navRepeatInterval;
      if (this[timerKey] <= 0) this[timerKey] = this.navRepeatInterval;
      return intent;
    }
    return 0;
  }

  /**
   * Poll once per frame.
   * Returns a normalized snapshot with movement, camera look, rising-edge
   * actions, menu navigation pulses, and activity flags.
   */
  poll(dt = 0, gamepads = this._getGamepads()) {
    const gp = pickGamepad(gamepads);
    if (!gp) {
      this.reset();
      return {
        connected: false,
        active: false,
        anyPressed: false,
        move: { x: 0, y: 0 },
        look: { x: 0, y: 0 },
        edges: new Set(),
        nav: 0,
        navX: 0,
      };
    }

    const buttons = gp.buttons || [];
    const axes = gp.axes || [];
    const prev = this._prevButtons;
    const nextPrev = new Array(buttons.length);
    let anyHeld = false;
    let anyPressed = false;
    const rising = new Set();

    for (let i = 0; i < buttons.length; i++) {
      const pressed = isButtonPressed(buttons[i]);
      nextPrev[i] = pressed;
      if (pressed) anyHeld = true;
      if (pressed && !prev[i]) {
        anyPressed = true;
        rising.add(i);
      }
    }
    this._prevButtons = nextPrev;

    const edges = new Set();
    if (rising.has(GP_BUTTON.A)) {
      edges.add('action');
      edges.add('confirm');
      edges.add('gpConfirm');
    }
    if (rising.has(GP_BUTTON.B)) {
      edges.add('crouch');
      edges.add('back');
    }
    if (rising.has(GP_BUTTON.LB)) edges.add('crouch');
    if (rising.has(GP_BUTTON.X)) edges.add('knock');
    if (rising.has(GP_BUTTON.Y) || rising.has(GP_BUTTON.RB)) edges.add('cam');
    if (rising.has(GP_BUTTON.START)) edges.add('pause');

    // Left stick (axes 0, 1): invert Y so pushing up yields +1 forward.
    const rawLx = axes[0] || 0;
    const rawLy = axes[1] || 0;
    const left = applyRadialDeadzone(rawLx, rawLy, this.deadzone);

    // D-Pad (12-15)
    const dUp = isButtonPressed(buttons[GP_BUTTON.DPAD_UP]);
    const dDown = isButtonPressed(buttons[GP_BUTTON.DPAD_DOWN]);
    const dLeft = isButtonPressed(buttons[GP_BUTTON.DPAD_LEFT]);
    const dRight = isButtonPressed(buttons[GP_BUTTON.DPAD_RIGHT]);
    const dx = (dRight ? 1 : 0) - (dLeft ? 1 : 0);
    const dy = (dUp ? 1 : 0) - (dDown ? 1 : 0);

    let mx = left.x;
    let my = -left.y;
    if (dx !== 0 || dy !== 0) {
      const dm = Math.hypot(dx, dy);
      mx = dx / dm;
      my = dy / dm;
    }

    // Right stick (axes 2, 3) for smooth camera orbit.
    const right = applyRadialDeadzone(axes[2] || 0, axes[3] || 0, this.deadzone);

    // Menu navigation pulses (D-Pad or Left Stick).
    const navIntent = dUp || rawLy < -this.navThreshold ? -1 : dDown || rawLy > this.navThreshold ? 1 : 0;
    const navXIntent = dLeft || rawLx < -this.navThreshold ? -1 : dRight || rawLx > this.navThreshold ? 1 : 0;
    const nav = this._stepNav(navIntent, dt, '_navDir', '_navTimer');
    const navX = this._stepNav(navXIntent, dt, '_navXDir', '_navXTimer');

    const active = anyHeld || left.mag > 0 || right.mag > 0;

    return {
      connected: true,
      active,
      anyPressed,
      move: { x: mx, y: my },
      look: { x: right.x, y: right.y },
      edges,
      nav,
      navX,
    };
  }
}
