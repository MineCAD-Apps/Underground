// Move the view center so that zoom keeps the same point under the cursor.
// Rebase the orbit without moving any geometry, even after earlier rotations.
export function viewCenterPivot(THREE, group, center) {
  group.updateMatrixWorld(true);
  return { world: center.clone(), local: group.worldToLocal(center.clone()) };
}

// halfHeight is measured on the target plane, in world units, for either camera type.
export function pointerZoomDelta(THREE, camera, rect, clientX, clientY, beforeHalfHeight, afterHalfHeight) {
  if (!(rect.width > 0 && rect.height > 0)) return new THREE.Vector3();
  camera.updateMatrixWorld(true);
  const x = 2 * (clientX - rect.left) / rect.width - 1, y = 1 - 2 * (clientY - rect.top) / rect.height;
  const aspect = camera.isOrthographicCamera ? (camera.right - camera.left) / (camera.top - camera.bottom) : camera.aspect;
  const change = beforeHalfHeight - afterHalfHeight;
  return new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(x * aspect * change)
    .addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), y * change);
}
