import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { defaultMineAzimuth, referenceAxes, sectionReferenceLine } from '../view-layout.js';
import { centeredCadPositions } from '../viewer-print.js';
const THREE = createRequire(import.meta.url)('../vendor/three.min.js');
assert.equal(defaultMineAzimuth('Unificación'), 345); assert.equal(defaultMineAzimuth('Unificacion'), 345); assert.equal(defaultMineAzimuth('Santa-María'), 90);
const transform = new THREE.Matrix4().makeRotationX(-Math.PI / 2), origin = new THREE.Vector3(428800, 2984000, 1790).applyMatrix4(transform);
for (const azimuth of [90, 345]) {
  for (const mode of ['transverse', 'bank']) {
    const state = { mode, azimuth: 40, point: [428810, 2984010, 1800] };
    const [a, b] = sectionReferenceLine(THREE, state, transform, origin, 1000, azimuth), axes = referenceAxes(THREE, azimuth, mode === 'bank');
    assert(Math.abs(axes.normal.dot(axes.up)) < 1e-8);
    const normal = (mode === 'bank' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(Math.cos(40 * Math.PI / 180), -Math.sin(40 * Math.PI / 180), 0)).transformDirection(transform);
    assert(Math.abs(b.clone().sub(a).dot(normal)) < 1e-7);
    if (mode === 'bank') assert(Math.abs(a.y - 10) < 1e-7 && Math.abs(b.y - 10) < 1e-7);
  }
}
const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([428800, 2984000, 1790, 428810, 2984000, 1790, 428800, 2984010, 1790], 3));
geometry.applyMatrix4(transform); const mesh = new THREE.Mesh(geometry); mesh.position.copy(origin).negate();
const positions = centeredCadPositions(THREE, mesh, transform.clone().invert());
assert.deepEqual([...positions].map(n => Math.abs(n) < 1e-6 ? 0 : n), [0, 0, 0, 10, 0, 0, 0, 10, 0]);
console.log('PASS: azimuth por mina, referencia de sección/banco y transferencia CAD centrada sin doble giro.');
