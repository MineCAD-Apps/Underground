export function defaultMineAzimuth(name) {
  const key = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return key.includes('unificacion') ? 345 : 90;
}
export function referenceAxes(THREE, azimuth, bank) {
  const a = azimuth * Math.PI / 180;
  return bank ? { normal: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), up: new THREE.Vector3(0, 1, 0) }
    : { normal: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)) };
}
export function sectionReferenceLine(THREE, state, cadToScene, origin, extent, azimuth) {
  const point = new THREE.Vector3(...state.point).applyMatrix4(cadToScene).sub(origin);
  const angle = (state.mode === 'bank' ? azimuth : state.azimuth) * Math.PI / 180;
  const direction = new THREE.Vector3(Math.sin(angle), Math.cos(angle), 0).transformDirection(cadToScene);
  return [point.clone().addScaledVector(direction, -extent), point.clone().addScaledVector(direction, extent)];
}
