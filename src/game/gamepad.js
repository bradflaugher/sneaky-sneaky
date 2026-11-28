// Pure Web Gamepad API poller (zero DOM/Three.js dependencies, unit-testable).
//
// Standard Gamepad layout (W3C):
//   Axes:    0/1 = Left Stick, 2/3 = Right Stick
//   Buttons: 0 = A, 1 = B, 2 = X, 3 = Y, 4 = LB, 5 = RB, 9 = Start,
//            12 = D-Pad Up, 13 = D-Pad Down, 14 = D-Pad Left, 15 = D-Pad Right

export const DEADZONE = 0.2;
export const STICK_DELTA_THRESHOLD = 0.15;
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

/** True if a gamepad currently has any pressed button. */
export function hasButtonActivity(gp) {
  if (!gp || gp.connected === false) return false;
  const buttons = gp.buttons || [];
  for (let i = 0; i < buttons.length; i++) {
    if (isButtonPressed(buttons[i])) return true;
  }
  return false;
}

/** True if a gamepad currently has any pressed button or stick beyond deadzone. */
export function hasPadActivity(gp, deadzone = DEADZONE) {
  if (!gp || gp.connected === false) return false;
  if (hasButtonActivity(gp)) return true;
  const axes = gp.axes || [];
  if (applyRadialDeadzone(axes[0], axes[1], deadzone).mag > 0) return true;
  if (applyRadialDeadzone(axes[2], axes[3], deadzone).mag > 0) return true;
  return false;
}

/**
 * Pick the active connected gamepad, switching to whichever connected pad
 * produces input (preferring fresh button presses over stuck/held buttons,
 * button presses over merely axis-active drifting pads, and standard mapping
 * over non-standard).
 */
export function pickActiveGamepad(gamepads, activeIndex = -1, deadzone = DEADZONE, freshButtonIndices = null) {
  if (!gamepads) return { pad: null, index: -1 };
  const current = activeIndex >= 0 && activeIndex < gamepads.length ? gamepads[activeIndex] : null;
  const currentConnected = current && current.connected !== false ? current : null;

  let freshStd = null;
  let freshStdIdx = -1;
  let freshAny = null;
  let freshAnyIdx = -1;
  let buttonStd = null;
  let buttonStdIdx = -1;
  let buttonAny = null;
  let buttonAnyIdx = -1;
  let activeStd = null;
  let activeStdIdx = -1;
  let activeAny = null;
  let activeAnyIdx = -1;
  let firstStd = null;
  let firstStdIdx = -1;
  let firstAny = null;
  let firstAnyIdx = -1;

  for (let i = 0; i < gamepads.length; i++) {
    const gp = gamepads[i];
    if (!gp || gp.connected === false) continue;
    const isStd = gp.mapping === 'standard';
    if (isStd && !firstStd) {
      firstStd = gp;
      firstStdIdx = i;
    }
    if (!firstAny) {
      firstAny = gp;
      firstAnyIdx = i;
    }
    if (freshButtonIndices && freshButtonIndices.has(i)) {
      if (isStd && !freshStd) {
        freshStd = gp;
        freshStdIdx = i;
      }
      if (!freshAny) {
        freshAny = gp;
        freshAnyIdx = i;
      }
    }
    if (hasButtonActivity(gp)) {
      if (isStd && !buttonStd) {
        buttonStd = gp;
        buttonStdIdx = i;
      }
      if (!buttonAny) {
        buttonAny = gp;
        buttonAnyIdx = i;
      }
    }
    if (hasPadActivity(gp, deadzone)) {
      if (isStd && !activeStd) {
        activeStd = gp;
        activeStdIdx = i;
      }
      if (!activeAny) {
        activeAny = gp;
        activeAnyIdx = i;
      }
    }
  }

  // Highest priority: fresh rising-edge button press (beats a stuck button on the current pad).
  if (currentConnected && freshButtonIndices && freshButtonIndices.has(activeIndex)) {
    return { pad: currentConnected, index: activeIndex };
  }
  if (freshStd) return { pad: freshStd, index: freshStdIdx };
  if (freshAny) return { pad: freshAny, index: freshAnyIdx };
  // Next: held button activity (beats a drifting current pad).
  if (currentConnected && hasButtonActivity(currentConnected)) {
    return { pad: currentConnected, index: activeIndex };
  }
  if (buttonStd) return { pad: buttonStd, index: buttonStdIdx };
  if (buttonAny) return { pad: buttonAny, index: buttonAnyIdx };
  // Otherwise keep the current active pad if it has axis activity.
  if (currentConnected && hasPadActivity(currentConnected, deadzone)) {
    return { pad: currentConnected, index: activeIndex };
  }
  if (activeStd) return { pad: activeStd, index: activeStdIdx };
  if (activeAny) return { pad: activeAny, index: activeAnyIdx };
  // If all pads are idle, stay on the last active connected pad.
  if (currentConnected) return { pad: currentConnected, index: activeIndex };
  if (firstStd) return { pad: firstStd, index: firstStdIdx };
  if (firstAny) return { pad: firstAny, index: firstAnyIdx };
  return { pad: null, index: -1 };
}

/** Pick the first connected gamepad, preferring `mapping === 'standard'`. */
export function pickGamepad(gamepads) {
  return pickActiveGamepad(gamepads).pad;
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
    this._activeIndex = -1;
    this._prevButtonsByPad = new Map();
    this._baselineAxes = [0, 0, 0, 0];
    this._lastAxes = [0, 0, 0, 0];
    this._navDir = 0;
    this._navTimer = 0;
    this._navXDir = 0;
    this._navXTimer = 0;
  }

  /** Lock current stick position as baseline so steady drift won't reclaim control. */
  captureBaseline() {
    this._baselineAxes = [...this._lastAxes];
  }

  reset() {
    this._activeIndex = -1;
    this._prevButtonsByPad.clear();
    this._baselineAxes = [0, 0, 0, 0];
    this._lastAxes = [0, 0, 0, 0];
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
    const pads = gamepads || [];
    const connectedIndices = new Set();
    const freshButtonIndices = new Set();
    const padSnapshots = new Map();

    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p || p.connected === false) continue;
      connectedIndices.add(i);
      const buttons = p.buttons || [];
      const prev = this._prevButtonsByPad.get(i) || [];
      const nextPrev = new Array(buttons.length);
      let anyHeld = false;
      let anyPressed = false;
      const rising = new Set();
      for (let j = 0; j < buttons.length; j++) {
        const pressed = isButtonPressed(buttons[j]);
        nextPrev[j] = pressed;
        if (pressed) anyHeld = true;
        if (pressed && !prev[j]) {
          anyPressed = true;
          rising.add(j);
        }
      }
      this._prevButtonsByPad.set(i, nextPrev);
      if (anyPressed) freshButtonIndices.add(i);
      padSnapshots.set(i, { anyHeld, anyPressed, rising });
    }
    for (const idx of this._prevButtonsByPad.keys()) {
      if (!connectedIndices.has(idx)) this._prevButtonsByPad.delete(idx);
    }

    const { pad: gp, index } = pickActiveGamepad(pads, this._activeIndex, this.deadzone, freshButtonIndices);
    if (!gp) {
      this.reset();
      return {
        connected: false,
        active: false,
        freshActive: false,
        anyPressed: false,
        move: { x: 0, y: 0 },
        look: { x: 0, y: 0 },
        edges: new Set(),
        nav: 0,
        navX: 0,
      };
    }

    const switchedPad = index !== this._activeIndex;
    if (switchedPad) {
      this._activeIndex = index;
      this._baselineAxes = [0, 0, 0, 0];
      this._lastAxes = [0, 0, 0, 0];
      this._navDir = 0;
      this._navTimer = 0;
      this._navXDir = 0;
      this._navXTimer = 0;
    }

    const buttons = gp.buttons || [];
    const axes = gp.axes || [];
    const { anyHeld, anyPressed, rising } = padSnapshots.get(index);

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
    this._lastAxes = [left.x, left.y, right.x, right.y];
    const [blx, bly, brx, bry] = this._baselineAxes;
    const stickMoved =
      Math.hypot(left.x - blx, left.y - bly) > STICK_DELTA_THRESHOLD ||
      Math.hypot(right.x - brx, right.y - bry) > STICK_DELTA_THRESHOLD;
    const freshActive = anyPressed || stickMoved;
    if (freshActive) this._baselineAxes = [left.x, left.y, right.x, right.y];

    return {
      connected: true,
      active,
      freshActive,
      anyPressed,
      move: { x: mx, y: my },
      look: { x: right.x, y: right.y },
      edges,
      nav,
      navX,
    };
  }
}
