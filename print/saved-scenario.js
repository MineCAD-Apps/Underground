// Calendar used by the MineCAD planning kernel: six working days per week,
// with tick 0 on Monday 2026-10-05. Read saved execution; never reschedule here.
const ANCHOR=Date.UTC(2026,9,5)/86400000,EPS=1e-8;
export function scenarioDate(tick){
  const whole=Math.floor(tick+EPS),week=Math.floor(whole/6),day=whole-week*6;
  return new Date((ANCHOR+week*7+day)*86400000).toISOString().slice(0,10);
}
const stable=value=>JSON.stringify(value&&typeof value==='object'?Array.isArray(value)?value.map(v=>JSON.parse(stable(v))):Object.fromEntries(Object.keys(value).sort().map(k=>[k,JSON.parse(stable(value[k]))])):value);
export function savedScenarioWorkbook(scenario,works,filename){
  if(!Array.isArray(scenario.leveledSegments)||!scenario.leveledSegments.length)throw Error('El escenario no contiene una programación de ejecución guardada. Genérala y guarda el Excel desde el planeador.');
  if(scenario.levelingSource){
    let source;try{source=JSON.parse(scenario.levelingSource);}catch{throw Error('La referencia de la programación guardada no es válida.');}
    for(const key of ['rates','pauses','works','capacities','dependencies'])if(stable(source[key])!==stable(scenario[key==='dependencies'?'projectDependencies':key]))throw Error('La programación guardada del escenario está desactualizada. Actualízala en el planeador antes de publicarla.');
  }
  const byId=new Map(),ranges=new Map(),daily=new Map(),quantities=new Map();
  for(const work of works){if(!work.id||byId.has(work.id))throw Error('ID vacío o repetido en el catálogo del proyecto.');byId.set(work.id,work);}
  for(const segment of scenario.leveledSegments){
    const work=byId.get(segment.workId),{start,end,quantity}=segment;
    if(!work)throw Error('La programación refiere una obra que no está en el proyecto: '+segment.workId);
    if(![start,end,quantity].every(Number.isFinite)||quantity<0||end<=start||end-start>100000)throw Error('Segmento de ejecución inválido para '+work.id);
    if(segment.unit!==work.unit)throw Error('La unidad del segmento difiere de la obra '+work.id);
    if(!quantity)continue;
    const range=ranges.get(work.id)||{start:Infinity,end:-Infinity};range.start=Math.min(range.start,start);range.end=Math.max(range.end,end);ranges.set(work.id,range);
    for(let day=Math.floor(start+EPS);day<end-EPS;day++){
      const overlap=Math.max(0,Math.min(end,day+1)-Math.max(start,day));if(!overlap)continue;
      const date=scenarioDate(day),key=JSON.stringify([work.id,date]),store=work.unit==='m'?daily:quantities,previous=store.get(key),field=work.unit==='m'?'metres':'quantity';
      if(previous)previous[field]+=quantity*overlap/(end-start);
      else store.set(key,{id:work.id,name:work.name,date,...(work.unit==='m'?{}:{unit:work.unit}),[field]:quantity*overlap/(end-start)});
    }
  }
  const activities=works.filter(w=>Object.hasOwn(scenario.works||{},w.id)).map(work=>{
    const range=ranges.get(work.id);
    const source=typeof scenario.sourceScheduleSignature==='string'&&scenario.sourceScheduleSignature===scenario.levelingSource?scenario.sourceSchedule?.find(row=>row.workId===work.id):null;
    const predecessors=(scenario.projectDependencies||[]).filter(d=>d.successor===work.id).map(d=>['proportional','next-week'].includes(d.mode)?{id:d.predecessor,type:'FS',mode:d.mode}:{id:null,type:'unknown',text:d.predecessor+' ('+d.mode+')'});
    return {...work,method:work.method||scenario.miningMethods?.[work.id]||'',quantity:Number(scenario.works[work.id]?.quantity)||undefined,start:source?.start||(range?scenarioDate(range.start):null),end:source?.end||(range?scenarioDate(range.end-EPS*10):null),predecessors,rule:predecessors.map(p=>p.id+' ('+(p.mode==='next-week'?'semana siguiente':'al terminar')+')').join('; ')};
  });
  return {filename,format:'saved-scenario',activities,days:[...daily.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)),quantities:[...quantities.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)),omittedTonnes:activities.filter(a=>a.unit!=='m').length,scenario:{id:scenario.id,name:scenario.name,mineId:scenario.mineId}};
}
