export function gridGeometry(THREE, id, camera, origin, width, height, spacing) {
  if (!Number.isFinite(spacing) || spacing <= 0) throw Error('La separación debe ser mayor que cero.');
  const inverse = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const pixels = [[0, 0], [width, 0], [width, height], [0, height]];
  const corners = pixels.map(([x, y]) => new THREE.Vector3(x / width * 2 - 1, 1 - y / height * 2, 0)
    .unproject(camera).applyMatrix4(inverse).add(origin));
  const axes = id === 'plan' ? [0, 1] : [2];
  const result = [];
  for (const axis of axes) {
    const values = corners.map(p => p.getComponent(axis));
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
      if (hits.length >= 2) result.push({ axis: ['X', 'Y', 'Z'][axis], value, a: hits[0], b: hits[1] });
    }
  }
  return { lines: result, dense: false };
}

export function gridLabel(line) {
  return line.axis + ' ' + Number(line.value.toFixed(6)).toLocaleString('es-MX', { useGrouping: false, maximumFractionDigits: 6 });
}

export function drawCoordinateGrid(ctx, geometry, width, height, light, monochrome = false) {
  ctx.clearRect(0, 0, width, height);
  if (geometry.dense) {
    ctx.fillStyle = light ? '#222' : '#ddd'; ctx.font = '10px Arial'; ctx.fillText('Aumenta la separación de coordenadas.', 8, height - 8); return;
  }
  ctx.lineWidth = .6; ctx.strokeStyle = monochrome ? '#000' : light ? '#b6bdc5' : '#4c5d70';
  for (const line of geometry.lines) { ctx.beginPath(); ctx.moveTo(...line.a); ctx.lineTo(...line.b); ctx.stroke(); }
  ctx.font = '10px Arial'; const occupied = [];
  for (const line of geometry.lines) {
    const label = gridLabel(line), w = ctx.measureText(label).width + 5;
    const anchor = line.axis === 'X' ? (line.a[1] > line.b[1] ? line.a : line.b) : (line.a[0] < line.b[0] ? line.a : line.b);
    const x = Math.max(2, Math.min(width - w - 2, anchor[0] + 3));
    const y = Math.max(14, Math.min(height - 3, anchor[1] > height / 2 ? anchor[1] - 4 : anchor[1] + 12));
    const rect = { x, y: y - 10, w, h: 12 };
    if (occupied.some(r => rect.x < r.x + r.w && rect.x + rect.w > r.x && rect.y < r.y + r.h && rect.y + rect.h > r.y)) continue;
    occupied.push(rect);
    ctx.fillStyle = light ? '#ffffffed' : '#0d1117e8'; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = monochrome ? '#000' : light ? '#2a3038' : '#d0d9e4'; ctx.fillText(label, x + 2, y);
  }
}
