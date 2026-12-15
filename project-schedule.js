import { workKey, lineLength } from './print/mining-geometry.js';
import { pairBlastHoles } from './blast-hole.js';
export const dayNumber = date => Date.parse(date+'T00:00:00Z')/86400000;
export const dayDate = day => new Date(Math.floor(day)*86400000).toISOString().slice(0,10);
export function parsePredecessors(rule) {
  if (!String(rule || '').trim()) return [];
  return String(rule).split(';').filter(s=>s.trim()).map(s=>{
    const match=s.trim().match(/^(.+?)\s*\(al terminar\)$/i);
    return match ? {id:match[1].trim(),type:'FS'} : {id:null,text:s.trim(),type:'unknown'};
  });
}
export function cumulativeEvents(days) {
  const totals=new Map();for(const d of days){const day=dayNumber(d.date),quantity=d.quantity??d.metres;if(!Number.isFinite(day)||!Number.isFinite(quantity)||quantity<0)throw Error('Fecha o cantidad diaria inválida en el plan anual.');totals.set(day,(totals.get(day)||0)+quantity);}
  let sum=0;return [...totals].sort((a,b)=>a[0]-b[0]).map(([day,metres])=>{const event={day,metres,before:sum};sum+=metres;return event;});
}
export function distanceAt(events,time) {
  let lo=0,hi=events.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(events[mid].day<time)lo=mid+1;else hi=mid;}
  if(!lo)return 0;const e=events[lo-1];return e.before+e.metres*Math.min(1,Math.max(0,time-e.day));
}
export function reviewProjects(workbook,lines) {
  lines=pairBlastHoles(lines);
  const issues=[],activities=workbook.activities||[],ids=new Map(),byName=new Map(),byCode=new Map();
  for(const line of lines){const key=workKey(line.name);if(!byName.has(key))byName.set(key,[]);byName.get(key).push(line);if(line.workId){if(!byCode.has(line.workId))byCode.set(line.workId,[]);byCode.get(line.workId).push(line);}}
  for(const a of activities){if(ids.has(a.id))issues.push('ID repetido en Excel: '+a.id);ids.set(a.id,a);}
  const tasks=activities.map(a=>{
    const predecessors=a.predecessors||parsePredecessors(a.rule),warnings=[];
    for(const p of predecessors){if(p.type==='unknown')warnings.push('Regla no reconocida: '+p.text);else if(!ids.has(p.id))warnings.push('Predecesora no encontrada: '+p.id);else if(a.start && ids.get(p.id).end && a.start<ids.get(p.id).end)warnings.push('El inicio se solapa con el fin de '+p.id+'. Se conserva la fecha del Excel.');}
    const found=byCode.get(a.id)||byName.get(workKey(a.name))||[];
    let status='lista',line=found.length===1?found[0]:null;
    const declaredMethod=['CR','BL'].includes(a.method)?a.method:['CR','BL'].includes(a.type)?a.type:null;
    const method=declaredMethod||line?.type||(/^\s*Rebaje.*\bBL\b/i.test(a.name)?'BL':null),isBL=method==='BL';
    const quantityProgress=isBL||(method==='CR'&&a.unit!=='m');
    if(a.unit!=='m'&&(!quantityProgress||!['t','ton','toneladas'].includes(a.unit)))status='solo_gantt';
    else if(!found.length)status='faltante';
    else if(found.length>1)status='duplicada';
    else if(declaredMethod&&line.type!==declaredMethod){status='metodo';warnings.push('El Excel indica '+declaredMethod+' y el JSON indica '+(line.type||'tipo sin definir')+'. Corrige el tipo de obra en los Xdata.');}
    else if(line.blError){status='par_bl';warnings.push(line.blError);}
    else if(line.closed||line.points.length<2||lineLength(line.points)<=1e-8)status='geometria';
    else if(!(line.width>0&&line.height>0&&Number.isFinite(line.width)&&Number.isFinite(line.height)))status='dimensiones';
    if(line?.blWarnings)warnings.push(...line.blWarnings);
    const events=cumulativeEvents([...(workbook.days||[]),...(workbook.quantities||[])].filter(d=>(d.id===a.id || (!d.id&&workKey(d.name)===workKey(a.name)))&&(d.unit||'m')===a.unit));
    const total=events.length?events.at(-1).before+events.at(-1).metres:0;
    const targetQuantity=quantityProgress&&Number.isFinite(a.quantity)&&a.quantity>0?a.quantity:total;
    if(status==='lista'&&!events.length){status='sin_avance';warnings.push('No hay cantidades diarias programadas para este ID y unidad.');}
    if(line&&status==='lista'&&!isBL&&total>lineLength(line.points)+.01)warnings.push('La línea tiene '+lineLength(line.points).toFixed(2)+' m y el plan '+total.toFixed(2)+' m; se limita al final de la línea.');
    if(quantityProgress&&total>targetQuantity+.01)warnings.push('El avance programado supera la cantidad total del rebaje; la representación se limita al 100 %.');
    return {...a,predecessors,warnings,line,status,events,total,targetQuantity,quantityProgress};
  });
  const visiting=new Set(),done=new Set();function visit(id){if(visiting.has(id)){issues.push('Ciclo de precedencias que incluye '+id);return;}if(done.has(id))return;visiting.add(id);for(const p of tasks.find(t=>t.id===id)?.predecessors||[])if(p.id&&ids.has(p.id))visit(p.id);visiting.delete(id);done.add(id);}
  for(const t of tasks)visit(t.id);
  const dates=tasks.flatMap(t=>[t.start,t.end]).filter(Boolean).map(dayNumber).filter(Number.isFinite);
  return {tasks,scenario:workbook.scenario,issues:[...new Set(issues)],start:dates.length?Math.min(...dates):0,end:dates.length?Math.max(...dates)+1:0,
    missing:tasks.filter(t=>['faltante','par_bl'].includes(t.status)),ready:tasks.filter(t=>t.status==='lista'),extra:lines.filter(l=>!activities.some(a=>(l.workId&&l.workId===a.id)||workKey(l.name)===workKey(a.name)))};
}
