import {createDailyActivity} from './dashboard-activity.js?v=67';
import {VIEW_STORAGE,validDashboardPose,mergeDashboardViews} from './dashboard-camera.js?v=65';
const CHANNEL='minecad-operation-v1';
const key=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
export function createDashboardBridge(context){
  const {THREE,container,sceneGroup,renderer}=context,params=new URLSearchParams(location.search),embedded=params.get('dashboard')==='1',nonce=params.get('session');
  let suspended=embedded,configuring=false,slot='isometrico',views={version:1,mines:{}},stamp='',readyToken=0,markers=[],lastPayload=null;
  let dailyPayload={items:[],date:''},dailyStamp='';
  const daily=createDailyActivity({...context,onLocated:result=>send('activity-located',{date:dailyPayload.date,located:result.filter(r=>r.point).map(r=>r.name),missing:result.filter(r=>!r.point).map(r=>({name:r.name,reason:r.reason}))})});
  function syncDaily(){const lines=context.weekly()?.dashboardLines(dailyPayload.date)||[],stamp=JSON.stringify([context.zone()?.name,dailyPayload,lines]);if(stamp===dailyStamp)return;dailyStamp=stamp;daily.update(dailyPayload.items,lines);}
  const config=document.createElement('section');config.className='dashboard-camera-config';config.hidden=true;
  config.innerHTML='<strong>Configurar vista inicial</strong><p>Isométrico · encuadre predeterminado de esta mina.</p><label><input type="checkbox" checked> Arrastrar para girar (desmarca para panear)</label><div><button type="button" data-action="save">Guardar encuadre</button><button type="button" data-action="export">Exportar vistas</button><button type="button" data-action="close">Terminar</button></div><p role="status">Acomoda la vista y guarda. Se conserva en este navegador; exporta el JSON para publicarlo para todos.</p>';
  container.append(config);
  const style=document.createElement('style');style.textContent='.dashboard-camera-config{position:absolute;bottom:8px;left:8px;z-index:30;background:#10243bef;color:#eef5ff;border:1px solid #52708e;border-radius:5px;padding:9px;width:min(365px,calc(100% - 16px));font:11px Arial}.dashboard-camera-config[hidden]{display:none}.dashboard-camera-config label{display:block;margin:7px 0}.dashboard-camera-config button,.dashboard-camera-config select{font:11px Arial;background:#183751;color:#fff;border:1px solid #68839b;border-radius:3px;padding:5px;margin-right:4px}.dashboard-camera-config p{font-size:10px;line-height:1.4;margin-top:6px}.dashboard-equipment{position:absolute;z-index:8;transform:translate(-50%,-50%);font:10px Arial;background:#17384c;color:white;border:2px solid #4cdf96;border-radius:5px;padding:3px 5px;pointer-events:auto;cursor:pointer;white-space:nowrap}.dashboard-equipment.stopped{border-color:#f1a15e}';document.head.append(style);
  if(embedded)document.documentElement.classList.add('dashboard-embed');
  const button=document.createElement('button');button.className='ctrl-btn';button.textContent='Configurar vista';button.type='button';button.id='btn-configure-dashboard-view';document.getElementById('sidebar-controls').prepend(button);
  function send(type,payload={}){if(embedded&&window.parent!==window)window.parent.postMessage({channel:CHANNEL,session:nonce,type,...payload},location.origin);}
  function stored(){try{return JSON.parse(localStorage.getItem(VIEW_STORAGE)||'null');}catch{return null;}}
  const loaded=fetch('./dashboard-views.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null).then(published=>{views=mergeDashboardViews(published,stored());});
  function restore(){const zone=context.zone();if(!zone?.origin)return;const pose=slot==='isometrico'?views.mines[zone.name]?.isometrico:null;if(pose)context.applyPose(pose);else context.preset(slot);}
  function configure(){configuring=true;slot='isometrico';config.hidden=false;if(context.mode()!=='isometrico')restore();context.orthographic();send('configuring',{value:true});}
  button.onclick=configure;
  config.querySelector('[data-action="save"]').onclick=()=>{const zone=context.zone();if(!zone?.origin)return;const pose=context.capturePose(slot);if(!validDashboardPose(pose))return;(views.mines[zone.name]??={})[slot]=pose;try{localStorage.setItem(VIEW_STORAGE,JSON.stringify(views));config.querySelector('p').textContent='Encuadre guardado para '+zone.name+' · '+slot+'. Exporta las vistas para publicarlas para todos.';}catch{config.querySelector('p').textContent='El navegador no permite guardar; exporta las vistas para conservarlas.';}send('view-saved',{mine:zone.name,mode:slot});};
  config.querySelector('[data-action="export"]').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(views,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='dashboard-views.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  config.querySelector('[data-action="close"]').onclick=()=>{configuring=false;config.hidden=true;send('configuring',{value:false});};
  function clearMarkers(){for(const marker of markers)marker.element.remove();markers=[];}
  function equipment(items){
    clearMarkers();const zone=context.zone(),tasks=context.annual()?.dashboardState()?.tasks||[];if(!zone?.origin)return;
    const located=[];
    for(const item of items||[]){
      const task=tasks.find(t=>key(t.id)===key(item.location)||key(t.name)===key(item.location));let point=task?.anchor?new THREE.Vector3(...task.anchor).applyMatrix4(context.cadToScene).sub(zone.origin):null;
      if(!point){const model=zone.models.find(m=>m.mesh&&[m.name,m.displayName].some(name=>key(name?.replace(/\.stl$/i,''))===key(item.location)));if(model){model.mesh.geometry.computeBoundingBox();point=model.mesh.geometry.boundingBox.getCenter(new THREE.Vector3()).add(model.mesh.position);}}
      if(!point)continue;
      const element=document.createElement('button');element.type='button';element.className='dashboard-equipment'+(item.available?'':' stopped');element.textContent=item.equipment;element.title=item.location+' · '+item.date+' · Referencia de ubicación reportada';element.onclick=e=>{e.stopPropagation();send('selected',{kind:'equipment',id:item.equipment});};container.append(element);markers.push({element,point});located.push(item.equipment);
    }
    send('equipment-located',{located});
  }
  function sync(){
    if(!embedded)return;syncDaily();const state=context.annual()?.dashboardState(),zone=context.zone();if(!zone?.origin)return;
    const status=context.annual()?.dashboardStatus||'',next=JSON.stringify([zone.name,state,status]);if(next===stamp)return;stamp=next;send('plan',{mine:zone.name,plan:state,status});
    if(lastPayload)equipment(lastPayload.equipment);
  }
  const raycaster=new THREE.Raycaster();
  renderer.domElement.addEventListener('click',event=>{if(!embedded||configuring||context.moved())return;const rect=renderer.domElement.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),context.camera());const hit=raycaster.intersectObjects(context.annual()?.dashboardObjects||[],true).find(hit=>hit.object.userData.annualWork);if(hit?.object.userData.annualWork)send('selected',{kind:'work',id:hit.object.userData.annualWork});});
  window.addEventListener('message',event=>{
    const message=event.data;if(!embedded||event.source!==window.parent||event.origin!==location.origin||message?.channel!==CHANNEL||message.session!==nonce)return;
    if(message.type==='hello'){send('ready');sync();}
    if(message.type==='active'){suspended=!message.value;context.resize();}
    if(message.type==='configure')configure();
    if(message.type==='view'&&['planta','longitudinal','isometrico'].includes(message.mode)){slot=message.mode;restore();}
    if(message.type==='reset')restore();
    if(message.type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(message.date))context.annual()?.dashboardTime(message.date);
    if(message.type==='data'){lastPayload=message;context.annual()?.dashboardActual(message.quantities||{},message.provisional||[]);equipment(message.equipment);}
    if(message.type==='daily-activity'){dailyPayload={items:message.items||[],date:message.date||''};syncDaily();}
    if(message.type==='select')context.annual()?.dashboardSelect(message.id);
  });
  return {embedded,get suspended(){return suspended;},get panWithLeft(){return embedded&&!(configuring&&config.querySelector('input').checked);},get holdEnabled(){return !embedded;},sync,
    async zoneReady(){const token=++readyToken;clearMarkers();daily.clear();dailyStamp='';await loaded;if(token!==readyToken)return;if(embedded){slot='isometrico';restore();context.serviceAppearance();send('ready');sync();}},
    draw(camera){if(!embedded)return;daily.draw(camera);for(const {element,point} of markers){const p=point.clone().applyMatrix4(sceneGroup.matrixWorld).project(camera);element.hidden=Math.abs(p.x)>1||Math.abs(p.y)>1||Math.abs(p.z)>1;element.style.left=((p.x+1)/2*container.clientWidth)+'px';element.style.top=((1-p.y)/2*container.clientHeight)+'px';}}
  };
}
