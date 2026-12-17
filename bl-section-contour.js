import {validateSectionContour,designBasis,requireDesignRoles,buildRebaje} from './bl-rebaje-geometry.js';
import {validatePolygon} from './bl-zone-geometry.js';

const clone=value=>JSON.parse(JSON.stringify(value));
export function closedSectionLoops(segments,tolerance=.001) {
  const nodes=[],cells=new Map(),edges=new Set(),key=(x,y)=>x+','+y;
  function node(p){const x=Math.floor(p[0]/tolerance),y=Math.floor(p[1]/tolerance);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const i of cells.get(key(x+dx,y+dy))||[])if(Math.hypot(nodes[i].point[0]-p[0],nodes[i].point[1]-p[1])<=tolerance)return i;const i=nodes.length;nodes.push({point:p,neighbours:new Set()});const cell=key(x,y);if(!cells.has(cell))cells.set(cell,[]);cells.get(cell).push(i);return i;}
  for(const [a,b] of segments){const i=node(a),j=node(b),edge=[i,j].sort((x,y)=>x-y).join(':');if(i===j||edges.has(edge))continue;edges.add(edge);nodes[i].neighbours.add(j);nodes[j].neighbours.add(i);}
  const visited=new Set(),loops=[];
  for(let start=0;start<nodes.length;start++){
    if(visited.has(start))continue;const component=[],queue=[start];visited.add(start);while(queue.length){const i=queue.pop();component.push(i);for(const j of nodes[i].neighbours)if(!visited.has(j)){visited.add(j);queue.push(j);}}
    if(component.some(i=>nodes[i].neighbours.size!==2))continue;
    const path=[];let current=start,previous=-1;
    do{path.push(nodes[current].point);const next=[...nodes[current].neighbours].find(i=>i!==previous);previous=current;current=next;}while(current!==start&&path.length<=component.length);
    if(current!==start||path.length<3)continue;
    // Remove only straight redundant vertices; never close gaps in the source.
    let changed=true;while(changed&&path.length>3){changed=false;for(let i=0;i<path.length;i++){const a=path[(i+path.length-1)%path.length],b=path[i],c=path[(i+1)%path.length],dx=c[0]-a[0],dy=c[1]-a[1],len=Math.hypot(dx,dy);if(len&&Math.abs(dx*(b[1]-a[1])-dy*(b[0]-a[0]))/len<tolerance*.1&&(b[0]-a[0])*(b[0]-c[0])+(b[1]-a[1])*(b[1]-c[1])<=0){path.splice(i,1);changed=true;break;}}}
    try{const area=Math.abs(validatePolygon(path));loops.push({points:path,area});}catch{/* Open, branched or invalid contours remain references only. */}
  }
  return loops.sort((a,b)=>b.area-a.area);
}

export function createSectionContourEditor({zone,dialog,canvas,getSection,redraw,onDesign,onStatus}) {
  const panel=document.createElement('section');panel.className='bl-contour-editor';
  panel.innerHTML='<h3>Contorno del rebaje en esta sección</h3><p>Vértices T/Z en metros. Haz corresponder el vértice 1 y el orden de los lados entre secciones. Azul: diseño; verde: obra; rojo: veta.</p><div class="bl-contour-tools"><button data-contour="draw">Dibujar contorno</button><button data-contour="finish" hidden>Cerrar dibujo</button><button data-contour="cancel" hidden>Cancelar edición</button><button data-contour="save">Guardar contorno</button><button data-contour="copy">Copiar sección anterior</button><button data-contour="delete">Eliminar contorno</button><button data-contour="fit">Encuadrar sección</button></div><div class="bl-contour-tools"><label>Vértice <select name="contour-vertex"></select></label><label>T <input name="contour-t" type="number" step="any"></label><label>Z <input name="contour-z" type="number" step="any"></label><button data-contour="add">Insertar después</button><button data-contour="remove">Quitar vértice</button><button data-contour="first">Hacer vértice 1</button><label><input name="snap" type="checkbox" checked>Ajustar a referencias cercanas</label></div><div class="bl-contour-tools"><label>Contorno cerrado de veta <select name="vein-loop"></select></label><button data-contour="vein">Usar como borrador</button><button data-contour="review">Confirmar revisión de referencias</button><button data-contour="check">Revisar envolvente</button></div><p class="bl-contour-status" role="status"></p>';
  canvas.after(panel);const $=s=>panel.querySelector(s);let design=clone(zone.rebaje||{basis:designBasis(zone),sections:[]}),draft=[],selected=-1,drawing=false,dirty=false,current=null,loops=[],map=null,drag=null,pan=null;
  function say(text){$('.bl-contour-status').textContent=text;}
  function emit(){zone.rebaje=clone(design);onDesign?.(clone(design));}
  function existing(){return design.sections.find(s=>Math.abs(s.station-current?.station)<1e-7);}
  function sync(){const select=$('[name=contour-vertex]');if(select.options.length!==draft.length)select.replaceChildren(...draft.map((_,i)=>new Option(String(i+1),String(i))));select.value=String(selected);for(const [name,k] of [['contour-t',0],['contour-z',1]]){const input=$(`[name=${name}]`);input.disabled=selected<0||drawing;input.value=selected<0?'':draft[selected][k].toFixed(3);}for(const action of ['add','remove','first'])$(`[data-contour=${action}]`).disabled=selected<0||drawing;for(const action of ['finish','cancel'])$(`[data-contour=${action}]`).hidden=action==='finish'?!drawing:!dirty;$('[data-contour=draw]').disabled=drawing;$('[data-contour=save]').disabled=!current||drawing;$('[data-contour=delete]').disabled=!existing();}
  function choose(section){
    if(section?.station===current?.station)return true;
    if(dirty&&!confirm('El contorno tiene cambios sin aplicar. ¿Descartarlos para cambiar de sección?'))return false;
    current=section;draft=clone(existing()?.contour||[]);drawing=false;dirty=false;selected=-1;
    loops=closedSectionLoops((current?.models||[]).filter(m=>m.role==='veta').flatMap(m=>m.segments));$('[name=vein-loop]').replaceChildren(...loops.map((l,i)=>new Option(`${i+1} · ${l.points.length} vértices · ${l.area.toFixed(2)} m²`,String(i))));
    $('[data-contour=vein]').disabled=!loops.length;say(design.basis!==designBasis(zone)?'Las referencias cambiaron. Revisa los contornos y confirma su vigencia antes de construir la envolvente.':`${design.sections.length} contornos guardados en el borrador del rebaje.${!loops.length?' La veta no tiene un contorno cerrado utilizable en esta sección.':''}`);sync();return true;
  }
  function edit(){dirty=true;sync();redraw();}
  function eventPoint(e){const rect=canvas.getBoundingClientRect();return [(e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height];}
  function world(p){return [(p[0]-map.origin[0])/map.scale,(map.origin[1]-p[1])/map.scale];}
  function snap(point){
    if(!$('[name=snap]').checked||!current)return point;
    let best=point,limit=12*canvas.width/canvas.getBoundingClientRect().width/map.scale;
    for(const model of current.models)for(const [a,b] of model.segments){const dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/len)):0,q=[a[0]+t*dx,a[1]+t*dy],d=Math.hypot(q[0]-point[0],q[1]-point[1]);if(d<limit){limit=d;best=q;}}
    return best;
  }
  canvas.style.touchAction='none';
  canvas.addEventListener('pointerdown',e=>{if(!map||!current)return;const p=eventPoint(e);canvas.setPointerCapture(e.pointerId);if(e.button===1||e.shiftKey){pan={point:p,origin:[...map.origin]};e.preventDefault();return;}if(e.button!==0)return;if(drawing){if(draft.length>=128){say('Máximo 128 vértices.');return;}draft.push(snap(world(p)));selected=draft.length-1;edit();return;}const radius=12*canvas.width/canvas.getBoundingClientRect().width;selected=draft.findIndex(q=>{const s=map.project(q);return Math.hypot(s[0]-p[0],s[1]-p[1])<radius;});drag=selected>=0?selected:null;sync();redraw();});
  canvas.addEventListener('pointermove',e=>{if(!map)return;const p=eventPoint(e);if(pan){redraw({origin:[pan.origin[0]+p[0]-pan.point[0],pan.origin[1]+p[1]-pan.point[1]]});return;}if(drag===null)return;draft[drag]=snap(world(p));edit();});canvas.addEventListener('pointerup',()=>{drag=null;pan=null;});canvas.addEventListener('pointercancel',()=>{drag=null;pan=null;});
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(map)redraw({point:eventPoint(e),zoom:Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.002)});},{passive:false});
  $('[name=contour-vertex]').onchange=()=>{selected=Number($('[name=contour-vertex]').value);sync();redraw();};
  for(const [name,k] of [['contour-t',0],['contour-z',1]])$(`[name=${name}]`).onchange=()=>{const input=$(`[name=${name}]`),v=Number(input.value);if(selected<0||!input.value.trim()||!Number.isFinite(v)||Math.abs(v)>1e8){sync();return;}draft[selected][k]=v;edit();};
  panel.addEventListener('click',e=>{
    const action=e.target.closest('[data-contour]')?.dataset.contour;if(!action)return;
    try{
      if(!current)throw Error('Genera y selecciona una sección primero.');
      if(action==='draw'){if(dirty&&!confirm('¿Reemplazar el contorno que estás editando?'))return;draft=[];selected=-1;drawing=true;dirty=true;}
      if(action==='finish'){validatePolygon(draft);drawing=false;}
      if(action==='cancel'){draft=clone(existing()?.contour||[]);drawing=false;dirty=false;selected=-1;}
      if(action==='save'){
        requireDesignRoles(zone);validateSectionContour(zone,current.station,draft);
        const old=existing(),saved={id:old?.id||crypto.randomUUID(),station:current.station,contour:clone(draft)};design.sections=design.sections.filter(s=>s.id!==old?.id);design.sections.push(saved);design.sections.sort((a,b)=>a.station-b.station);dirty=false;emit();say(`Contorno guardado. ${design.sections.length} secciones definidas. Guarda el rebaje al volver al editor.`);
      }
      if(action==='copy'){const previous=design.sections.filter(s=>s.station<current.station-1e-7).sort((a,b)=>b.station-a.station)[0];if(!previous)throw Error('No hay una sección anterior con contorno definido.');draft=clone(previous.contour);selected=-1;drawing=false;dirty=true;say('Copia en edición. Ajusta el contorno a las referencias y guárdalo.');}
      if(action==='delete'){const old=existing();if(old){design.sections=design.sections.filter(s=>s.id!==old.id);emit();}draft=[];selected=-1;dirty=false;drawing=false;say('Contorno eliminado de esta sección.');}
      if(action==='add'){if(draft.length>=128)throw Error('Máximo 128 vértices.');const next=draft[(selected+1)%draft.length];draft.splice(selected+1,0,draft[selected].map((v,k)=>(v+next[k])/2));selected++;dirty=true;}
      if(action==='remove'){if(draft.length<=3)throw Error('El contorno requiere al menos tres vértices.');draft.splice(selected,1);selected=Math.min(selected,draft.length-1);dirty=true;}
      if(action==='first'){draft=[...draft.slice(selected),...draft.slice(0,selected)];selected=0;dirty=true;}
      if(action==='vein'){draft=clone(loops[Number($('[name=vein-loop]').value)].points);selected=-1;drawing=false;dirty=true;say('Contorno de veta copiado como borrador. Revisa piso, techo y los límites del rebaje antes de guardarlo.');}
      if(action==='review'){requireDesignRoles(zone);for(const s of design.sections)validateSectionContour(zone,s.station,s.contour);design.basis=designBasis(zone);emit();say('Referencias revisadas para los contornos guardados.');}
      if(action==='check'){if(dirty)throw Error('Guarda el contorno en edición antes de revisar la envolvente.');const result=buildRebaje({...zone,rebaje:design});say(`Envolvente de diseño: ${result.sectionCount} secciones y ${result.triangleCount} caras. Al guardar el rebaje aparecerá en el visor general. No descuenta vacíos ni recorta automáticamente contra la veta.`);}
      sync();redraw(action==='fit');
    }catch(error){say(error.message);}
  });
  return {
    choose,
    get points(){return draft;},
    get dirty(){return dirty;},
    get design(){return clone(design);},
    canLeave(){return !dirty||confirm('El contorno tiene cambios sin aplicar. ¿Descartarlos y cerrar?');},
    draw(ctx,frame){map=frame;if(!draft.length)return;ctx.beginPath();draft.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...frame.project(p)));if(!drawing)ctx.closePath();ctx.fillStyle='#168ec71a';if(!drawing)ctx.fill();ctx.strokeStyle='#0879ba';ctx.lineWidth=2.5;ctx.stroke();draft.forEach((p,i)=>{const q=frame.project(p);ctx.beginPath();ctx.arc(...q,i===selected?7:5,0,Math.PI*2);ctx.fillStyle=i===selected?'#df9500':'#0879ba';ctx.fill();ctx.fillStyle='#06476c';ctx.font='16px Arial';ctx.fillText(String(i+1),q[0]+9,q[1]-8);});}
  };
}
