import {createDailyActivity} from './dashboard-activity.js?v=70';
import {VIEW_STORAGE,mergeDashboardViews} from './dashboard-camera.js?v=65';
const CHANNEL='minecad-operation-v1';
const key=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
export function createDashboardBridge(context){
  const {THREE,container,sceneGroup,renderer}=context,params=new URLSearchParams(location.search),embedded=params.get('dashboard')==='1',nonce=params.get('session');
  let suspended=embedded,slot='isometrico',views={version:1,mines:{}},stamp='',readyToken=0,markers=[],lastPayload=null;
  let dailyPayload={items:[],date:''},dailyStamp='';
  const daily=createDailyActivity({...context,onLocated:result=>send('activity-located',{date:dailyPayload.date,located:result.filter(r=>r.point).map(r=>r.name),missing:result.filter(r=>!r.point).map(r=>({name:r.name,reason:r.reason}))})});
  function syncDaily(){const lines=context.weekly()?.dashboardLines(dailyPayload.date)||[],stamp=JSON.stringify([context.zone()?.name,dailyPayload,lines]);if(stamp===dailyStamp)return;dailyStamp=stamp;daily.update(dailyPayload.items,lines,dailyPayload.date);}
  const style=document.createElement('style');style.textContent='.dashboard-equipment{position:absolute;z-index:8;transform:translate(-50%,-50%);font:10px Arial;background:#17384c;color:white;border:2px solid #4cdf96;border-radius:5px;padding:3px 5px;pointer-events:auto;cursor:pointer;white-space:nowrap}.dashboard-equipment.stopped{border-color:#f1a15e}';document.head.append(style);
  if(embedded)document.documentElement.classList.add('dashboard-embed');
  function send(type,payload={}){if(embedded&&window.parent!==window)window.parent.postMessage({channel:CHANNEL,session:nonce,type,...payload},location.origin);}
  function stored(){try{return JSON.parse(localStorage.getItem(VIEW_STORAGE)||'null');}catch{return null;}}
  const loaded=fetch('./dashboard-views.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null).then(published=>{views=mergeDashboardViews(published,stored());});
  function restore(){const zone=context.zone();if(!zone?.origin)return;const pose=slot==='isometrico'?views.mines[zone.name]?.isometrico:null;if(pose)context.applyPose(pose);else context.preset(slot);}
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
  renderer.domElement.addEventListener('click',event=>{if(!embedded||context.moved())return;const rect=renderer.domElement.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),context.camera());const hit=raycaster.intersectObjects(context.annual()?.dashboardObjects||[],true).find(hit=>hit.object.userData.annualWork);if(hit?.object.userData.annualWork)send('selected',{kind:'work',id:hit.object.userData.annualWork});});
  window.addEventListener('message',event=>{
    const message=event.data;if(!embedded||event.source!==window.parent||event.origin!==location.origin||message?.channel!==CHANNEL||message.session!==nonce)return;
    if(message.type==='hello'){send('ready');sync();}
    if(message.type==='active'){suspended=!message.value;context.resize();}
    if(message.type==='view'&&['planta','longitudinal','isometrico'].includes(message.mode)){slot=message.mode;restore();}
    if(message.type==='reset')restore();
    if(message.type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(message.date))context.annual()?.dashboardTime(message.date);
    if(message.type==='data'){lastPayload=message;context.annual()?.dashboardActual(message.quantities||{},message.provisional||[]);equipment(message.equipment);}
    if(message.type==='daily-activity'){dailyPayload={items:message.items||[],date:message.date||''};syncDaily();}
    if(message.type==='label-size')daily.setFontSize(message.value);
    if(message.type==='select')context.annual()?.dashboardSelect(message.id);
  });
  return {embedded,get suspended(){return suspended;},get panWithLeft(){return embedded;},get holdEnabled(){return !embedded;},sync,
    async zoneReady(){const token=++readyToken;clearMarkers();daily.clear();dailyStamp='';await loaded;if(token!==readyToken)return;if(embedded){slot='isometrico';restore();context.serviceAppearance();send('ready');sync();}},
    draw(camera){if(!embedded)return;daily.draw(camera);for(const {element,point} of markers){const p=point.clone().applyMatrix4(sceneGroup.matrixWorld).project(camera);element.hidden=Math.abs(p.x)>1||Math.abs(p.y)>1||Math.abs(p.z)>1;element.style.left=((p.x+1)/2*container.clientWidth)+'px';element.style.top=((1-p.y)/2*container.clientHeight)+'px';}}
  };
}
