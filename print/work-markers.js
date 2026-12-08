import { workKey } from './mining-geometry.js';

export function workLegendEntries(works = []) {
  return works.map(work => ({ number: work.number, text: work.name, color: 0x222222 }));
}
export function combineWorkLegend(legend, works = []) {
  const names = new Set(works.map(work => workKey(work.name)));
  return [...legend.filter(item => item.hatch), ...workLegendEntries(works), ...legend.filter(item => !item.hatch && !names.has(workKey(item.text)))];
}
export function circleTouchesPolygon(center, radius, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i];
    if ((a[1] > center[1]) !== (b[1] > center[1]) && center[0] < (b[0] - a[0]) * (center[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((center[0] - a[0]) * dx + (center[1] - a[1]) * dy) / length)) : 0;
    if (Math.hypot(center[0] - a[0] - t * dx, center[1] - a[1] - t * dy) <= radius) return true;
  }
  return inside;
}
// Positions are in output pixels or millimetres. Callouts prefer the upper right, outside all planned works.
export function layoutWorkMarkers(THREE, works, camera, origin, width, height, { radius = 6.75, gap = 2, elevation = 'floor', viewId = 'plan', obstacles = [] } = {}) {
  if (viewId !== 'plan') return [];
  const placed = [], point = new THREE.Vector3();
  if (width < radius * 2 || height < radius * 2) return placed;
  for (const work of works || []) {
    point.set(...work.point); if (elevation !== 'center') point.z += work.height / 2;
    point.sub(origin); point.set(point.x, point.z, -point.y).project(camera);
    const anchor = [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
    if (anchor[0] < 0 || anchor[0] > width || anchor[1] < 0 || anchor[1] > height) continue;
    const clamp = (x, y) => [Math.max(radius, Math.min(width - radius, x)), Math.max(radius, Math.min(height - radius, y))];
    const clear = p => Math.hypot(p[0] - anchor[0], p[1] - anchor[1]) >= radius * 2 + gap && placed.every(item => Math.hypot(p[0] - item.x, p[1] - item.y) >= radius * 2 + gap) && obstacles.every(poly => !circleTouchesPolygon(p, radius + gap, poly));
    const offset = radius * 2 + gap * 2;
    let position = clamp(anchor[0] + offset, anchor[1] - offset);
    if (!clear(position)) {
      let found = null;
      const step = radius * 2 + gap;
      for (let ring = 1; ring <= 8 && !found; ring++) for (let i = 0; i < 16; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / 8;
        const candidate = clamp(anchor[0] + Math.cos(angle) * step * ring, anchor[1] + Math.sin(angle) * step * ring);
        if (clear(candidate)) { found = candidate; break; }
      }
      if (!found) {
        let distance = Infinity;
        for (let y = radius; y <= height - radius; y += step) for (let x = radius; x <= width - radius; x += step) {
          const d = Math.hypot(x - anchor[0], y - anchor[1]);
          if (d < distance && clear([x, y])) { found = [x, y]; distance = d; }
        }
      }
      if (found) position = found;
      else continue;
    }
    const distance = Math.hypot(position[0] - anchor[0], position[1] - anchor[1]);
    const leader = distance > radius * 1.2 ? [anchor, position.map((v, i) => v + (anchor[i] - v) * radius / distance)] : null;
    placed.push({ number: work.number, name: work.name, x: position[0], y: position[1], radius, anchor, leader });
  }
  return placed;
}
export function drawWorkMarkers(ctx, markers, light = false, monochrome = false) {
  ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineWidth = .8; ctx.strokeStyle = ctx.fillStyle = monochrome ? '#000000' : light ? '#20252b' : '#e3e9ef';
  // Leaders first, so they never cross the interior of another numbered circle.
  for (const marker of markers) if (marker.leader) {
    ctx.beginPath(); ctx.moveTo(...marker.leader[0]); ctx.lineTo(...marker.leader[1]); ctx.stroke();
    ctx.beginPath(); ctx.arc(...marker.anchor, .8, 0, Math.PI * 2); ctx.fill();
  }
  for (const marker of markers) {
    ctx.beginPath(); ctx.arc(marker.x, marker.y, marker.radius, 0, Math.PI * 2); ctx.stroke();
    ctx.font = 'bold ' + Math.min(8.75, marker.radius * 2 / (String(marker.number).length * .65 + .8)) + 'px Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(marker.number), marker.x, marker.y + .5);
  }
  ctx.restore();
}
