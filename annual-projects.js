import { fetchMineData, mappedFile } from './minecad-data.js';
import { lineLength, sliceLine } from './print/mining-geometry.js';
import { readMiningWorkbook } from './print/xlsx-reader.js?v=61';
import { normalizeDesignLines } from './print/design-lines.js?v=30';
import { reviewProjects, dayNumber, dayDate } from './project-schedule.js';
import { createProjectAnimation } from './project-animation.js?v=64';
import { pairBlastHoles } from './blast-hole.js';
const labels={lista:'Lista',faltante:'Falta línea',duplicada:'Nombre / ID duplicado',par_bl:'Par BL incompleto o inválido',metodo:'Método Excel / Xdata diferente',geometria:'Geometría inválida',dimensiones:'Falta ancho o alto en Xdata',sin_avance:'Sin cantidades programadas',solo_gantt:'Solo Gantt (sin geometría compatible para su unidad)'};
export function createAnnualProjects({THREE,sceneGroup,cadToScene,onAnimationMode,onModelsChange=()=>{}}) {
  const graphics=createProjectAnimation(THREE,sceneGroup),panel=document.createElement('div');panel.id='annual-projects';
  panel.innerHTML='<strong>Plan anual</strong><p class="annual-status">Sin plan anual publicado.</p><label><input type="checkbox" class="annual-visible"> Mostrar proyectos por líneas</label><div class="annual-actions"><button type="button" class="annual-review">Revisión de proyectos</button><button type="button" class="annual-gantt">Gantt</button><button type="button" class="annual-refresh">Actualizar proyectos</button></div>';
  const review=document.createElement('dialog'),gantt=document.createElement('dialog');review.className='annual-dialog';gantt.className='annual-dialog';review.setAttribute('aria-label','Revisión de proyectos');gantt.setAttribute('aria-label','Gantt anual');
  review.innerHTML='<h2>Revisión de proyectos</h2><p class="annual-summary"></p><label>Filtro <select class="annual-filter"><option value="all">Todas las obras</option><option value="pending">Pendientes de completar</option><option value="faltante">Líneas faltantes</option><option value="par_bl">Pares BL incompletos o inválidos</option><option value="lista">Listas para animar</option></select></label><div class="annual-issues"></div><div class="annual-table-wrap"><table><thead><tr><th>ID del Excel</th><th>Obra</th><th>Estado</th><th>Detalle</th></tr></thead><tbody></tbody></table></div><button type="button" class="annual-close">Cerrar</button>';
  gantt.innerHTML='<h2>Gantt del plan anual</h2><p class="annual-scenario"></p><div class="annual-toolbar"></div><label>Escala <select class="annual-zoom"><option value="1">Vista amplia</option><option value="3" selected>Semanas</option><option value="8">Detalle diario</option></select></label><p>Fechas y precedencias del Excel. No se reprograman actividades desde el visor. Azul: metros. Verde: toneladas. Gris: duración.</p><div class="annual-gantt-grid"><div class="annual-gantt-labels"></div><div class="annual-gantt-scroll"><div class="annual-chart"><canvas></canvas><div class="annual-cursor"></div></div></div></div><button type="button" class="annual-close">Cerrar</button>';
  document.body.append(review,gantt);
  const style=document.createElement('style');style.textContent='#annual-projects{padding:10px 13px;font-size:11px;border-top:1px solid #243140}#annual-projects label{display:flex;align-items:center;gap:5px;margin:7px 0}.annual-status{color:#aab8ca;font-size:10px;line-height:1.5}.annual-actions,.annual-toolbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:7px 0}.annual-actions button,.annual-toolbar button,.annual-dialog button,.annual-dialog select,.annual-toolbar input,.annual-toolbar select{background:#111d2a;color:#d8e7f3;border:1px solid #334356;border-radius:4px;font:11px Arial;padding:5px}.annual-toolbar input[type=range]{width:135px;padding:0}.annual-dialog{margin:auto;width:min(1180px,96vw);max-height:90vh;overflow:auto;background:#111a27;color:#d8e7f3;border:1px solid #536378;border-radius:6px;padding:15px;font:12px Arial}.annual-dialog::backdrop{background:#0009}.annual-dialog h2{font-size:16px;margin:0 0 10px}.annual-dialog p{font-size:11px;color:#aab8ca}.annual-table-wrap{max-height:62vh;overflow:auto;margin:12px 0}.annual-dialog table{border-collapse:collapse;width:100%;font-size:11px}.annual-dialog th,.annual-dialog td{padding:7px;text-align:left;border-bottom:1px solid #2b3949}.annual-dialog th{position:sticky;top:0;background:#172436}.annual-issues{color:#f0ba75;margin:9px 0}.annual-gantt-grid{display:grid;grid-template-columns:minmax(140px,230px) minmax(0,1fr);height:55vh;border:1px solid #334356}.annual-gantt-labels{overflow:hidden;font-size:10px;border-right:1px solid #334356}.annual-gantt-labels>div{height:24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:5px;border-bottom:1px solid #233142;box-sizing:border-box}.annual-gantt-scroll{overflow:auto}.annual-chart{position:relative}.annual-chart canvas{display:block}.annual-cursor{position:absolute;top:0;bottom:0;width:1px;background:#fff;pointer-events:none}.annual-toolbar .annual-date{width:120px}@media(max-width:600px){.annual-gantt-grid{grid-template-columns:140px minmax(0,1fr)}.annual-toolbar input[type=range]{width:95px}}';document.head.append(style);
  let actualGraphics=null,actualPrepared=false;
  let zone=null,lastCenter=null,generation=0,loaded=null,visible=false,mode='complete',playing=false,time=0,speed=60,speedLevel=6,last=0,lastUI=0,chartScale=3;
  const playbackSpeeds=[1,3,7,15,30,60,90,120,180,365];
  const controls=[],workPreferences=new Map(),groupPreferences=new Map();
  const preferenceKey=key=>(zone?.path||'')+'|'+key;
  function saveWorks(){for(const work of graphics.works)workPreferences.set(preferenceKey(work.key),{enabled:work.enabled,opacity:work.opacity});}
  function toolbar(host){
    const div=document.createElement('div');div.className='annual-toolbar';div.innerHTML='<select class="annual-mode" aria-label="Vista de proyectos"><option value="complete">Proyecto completo</option><option value="time">Avance por fecha</option></select><button type="button" class="annual-play">Reproducir</button><input class="annual-date" type="date" aria-label="Fecha del proyecto"><input class="annual-range" type="range" step="0.05" aria-label="Avance de la animación"><label>Velocidad (1–10) <select class="annual-speed" aria-label="Velocidad de animación"></select></label>';
    for(const [index,days] of playbackSpeeds.entries()){const option=document.createElement('option');option.value=index+1;option.textContent=(index+1)+' · '+days+' día'+(days===1?'':'s')+'/s';option.selected=index+1===speedLevel;div.querySelector('.annual-speed').append(option);}
    host.append(div);const c={mode:div.querySelector('.annual-mode'),play:div.querySelector('.annual-play'),date:div.querySelector('.annual-date'),range:div.querySelector('.annual-range'),speed:div.querySelector('.annual-speed')};controls.push(c);
    c.mode.onchange=()=>{mode=c.mode.value;playing=false;apply();};c.play.onclick=()=>{const wasVisible=visible;mode='time';visible=true;panel.querySelector('.annual-visible').checked=true;zone&&groupPreferences.set(zone.path,true);if(time>=loaded.end)time=loaded.start;playing=!playing;apply();if(!wasVisible)onModelsChange();};
    c.date.onchange=()=>{if(!c.date.value)return;time=Math.max(loaded.start,Math.min(loaded.end,dayNumber(c.date.value)+1));mode='time';playing=false;apply();};c.range.oninput=()=>{time=Number(c.range.value);mode='time';playing=false;apply();};c.speed.onchange=()=>{const level=Math.round(Number(c.speed.value));speedLevel=level>=1&&level<=10?level:6;speed=playbackSpeeds[speedLevel-1];updateControls();};
  }
  toolbar(panel);toolbar(gantt.querySelector('.annual-toolbar'));
  function updateControls(){for(const c of controls){c.mode.value=mode;c.play.textContent=playing?'Pausar':'Reproducir';c.date.value=loaded?dayDate(Math.max(loaded.start,Math.min(time-1e-6,loaded.end-1e-6))):'';c.range.min=loaded?.start||0;c.range.max=loaded?.end||1;c.range.value=time;c.date.min=loaded?dayDate(loaded.start):'';c.date.max=loaded?dayDate(loaded.end-1):'';c.speed.value=speedLevel;for(const el of Object.values(c))el.disabled=!loaded;c.play.disabled=!loaded||loaded.ready.length===0;}}
  function apply(){graphics.group.visible=visible;onAnimationMode(visible&&mode==='time'&&graphics.works.some(work=>work.enabled));if(graphics.meshCount)graphics.setTime(time,!loaded||mode==='complete');updateControls();gantt.querySelector('.annual-cursor').style.left=((time-(loaded?.start||0))*chartScale)+'px';}
  function renderReview(){
    const tbody=review.querySelector('tbody');tbody.replaceChildren();if(!loaded)return;
    review.querySelector('.annual-summary').textContent=loaded.ready.length+' obras listas para animar · '+loaded.missing.length+' líneas faltantes · '+loaded.tasks.length+' actividades del Excel';
    review.querySelector('.annual-issues').textContent=loaded.issues.join(' · ');
    const filter=review.querySelector('.annual-filter').value;
    for(const task of loaded.tasks){if(filter==='pending'&&['lista','solo_gantt'].includes(task.status))continue;if(!['all','pending'].includes(filter)&&task.status!==filter)continue;const tr=document.createElement('tr');for(const value of [task.id,task.name,labels[task.status],task.warnings.join(' · ')]){const td=document.createElement('td');td.textContent=value;tr.append(td);}tbody.append(tr);}
    for(const line of loaded.extra){const tr=document.createElement('tr');for(const value of [line.workId||'',line.name,line.blError?'Par BL incompleto o inválido':'Línea sin correspondencia en Excel',line.blError||'Revisa el nombre o ID de la obra.']){const td=document.createElement('td');td.textContent=value;tr.append(td);}if(filter==='all'||filter==='pending')tbody.append(tr);}
  }
  function renderGantt(){
    if(!loaded)return;const rows=loaded.tasks,canvas=gantt.querySelector('canvas'),list=gantt.querySelector('.annual-gantt-labels'),width=Math.max(500,Math.ceil((loaded.end-loaded.start)*chartScale)),height=40+rows.length*24;
    gantt.querySelector('.annual-scenario').textContent=loaded.scenario?.name||'';
    canvas.width=width;canvas.height=height;gantt.querySelector('.annual-chart').style.width=width+'px';list.replaceChildren();const head=document.createElement('div');head.textContent='Obra';head.style.height='40px';list.append(head);
    const ctx=canvas.getContext('2d');ctx.fillStyle='#0d1520';ctx.fillRect(0,0,width,height);ctx.font='10px Arial';
    const tickDays=Math.ceil(76/(7*chartScale))*7;
    for(let d=loaded.start;d<=loaded.end;d+=tickDays){const x=(d-loaded.start)*chartScale;ctx.strokeStyle='#2a3848';ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();ctx.fillStyle='#aab8ca';ctx.fillText(dayDate(d),x+3,15);}
    rows.forEach((t,i)=>{const label=document.createElement('div');label.textContent=t.name;label.title=t.id+' · '+t.name;list.append(label);const y=40+i*24;ctx.strokeStyle='#233142';ctx.beginPath();ctx.moveTo(0,y+24);ctx.lineTo(width,y+24);ctx.stroke();if(!t.start||!t.end)return;const x=(dayNumber(t.start)-loaded.start)*chartScale,w=(dayNumber(t.end)+1-dayNumber(t.start))*chartScale;ctx.fillStyle=t.unit==='m'?'#248bd1':t.unit==='d'?'#94a3b8':'#49b87a';ctx.fillRect(x,y+6,Math.max(2,w),12);});
    ctx.strokeStyle='#8da5bd';ctx.lineWidth=.8;
    rows.forEach((t,i)=>{if(!t.start)return;for(const p of t.predecessors){const index=rows.findIndex(a=>a.id===p.id),parent=rows[index];if(index<0||!parent.end)continue;const x1=(dayNumber(parent.end)+1-loaded.start)*chartScale,x2=(dayNumber(t.start)-loaded.start)*chartScale,y1=52+index*24,y2=52+i*24;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1+5,y1);ctx.lineTo(x1+5,y2);ctx.lineTo(x2,y2);ctx.stroke();}});
    apply();
  }
  panel.querySelector('.annual-visible').onchange=e=>{visible=e.target.checked;zone&&groupPreferences.set(zone.path,visible);apply();onModelsChange();};
  panel.querySelector('.annual-review').onclick=()=>{renderReview();review.showModal();};panel.querySelector('.annual-gantt').onclick=()=>{renderGantt();gantt.showModal();};
  review.querySelector('.annual-filter').onchange=renderReview;for(const dialog of [review,gantt])dialog.querySelector('.annual-close').onclick=()=>dialog.close();
  gantt.querySelector('.annual-zoom').onchange=e=>{chartScale=Number(e.target.value);renderGantt();const scroll=gantt.querySelector('.annual-gantt-scroll');scroll.scrollLeft=Math.max(0,(time-loaded.start)*chartScale-scroll.clientWidth/2);};
  gantt.querySelector('.annual-gantt-scroll').onscroll=e=>{gantt.querySelector('.annual-gantt-labels').scrollTop=e.target.scrollTop;};
  document.addEventListener('visibilitychange',()=>{if(document.hidden){playing=false;updateControls();}});
  const api = {panel,
    get dashboardStatus(){return panel.querySelector('.annual-status').textContent;},
    dashboardState(){return loaded?{scenario:loaded.scenario?.name||'',start:dayDate(loaded.start),end:dayDate(loaded.end-1),issues:loaded.issues,tasks:loaded.tasks.map(t=>({id:t.id,name:t.name,start:t.start,end:t.end,unit:t.unit,total:t.total,target:t.targetQuantity,events:t.events,predecessors:t.predecessors,status:t.status,warnings:t.warnings,anchor:t.line?(sliceLine(t.line.points,0,lineLength(t.line.points)/2).at(-1)?.[1]||t.line.points[0]):null}))}:null;},
    dashboardTime(date){if(!loaded)return;for(const work of graphics.works)graphics.setWorkOpacity(work.key,.72);time=Math.max(loaded.start,Math.min(loaded.end,dayNumber(date)+1));mode='time';visible=true;playing=false;apply();},
    dashboardActual(quantities,provisional=[]){if(!loaded||!lastCenter)return;actualGraphics??=createProjectAnimation(THREE,sceneGroup);if(!actualPrepared){actualGraphics.prepare({...loaded,extra:[]},lastCenter.clone().applyMatrix4(cadToScene.clone().invert()));for(const mesh of actualGraphics.group.children){mesh.material.color.setHex(0x36e29a);mesh.material.opacity=.9;mesh.material.polygonOffset=true;mesh.material.polygonOffsetFactor=-1;}actualPrepared=true;}for(const mesh of actualGraphics.group.children)mesh.material.color.setHex(provisional.includes(mesh.userData.annualWork)?0xd6a044:0x36e29a);actualGraphics.setTime(0,false,quantities);},
    dashboardSelect(id){for(const group of [graphics.group,actualGraphics?.group])for(const mesh of group?.children||[])mesh.material.emissive?.setHex(mesh.userData.annualWork===id?0x785622:0x000000);},
    get printModels(){const tasks=new Map((loaded?.tasks||[]).map(t=>[t.id,t]));return graphics.group.children.filter(mesh=>mesh.userData.annualWork&&tasks.has(mesh.userData.annualWork)).map(mesh=>({mesh,path:'annual:'+mesh.userData.annualWork,displayName:tasks.get(mesh.userData.annualWork).name,color:0xff00ff,visible:true,opacity:1,category:'annual'}));},
    get dashboardObjects(){return [...graphics.group.children,...(actualGraphics?.group.children||[])];},
    get designCount(){return graphics.meshCount;}, get visible(){return visible&&graphics.works.some(w=>w.enabled);},
    get designs(){return graphics.works.map(w=>({...w,visible:visible&&w.enabled}));},
    setDesignVisible(key,value){graphics.setWorkVisible(key,value);if(value){visible=true;zone&&groupPreferences.set(zone.path,true);panel.querySelector('.annual-visible').checked=true;}saveWorks();apply();onModelsChange();},
    setDesignOpacity(key,value){graphics.setWorkOpacity(key,value);saveWorks();},
    setVisible(value){visible=value;zone&&groupPreferences.set(zone.path,value);graphics.setAllVisible(value);saveWorks();panel.querySelector('.annual-visible').checked=value;apply();},
    mount(){const tree=document.getElementById('production-tree');if(tree)tree.insertBefore(panel,document.getElementById('production-months'));},
    async setZone(value,center){
      const token=++generation;for(const dialog of [review,gantt])if(dialog.open)dialog.close();zone=value;lastCenter=center?.clone()||null;loaded=null;actualPrepared=false;actualGraphics?.clear();playing=false;visible=false;graphics.clear();panel.querySelector('.annual-visible').checked=false;panel.querySelector('.annual-status').textContent='';for(const button of panel.querySelectorAll('.annual-review,.annual-gantt'))button.disabled=true;apply();onModelsChange();if(!zone||!center)return;
      panel.querySelector('.annual-status').textContent='Cargando proyectos y plan anual…';
      const file=zone.planAnual||'plan_anual_'+new Date().getFullYear()+'.xlsx',source=zone.proyectosDiseno||'Proy_Diseno_General.json',base=new URL(zone.path,location.href),get=name=>{const url=new URL(name,base);if(url.origin!==location.origin)throw Error('Los archivos deben estar en el repositorio.');return fetch(url,{cache:'no-store'});};
      const lineIssues=[];let book=null,lines=[],designFound=false,annualIssue='';
      try{
        try{const response=await get(file);if(token!==generation)return;if(response.ok)book=await readMiningWorkbook(new File([await response.arrayBuffer()],file),{annual:true,scenario:zone.planAnualEscenario});else if(response.status!==404)annualIssue='Excel anual HTTP '+response.status;}catch(e){annualIssue=e.message;}
        if(token!==generation)return;
        if(zone.embeddedDesignError)throw Error(zone.embeddedDesignError);
        let data=zone.proyectosDiseno?null:zone.embeddedDesigns?.general;
        if(!data){const design=await fetchMineData(new URL(mappedFile(zone,source),base),{cache:'no-store'});if(token!==generation)return;if(design.ok)data=await design.json();else if(design.status!==404||/\.mcd$/i.test(mappedFile(zone,source)))throw Error('Diseño de proyectos HTTP '+design.status);}
        if(data){designFound=true;const items=Array.isArray(data)?data:data.lineas||data.obras||data.lines;if(!Array.isArray(items))throw Error('JSON de proyectos sin lista de líneas.');for(const item of items){try{lines.push(...normalizeDesignLines([item]));}catch(e){lineIssues.push((item.nombre||item.name||'Línea sin nombre')+': '+e.message);}}}
        if(token!==generation)return;
        const geometryReview=book?reviewProjects(book,lines):{tasks:[],extra:pairBlastHoles(lines),ready:[],missing:[],issues:[]};geometryReview.issues.push(...lineIssues,...geometryReview.extra.filter(l=>l.blError).map(l=>l.name+': '+l.blError));loaded=book?geometryReview:null;
        time=loaded?.start||0;mode='complete';const origin=center.clone().applyMatrix4(cadToScene.clone().invert());graphics.prepare(geometryReview,origin);
        for(const work of graphics.works){const choice=workPreferences.get(preferenceKey(work.key));if(choice){graphics.setWorkVisible(work.key,choice.enabled);graphics.setWorkOpacity(work.key,choice.opacity);}}
        visible=groupPreferences.get(zone.path)??graphics.works.some(w=>w.enabled);panel.querySelector('.annual-visible').checked=visible;
        panel.querySelector('.annual-status').textContent=loaded?loaded.ready.length+' listas · '+loaded.missing.length+' líneas faltantes'+(loaded.scenario?' · '+loaded.scenario.name:'')+(!designFound?' · Falta '+source:''):graphics.meshCount+' diseños · '+(annualIssue||'No hay plan anual publicado para esta mina.');
        for(const button of panel.querySelectorAll('.annual-review,.annual-gantt'))button.disabled=!loaded;apply();onModelsChange();
      }catch(e){if(token===generation){panel.querySelector('.annual-status').textContent=e.message;onModelsChange();}}
    },
    update(timestamp){if(!loaded||!playing||!visible){last=timestamp;return;}const delta=Math.min(.1,Math.max(0,(timestamp-last)/1000));last=timestamp;time=Math.min(loaded.end,time+delta*speed);graphics.setTime(time,false);if(time>=loaded.end)playing=false;if(timestamp-lastUI>100){lastUI=timestamp;updateControls();gantt.querySelector('.annual-cursor').style.left=((time-loaded.start)*chartScale)+'px';}},
    pause(){playing=false;updateControls();},
    expandBounds(box){return visible&&graphics.bounds(box);}
  };
  panel.querySelector('.annual-refresh').onclick=()=>api.setZone(zone,lastCenter);
  return api;
}
