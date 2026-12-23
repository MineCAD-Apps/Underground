import { projectProfile } from '../project-profile.js';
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
    if(line.type==='BL'){warnings.push(group.name+': el rebaje BL se representa con sus dos límites en Proy_Diseno_General.json y la animación del plan anual; no como un tramo de avance lineal mensual.');continue;}
    if (!line.visible) { warnings.push(group.name + ': layer apagado/congelado o línea oculta.'); continue; }
    if (line.closed || line.points.length < 2 || !line.points.every(p => p.length === 3 && p.every(Number.isFinite))) { warnings.push(group.name + ': línea cerrada o geometría inválida.'); continue; }
    if (!(line.width > 0 && line.height > 0 && Number.isFinite(line.width) && Number.isFinite(line.height))) { warnings.push(group.name + ': falta ancho/alto válido en Xdata.'); continue; }
    const available = lineLength(line.points); matched++; let station = 0;
    if (Math.min(total, available) > 1e-6) {
      const midpoint = Math.min(total, available) / 2;
      const piece = sliceLine(line.points, 0, midpoint).at(-1);
      works.push({ number: numbers.get(key), name: group.name, point: piece[1], width: line.width, height: line.height, type: line.type, dip: line.dip, category: line.category, geology: line.geology, structure: line.structure, notes: line.notes });
    }
    for (const item of legend) {
      const metres = group.weeks.get(item.week) || 0;
      const end = Math.min(available, station + metres);
      for (const [a, b] of sliceLine(line.points, station, end)) segments.push({ a, b, type: line.type, dip: line.dip, width: line.width, height: line.height, color: item.color, pattern: item.pattern, week: item.week, name: group.name });
      shown += Math.max(0, end - station); station += metres;
    }
    if (total > available + .001) warnings.push(group.name + ': plan ' + total.toFixed(2) + ' m; línea ' + available.toFixed(2) + ' m. Se muestra hasta su final.');
  }
  works.sort((a, b) => a.number - b.number);
  return { month, title: month ? 'Plan de minado · ' + monthTitle(month) : '', legend, works, segments, warnings, matched, requested, shown };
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
export function projectMiningPlan(THREE, segments, camera, origin, width, height, elevation = 'floor', viewId = 'plan') {
  const groups=new Map(),works=new Map(),point=new THREE.Vector3();
  const pixelsPerMetre=height*(camera.zoom||1)/(camera.top-camera.bottom);
  const project=coordinates=>{point.set(...coordinates).sub(origin);point.set(point.x,point.z,-point.y).project(camera);return [(point.x+1)*width/2,(1-point.y)*height/2];};
  for(const segment of segments){
    if(!works.has(segment.name))works.set(segment.name,[]);
    const a=project(segment.a),b=project(segment.b),dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
    let normal=length>1e-8?[dy/length,-dx/length]:null;
    if(normal && viewId!=='plan' && segment.type!=='CP' && (normal[1]>1e-8 || (Math.abs(normal[1])<1e-8 && normal[0]<0)))normal=normal.map(v=>-v);
    const centered=viewId==='plan'||segment.type==='CP'||elevation==='center';
    const size=(viewId==='plan'||segment.type==='CP'?segment.width:segment.height)*pixelsPerMetre;
    works.get(segment.name).push({segment,a,b,length,normal,low:centered?-size/2:0,high:centered?size/2:size});
  }
  function add(piece,polygon){
    polygon=clipPolygon(polygon,width,height);if(polygon.length<3)return;
    const s=piece.segment;
    if(!groups.has(s.week))groups.set(s.week,{week:s.week,color:s.color,pattern:s.pattern||0,polygons:[],edges:new Map()});
    const group=groups.get(s.week);group.polygons.push(polygon);
    // Cancel only internal joins of this work and week, leaving true weekly boundaries.
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length],key=s.name+'|'+[a,b].map(p=>p.map(v=>v.toFixed(5)).join(',')).sort().join('|');
      const edge=group.edges.get(key);if(edge)edge.count++;else group.edges.set(key,{a,b,count:1});
    }
  }
  const connected=(left,right)=>left&&right&&Math.hypot(...left.segment.b.map((v,i)=>v-right.segment.a[i]))<1e-5;
  const join=(a,b,offset)=>{
    if(!a||!b||!a.normal||!b.normal)return (a?.normal||b?.normal||[0,-1]).map(v=>v*offset);
    const n=a.normal.map((v,i)=>v+b.normal[i]),den=n[0]*b.normal[0]+n[1]*b.normal[1];
    if(den<.1)return b.normal.map(v=>v*offset);
    const result=n.map(v=>v*offset/den),length=Math.hypot(...result),limit=Math.abs(offset)*4;
    return length>limit&&length>0?result.map(v=>v*limit/length):result;
  };
  for(const pieces of works.values()){
    if(pieces.every(p=>!p.normal)){
      // An end-on work has a cross-section, not an invented length for hidden advances.
      for(const piece of pieces){
        const s=piece.segment,profile=viewId==='plan'&&s.type!=='CP'?[{u:-s.width/2,v:-s.width/2},{u:s.width/2,v:-s.width/2},{u:s.width/2,v:s.width/2},{u:-s.width/2,v:s.width/2}]:projectProfile(s);
        add(piece,profile.map(p=>[piece.a[0]+p.u*pixelsPerMetre,piece.a[1]-p.v*pixelsPerMetre]));
      }
      continue;
    }
    for(let i=0;i<pieces.length;i++){
      const p=pieces[i];if(!p.normal)continue;
      const previous=connected(pieces[i-1],p)?pieces[i-1]:null,next=connected(p,pieces[i+1])?pieces[i+1]:null;
      const at=(point,offset,first)=>{const vector=first?join(previous,p,offset):join(p,next,offset);return point.map((v,k)=>v+vector[k]);};
      add(p,[at(p.a,p.low,true),at(p.b,p.low,false),at(p.b,p.high,false),at(p.a,p.high,true)]);
    }
  }
  return [...groups.values()].map(({edges,...group})=>({...group,boundaries:[...edges.values()].filter(e=>e.count===1).map(e=>[e.a,e.b])}));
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
export const PRINT_PLAN_OPACITY = .55;
export function drawMiningPlan(ctx, projected, monochrome = false, shades = weeklyGrayPalette(projected), opacity = 1) {
  ctx.save();ctx.globalAlpha=opacity;
  for(const group of [...projected].sort((a,b)=>String(a.week).localeCompare(String(b.week)))){
    ctx.fillStyle=monochrome?grayHex(shades.get(group.week)??145):'#'+group.color.toString(16).padStart(6,'0');
    ctx.beginPath();for(const polygon of group.polygons){ctx.moveTo(...polygon[0]);polygon.slice(1).forEach(p=>ctx.lineTo(...p));ctx.closePath();}ctx.fill();
  }
  ctx.globalAlpha=1;ctx.strokeStyle=monochrome?'#222222':'#334155';ctx.lineWidth=.65;ctx.beginPath();let hasBoundary=false;
  for(const group of projected)for(const [a,b] of group.boundaries||[]){ctx.moveTo(...a);ctx.lineTo(...b);hasBoundary=true;}if(hasBoundary)ctx.stroke();ctx.restore();
}
