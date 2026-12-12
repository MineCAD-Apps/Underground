import { weeklyGrayPalette, grayHex } from './weekly-grayscale.js';
export const WEEK_COLORS = [0x15b8e8, 0xef9b24, 0xa967dd, 0x32b879, 0xed5977, 0xb9aa38];
export const workKey = name => String(name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
const addDays = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
const displayDate = date => { const [year, month, day] = date.split('-'); return day + '/' + month + '/' + year.slice(-2); };
export const weekLabel = (week, end) => displayDate(week) + ' - ' + displayDate(end || addDays(week, 6));
export function expandFlexiblePlan(weeks, year) {
  if (!Number.isInteger(year) || year < 1900 || year > 2199) throw Error('Indica el año inicial del formato flexible (1900–2199).');
  const days = [], periods = [];
  const date = (y, m, d) => {
    const value = new Date(Date.UTC(y, m - 1, d));
    if (value.getUTCFullYear() !== y || value.getUTCMonth() !== m - 1 || value.getUTCDate() !== d) throw Error('El período contiene un día inválido para el año seleccionado.');
    return value.toISOString().slice(0, 10);
  };
  for (const item of weeks) {
    const y = year + item.yearOffset, month = y + '-' + String(item.month).padStart(2, '0');
    const start = date(y, item.month, item.startDay), rollover = item.endDay < item.startDay;
    const next = rollover ? item.month % 12 + 1 : item.month;
    const end = date(y + (rollover && item.month === 12 ? 1 : 0), next, item.endDay);
    if ((Date.parse(end) - Date.parse(start)) / 86400000 > 13) throw Error('Período semanal mayor a 14 días. Revisa el encabezado.');
    periods.push({ month, week: start, end });
    for (const work of item.advances) days.push({ ...work, date: start, week: start, end, month });
  }
  return { days, periods };
}
export function monthTitle(month) {
  return new Date(month + '-01T12:00:00Z').toLocaleDateString('es-MX', { year: 'numeric', month: 'long', timeZone: 'UTC' });
}
const length = (a, b) => Math.hypot(...a.map((x, i) => b[i] - x));
export const lineLength = points => points.slice(1).reduce((sum, point, i) => sum + length(points[i], point), 0);
export function sliceLine(points, start, end) {
  const pieces = []; let station = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], len = length(a, b);
    if (len > 1e-9) {
      const lo = Math.max(start, station), hi = Math.min(end, station + len);
      if (hi > lo + 1e-9) {
        const at = s => a.map((v, k) => v + (b[k] - v) * (s - station) / len);
        pieces.push([at(lo), at(hi)]);
      }
    }
    station += len;
    if (station >= end) break;
  }
  return pieces;
}
export function buildMonthlyPlan(days, lines, month, periods = []) {
  const warnings = [], segments = [], works = [], groups = new Map(), allNames = new Map();
  if (month && !lines.length) warnings.push('No hay líneas de diseño cargadas. Revisa que Proy_Diseno_Semanal.json contenga registros en lineas; un archivo con lineas: [] está vacío.');
  const active = days.filter(day => (day.month || day.date.slice(0, 7)) === month && day.metres > 0);
  const weeks = [...new Set([...active.map(day => day.week), ...periods.filter(p => p.month === month).map(p => p.week)])].sort();
  const legend = weeks.map((week, i) => ({ week, pattern: i % 6, color: WEEK_COLORS[i % WEEK_COLORS.length], text: weekLabel(week, periods.find(p => p.month === month && p.week === week)?.end || active.find(day => day.week === week)?.end), hatch: true }));
  for (const day of active) {
    const key = workKey(day.name);
    if (!allNames.has(key)) allNames.set(key, new Set());
    allNames.get(key).add(day.id || key);
    if (!groups.has(key)) groups.set(key, { name: day.name, weeks: new Map() });
    const group = groups.get(key); group.weeks.set(day.week, (group.weeks.get(day.week) || 0) + day.metres);
  }
  const byName = new Map();
  const numbers = new Map([...groups.keys()].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })).map((key, i) => [key, i + 1]));
  for (const line of lines) {
    const key = workKey(line.name);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(line);
  }
  let requested = 0, shown = 0, matched = 0;
  for (const [key, group] of groups) {
    const total = [...group.weeks.values()].reduce((a, b) => a + b, 0); requested += total;
    const found = byName.get(key) || [];
    if (allNames.get(key).size > 1) { warnings.push(group.name + ': nombre repetido en Excel con distintos ID.'); continue; }
    if (found.length !== 1) { if (lines.length) warnings.push(group.name + (found.length ? ': varias líneas del JSON con el mismo nombre.' : ': no tiene una línea de diseño con ese nombre en el JSON cargado.')); continue; }
    const line = found[0];
    if (!line.visible) { warnings.push(group.name + ': layer apagado/congelado o línea oculta.'); continue; }
    if (line.closed || line.points.length < 2 || !line.points.every(p => p.length === 3 && p.every(Number.isFinite))) { warnings.push(group.name + ': línea cerrada o geometría inválida.'); continue; }
    if (!(line.width > 0 && line.height > 0 && Number.isFinite(line.width) && Number.isFinite(line.height))) { warnings.push(group.name + ': falta ancho/alto válido en Xdata.'); continue; }
    const available = lineLength(line.points); matched++; let station = 0;
    if (Math.min(total, available) > 1e-6) {
      const midpoint = Math.min(total, available) / 2;
      const piece = sliceLine(line.points, 0, midpoint).at(-1);
      works.push({ number: numbers.get(key), name: group.name, point: piece[1], width: line.width, height: line.height, type: line.type, category: line.category, geology: line.geology, structure: line.structure, notes: line.notes });
    }
    for (const item of legend) {
      const metres = group.weeks.get(item.week) || 0;
      const end = Math.min(available, station + metres);
      for (const [a, b] of sliceLine(line.points, station, end)) segments.push({ a, b, width: line.width, height: line.height, color: item.color, pattern: item.pattern, week: item.week, name: group.name });
      shown += Math.max(0, end - station); station += metres;
    }
    if (total > available + .001) warnings.push(group.name + ': plan ' + total.toFixed(2) + ' m; línea ' + available.toFixed(2) + ' m. Se muestra hasta su final.');
  }
  works.sort((a, b) => a.number - b.number);
  return { month, title: month ? 'Plan de minado · ' + monthTitle(month) : '', legend, works, segments, warnings, matched, requested, shown };
}
function convexHull(points) {
  const sorted = points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = values => { const h = []; for (const p of values) { while (h.length > 1 && cross(h.at(-2), h.at(-1), p) <= 1e-8) h.pop(); h.push(p); } return h; };
  return [...half(sorted).slice(0, -1), ...half([...sorted].reverse()).slice(0, -1)];
}
function clipPolygon(points, width, height) {
  for (const [axis, limit, sign] of [[0, 0, 1], [0, width, -1], [1, 0, 1], [1, height, -1]]) {
    const out = []; if (!points.length) return out;
    let a = points.at(-1);
    for (const b of points) {
      const ai = (a[axis] - limit) * sign >= 0, bi = (b[axis] - limit) * sign >= 0;
      if (ai !== bi) { const t = (limit - a[axis]) / (b[axis] - a[axis]); out.push(a.map((v, i) => v + t * (b[i] - v))); }
      if (bi) out.push(b); a = b;
    }
    points = out;
  }
  return points;
}
export function projectMiningPlan(THREE, segments, camera, origin, width, height, elevation = 'floor') {
  const groups = new Map(), p = new THREE.Vector3();
  for (const segment of segments) {
    const a = new THREE.Vector3(...segment.a), b = new THREE.Vector3(...segment.b), tangent = b.clone().sub(a).normalize();
    let side = new THREE.Vector3(-tangent.y, tangent.x, 0);
    if (side.lengthSq() < 1e-10) side.set(1, 0, 0); else side.normalize();
    const vertical = new THREE.Vector3().crossVectors(tangent, side).normalize();
    const corners = [];
    for (const end of [a, b]) for (const x of [-.5, .5]) for (const z of (elevation === 'center' ? [-.5, .5] : [0, 1])) {
      p.copy(end).addScaledVector(side, x * segment.width).addScaledVector(vertical, z * segment.height).sub(origin);
      p.set(p.x, p.z, -p.y).project(camera);
      corners.push([(p.x + 1) * width / 2, (1 - p.y) * height / 2]);
    }
    const polygon = clipPolygon(convexHull(corners), width, height);
    if (polygon.length < 3) continue;
    if (!groups.has(segment.week)) groups.set(segment.week, { week: segment.week, color: segment.color, pattern: segment.pattern || 0, polygons: [] });
    groups.get(segment.week).polygons.push(polygon);
  }
  return [...groups.values()];
}
// Clip diagonal hatch lines to the union of projected prisms. Shared by screen and PDF.
export function hatchLines(polygons, spacing = 7) {
  if (!polygons.length) return [];
  const extents = polygons.flat().map(p => p[0] + p[1]);
  const min = Math.min(...extents), max = Math.max(...extents), result = [];
  for (let d = Math.ceil(min / spacing) * spacing; d <= max; d += spacing) {
    const intervals = [];
    for (const polygon of polygons) {
      const xs = [];
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i], b = polygon[(i + 1) % polygon.length], da = a[0] + a[1], db = b[0] + b[1];
        if ((da <= d && db > d) || (db <= d && da > d)) { const t = (d - da) / (db - da); xs.push(a[0] + t * (b[0] - a[0])); }
      }
      if (xs.length > 1) intervals.push([Math.min(...xs), Math.max(...xs)]);
    }
    intervals.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const interval of intervals) { const last = merged.at(-1); if (last && interval[0] <= last[1] + 1e-6) last[1] = Math.max(last[1], interval[1]); else merged.push([...interval]); }
    for (const [a, b] of merged) result.push([[a, d - a], [b, d - b]]);
  }
  return result;
}
export function hatchPatternLines(polygons, spacing, pattern = 0) {
  const rotations = [[0], [Math.PI / 2], [-Math.PI / 4], [Math.PI / 4], [0, Math.PI / 2], [-Math.PI / 4, Math.PI / 4]][pattern % 6];
  return rotations.flatMap(angle => {
    const c = Math.cos(angle), s = Math.sin(angle);
    const rotated = polygons.map(poly => poly.map(([x, y]) => [x * c - y * s, x * s + y * c]));
    return hatchLines(rotated, spacing).map(line => line.map(([x, y]) => [x * c + y * s, -x * s + y * c]));
  });
}
export function drawMiningPlan(ctx, projected, monochrome = false, shades = weeklyGrayPalette(projected)) {
  ctx.save();
  for (const group of [...projected].sort((a,b) => String(a.week).localeCompare(String(b.week)))) {
    ctx.fillStyle = ctx.strokeStyle = monochrome ? grayHex(shades.get(group.week) ?? 145) : '#' + group.color.toString(16).padStart(6, '0');
    ctx.beginPath();
    for (const polygon of group.polygons) { ctx.moveTo(...polygon[0]); polygon.slice(1).forEach(p => ctx.lineTo(...p)); ctx.closePath(); }
    if (monochrome) { ctx.globalAlpha = 1; ctx.fill(); continue; }
    ctx.globalAlpha = .16; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 1;
    const lines = hatchLines(group.polygons);
    ctx.beginPath(); for (const [a, b] of lines) { ctx.moveTo(...a); ctx.lineTo(...b); } ctx.stroke();
  }
  ctx.restore();
}
