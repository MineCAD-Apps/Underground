import { createOrthographicDepthFitter } from './orthographic-depth.js?v=36';
import { referenceAxes, sectionReferenceLine } from './view-layout.js?v=24';
import { pointerZoomDelta } from './pointer-navigation.js?v=25';

export function createSectionDualView({ THREE, container, scene, sceneGroup, cadToScene, getZone, getAzimuth, getExtraModels = () => [], resizeMain, onState, onPick }) {
  const pane = document.createElement('div'); pane.id = 'section-reference'; pane.hidden = true;
  const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setClearColor(0xedf3f8);
  const caption = document.createElement('span'); caption.className = 'split-caption';
  const rightCaption = document.createElement('span'); rightCaption.id = 'section-result-caption'; rightCaption.className = 'split-caption'; rightCaption.hidden = true;
  pane.append(renderer.domElement, caption); container.append(pane, rightCaption);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 1000000);
  const fitDepth = createOrthographicDepthFitter(THREE);
  const center = new THREE.Vector3(); let halfHeight = 100, state = { mode: 'off', point: [0, 0, 0], azimuth: 90 }, lastMode = '', lastZone = null, picking = false;
  const guideScene = new THREE.Scene(), guideGeometry = new THREE.BufferGeometry();
  guideGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const guide = new THREE.Line(guideGeometry, new THREE.LineBasicMaterial({ color: 0xffdc42, depthTest: false, depthWrite: false })); guideScene.add(guide);
  function fit() {
    const zone = getZone(), box = new THREE.Box3();
    for (const model of [...(zone?.models || []), ...getExtraModels()]) if (model.mesh && model.visible) box.expandByObject(model.mesh);
    if (box.isEmpty()) return;
    box.getCenter(center);
    const axes = referenceAxes(THREE, getAzimuth(), state.mode === 'bank'), right = axes.up.clone().cross(axes.normal).normalize();
    const aspect = Math.max(.01, container.clientWidth / 2 / Math.max(1, container.clientHeight)); let w = 0, h = 0;
    const point = new THREE.Vector3();
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      point.set(x, y, z).sub(center); w = Math.max(w, Math.abs(point.dot(right))); h = Math.max(h, Math.abs(point.dot(axes.up)));
    }
    halfHeight = Math.max(h, w / aspect, 1) * 1.1;
  }
  function resize() {
    const width = Math.max(1, container.clientWidth / 2), height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false); camera.left = -halfHeight * width / height; camera.right = -camera.left; camera.top = halfHeight; camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
  }
  const pointers = new Map(); let pinch = null, start = null;
  const pinchState = () => { const [a, b] = [...pointers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  function pan(dx, dy) {
    const scale = 2 * halfHeight / Math.max(1, pane.clientHeight);
    center.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), -dx * scale).addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy * scale);
  }
  function zoomAt(x, y, factor) {
    const before = halfHeight, after = Math.max(.01, Math.min(1e7, before * factor));
    center.add(pointerZoomDelta(THREE, camera, renderer.domElement.getBoundingClientRect(), x, y, before, after)); halfHeight = after;
  }
  pane.addEventListener('pointerdown', event => {
    if (![0, 1].includes(event.button)) return; event.preventDefault(); pane.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY }); start = { x: event.clientX, y: event.clientY, moved: false, button: event.button };
    if (pointers.size === 2) { pinch = pinchState(); start.moved = true; }
  });
  pane.addEventListener('pointermove', event => {
    const old = pointers.get(event.pointerId); if (!old) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) start.moved = true;
    if (pointers.size === 2) { const next = pinchState(); if (pinch?.d && next.d) zoomAt(pinch.x, pinch.y, pinch.d / next.d); if (pinch) pan(next.x - pinch.x, next.y - pinch.y); pinch = next; }
    else if (!picking) pan(event.clientX - old.x, event.clientY - old.y);
    halfHeight = Math.max(.01, Math.min(1e7, halfHeight));
  });
  const end = event => {
    if (event.type === 'pointerup' && picking && start && start.button === 0 && !start.moved && pointers.has(event.pointerId) && pointers.size === 1) {
      const rect = renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2), camera);
      let hit;
      if (state.mode === 'bank') {
        // The longitudinal reference shows the whole mine, without section clipping.
        const meshes = [...(getZone()?.models || []), ...getExtraModels()].filter(model => model.visible && model.mesh).map(model => model.mesh);
        const visible = object => { for (let node = object; node; node = node.parent) if (!node.visible) return false; return true; };
        hit = ray.intersectObjects(meshes, true).find(intersection => visible(intersection.object))?.point;
      } else {
        const normal = new THREE.Vector3(0, 0, 1).transformDirection(cadToScene).transformDirection(sceneGroup.matrixWorld);
        const anchor = sceneGroup.localToWorld(new THREE.Vector3(...state.point).applyMatrix4(cadToScene).sub(getZone().origin));
        hit = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, anchor), new THREE.Vector3());
      }
      if (hit) onPick(sceneGroup.worldToLocal(hit));
    }
    pointers.delete(event.pointerId); pinch = null;
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pane.addEventListener(type, end);
  pane.addEventListener('wheel', event => { event.preventDefault(); event.stopPropagation(); zoomAt(event.clientX, event.clientY, event.deltaY > 0 ? 1.1 : .9); }, { passive: false });
  pane.addEventListener('contextmenu', event => event.preventDefault());
  pane.addEventListener('dblclick', fit);
  return {
    get active() { return state.mode !== 'off'; },
    setState(next, isPicking) {
      state = next; picking = isPicking; const active = state.mode !== 'off';
      pane.hidden = rightCaption.hidden = !active; container.classList.toggle('has-section-split', active);
      pane.style.cursor = picking ? 'crosshair' : 'grab';
      caption.textContent = (state.mode === 'bank' ? 'Longitudinal' : 'Planta') + ' · Azimuth ' + getAzimuth() + '° · Doble clic: encuadrar';
      rightCaption.textContent = state.mode === 'bank' ? 'Sección por banco · Z ' + state.point[2].toFixed(2) : 'Sección transversal · Azimuth ' + state.azimuth + '°';
      resizeMain(); onState(state, picking);
      if (state.mode !== lastMode || getZone() !== lastZone) { sceneGroup.updateMatrixWorld(true); fit(); lastMode = state.mode; lastZone = getZone(); }
    },
    render() {
      if (state.mode === 'off' || !getZone()?.origin) return;
      resize(); const axes = referenceAxes(THREE, getAzimuth(), state.mode === 'bank');
      camera.up.copy(axes.up); camera.position.copy(center).addScaledVector(axes.normal, Math.max(1000, halfHeight * 10)); camera.lookAt(center); camera.updateMatrixWorld(true);
      fitDepth(camera, sceneGroup, center);
      renderer.clippingPlanes = []; renderer.render(scene, camera);
      const points = sectionReferenceLine(THREE, state, cadToScene, getZone().origin, halfHeight * 100, getAzimuth());
      // This is a reference overlay: keep its projected position, but place it
      // on the camera's target plane so elevation cannot clip the guide away.
      for (const point of points) {
        point.applyMatrix4(sceneGroup.matrixWorld);
        point.addScaledVector(axes.normal, center.clone().sub(point).dot(axes.normal));
      }
      const attribute = guideGeometry.getAttribute('position'); points.forEach((point, i) => attribute.setXYZ(i, point.x, point.y, point.z)); attribute.needsUpdate = true; guideGeometry.computeBoundingSphere(); const clear = renderer.autoClear; renderer.autoClear = false; renderer.clearDepth(); renderer.render(guideScene, camera); renderer.autoClear = clear;
    }
  };
}
