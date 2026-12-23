export const isTopographyLayer = layer => /^Topo_3DPoly(?:_|$)/i.test(layer);

function clipped(a, b, width, height) {
  const dx = b[0] - a[0], dy = b[1] - a[1]; let lo = 0, hi = 1;
  for (const [p, q] of [[-dx, a[0]], [dx, width - a[0]], [-dy, a[1]], [dy, height - a[1]]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) lo = Math.max(lo, t); else hi = Math.min(hi, t);
    if (lo > hi) return null;
  }
  return [[a[0] + lo * dx, a[1] + lo * dy], [a[0] + hi * dx, a[1] + hi * dy]];
}
export function projectTopography(THREE, lines, camera, width, height, viewId = 'profile') {

  const groups = new Map(), point = new THREE.Vector3();
  for (const line of lines) {
    if (!line.visible || (viewId !== 'profile' && line.view !== 'both')) continue;
    if (!groups.has(line.color)) groups.set(line.color, { color: line.color, segments: [] });
    const segments = groups.get(line.color).segments;
    let first, previous;
    for (const p of line.points) {
      point.set(...p).project(camera);
      const current = [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
      if (previous) { const segment = clipped(previous, current, width, height); if (segment) segments.push(segment); }
      else first = current;
      previous = line.segments && previous ? null : current;
    }
    if (line.closed && previous && first) { const segment = clipped(previous, first, width, height); if (segment) segments.push(segment); }
  }
  return [...groups.values()];
}
export function createTopography({ THREE, getOrigin }) {
  let lines = [], box = new THREE.Box3();
  return {
    clear() { lines = []; box = new THREE.Box3(); },
    setLines(values) {
      if (!Array.isArray(values)) throw Error('Topografía de líneas inválida.');
      const next = [], nextBox = new THREE.Box3(), origin = getOrigin();
      for (const value of values) {
        if (typeof value.layer !== 'string' || !isTopographyLayer(value.layer)) continue;
        if (!Array.isArray(value.points) || value.points.length < 2 || !value.points.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)) || !Number.isInteger(value.color) || value.color < 0 || value.color > 0xffffff || typeof value.visible !== 'boolean' || typeof value.closed !== 'boolean') throw Error('3DPOLY topográfica inválida.');
        const points = value.points.map(p => [p[0] - origin.x, p[2] - origin.z, -(p[1] - origin.y)]);
        if (value.visible) for (const p of points) nextBox.expandByPoint(new THREE.Vector3(...p));
        next.push({ ...value, points });
      }
      lines = next; box = nextBox;
    },
    bounds(viewId = 'profile') { if (viewId === 'profile') return box; const result = new THREE.Box3(); for (const line of lines) if (line.visible && line.view === 'both') for (const p of line.points) result.expandByPoint(new THREE.Vector3(...p)); return result; },
    snapshot() { return lines; },
    count() { return { total: lines.length, visible: lines.filter(l => l.visible).length }; },
    draw(view, ctx, light, monochrome = false, values = lines) {

      ctx.save(); ctx.lineWidth = 1;
      for (const group of projectTopography(THREE, values, view.camera, view.width, view.height, view.id)) {
        const color = monochrome || (light && group.color === 0xffffff) ? 0 : group.color;
        ctx.strokeStyle = '#' + color.toString(16).padStart(6, '0'); ctx.beginPath();
        for (const [a, b] of group.segments) { ctx.moveTo(...a); ctx.lineTo(...b); }
        ctx.stroke();
      }
      ctx.restore();
    }
  };
}
