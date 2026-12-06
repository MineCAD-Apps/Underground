// Intersect the original triangles, before screen projection or mine rotation.
export function intersectSection(THREE, geometry, matrix, plane) {
  const positions = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const count = index ? index.count : positions.count;
  const points = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const distances = [0, 0, 0];
  const hits = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const candidate = new THREE.Vector3();
  const result = [];
  const epsilon = 1e-6;
  for (let i = 0; i + 2 < count; i += 3) {
    for (let j = 0; j < 3; j++) {
      points[j].fromBufferAttribute(positions, index ? index.getX(i + j) : i + j).applyMatrix4(matrix);
      distances[j] = plane.distanceToPoint(points[j]);
    }
    if (distances.every(d => d > epsilon) || distances.every(d => d < -epsilon)) continue;
    // Coplanar faces have no unique cut contour; adjacent crossing faces supply its edges.
    if (distances.every(d => Math.abs(d) <= epsilon)) continue;
    let n = 0;
    const add = point => {
      for (let h = 0; h < n; h++) if (hits[h].distanceToSquared(point) < epsilon * epsilon) return;
      if (n < 3) hits[n++].copy(point);
    };
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3;
      if (Math.abs(distances[j]) <= epsilon) add(points[j]);
      if (distances[j] * distances[k] < 0) {
        candidate.copy(points[j]).lerp(points[k], distances[j] / (distances[j] - distances[k]));
        add(candidate);
      }
    }
    if (n === 2 && hits[0].distanceToSquared(hits[1]) > epsilon * epsilon) {
      result.push(hits[0].x, hits[0].y, hits[0].z, hits[1].x, hits[1].y, hits[1].z);
    }
  }
  return result;
}

export function createSectionContours(THREE, renderer, sceneGroup) {
  const overlay = new THREE.Scene();
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  overlay.add(group);
  let lastKey = '';
  const viewport = new THREE.Vector2();
  function clear() {
    for (const line of group.children.slice()) {
      group.remove(line);
      line.geometry.dispose();
      line.material.dispose();
    }
  }
  return {
    render(camera, models, planes) {
      const visible = models.filter(m => m.mesh && m.visible && m.mesh.visible && m.opacity !== 0);
      const key = planes.map(p => p.normal.toArray().join(',') + ':' + p.constant).join('|') + ';' +
        visible.map(m => m.mesh.uuid + ':' + m.mesh.material.color.getHex()).join('|');
      if (key !== lastKey) {
        lastKey = key;
        clear();
        if (planes.length) for (const model of visible) {
          model.mesh.updateMatrix();
          const positions = [];
          for (let i = 0; i < planes.length; i++) {
            // At zero thickness the two boundaries coincide; draw the contour once.
            if (i && Math.abs(planes[0].constant + planes[i].constant) < 1e-7) continue;
            const cut = intersectSection(THREE, model.mesh.geometry, model.mesh.matrix, planes[i]);
            for (let n = 0; n < cut.length; n++) positions.push(cut[n]);
          }
          if (!positions.length) continue;
          const material = new THREE.LineMaterial({ color: model.mesh.material.color.getHex(), linewidth: 2.5,
            depthTest: false, depthWrite: false, transparent: false, opacity: 1 });
          const line = new THREE.LineSegments2(new THREE.LineSegmentsGeometry().setPositions(positions), material);
          line.frustumCulled = false;
          group.add(line);
        }
      }
      if (!group.children.length || !planes.length) return;
      group.matrix.copy(sceneGroup.matrixWorld);
      renderer.getSize(viewport);
      for (const line of group.children) line.material.resolution.copy(viewport);
      // A separate pass keeps exact boundary lines from being clipped numerically.
      const clipping = renderer.clippingPlanes, autoClear = renderer.autoClear;
      try {
        renderer.clippingPlanes = [];
        renderer.autoClear = false;
        renderer.render(overlay, camera);
      } finally {
        renderer.clippingPlanes = clipping;
        renderer.autoClear = autoClear;
      }
    }
  };
}
