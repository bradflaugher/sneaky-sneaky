// Lightweight effects: sound rings, comic-book stamps (! ? ZZZ KNOCK!), prompt
// rings, sparks. Everything is pooled per room and thrown away with it.

import * as THREE from 'three';
import { stampTexture, glowTexture } from './textures.js';

export function createFx(parent) {
  const group = new THREE.Group();
  parent.add(group);
  const live = [];
  const ringGeo = new THREE.RingGeometry(0.9, 1, 24);
  const glow = glowTexture();

  const sprite = (tex, color = 0xffffff) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    s.renderOrder = 60;
    group.add(s);
    return s;
  };

  // The glowing ring that marks the current context-action target.
  const prompt = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.6, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  prompt.rotation.x = -Math.PI / 2;
  prompt.visible = false;
  prompt.renderOrder = 8;
  group.add(prompt);

  return {
    group,
    /** Expanding ring on the floor (knocks, footsteps heard, etc). */
    ring(x, z, color, maxR, dur = 0.9, y = 0.06) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.renderOrder = 7;
      group.add(m);
      live.push({ t: 0, dur, tick: (k) => {
        const e = 1 - Math.pow(1 - k, 3);
        m.scale.setScalar(0.2 + e * maxR);
        m.material.opacity = k < 0.75 ? 0.95 : 0.95 * (1 - (k - 0.75) / 0.25);
      }, end: () => { m.removeFromParent(); m.material.dispose(); } });
    },
    /** A hand-lettered comic stamp that slams in, drifts up and fades: ZZZ, KNOCK!, YOINK! */
    stamp(text, color, x, y, z, size = 0.5, dur = 1.6, burstColor = null) {
      const wide = text.length > 1;
      const s = sprite(stampTexture(text, color, { burstColor, w: wide ? 256 : 128, h: 128 }));
      const tilt = (Math.random() - 0.5) * 0.5;
      const drift = (Math.random() - 0.5) * 0.4;
      live.push({ t: 0, dur, tick: (k) => {
        const slam = k < 0.12 ? 1.9 - (k / 0.12) * 0.9 : 1;
        s.position.set(x + drift * k, y + k * 0.7, z);
        s.scale.set(size * (wide ? 2 : 1) * slam, size * slam, 1);
        s.material.rotation = tilt;
        s.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      }, end: () => { s.removeFromParent(); s.material.dispose(); } });
    },
    /** Persistent head icon for a guard; returns a handle. */
    headIcon() {
      // jagged comic bursts: ?! for suspicion, !! for the moment it all goes wrong
      const q = sprite(stampTexture('?!', '#0b0d12', { burstColor: '#ffd23a' }));
      const bang = sprite(stampTexture('!!', '#ffd23a', { burstColor: '#e5352b' }));
      q.visible = bang.visible = false;
      let pop = 0;
      return {
        set(kind, x, y, z, amount, dt) {
          q.visible = kind === '?';
          bang.visible = kind === '!';
          if (kind === '!') {
            pop = Math.min(1, pop + dt * 7);
            const s = 1.0 + Math.sin(pop * Math.PI) * 0.8;
            bang.position.set(x, y + 0.2, z);
            bang.scale.setScalar(1.5 * s);
            bang.material.rotation = -0.18;
          } else {
            pop = 0;
            if (kind === '?') {
              q.position.set(x, y + 0.08, z);
              q.scale.setScalar(0.62 + 0.45 * amount);
              q.material.rotation = 0.15;
              q.material.opacity = 0.55 + 0.45 * amount;
            }
          }
        },
        dispose() {
          q.removeFromParent();
          bang.removeFromParent();
          q.material.dispose();
          bang.material.dispose();
        },
      };
    },
    /**
     * "Someone is noticing you": an arc on the floor round the thief, pointing
     * at the guard responsible and filling as they make up their mind.
     */
    noticeArc() {
      const SEGS = 28;
      const SPAN = 1.0; // radians
      const flat = (geo, color, opacity) => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false }));
        m.renderOrder = 58;
        return m;
      };
      const back = flat(new THREE.RingGeometry(0.98, 1.42, SEGS, 1, -SPAN / 2 - 0.05, SPAN + 0.1), 0x0b0d12, 0.88);
      const fill = flat(new THREE.RingGeometry(1.05, 1.35, SEGS, 1, -SPAN / 2, SPAN), 0xffffff, 1);
      const tip = flat(new THREE.CircleGeometry(0.26, 3), 0xffffff, 1);
      tip.position.x = 1.62;
      const holder = new THREE.Group();
      holder.add(back, fill, tip);
      holder.rotation.order = 'YXZ';
      holder.rotation.x = -Math.PI / 2;
      holder.visible = false;
      group.add(holder);
      const parts = [back, fill, tip];
      const calm = new THREE.Color(0xfff3c4);
      const wary = new THREE.Color(0xffd23a);
      const hot = new THREE.Color(0xe5352b);
      return {
        /** amount 0 hides it; ang is the bearing from the thief to the guard. */
        set(amount, x = 0, z = 0, ang = 0, t = 0) {
          holder.visible = amount > 0.02;
          if (!holder.visible) return;
          holder.position.set(x, 0.08, z);
          holder.rotation.y = -ang;
          const k = Math.min(1, amount);
          // fill outwards from the middle of the arc
          const half = Math.max(1, Math.round((k * SEGS) / 2));
          fill.geometry.setDrawRange((SEGS / 2 - half) * 6, half * 12);
          if (k < 0.4) fill.material.color.copy(calm).lerp(wary, k / 0.4);
          else fill.material.color.copy(wary).lerp(hot, (k - 0.4) / 0.6);
          tip.material.color.copy(fill.material.color);
          holder.scale.setScalar(1 + (k > 0.5 ? Math.sin(t * 18) * 0.05 : 0));
        },
        dispose() {
          holder.removeFromParent();
          for (const p of parts) {
            p.geometry.dispose();
            p.material.dispose();
          }
        },
      };
    },
    burst(x, y, z, color, n = 16) {
      for (let i = 0; i < n; i++) {
        const s = sprite(glow, color);
        s.material.blending = THREE.AdditiveBlending;
        const a = Math.random() * Math.PI * 2;
        const up = 0.6 + Math.random() * 1.6;
        const sp = 0.4 + Math.random() * 1.4;
        live.push({ t: 0, dur: 0.7 + Math.random() * 0.5, tick: (k) => {
          s.position.set(x + Math.cos(a) * sp * k, y + up * k - 1.6 * k * k, z + Math.sin(a) * sp * k);
          s.scale.setScalar(0.22 * (1 - k * 0.6));
          s.material.opacity = 1 - k;
        }, end: () => { s.removeFromParent(); s.material.dispose(); } });
      }
    },
    setPrompt(target, color, t) {
      prompt.visible = !!target;
      if (!target) return;
      prompt.position.set(target.x, 0.07, target.z);
      prompt.material.color.setHex(color);
      const s = (target.r || 0.6) * (1 + Math.sin(t * 6) * 0.08);
      prompt.scale.setScalar(s / 0.6);
      prompt.rotation.z = t * 1.5;
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i];
        p.t += dt;
        const k = Math.min(1, p.t / p.dur);
        p.tick(k);
        if (k >= 1) {
          p.end();
          live.splice(i, 1);
        }
      }
    },
    dispose() {
      for (const p of live) p.end();
      live.length = 0;
      group.removeFromParent();
      ringGeo.dispose();
      prompt.geometry.dispose();
      prompt.material.dispose();
    },
  };
}
