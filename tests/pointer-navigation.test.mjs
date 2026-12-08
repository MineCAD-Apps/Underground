import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pointerZoomDelta } from '../pointer-navigation.js';
const THREE = createRequire(import.meta.url)('../vendor/three.min.js');
for (const perspective of [false, true]) for (const direction of [new THREE.Vector3(.6, .4, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(.9659, 0, -.2588)]) for (const factor of [.1, .9, 1.1, 4]) {
  const rect = { left: 257, top: 48, width: 494, height: 902 }, aspect = rect.width / rect.height, distance = 1200;
  const center = new THREE.Vector3(17, -3, 20), normal = direction.clone().normalize();
  const before = perspective ? distance * Math.tan(Math.PI / 8) : 100;
  const camera = perspective ? new THREE.PerspectiveCamera(45, aspect, .1, 100000) : new THREE.OrthographicCamera(-before * aspect, before * aspect, before, -before, .1, 100000);
  camera.up.copy(normal.y > .99 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0)); camera.position.copy(center).addScaledVector(normal, distance); camera.lookAt(center); camera.updateMatrixWorld(true);
  for (const ndc of [[-.8, .7], [.5, -.6], [0, 0]]) {
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(...ndc), camera);
    const anchor = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, center), new THREE.Vector3());
    const x = rect.left + (ndc[0] + 1) / 2 * rect.width, y = rect.top + (1 - ndc[1]) / 2 * rect.height;
    const delta = pointerZoomDelta(THREE, camera, rect, x, y, before, before * factor), next = camera.clone();
    const nextCenter = center.clone().add(delta); next.position.copy(nextCenter).addScaledVector(normal, perspective ? distance * factor : distance); next.lookAt(nextCenter);
    if (!perspective) Object.assign(next, { left: -before * factor * aspect, right: before * factor * aspect, top: before * factor, bottom: -before * factor });
    next.updateProjectionMatrix(); next.updateMatrixWorld(true); const projected = anchor.clone().project(next);
    assert(Math.abs(projected.x - ndc[0]) < 1e-7 && Math.abs(projected.y - ndc[1]) < 1e-7, 'Cursor anchor drift');
  }
}
console.log('PASS: zoom al puntero sin deriva en planta, longitudinal, sección y perspectiva, con viewport desplazado.');
