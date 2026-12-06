// Planes are defined in centered mine coordinates, then transformed with the mine.
export function buildSectionPlanes(THREE, { mode, azimuth, point, front, back }, cadToScene, origin) {
  if (mode === 'off' || !origin) return [];
  const normal = mode === 'bank'
    ? new THREE.Vector3(0, 0, 1)
    : new THREE.Vector3(Math.cos(azimuth * Math.PI / 180), -Math.sin(azimuth * Math.PI / 180), 0);
  normal.transformDirection(cadToScene);
  const anchor = new THREE.Vector3(...point).applyMatrix4(cadToScene).sub(origin);
  const coordinate = normal.dot(anchor);
  const planes = [];
  // Keep -back <= signed distance from the reference plane <= front.
  if (front.enabled) planes.push(new THREE.Plane(normal.clone().negate(), coordinate + front.distance));
  if (back.enabled) planes.push(new THREE.Plane(normal.clone(), -coordinate + back.distance));
  return planes;
}

export function moveSectionPoint(mode, azimuth, point, distance) {
  if (mode === 'bank') return [point[0], point[1], point[2] + distance];
  const angle = azimuth * Math.PI / 180;
  return [point[0] + Math.cos(angle) * distance, point[1] - Math.sin(angle) * distance, point[2]];
}

export function createSectionControls(THREE, renderer, sceneGroup, cadToScene, onAlign, onPick, onMove = () => {}) {
  const root = document.getElementById('section-controls');
  const field = name => document.getElementById('section-' + name);
  let origin = null;
  let picking = false;
  let localPlanes = [];
  let worldPlanes = [];
  const state = { mode: 'off', azimuth: 90, point: [0, 0, 0],
    front: { enabled: true, distance: 10 }, back: { enabled: true, distance: 10 } };

  function refresh() {
    localPlanes = buildSectionPlanes(THREE, state, cadToScene, origin);
    worldPlanes = localPlanes.map(plane => plane.clone());
    renderer.clippingPlanes = picking ? [] : worldPlanes;
    const bank = state.mode === 'bank';
    field('transverse').hidden = state.mode !== 'transverse';
    field('bank').hidden = !bank;
    field('limits').hidden = state.mode === 'off';
    field('front-label').textContent = bank ? 'Superior (+Z)' : 'Frontal (lado +)';
    field('back-label').textContent = bank ? 'Inferior (−Z)' : 'Posterior (lado −)';
    field('pick').classList.toggle('active', picking);
    field('pick').setAttribute('aria-pressed', String(picking));
    field('align').disabled = !origin || state.mode === 'off';
    for (const direction of ['previous', 'next']) {
      field(direction).disabled = !origin || state.mode === 'off' || picking;
    }
    field('previous').textContent = bank ? '↓ Bajar' : '− Retroceder';
    field('next').textContent = bank ? '↑ Subir' : '+ Avanzar';
    field('move-help').textContent = bank ? 'Desplaza la cota Z sin cambiar el espesor del banco.'
      : 'Desplaza perpendicularmente la sección hacia el lado + o −, conservando su azimuth.';
    field('status').textContent = picking ? 'Toca o haz clic sobre la mina para ubicar la sección.'
      : !origin ? 'Esperando la geometría de la mina.'
      : state.mode === 'off' ? 'Secciones desactivadas.'
      : !localPlanes.length ? 'Ambos límites desactivados: se muestra toda la mina.'
      : bank ? `Banco en Z ${state.point[2].toFixed(2)}. Límites en metros respecto a esta cota.`
      : 'Lado + a la derecha del azimuth; lado − a la izquierda. Distancias en metros.';
    update();
  }

  function stopPicking() {
    picking = false;
    onPick(false);
  }

  root.addEventListener('input', event => {
    const input = event.target;
    if (input.matches('input[type="number"]')) {
      const valid = input.value.trim() !== '' && Number.isFinite(input.valueAsNumber) && input.validity.valid;
      input.setAttribute('aria-invalid', String(!valid));
      if (!valid) return;
    }
    if (input === field('azimuth')) state.azimuth = ((input.valueAsNumber % 360) + 360) % 360;
    ['x', 'y', 'z'].forEach((axis, index) => {
      if (input === field(axis)) state.point[index] = input.valueAsNumber;
    });
    for (const side of ['front', 'back']) {
      state[side].enabled = field(side + '-on').checked;
      if (input === field(side + '-distance')) state[side].distance = input.valueAsNumber;
      field(side + '-distance').disabled = !state[side].enabled;
    }
    refresh();
  });
  field('mode').addEventListener('change', () => {
    stopPicking();
    state.mode = field('mode').value;
    refresh();
  });
  field('pick').addEventListener('click', () => {
    picking = !picking;
    onPick(picking);
    refresh();
  });
  for (const [name, sign] of [['previous', -1], ['next', 1]]) {
    field(name).addEventListener('click', () => {
      const step = field('step');
      const valid = step.value.trim() !== '' && Number.isFinite(step.valueAsNumber) && step.valueAsNumber > 0;
      step.setAttribute('aria-invalid', String(!valid));
      if (!valid || !origin || state.mode === 'off' || picking) return;
      const oldPoint = new THREE.Vector3(...state.point).applyMatrix4(cadToScene);
      state.point = moveSectionPoint(state.mode, state.azimuth, state.point, sign * step.valueAsNumber);
      ['x', 'y', 'z'].forEach((axis, index) => { field(axis).value = state.point[index].toFixed(3); });
      onMove(new THREE.Vector3(...state.point).applyMatrix4(cadToScene).sub(oldPoint));
      refresh();
    });
  }
  field('align').addEventListener('click', () => {
    stopPicking();
    refresh();
    const normal = state.mode === 'bank' ? new THREE.Vector3(0, 0, 1)
      : new THREE.Vector3(Math.cos(state.azimuth * Math.PI / 180), -Math.sin(state.azimuth * Math.PI / 180), 0);
    onAlign(new THREE.Vector3(...state.point).applyMatrix4(cadToScene).sub(origin),
      normal.transformDirection(cadToScene), state.mode === 'bank');
  });

  function update() {
    for (let i = 0; i < localPlanes.length; i++) worldPlanes[i].copy(localPlanes[i]).applyMatrix4(sceneGroup.matrixWorld);
  }
  function containsWorld(point) {
    return picking || worldPlanes.every(plane => plane.distanceToPoint(point) >= -0.001);
  }
  refresh();
  return {
    update, containsWorld,
    get contourPlanes() { return picking || !field('highlight').checked ? [] : localPlanes; },
    get picking() { return picking; },
    setZone(nextOrigin) {
      stopPicking();
      origin = nextOrigin?.clone() || null;
      state.mode = 'off';
      field('mode').value = 'off';
      if (origin) {
        state.point = origin.clone().applyMatrix4(cadToScene.clone().invert()).toArray();
        ['x', 'y', 'z'].forEach((axis, index) => { field(axis).value = state.point[index].toFixed(3); });
      }
      refresh();
    },
    pick(localPoint) {
      if (!picking || !localPoint || !origin) return false;
      state.point = localPoint.clone().add(origin).applyMatrix4(cadToScene.clone().invert()).toArray();
      ['x', 'y', 'z'].forEach((axis, index) => { field(axis).value = state.point[index].toFixed(3); });
      stopPicking();
      refresh();
      return true;
    }
  };
}
