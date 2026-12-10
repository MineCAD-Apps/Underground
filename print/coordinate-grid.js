export function gridGeometry(THREE, id, camera, origin, width, height, spacing, sections = null) {
  if (!Number.isFinite(spacing) || spacing <= 0) throw Error('La separación debe ser mayor que cero.');
  const inverse = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const pixels = [[0, 0], [width, 0], [width, height], [0, height]];
  const corners = pixels.map(([x, y]) => new THREE.Vector3(x / width * 2 - 1, 1 - y / height * 2, 0)
    .unproject(camera).applyMatrix4(inverse).add(origin));
  let normal = null;
  if (id === 'plan' && sections) {
    const { start, end, positiveDirection = [1, 1] } = sections;
    if (![start, end, positiveDirection].every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) throw Error('Referencia de secciones geológicas inválida.');
    const dx = end[0] - start[0], dy = end[1] - start[1], length = Math.hypot(dx, dy);
    if (length < 1e-8) throw Error('La sección cero necesita dos puntos diferentes.');
    normal = [-dy / length, dx / length];
    if (normal[0] * positiveDirection[0] + normal[1] * positiveDirection[1] < 0) normal = normal.map(v => -v);
  }
  const axes = normal ? ['S'] : id === 'plan' ? [0, 1] : [2];
  const result = [];
  for (const axis of axes) {
    const values = corners.map(p => normal ? (p.x - sections.start[0]) * normal[0] + (p.y - sections.start[1]) * normal[1] : p.getComponent(axis));
    const min = Math.min(...values), max = Math.max(...values);
    const first = Math.ceil((min - 1e-7) / spacing), last = Math.floor((max + 1e-7) / spacing);
    if (last - first > 200) return { lines: [], dense: true };
    for (let tick = first; tick <= last; tick++) {
      const value = tick * spacing, hits = [];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4, a = values[i], b = values[j];
        if (Math.abs(b - a) < 1e-10) continue;
        const t = (value - a) / (b - a);
        if (t < -1e-7 || t > 1 + 1e-7) continue;
        const p = [pixels[i][0] + t * (pixels[j][0] - pixels[i][0]), pixels[i][1] + t * (pixels[j][1] - pixels[i][1])];
        if (!hits.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-4)) hits.push(p);
      }
      if (hits.length >= 2) result.push({ axis: normal ? 'S' : ['X', 'Y', 'Z'][axis], value, a: hits[0], b: hits[1] });
    }
  }
  return { lines: result, dense: false };
}

export function gridForView(THREE, view, origin) {
  const g = view.grid, mode = g.sectionDefinition && view.id === 'plan' ? g.mode || 'xy' : 'xy';
  const geometries = [];
  if (mode !== 'sections') geometries.push(gridGeometry(THREE, view.id, view.camera, origin, view.width, view.height, g.spacing));
  if (mode !== 'xy') geometries.push(gridGeometry(THREE, view.id, view.camera, origin, view.width, view.height, g.sectionSpacing, g.sectionDefinition));
  return { lines: geometries.flatMap(g => g.lines), dense: geometries.some(g => g.dense) };
}
export function gridLabelAnchors(line) {
  if (line.axis === 'S') return [line.a, line.b];
  return [line.axis === 'X' ? (line.a[1] > line.b[1] ? line.a : line.b) : (line.a[0] < line.b[0] ? line.a : line.b)];
}
export function gridLabel(line) {
  if (line.axis === 'S') {
    const value = Math.round(Math.abs(line.value) * 1000) / 1000, kilometres = Math.floor(value / 1000);
    const metres = Number((value % 1000).toFixed(3)).toString().split('.');
    return kilometres + (line.value < -0.0005 ? '-' : '+') + metres[0].padStart(3, '0') + (metres[1] ? '.' + metres[1] : '');
  }
  return line.axis + ' ' + Number(line.value.toFixed(6)).toLocaleString('es-MX', { useGrouping: false, maximumFractionDigits: 6 });
}

export function drawCoordinateGrid(ctx, geometry, width, height, light, monochrome = false) {
  ctx.clearRect(0, 0, width, height);
  if (geometry.dense) {
    ctx.fillStyle = light ? '#222' : '#ddd'; ctx.font = '10px Arial'; ctx.fillText('Aumenta la separación de la retícula.', 8, height - 8); return;
  }
  ctx.lineWidth = .6; ctx.strokeStyle = monochrome ? '#000' : light ? '#b6bdc5' : '#4c5d70';
  for (const line of geometry.lines) { ctx.beginPath(); ctx.moveTo(...line.a); ctx.lineTo(...line.b); ctx.stroke(); }
  ctx.font = '10px Arial'; const occupied = [];
  for (const line of geometry.lines) for (const anchor of gridLabelAnchors(line)) {
    const label = gridLabel(line), w = ctx.measureText(label).width + 5;
    const x = Math.max(2, Math.min(width - w - 2, anchor[0] + 3));
    const y = Math.max(14, Math.min(height - 3, anchor[1] > height / 2 ? anchor[1] - 4 : anchor[1] + 12));
    const rect = { x, y: y - 10, w, h: 12 };
    if (occupied.some(r => rect.x < r.x + r.w && rect.x + rect.w > r.x && rect.y < r.y + r.h && rect.y + rect.h > r.y)) continue;
    occupied.push(rect);
    ctx.fillStyle = light ? '#ffffffed' : '#0d1117e8'; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = monochrome ? '#000' : light ? '#2a3038' : '#d0d9e4'; ctx.fillText(label, x + 2, y);
  }
}
