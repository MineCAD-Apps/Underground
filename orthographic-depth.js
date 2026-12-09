// Orthographic zoom changes the frame size, never the viewing depth.
// Bounds use cached geometry spheres, not a per-frame scan of STL vertices.
export function createOrthographicDepthFitter(THREE) {
  const forward = new THREE.Vector3(), world = new THREE.Vector3();
  return function fitDepth(camera, root, target) {
    camera.getWorldDirection(forward);
    root.updateMatrixWorld(true);
    let minimum = 0, maximum = 0;
    root.traverseVisible(object => {
      const geometry = object.geometry;
      if (!geometry?.getAttribute('position')) return;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const sphere = geometry.boundingSphere;
      if (!sphere || !Number.isFinite(sphere.radius)) return;
      world.copy(sphere.center).applyMatrix4(object.matrixWorld).sub(target);
      const depth = world.dot(forward), radius = sphere.radius * object.matrixWorld.getMaxScaleOnAxis();
      minimum = Math.min(minimum, depth - radius);
      maximum = Math.max(maximum, depth + radius);
    });
    const margin = Math.max(1, (maximum - minimum) * .02);
    const distance = Math.max(1, -minimum + margin);
    camera.position.copy(target).addScaledVector(forward, -distance);
    camera.near = .1;
    camera.far = distance + maximum + margin;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  };
}
