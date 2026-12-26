// Deterministic room verifiers.
//
//  solveTopology – can the agent physically get loot -> exit, using doors,
//                  vents and laser switches? (BFS over cell x flags.)
//  solveStealth  – is there a route that is never inside any guard's vision,
//                  with no knockouts and no distractions? This is a BFS over a
//                  time-expanded graph: guards follow their exact patrol
//                  timelines, the agent crouch-walks one cell per step, may
//                  wait, crawl vents and flip switches. Vision is padded so
//                  the discrete proof holds up for continuous movement.
//
// A room that passes solveStealth with every guard is beatable as a perfect
// ghost. The generator also runs it with a few guards left out, to prove a
// "hands-on" room opens up once those guards are asleep or lured away.

import { FLOOR, DIRS4, hasLineOfSight } from './grid.js';
import { poseAt, PATROL_TICK } from './patrol.js';
import { peripheralVision, glimpseVision } from './stealth.js';

export const STEP_DT = PATROL_TICK * 4; // seconds per solver step (one cell at crouch speed)
export const SOLVER_PAD_RANGE = 0.75;
export const SOLVER_PAD_ANGLE = 0.14;
const NEAR_RADIUS = 1.6; // never route this close to an awake guard

function buildStatics(room) {
  const { w, h } = room;
  const n = w * h;
  const laserOf = new Int8Array(n).fill(-1);
  room.lasers.forEach((l, i) => l.cells.forEach((c) => (laserOf[c.cy * w + c.cx] = i)));
  const switchOf = new Int8Array(n).fill(-1);
  for (const s of room.switches) switchOf[s.cy * w + s.cx] = s.laser;
  const lootAdj = new Uint8Array(n);
  for (const [dx, dy] of DIRS4) {
    const x = room.loot.cx + dx;
    const y = room.loot.cy + dy;
    if (x >= 0 && y >= 0 && x < w && y < h) lootAdj[y * w + x] = 1;
  }
  const ventsAt = new Map();
  for (const v of room.vents) {
    const a = v.a.cy * w + v.a.cx;
    const b = v.b.cy * w + v.b.cx;
    const steps = Math.ceil(v.time / STEP_DT) + 1;
    if (!ventsAt.has(a)) ventsAt.set(a, []);
    if (!ventsAt.has(b)) ventsAt.set(b, []);
    ventsAt.get(a).push({ to: b, steps });
    ventsAt.get(b).push({ to: a, steps });
  }
  const nf = 2 << room.lasers.length; // loot bit + one bit per laser
  return { w, h, n, laserOf, switchOf, lootAdj, ventsAt, nf };
}

// Flags: bit 0 = carrying loot, bit (1 + i) = laser i switched off.
function settleFlags(st, cell, f) {
  if (st.lootAdj[cell]) f |= 1;
  const sw = st.switchOf[cell];
  if (sw >= 0) f |= 2 << sw;
  return f;
}

export function solveTopology(room) {
  const st = buildStatics(room);
  const { w, n, nf } = st;
  const start = room.start.cy * w + room.start.cx;
  const exit = room.exit.cy * w + room.exit.cx;
  const dist = new Int32Array(n * nf).fill(-1);
  const s0 = start * nf + settleFlags(st, start, 0);
  dist[s0] = 0;
  const queue = [s0];
  for (let qi = 0; qi < queue.length; qi++) {
    const s = queue[qi];
    const f = s % nf;
    const cell = (s - f) / nf;
    if (cell === exit && f & 1) return { ok: true, steps: dist[s] };
    const cx = cell % w;
    const cy = (cell - cx) / w;
    const push = (c2, cost) => {
      const s2 = c2 * nf + settleFlags(st, c2, f);
      if (dist[s2] !== -1) return;
      dist[s2] = dist[s] + cost;
      queue.push(s2);
    };
    for (const [dx, dy] of DIRS4) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= st.h) continue;
      const c2 = ny * w + nx;
      if (room.cells[c2] !== FLOOR) continue;
      const l = st.laserOf[c2];
      if (l >= 0 && !(f & (2 << l))) continue;
      push(c2, 1);
    }
    const vents = st.ventsAt.get(cell);
    if (vents) for (const v of vents) push(v.to, 1);
  }
  return { ok: false, steps: -1 };
}

// Sample points inside a cell; a cell is unsafe if any of them is visible.
// Routes run along the axes, so those are sampled more finely than SHOULDER:
// any view wide enough to notice someone through takes in at least one point.
const SAMPLE_OFFSETS = [
  [0, 0],
  [0.42, 0],
  [-0.42, 0],
  [0, 0.42],
  [0, -0.42],
  [0.21, 0],
  [-0.21, 0],
  [0, 0.21],
  [0, -0.21],
  [0.3, 0.3],
  [-0.3, 0.3],
  [0.3, -0.3],
  [-0.3, -0.3],
];

/** Mark every floor cell an awake guard could see (crouched target) at time t. */
export function markVisible(room, guards, t, out) {
  const { w, h, cells } = room;
  const pose = {};
  for (const g of guards) {
    poseAt(g.timeline, t, pose);
    // A crouched glimpse reaches past the focused gaze in both range and angle,
    // so it alone bounds everything a guard sees in front of them.
    const glimpse = glimpseVision(g.vis, true);
    const range = glimpse.range + SOLVER_PAD_RANGE;
    const range2 = range * range;
    const half = glimpse.half + SOLVER_PAD_ANGLE;
    const cosHalf = Math.cos(half);
    const sinHalf = Math.sin(half);
    const periph = peripheralVision(g.vis, true);
    const pRange = periph.range + SOLVER_PAD_RANGE;
    const pRange2 = pRange * pRange;
    const pHalf = Math.min(Math.PI, periph.half + SOLVER_PAD_ANGLE);
    const cosPHalf = Math.cos(pHalf);
    const reach = Math.max(range, pRange) + 0.6;
    const reach2 = reach * reach;
    const near2 = NEAR_RADIUS * NEAR_RADIUS;
    const pReach = pRange + 0.6;
    const pReach2 = pReach * pReach;
    const fx = Math.cos(pose.ang);
    const fz = Math.sin(pose.ang);
    const x0 = Math.max(0, Math.floor(pose.x - reach));
    const x1 = Math.min(w - 1, Math.floor(pose.x + reach));
    const y0 = Math.max(0, Math.floor(pose.z - reach));
    const y1 = Math.min(h - 1, Math.floor(pose.z + reach));
    for (let cy = y0; cy <= y1; cy++) {
      const ccz = cy + 0.5;
      const cdz = ccz - pose.z;
      const cdz2 = cdz * cdz;
      for (let cx = x0; cx <= x1; cx++) {
        const i = cy * w + cx;
        if (out[i] || cells[i] !== FLOOR) continue;
        const ccx = cx + 0.5;
        const cdx = ccx - pose.x;
        const cd2 = cdx * cdx + cdz2;
        if (cd2 > reach2) continue;
        if (cd2 < near2) {
          out[i] = 1;
          continue;
        }
        // Cheap conservative reject (no trig): whole cell lies outside both padded cones.
        const cd = Math.sqrt(cd2);
        const cdot = cdx * fx + cdz * fz;
        const maybeMain = cdot >= cd * cosHalf - 0.6 * sinHalf - 0.15;
        const maybePeriph = cd2 <= pReach2 && cdot >= cd * cosPHalf - 0.75;
        if (!maybeMain && !maybePeriph) continue;
        for (const [ox, oz] of SAMPLE_OFFSETS) {
          const px = ccx + ox;
          const pz = ccz + oz;
          const dx = px - pose.x;
          const dz = pz - pose.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > range2 && d2 > pRange2) continue;
          const d = Math.sqrt(d2);
          const dot = dx * fx + dz * fz;
          const inMain = maybeMain && d2 <= range2 && dot >= d * cosHalf;
          const inPeriph = maybePeriph && d2 <= pRange2 && dot >= d * cosPHalf;
          if (!inMain && !inPeriph) continue;
          if (hasLineOfSight(room, pose.x, pose.z, px, pz, true)) {
            out[i] = 1;
            break;
          }
        }
      }
    }
  }
  return out;
}

/**
 * Time-expanded ghost-route search.
 * guards: [{ timeline, vis: {range, half} }]
 * `sightCache` (a Map) remembers what each guard sees when, so solving the same
 * squad again with some of them left out costs next to nothing.
 * Returns { ok, steps, time, path? } where path is
 *   [{ step, cx, cy, flags, vent }] (vent=true: arrived by crawling a vent).
 */
export function solveStealth(room, guards, { maxSteps = 0, wantPath = false, sightCache = new Map() } = {}) {
  // Default horizon grows with the room: 2 minutes for a starter room, about
  // 3.5 for a mega-facility with switch errands.
  if (!maxSteps) maxSteps = 240 + Math.floor((room.w * room.h) / 5);
  const st = buildStatics(room);
  const { w, h, n, nf } = st;
  const S = n * nf;
  const start = room.start.cy * w + room.start.cx;
  const exit = room.exit.cy * w + room.exit.cx;
  const cells = room.cells;

  // unsafe(k) = visible at any of the quarter-step samples around step k.
  const frames = guards.map((g) => {
    if (!sightCache.has(g)) sightCache.set(g, []);
    return sightCache.get(g);
  });
  // Patrols repeat exactly every `laps` quarter-steps, so one lap is all there is.
  const laps = guards.map((g) => Math.max(1, Math.round(g.timeline.period / PATROL_TICK)));
  const scratch = new Uint8Array(n);
  /** Cells guard gi can see at quarter-step m. */
  const seenAt = (gi, m) => {
    m = Math.max(0, m) % laps[gi];
    let seen = frames[gi][m];
    if (!seen) {
      scratch.fill(0);
      markVisible(room, [guards[gi]], m * PATROL_TICK, scratch);
      const list = [];
      for (let i = 0; i < n; i++) if (scratch[i]) list.push(i);
      seen = frames[gi][m] = Uint16Array.from(list);
    }
    return seen;
  };
  const unsafeCache = new Map();
  const unsafeAt = (k) => {
    let u = unsafeCache.get(k);
    if (!u) {
      u = new Uint8Array(n);
      for (let m = 4 * k - 2; m <= 4 * k + 2; m++) {
        for (let gi = 0; gi < guards.length; gi++) {
          const seen = seenAt(gi, m);
          for (let i = 0; i < seen.length; i++) u[seen[i]] = 1;
        }
      }
      unsafeCache.set(k, u);
      unsafeCache.delete(k - 3);
    }
    return u;
  };

  const parent = wantPath ? new Int32Array(maxSteps * S).fill(-1) : null;
  let cur = new Uint8Array(S);
  let next = new Uint8Array(S);
  let curList = [];
  let nextList = [];
  const pending = new Map(); // step -> [state, parentCode]

  const s0 = start * nf + settleFlags(st, start, 0);
  if (unsafeAt(0)[start]) return { ok: false, steps: -1, time: -1 };
  cur[s0] = 1;
  curList.push(s0);

  const finish = (k, s) => {
    const res = { ok: true, steps: k, time: k * STEP_DT };
    if (wantPath) {
      const path = [];
      let step = k;
      let state = s;
      for (;;) {
        const f = state % nf;
        const cell = (state - f) / nf;
        const code = step > 0 ? parent[step * S + state] : -1;
        const pStep = code >= 0 ? Math.floor(code / S) : -1;
        path.push({ step, cx: cell % w, cy: Math.floor(cell / w), flags: f, vent: code >= 0 && step - pStep > 1 });
        if (code < 0) break;
        step = pStep;
        state = code % S;
      }
      res.path = path.reverse();
    }
    return res;
  };

  for (let k = 0; k < maxSteps - 1; k++) {
    const uNow = unsafeAt(k);
    const uNext = unsafeAt(k + 1);
    // Vent arrivals scheduled for this step.
    const arrivals = pending.get(k);
    if (arrivals) {
      pending.delete(k);
      for (let i = 0; i < arrivals.length; i += 2) {
        const s = arrivals[i];
        const cell = (s - (s % nf)) / nf;
        if (cur[s] || uNow[cell]) continue;
        cur[s] = 1;
        curList.push(s);
        if (parent) parent[k * S + s] = arrivals[i + 1];
      }
    }
    if (curList.length === 0 && pending.size === 0) break;
    for (let li = 0; li < curList.length; li++) {
      const s = curList[li];
      const f = s % nf;
      const cell = (s - f) / nf;
      if (cell === exit && f & 1) return finish(k, s);
      const code = k * S + s;
      const add = (c2) => {
        const s2 = c2 * nf + settleFlags(st, c2, f);
        if (next[s2]) return;
        next[s2] = 1;
        nextList.push(s2);
        if (parent) parent[(k + 1) * S + s2] = code;
      };
      if (!uNext[cell]) add(cell);
      const cx = cell % w;
      const cy = (cell - cx) / w;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DIRS4[d][0];
        const ny = cy + DIRS4[d][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const c2 = ny * w + nx;
        if (cells[c2] !== FLOOR || uNow[c2] || uNext[c2]) continue;
        const l = st.laserOf[c2];
        if (l >= 0 && !(f & (2 << l))) continue;
        add(c2);
      }
      const vents = st.ventsAt.get(cell);
      if (vents) {
        for (const v of vents) {
          const at = k + v.steps;
          if (at >= maxSteps) continue;
          const s2 = v.to * nf + settleFlags(st, v.to, f);
          if (!pending.has(at)) pending.set(at, []);
          pending.get(at).push(s2, code);
        }
      }
    }
    for (let li = 0; li < curList.length; li++) cur[curList[li]] = 0;
    [cur, next] = [next, cur];
    [curList, nextList] = [nextList, curList];
    nextList.length = 0;
  }
  return { ok: false, steps: -1, time: -1 };
}
