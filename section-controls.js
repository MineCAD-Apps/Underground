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

// Recursive timeouts avoid queued steps if contour rebuilding takes longer than a tick.
export function bindSectionRepeat(button, move, onStart = () => {}) {
  let timer = null;
  let pointer = null;
  function stop() {
    clearTimeout(timer);
    timer = null;
    pointer = null;
  }
  function repeat() {
    if (pointer === null || button.disabled || document.hidden || move() === false) {
      stop();
      return;
    }
    timer = setTimeout(repeat, 100);
  }
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.isPrimary === false || button.disabled) return;
    event.preventDefault();
    onStart();
    stop();
    pointer = event.pointerId;
    button.focus({ preventScroll: true });
    button.setPointerCapture(event.pointerId);
    if (move() === false) { stop(); return; }
    timer = setTimeout(repeat, 350);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) {
    button.addEventListener(type, stop);
  }
  // Pointer presses already performed their first step. Preserve keyboard/AT activation.
  button.addEventListener('click', event => {
    if (event.detail === 0 && !button.disabled) { onStart(); move(); }
  });
  button.addEventListener('contextmenu', event => event.preventDefault());
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', stop);
  return stop;
}

export function createSectionControls(THREE, renderer, sceneGroup, cadToScene, onAlign, onPick, onMove = () => {}, onChange = () => {}) {
  const root = document.getElementById('section-controls');
  const field = name => document.getElementById('section-' + name);
  let origin = null;
  let picking = false;
  let localPlanes = [];
  let worldPlanes = [];
  const movementStops = [];
  const stopMovement = () => movementStops.forEach(stop => stop());
  const state = { mode: 'off', azimuth: 90, point: [0, 0, 0],
    front: { enabled: true, distance: 0.1 }, back: { enabled: true, distance: 0.1 } };

  function refresh() {
    localPlanes = buildSectionPlanes(THREE, state, cadToScene, origin);
    worldPlanes = localPlanes.map(plane => plane.clone());
    renderer.clippingPlanes = worldPlanes;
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
    field('status').textContent = picking ? 'Toca o haz clic en la ventana de planta de la izquierda para ubicar la sección.'
      : !origin ? 'Esperando la geometría de la mina.'
      : state.mode === 'off' ? 'Secciones desactivadas.'
      : !localPlanes.length ? 'Ambos límites desactivados: se muestra toda la mina.'
      : bank ? `Banco en Z ${state.point[2].toFixed(2)}. Límites en metros respecto a esta cota.`
      : 'Lado + a la derecha del azimuth; lado − a la izquierda. Distancias en metros.';
    update();
    onChange({ ...state, point: [...state.point] }, picking);
  }

  function stopPicking() {
    picking = false;
    onPick(false);
  }

  root.addEventListener('input', event => {
    stopMovement();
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
    stopMovement();
    stopPicking();
    state.mode = field('mode').value;
    refresh();
  });
  field('pick').addEventListener('click', () => {
    stopMovement();
    picking = !picking;
    onPick(picking);
    refresh();
  });
  for (const [name, sign] of [['previous', -1], ['next', 1]]) {
    movementStops.push(bindSectionRepeat(field(name), () => {
      const step = field('step');
      const valid = step.value.trim() !== '' && Number.isFinite(step.valueAsNumber) && step.valueAsNumber > 0;
      step.setAttribute('aria-invalid', String(!valid));
      if (!valid || !origin || state.mode === 'off' || picking) return false;
      const oldPoint = new THREE.Vector3(...state.point).applyMatrix4(cadToScene);
      state.point = moveSectionPoint(state.mode, state.azimuth, state.point, sign * step.valueAsNumber);
      ['x', 'y', 'z'].forEach((axis, index) => { field(axis).value = state.point[index].toFixed(3); });
      onMove(new THREE.Vector3(...state.point).applyMatrix4(cadToScene).sub(oldPoint));
      refresh();
      return true;
    }, stopMovement));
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
    return worldPlanes.every(plane => plane.distanceToPoint(point) >= -0.001);
  }
  refresh();
  return {
    update, containsWorld,
    get state() { return { ...state, point: [...state.point] }; },
    setMode(mode) { stopMovement(); stopPicking(); state.mode = mode; field('mode').value = mode; refresh(); },
    get contourPlanes() { return !field('highlight').checked ? [] : localPlanes; },
    get picking() { return picking; },
    setZone(nextOrigin, azimuth = 90) {
      stopMovement();
      stopPicking();
      origin = nextOrigin?.clone() || null;
      state.mode = 'off';
      state.azimuth = azimuth; field('azimuth').value = azimuth;
      for (const side of ['front', 'back']) {
        state[side] = { enabled: true, distance: .1 }; field(side + '-on').checked = true;
        field(side + '-distance').value = '.1'; field(side + '-distance').disabled = false;
      }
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
