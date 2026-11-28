import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEADZONE,
  GP_BUTTON,
  GamepadPoller,
  applyRadialDeadzone,
  isButtonPressed,
  pickGamepad,
} from '../src/game/gamepad.js';

function makePad({ axes = [0, 0, 0, 0], pressed = [], connected = true, mapping = 'standard' } = {}) {
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    pressed: pressed.includes(i),
    value: pressed.includes(i) ? 1 : 0,
  }));
  return { connected, mapping, axes, buttons };
}

test('applyRadialDeadzone: suppresses noise inside deadzone and rescales smoothly to 1', () => {
  const zero = applyRadialDeadzone(0.1, -0.1, 0.2);
  assert.deepEqual(zero, { x: 0, y: 0, mag: 0 });

  const edge = applyRadialDeadzone(0.2, 0, 0.2);
  assert.equal(edge.mag, 0);

  const half = applyRadialDeadzone(0.6, 0, 0.2);
  assert.ok(Math.abs(half.x - 0.5) < 1e-6);
  assert.equal(half.y, 0);
  assert.ok(Math.abs(half.mag - 0.5) < 1e-6);

  const fullDiag = applyRadialDeadzone(1, 1, 0.2);
  assert.ok(Math.abs(Math.hypot(fullDiag.x, fullDiag.y) - 1) < 1e-6);
  assert.equal(fullDiag.mag, 1);

  assert.equal(DEADZONE, 0.2);
});

test('isButtonPressed: handles GamepadButton objects, analog triggers, numbers and nullish', () => {
  assert.equal(isButtonPressed(null), false);
  assert.equal(isButtonPressed(undefined), false);
  assert.equal(isButtonPressed({ pressed: false, value: 0 }), false);
  assert.equal(isButtonPressed({ pressed: true, value: 1 }), true);
  assert.equal(isButtonPressed({ pressed: false, value: 0.75 }), true);
  assert.equal(isButtonPressed(0.2), false);
  assert.equal(isButtonPressed(0.9), true);
});

test('pickGamepad: prefers standard mapping and ignores null or disconnected pads', () => {
  assert.equal(pickGamepad(null), null);
  assert.equal(pickGamepad([null, { connected: false, mapping: 'standard' }]), null);
  const custom = makePad({ mapping: '' });
  const std = makePad({ mapping: 'standard' });
  assert.equal(pickGamepad([null, custom, std]), std);
  assert.equal(pickGamepad([null, custom]), custom);
});

test('GamepadPoller: disconnected returns neutral snapshot', () => {
  const poller = new GamepadPoller({ getGamepads: () => [] });
  const s = poller.poll(0.016);
  assert.equal(s.connected, false);
  assert.equal(s.active, false);
  assert.equal(s.anyPressed, false);
  assert.deepEqual(s.move, { x: 0, y: 0 });
  assert.deepEqual(s.look, { x: 0, y: 0 });
  assert.equal(s.edges.size, 0);
  assert.equal(s.nav, 0);
});

test('GamepadPoller: left stick provides 360-degree analog movement with Y inverted', () => {
  const poller = new GamepadPoller();
  // Stick pushed straight up -> axes[1] = -1 -> move.y = +1
  const up = poller.poll(0.016, [makePad({ axes: [0, -1, 0, 0] })]);
  assert.equal(up.connected, true);
  assert.equal(up.active, true);
  assert.ok(Math.abs(up.move.x) < 1e-6);
  assert.ok(Math.abs(up.move.y - 1) < 1e-6);

  // Light tilt right/down for tiptoe
  const tilt = poller.poll(0.016, [makePad({ axes: [0.4, 0.3, 0, 0] })]);
  const expectedMag = (0.5 - DEADZONE) / (1 - DEADZONE);
  assert.ok(Math.abs(Math.hypot(tilt.move.x, tilt.move.y) - expectedMag) < 1e-6);
  assert.ok(tilt.move.x > 0 && tilt.move.y < 0);
});

test('GamepadPoller: D-Pad provides crisp normalized movement', () => {
  const poller = new GamepadPoller();
  const upRight = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.DPAD_UP, GP_BUTTON.DPAD_RIGHT] })]);
  assert.ok(Math.abs(upRight.move.x - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(upRight.move.y - Math.SQRT1_2) < 1e-6);

  const left = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.DPAD_LEFT] })]);
  assert.equal(left.move.x, -1);
  assert.equal(left.move.y, 0);
});

test('GamepadPoller: right stick drives camera orbit after deadzone', () => {
  const poller = new GamepadPoller();
  const inside = poller.poll(0.016, [makePad({ axes: [0, 0, 0.1, -0.1] })]);
  assert.deepEqual(inside.look, { x: 0, y: 0 });
  assert.equal(inside.active, false);

  const right = poller.poll(0.016, [makePad({ axes: [0, 0, 1, -0.6] })]);
  assert.equal(right.active, true);
  assert.ok(right.look.x > 0);
  assert.ok(right.look.y < 0);
  assert.ok(Math.abs(Math.hypot(right.look.x, right.look.y) - 1) < 1e-6);
});

test('GamepadPoller: gameplay button mappings fire on rising edge only', () => {
  const poller = new GamepadPoller();

  // A -> action, confirm, gpConfirm
  const f1 = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.A] })]);
  assert.equal(f1.anyPressed, true);
  assert.equal(f1.edges.has('action'), true);
  assert.equal(f1.edges.has('confirm'), true);
  assert.equal(f1.edges.has('gpConfirm'), true);

  // Holding A does not re-fire
  const f2 = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.A] })]);
  assert.equal(f2.anyPressed, false);
  assert.equal(f2.active, true);
  assert.equal(f2.edges.size, 0);

  // Release then press B, X, Y, Start
  poller.poll(0.016, [makePad()]);
  const f3 = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.B, GP_BUTTON.X, GP_BUTTON.Y, GP_BUTTON.START] })]);
  assert.equal(f3.edges.has('crouch'), true);
  assert.equal(f3.edges.has('back'), true);
  assert.equal(f3.edges.has('knock'), true);
  assert.equal(f3.edges.has('cam'), true);
  assert.equal(f3.edges.has('pause'), true);

  // LB -> crouch, RB -> cam
  poller.poll(0.016, [makePad()]);
  const f4 = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.LB, GP_BUTTON.RB] })]);
  assert.equal(f4.edges.has('crouch'), true);
  assert.equal(f4.edges.has('back'), false);
  assert.equal(f4.edges.has('cam'), true);
});

test('GamepadPoller: menu navigation pulses immediately and repeats when held', () => {
  const poller = new GamepadPoller({ navRepeatDelay: 0.4, navRepeatInterval: 0.15 });

  // Initial press Down via D-Pad
  const s1 = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.DPAD_DOWN] })]);
  assert.equal(s1.nav, 1);

  // Still held before delay elapses
  const s2 = poller.poll(0.2, [makePad({ pressed: [GP_BUTTON.DPAD_DOWN] })]);
  assert.equal(s2.nav, 0);

  // Crosses initial repeat delay
  const s3 = poller.poll(0.25, [makePad({ pressed: [GP_BUTTON.DPAD_DOWN] })]);
  assert.equal(s3.nav, 1);

  // Crosses repeat interval
  const s4 = poller.poll(0.16, [makePad({ pressed: [GP_BUTTON.DPAD_DOWN] })]);
  assert.equal(s4.nav, 1);

  // Flip directly to Up via Left Stick -> immediate -1 pulse
  const s5 = poller.poll(0.016, [makePad({ axes: [0, -0.8, 0, 0] })]);
  assert.equal(s5.nav, -1);

  // Reset baselines currently held buttons (e.g. after window blur) without firing phantom edges
  poller.reset();
  const s6 = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.A] })]);
  assert.equal(s6.edges.size, 0);
  assert.equal(s6.freshActive, false);
  // Releasing and pressing A again fires normally
  poller.poll(0.016, [makePad()]);
  const s7 = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.A] })]);
  assert.equal(s7.edges.has('action'), true);
});

test('GamepadPoller: switches to whichever connected controller has user activity', () => {
  const poller = new GamepadPoller();
  const idle0 = makePad();
  const idle1 = makePad();

  // Both idle: starts on pad 0
  const s0 = poller.poll(0.016, [idle0, idle1]);
  assert.equal(s0.connected, true);
  assert.equal(s0.active, false);

  // Pad 1 presses X while pad 0 sits idle -> switches to pad 1
  const s1 = poller.poll(0.016, [idle0, makePad({ pressed: [GP_BUTTON.X] })]);
  assert.equal(s1.active, true);
  assert.equal(s1.freshActive, true);
  assert.equal(s1.edges.has('knock'), true);

  // Pad 1 moves left stick -> stays on pad 1
  const s2 = poller.poll(0.016, [idle0, makePad({ axes: [1, 0, 0, 0] })]);
  assert.ok(Math.abs(s2.move.x - 1) < 1e-6);

  // Pad 1 goes idle, pad 0 presses Start -> switches back to pad 0
  const s3 = poller.poll(0.016, [makePad({ pressed: [GP_BUTTON.START] }), idle1]);
  assert.equal(s3.edges.has('pause'), true);
  assert.equal(s3.freshActive, true);
});

test('GamepadPoller: freshActive ignores steady stick drift but triggers on fresh input', () => {
  const poller = new GamepadPoller();
  const drifting = makePad({ axes: [0.45, 0, 0, 0] });

  // First frame seeing large deflection triggers freshActive
  const f1 = poller.poll(0.016, [drifting]);
  assert.equal(f1.active, true);
  assert.equal(f1.freshActive, true);

  // Subsequent frames with the same steady drifting stick value do NOT re-trigger freshActive
  const f2 = poller.poll(0.016, [drifting]);
  assert.equal(f2.active, true);
  assert.equal(f2.freshActive, false);

  // A fresh button press or significant stick change DOES trigger freshActive
  const f3 = poller.poll(0.016, [makePad({ axes: [0.45, 0, 0, 0], pressed: [GP_BUTTON.A] })]);
  assert.equal(f3.freshActive, true);

  const f4 = poller.poll(0.016, [makePad({ axes: [0.95, 0, 0, 0] })]);
  assert.equal(f4.freshActive, true);
});

test('GamepadPoller: gradual stick ramp accumulates past baseline to reclaim control', () => {
  const poller = new GamepadPoller();
  // Stick starts resting at a slight drift, then touch/keyboard captures baseline
  poller.poll(0.016, [makePad({ axes: [0.3, 0, 0, 0] })]);
  poller.captureBaseline();

  // Steady drift stays ignored
  assert.equal(poller.poll(0.016, [makePad({ axes: [0.3, 0, 0, 0] })]).freshActive, false);

  // Small gradual increments (each < STICK_DELTA_THRESHOLD) accumulate against baseline
  let reclaimed = false;
  for (let v = 0.34; v <= 0.7; v += 0.04) {
    if (poller.poll(0.016, [makePad({ axes: [v, 0, 0, 0] })]).freshActive) {
      reclaimed = true;
      break;
    }
  }
  assert.equal(reclaimed, true);
});

test('GamepadPoller: button press on pad #2 overrides a drifting pad #1', () => {
  const poller = new GamepadPoller();
  const drifting0 = makePad({ axes: [0.35, 0, 0, 0] });
  const idle1 = makePad();

  // Pad 0 starts active with slight drift
  poller.poll(0.016, [drifting0, idle1]);

  // Pad 1 presses A while pad 0 is still drifting -> switches to pad 1
  const s = poller.poll(0.016, [drifting0, makePad({ pressed: [GP_BUTTON.A] })]);
  assert.equal(s.edges.has('action'), true);
  assert.equal(s.freshActive, true);
});

test('GamepadPoller: fresh button press on pad #2 overrides a stuck button on pad #1', () => {
  const poller = new GamepadPoller();
  const stuck0 = makePad({ pressed: [GP_BUTTON.B] });

  // Frame 1: pad 0 has B pressed (stuck)
  const f1 = poller.poll(0.016, [stuck0, makePad()]);
  assert.equal(f1.edges.has('crouch'), true);

  // Frame 2: pad 0 still holds B, pad 1 makes a fresh X press -> switches to pad 1
  const f2 = poller.poll(0.016, [stuck0, makePad({ pressed: [GP_BUTTON.X] })]);
  assert.equal(f2.edges.has('knock'), true);
  assert.equal(f2.freshActive, true);
});

test('GamepadPoller: fresh stick movement on pad #2 overrides a drifting pad #1', () => {
  const poller = new GamepadPoller();
  const drifting0 = makePad({ axes: [0.35, 0, 0, 0] });

  // Frame 1: pad 0 starts active with steady drift
  poller.poll(0.016, [drifting0, makePad()]);

  // Frame 2: pad 0 keeps drifting steadily, pad 1 pushes stick up -> switches to pad 1
  const f2 = poller.poll(0.016, [drifting0, makePad({ axes: [0, -0.9, 0, 0] })]);
  assert.equal(f2.freshActive, true);
  assert.ok(f2.move.y > 0.8);
});

test('GamepadPoller: suppressNavUntilNeutral blocks held nav until released to neutral', () => {
  const poller = new GamepadPoller({ navRepeatDelay: 0.2, navRepeatInterval: 0.1 });
  const heldDown = makePad({ axes: [0, 0.9, 0, 0] });

  // Held during gameplay, then an overlay opens
  poller.poll(0.016, [heldDown]);
  poller.suppressNavUntilNeutral();

  // Staying held emits no nav pulses even past repeat delay
  assert.equal(poller.poll(0.016, [heldDown]).nav, 0);
  assert.equal(poller.poll(0.5, [heldDown]).nav, 0);

  // Return to neutral clears suppression
  assert.equal(poller.poll(0.016, [makePad()]).nav, 0);

  // Next tilt emits nav pulse normally
  assert.equal(poller.poll(0.016, [heldDown]).nav, 1);
});

test('GamepadPoller: fresh button press on pad #2 beats fresh stick movement on pad #1', () => {
  const poller = new GamepadPoller();
  poller.poll(0.016, [makePad(), makePad()]);

  // Same frame: pad 0 moves stick, pad 1 presses A -> pad 1 wins so button press is not dropped
  const s = poller.poll(0.016, [
    makePad({ axes: [0.9, 0, 0, 0] }),
    makePad({ pressed: [GP_BUTTON.A] }),
  ]);
  assert.equal(s.edges.has('action'), true);
  assert.equal(s.freshActive, true);
});

test('GamepadPoller: releasing a deflected stick toward neutral does not trigger freshActive', () => {
  const poller = new GamepadPoller();
  // Stick starts deflected, then touch/keyboard takes over
  poller.poll(0.016, [makePad({ axes: [0.9, 0, 0, 0] })]);
  poller.captureBaseline();

  // Releasing back toward center does NOT trigger freshActive
  assert.equal(poller.poll(0.016, [makePad({ axes: [0.55, 0, 0, 0] })]).freshActive, false);
  assert.equal(poller.poll(0.016, [makePad({ axes: [0.25, 0, 0, 0] })]).freshActive, false);
  assert.equal(poller.poll(0.016, [makePad({ axes: [0, 0, 0, 0] })]).freshActive, false);

  // Pushing outward again from neutral DOES trigger freshActive
  assert.equal(poller.poll(0.016, [makePad({ axes: [0.5, 0, 0, 0] })]).freshActive, true);
});

test('GamepadPoller: rotating a deflected stick around the rim triggers freshActive', () => {
  const poller = new GamepadPoller();
  // Stick starts full-right, then touch/keyboard captures baseline
  poller.poll(0.016, [makePad({ axes: [1, 0, 0, 0] })]);
  poller.captureBaseline();

  // Holding full-right stays ignored
  assert.equal(poller.poll(0.016, [makePad({ axes: [1, 0, 0, 0] })]).freshActive, false);

  // Rotating around the rim from (1, 0) to (0, -1) triggers freshActive
  assert.equal(poller.poll(0.016, [makePad({ axes: [0, -1, 0, 0] })]).freshActive, true);

  // Rotating with a slight magnitude drop (1, 0) -> (0, -0.96) also triggers freshActive
  poller.poll(0.016, [makePad({ axes: [1, 0, 0, 0] })]);
  poller.captureBaseline();
  assert.equal(poller.poll(0.016, [makePad({ axes: [0, -0.96, 0, 0] })]).freshActive, true);
});

test('GamepadPoller: reset suppresses held navigation until returned to neutral', () => {
  const poller = new GamepadPoller({ navRepeatDelay: 0.2, navRepeatInterval: 0.1 });
  const heldDown = makePad({ pressed: [GP_BUTTON.DPAD_DOWN] });

  poller.poll(0.016, [heldDown]);
  poller.reset();

  // Held D-Pad after blur/reset emits no nav pulses until released
  assert.equal(poller.poll(0.016, [heldDown]).nav, 0);
  assert.equal(poller.poll(0.5, [heldDown]).nav, 0);

  // Returning to neutral re-arms nav
  assert.equal(poller.poll(0.016, [makePad()]).nav, 0);
  assert.equal(poller.poll(0.016, [heldDown]).nav, 1);
});

test('GamepadPoller: captureBaseline suppresses held nav even if a button reclaims control', () => {
  const poller = new GamepadPoller({ navRepeatDelay: 0.2, navRepeatInterval: 0.1 });
  const heldDown = makePad({ axes: [0, 0.9, 0, 0] });

  poller.poll(0.016, [heldDown]);
  // Touch/keyboard takes over while stick is still held down
  poller.captureBaseline();

  // User presses A while stick is still held down -> reclaims gamepad mode, but nav stays suppressed
  const s1 = poller.poll(0.5, [makePad({ axes: [0, 0.9, 0, 0], pressed: [GP_BUTTON.A] })]);
  assert.equal(s1.freshActive, true);
  assert.equal(s1.nav, 0);

  // Returning stick to neutral re-arms nav
  assert.equal(poller.poll(0.016, [makePad()]).nav, 0);
  assert.equal(poller.poll(0.016, [heldDown]).nav, 1);
});
