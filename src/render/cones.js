// Guard torchlight: a soft pool of light on the floor in front of each guard,
// clipped by the same grid raycast the detection logic uses. It shows where a
// guard is looking and where cover throws a safe shadow. It deliberately has no
// edge: guards see well past the light, so there is no line to stand just
// outside of.

import * as THREE from 'three';
import { castRay } from '../core/grid.js';

const RAYS = 64;
const CALM = new THREE.Color(0xbfeaff);
const WARY = new THREE.Color(0xffd23a);
const HOT = new THREE.Color(0xe5352b);
const BASE_OPACITY = 0.4;

const VERT = `
attribute vec2 aBeam;
varying vec2 vBeam;
varying vec3 vWorld;
void main() {
  vBeam = aBeam;
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
// vBeam = (metres from the guard / beam length, how far round: -1..1), both
// scaled by distance so they interpolate cleanly across the fan's triangles.
const FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vBeam;
varying vec3 vWorld;
void main() {
  float d = vBeam.x;
  float side = abs(vBeam.y) / max(d, 0.001);
  float fall = pow(max(0.0, 1.0 - d), 1.25);
  float feather = 1.0 - smoothstep(0.45, 1.0, side);
  float light = fall * feather;
  // halftone dots shrink away as the light runs out
  vec2 cell = fract(vWorld.xz * 2.6) - 0.5;
  float dots = 1.0 - smoothstep(-0.05, 0.05, length(cell) - 0.46 * sqrt(light));
  gl_FragColor = vec4(uColor * 1.05, min(0.85, uOpacity * (light * 1.15 + dots * light * 0.75)));
}`;

export function createCone(parent) {
  const pos = new Float32Array((RAYS + 2) * 3);
  const beam = new Float32Array((RAYS + 2) * 2);
  const idx = [];
  for (let i = 0; i < RAYS; i++) idx.push(0, i + 2, i + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aBeam', new THREE.BufferAttribute(beam, 2));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uColor: { value: new THREE.Color() }, uOpacity: { value: BASE_OPACITY } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  parent.add(mesh);
  const color = mat.uniforms.uColor.value;

  return {
    /** meter: 0..1 detection, alert: true once spotted. */
    update(room, pose, vis, meter, alert) {
      const half = vis.half * 1.15; // the feathered rim is all but invisible
      pos.set([pose.x, 0.05, pose.z]);
      for (let i = 0; i <= RAYS; i++) {
        const side = (2 * i) / RAYS - 1;
        const a = pose.ang + side * half;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const d = castRay(room, pose.x, pose.z, dx, dz, vis.range, true);
        pos.set([pose.x + dx * d, 0.05, pose.z + dz * d], (i + 1) * 3);
        beam.set([d / vis.range, (side * d) / vis.range], (i + 1) * 2);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aBeam.needsUpdate = true;

      if (alert) color.copy(HOT);
      else if (meter < 0.5) color.copy(CALM).lerp(WARY, meter * 2);
      else color.copy(WARY).lerp(HOT, (meter - 0.5) * 2);
      mat.uniforms.uOpacity.value = BASE_OPACITY * (1 + meter * 0.9);
    },
    setVisible(v) {
      mesh.visible = v;
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}
