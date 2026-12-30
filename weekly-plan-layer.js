import { fetchMineData, mappedFile, extension } from './minecad-data.js';
import { planFilePeriod } from './print/plan-file.js';
import { createMiningPlan } from './print/mining-plan.js';
import { designPeriods, selectDesignLines, validateDesignDocument } from './print/design-lines.js';
import { readMiningWorkbook } from './print/xlsx-reader.js';
import { readMonthlyPlanDocument } from './print/monthly-plan-package.js';
import { workbookMonths, monthlyRecord } from './print/production-data.js';
import { discoverPlans } from './production-catalog.js?v=86';

export function createWeeklyPlanLayer({ THREE, container, sceneGroup, cadToScene, onChange }) {
  const origin = new THREE.Vector3(), tree = document.createElement('details');
  tree.id = 'production-tree'; tree.className = 'model-category';
  const heading = document.createElement('summary'); heading.textContent = 'Plan de producción';
  const reload = document.createElement('button'); reload.type = 'button'; reload.className = 'ctrl-btn category-toggle'; reload.textContent = 'Actualizar'; reload.title = 'Actualizar planes desde el repositorio'; heading.append(reload);
  const body = document.createElement('div'); body.id = 'production-months'; tree.append(heading, body);
  const style = document.createElement('style'); style.textContent = '#production-tree .plan-year>summary{padding:8px 16px;cursor:pointer;font-size:12px}#production-tree .plan-month{padding:8px 16px 10px 25px;border-top:1px solid #172332;font-size:11px}#production-tree .plan-month h4{font-size:12px;margin:0 0 7px}#production-tree .plan-toggles{display:flex;flex-wrap:wrap;gap:6px 12px;margin-bottom:6px}#production-tree label{display:flex;align-items:center;gap:4px;cursor:pointer}#production-tree input{accent-color:#00c8ef}#production-tree .plan-info{font-size:10px;color:#aab8ca;line-height:1.5;overflow-wrap:anywhere}#production-tree .plan-warning{color:#f0ba75}#production-tree .plan-week{display:flex;align-items:center;gap:5px;margin:4px 0}#production-tree .plan-swatch{width:18px;height:7px;flex-shrink:0}#production-tree .plan-status{padding:8px 16px;font-size:11px;color:#aab8ca}'; document.head.append(style);
  const canvas = document.createElement('canvas'); canvas.id = 'weekly-dates'; canvas.style.cssText = 'position:absolute;pointer-events:none';
  const overlay = document.createElement('div'); overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5'; overlay.append(canvas); container.append(overlay);
  const view = createMiningPlan({ THREE, getOrigin: () => origin, occludeVolumes: true, invalidate: () => {} }); sceneGroup.add(view.volumes.group);
  let zone = null, generation = 0, plans = [], status = '', notice = '';
  const preferences = new Map(), yearOpen = new Map();
  const state = () => ({ drawing: zone?.path || '', plans });
  function sync() { view.importState(state()); onChange(); }
  function render() {
    body.replaceChildren();
    const monthHeading = document.createElement('p'); monthHeading.className='plan-status'; monthHeading.textContent='Planes mensuales'; body.append(monthHeading);
    if (status) { const text = document.createElement('p'); text.className = 'plan-status'; text.textContent = status; body.append(text); }
    const years = [...new Set(plans.map(p => p.period.slice(0,4)))].sort().reverse();
    for (const year of years) {
      const branch = document.createElement('details'); branch.className = 'plan-year'; branch.dataset.year = year;
      const key = (zone?.path || '') + year; branch.open = yearOpen.get(key) ?? false;
      branch.ontoggle = () => yearOpen.set(key,branch.open);
      const label = document.createElement('summary'); label.textContent = year; branch.append(label);
      for (const record of plans.filter(p => p.period.startsWith(year)).sort((a,b) => a.period.localeCompare(b.period))) {
        const row = document.createElement('section'); row.className = 'plan-month'; row.dataset.period = record.period;
        const title = document.createElement('h4'); title.textContent = new Date(record.period+'-01T12:00:00Z').toLocaleDateString('es-MX',{month:'long',timeZone:'UTC'}); row.append(title);
        const toggles = document.createElement('div'); toggles.className = 'plan-toggles';
        for (const [property,text] of [['enabled','Mostrar plan'],['labels','Mostrar fechas']]) {
          const label = document.createElement('label'), input = document.createElement('input'); input.type = 'checkbox'; input.checked = record[property]; input.disabled = record.available === false; input.dataset.control = property;
          input.setAttribute('aria-label', text + ' ' + record.period);
          input.onchange = () => { record[property] = input.checked; preferences.set(zone.path+record.period,{enabled:record.enabled,labels:record.labels}); sync(); };
          label.append(input,document.createTextNode(text)); toggles.append(label);
        }
        row.append(toggles);
        const info = document.createElement('div'); info.className = 'plan-info'; info.textContent = record.plan.matched+' obras · '+record.plan.shown.toFixed(2)+' / '+record.plan.requested.toFixed(2)+' m'; row.append(info);
        const details = document.createElement('details'), summary = document.createElement('summary'); summary.textContent = 'Leyenda y obras'; details.className = 'plan-info'; details.append(summary);
        for (const week of record.plan.legend) { const line = document.createElement('div'), swatch = document.createElement('span'); line.className='plan-week'; swatch.className='plan-swatch'; swatch.style.background='#'+week.color.toString(16).padStart(6,'0'); line.append(swatch,document.createTextNode(week.text)); details.append(line); }
        for (const work of record.plan.works) { const line = document.createElement('div'); line.textContent=work.name; details.append(line); }
        row.append(details);
        for (const warning of record.plan.warnings) { const line = document.createElement('div'); line.className='plan-info plan-warning'; line.textContent=warning; row.append(line); }
        branch.append(row);
      }
      body.append(branch);
    }
    if (!plans.length && !status) { const text=document.createElement('p');text.className='plan-status';text.textContent='No hay planes mensuales publicados para esta mina.';body.append(text); }
    if (notice) {const text=document.createElement('p');text.className='plan-status';text.textContent=notice;body.append(text);}
  }
  function url(file) { const result = new URL(file,new URL(zone.path,location.href)); if(result.origin!==location.origin)throw Error('Los planes deben estar en el repositorio de la mina.');return result; }
  async function json(file, optional = false) {const target=mappedFile(zone,file);const response=await fetchMineData(url(target),{cache:'no-store'});if(optional && response.status===404&&!/\.mcd$/i.test(target))return null;if(!response.ok)throw Error(file+': HTTP '+response.status);const data=await response.json();validateDesignDocument(data);return data;}
  async function load() {
    const token=++generation, currentZone=zone; plans=[];notice='';status='Consultando planes publicados…';sync();render();
    if(!zone){status='';render();return;}
    reload.disabled=true;
    try {
      const catalog=await discoverPlans(zone);if(token!==generation)return;notice=catalog.notice;
      const latestFilePeriod=catalog.files.map(planFilePeriod).sort().at(-1), lineCache=new Map();
      function design(file,optional=false){if(!lineCache.has(file))lineCache.set(file,json(file,optional));return lineCache.get(file);}
      if(zone.embeddedDesignError)throw Error(zone.embeddedDesignError);
      const embedded=zone.planDiseno?null:zone.embeddedDesigns?.weekly;
      const sharedFile=embedded?zone.designBundleSource:zone.planDiseno||'Proy_Diseno_Semanal.json';
      const shared=embedded||(catalog.files.length?await design(sharedFile,true):null);
      if(token!==generation)return;
      const results=await Promise.allSettled(catalog.files.map(async filename=>{
        const target=mappedFile(zone,filename),response=await fetchMineData(url(target),{cache:'no-store'});if(!response.ok)throw Error(filename+': HTTP '+response.status);
        const book=extension(target)==='mcd'?readMonthlyPlanDocument(await response.json(),filename):await readMiningWorkbook(new File([await response.arrayBuffer()],filename));if(token!==generation)return [];
        const records=[];
        for(const month of workbookMonths(book,filename)) {
          const dated='Proy_Diseno_Semanal_'+month.period+'.json';
          let lines=null, designFile=dated;
          if(shared && (designPeriods(shared) || month.period===latestFilePeriod)) {designFile=sharedFile;lines=selectDesignLines(shared,month.period);}
          if(!lines&&!embedded) {designFile=dated;const data=await design(dated,true);lines=data?selectDesignLines(data,month.period):null;}
          if(token!==generation)return [];
          const record=monthlyRecord(book,filename,month,lines||[],designFile);
          record.available=!!lines;record.designLines=lines||[];
          if(!lines)record.plan.warnings=[embedded?'El paquete de mina no contiene diseños semanales para '+month.period+'. Exporta el layer Proyecto_Diseno_Semanal_'+month.period.slice(5)+'-'+month.period.slice(2,4)+'.':'Falta '+dated+'. Este mes necesita sus propias líneas de diseño para situar el avance.'];
          records.push(record);
        }
        return records;
      }));
      if(token!==generation||zone!==currentZone)return;
      const byMonth=new Map(), errors=[];
      for(const result of results) {if(result.status==='rejected'){errors.push(result.reason.message);continue;}for(const record of result.value){const previous=byMonth.get(record.period);if(!previous||planFilePeriod(record.filename)===record.period)byMonth.set(record.period,record);}}
      plans=[...byMonth.values()].sort((a,b)=>a.period.localeCompare(b.period));
      const today=new Date(),now=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0');const initial=plans.some(p=>p.period===now && p.available)?now:plans.filter(p=>p.available).at(-1)?.period;
      for(const record of plans) { Object.assign(record,preferences.get(zone.path+record.period)||{enabled:record.period===initial,labels:false}); if(!record.available)record.enabled=false; }
      status=errors.join(' ');sync();render();
    } catch(error){if(token===generation){status=error.message;render();}}
    finally{if(token===generation)reload.disabled=false;}
  }
  reload.onclick=event=>{event.preventDefault();event.stopPropagation();load();};
  return {
    tree, exportState:state,
    dashboardLines(date){return plans.filter(p=>p.period===date?.slice(0,7)).flatMap(p=>p.designLines||[]);},
    setSuppressed(value){view.volumes.group.visible=!value;canvas.hidden=value;},
    setZone(value,center){zone=value;origin.copy(center||new THREE.Vector3()).applyMatrix4(cadToScene.clone().invert());view.setDrawing(zone?.path||'');if(!zone||!center){generation++;plans=[];status='';notice='';sync();render();return;}load();},
    mount(){document.getElementById('model-list').append(tree);},
    expandBounds(box){const bounds=view.bounds();if(bounds.isEmpty())return false;box.union(bounds);return true;},
    draw(camera,rect){const parent=container.getBoundingClientRect();canvas.style.left=(rect.left-parent.left)+'px';canvas.style.top=(rect.top-parent.top)+'px';const w=Math.round(rect.width),h=Math.round(rect.height);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);view.drawDates(ctx,camera,w,h,sceneGroup.matrixWorld);}
  };
}
