export function centeredCadPositions(THREE, mesh, inverseCad) {
  mesh.updateMatrix(); const matrix = new THREE.Matrix4().multiplyMatrices(inverseCad, mesh.matrix);
  const positions = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex(), count = index ? index.count : positions.count;
  const data = new Float32Array(count * 3), p = new THREE.Vector3();
  for (let i = 0; i < count; i++) { p.fromBufferAttribute(positions, index ? index.getX(i) : i).applyMatrix4(matrix); data[i * 3] = p.x; data[i * 3 + 1] = p.y; data[i * 3 + 2] = p.z; }
  return data;
}

export function createViewerPrint({ THREE, container, cadToScene, getZone, getAzimuth, getSurfaceLines, getWeeklyState, getAnnualModels = () => [], getSupplementalModels = () => [], onEnter, resizeMain }) {
  const frame = document.createElement('iframe'); frame.id = 'print-workspace'; frame.title = 'Preparación de impresión MineCAD'; frame.hidden = true;
  container.append(frame); const button = document.getElementById('btn-prepare-print');
  const inverse = cadToScene.clone().invert(); let ready = false, active = false, generation = 0, session = '', lastStyles = '', lastSync = 0;
  const send = data => frame.contentWindow?.postMessage({ type: 'minecad-print-message', data }, location.origin);
  function surfaceMessage() {
    const origin = getZone()?.origin, p = new THREE.Vector3();
    if (!origin) return [];
    return getSurfaceLines().filter(line => line.positions.length >= 6).map((line, n) => {
      const points = []; for (let i = 0; i < line.positions.length; i += 3) { p.fromArray(line.positions, i).add(origin).applyMatrix4(inverse); points.push(p.toArray()); }
      return { id: 'surface-' + n, layer: 'Topo_3DPoly_Superficie_' + line.name, color: line.color, visible: line.visible, closed: false, view: 'both', segments: true, points };
    });
  }
  async function snapshot() {
    if (!active || !ready) return;
    const zone = getZone(), token = ++generation;
    if (!zone?.origin) { send({ type: 'drawing-changed', text: 'Espera a que termine de cargar la mina.' }); return; }
    const models = [...zone.models.filter(m => m.mesh), ...getAnnualModels(), ...getSupplementalModels()], origin = zone.origin.clone().applyMatrix4(inverse);
    session = crypto.randomUUID(); lastStyles = '';
    send({ type: 'begin', session, drawing: zone.name, drawingKey: zone.path, seccionesGeologicas: zone.seccionesGeologicas || null, origin: origin.toArray(), count: models.length });
    for (const model of models) {
      if (token !== generation || zone !== getZone()) return;
      const positions = centeredCadPositions(THREE, model.mesh, inverse), id = model.path;
      send({ type: 'model-begin', session, id, layer: model.displayName, color: model.color, kind: model.category || 'topografia', visible: model.category === 'annual' || model.visible && model.mesh.visible && model.opacity !== 0 });
      for (let i = 0; i < positions.length; i += 36000) send({ type: 'mesh-chunk', session, id, positions: Array.from(positions.subarray(i, i + 36000)) });
      send({ type: 'model-end', session, id, triangles: positions.length / 9 });
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (token !== generation) return;
    send({ type: 'topography-lines', session, lines: surfaceMessage() });
    send({ type: 'end', session, loaded: models.length, errors: [] });
    send({ type: 'cad-section', session, point: origin.toArray(), azimuth: getAzimuth() });
    send({ type: 'weekly-plan-state', state: getWeeklyState() });
  }
  function setActive(value) {
    active = value; frame.hidden = !active; document.body.classList.toggle('print-mode', active);
    button.textContent = active ? 'Volver al visor' : 'Preparar impresión'; button.setAttribute('aria-pressed', String(active));
    if (active) { onEnter(); if (!frame.getAttribute('src')) frame.src = './print/index.html?v=80'; else snapshot(); }
    else generation++;
    resizeMain();
  }
  button.addEventListener('click', () => setActive(!active));
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.type === 'minecad-print-ready') { ready = true; snapshot(); }
    if (event.data?.type === 'minecad-print-refresh') snapshot();
    if (event.data?.type === 'minecad-print-close') setActive(false);
  });
  return { get active() { return active; }, refresh: snapshot, refreshAnnual() { if (active && ready) snapshot(); }, refreshWeekly() { if (active && ready) send({ type: 'weekly-plan-state', state: getWeeklyState() }); },
    loading(name) { generation++; session = ''; if (active && ready) send({ type: 'drawing-changed', text: 'Cargando ' + name + '…' }); },
    syncStyles(timestamp) {
      if (!active || !ready || !session || timestamp - lastSync < 500) return; lastSync = timestamp;
      const zone = getZone(); if (!zone) return;
      const models = [...zone.models.filter(m => m.mesh), ...getAnnualModels(), ...getSupplementalModels()].map(m => ({ id: m.path, layer: m.displayName, color: m.color, visible: m.category === 'annual' || m.visible && m.mesh.visible && m.opacity !== 0 }));
      const key = JSON.stringify([models, getSurfaceLines().map(l => [l.name, l.visible, l.color, l.positions.length])]);
      if (key !== lastStyles) { send({ type: 'styles', session, models }); send({ type: 'topography-lines', session, lines: surfaceMessage() }); lastStyles = key; }
    }
  };
}
