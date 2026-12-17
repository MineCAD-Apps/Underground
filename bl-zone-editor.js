import {validatePolygon,longitudinal,parseZone,parseDrilling} from './bl-zone-geometry.js';
import {createSectionReview} from './bl-zone-sections.js?v=74';
import {SOURCE_ROLES,buildRebaje,asciiSTL,designBasis,sectionToCAD} from './bl-rebaje-geometry.js';
import {createBlastProject,blastBasis} from './bl-blast-exchange.js';

const STORAGE='minecad-bl-zones-v1';
const copy=value=>JSON.parse(JSON.stringify(value));
const bounds=points=>[0,1].map(k=>[Math.min(...points.map(p=>p[k])),Math.max(...points.map(p=>p[k]))]);
const rectangle=([x,y])=>[[x[0],y[0]],[x[1],y[0]],[x[1],y[1]],[x[0],y[1]]];
const fingerprint=async array=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',array))).map(v=>v.toString(16).padStart(2,'0')).join('');

export function createBLZoneEditor(context) {
  const dialog=document.createElement('dialog');dialog.className='bl-zone';dialog.setAttribute('aria-label','Editor BL · Zona de evaluación');
  dialog.innerHTML=`<header><div><h2>Editor BL · Zona de evaluación</h2><p>Delimita en planta y longitudinal sobre las coordenadas reales de la mina.</p></div><button type="button" data-action="close">Volver al visor</button></header>
  <div class="bl-fields"><label>Mina <select name="mine"></select></label><label>Nivel <input name="level" maxlength="200" placeholder="Ej. Nivel 1770"></label><label>Rebaje <input name="name" maxlength="200" placeholder="Nombre del rebaje"></label></div>
  <div class="bl-fields"><label>Azimuth longitudinal ° <input name="azimuth" type="number" step="any" min="0" max="360"></label><button data-action="preview">Previsualizar orientación</button><button data-action="apply-angle" hidden>Aplicar orientación</button><button data-action="cancel-angle" hidden>Cancelar cambio</button><span data-info="anchor" class="bl-note"></span></div>
  <div class="bl-views"></div><p class="bl-note">Arrastra vértices para editar. Rueda para acercar; botón central o Mayús + arrastrar para desplazar. Los polígonos delimitan una zona por proyección, no una sección de espesor cero. Verde: obra minera · rojo: geología · amarillo: modelo resaltado.</p>
  <div class="bl-actions"><button class="bl-primary" data-action="detect">Revisar geometría detectada</button><button data-action="sections">Secciones y contornos / PDF</button><button data-action="save">Guardar rebaje</button><button data-action="stl">Exportar envolvente STL</button><button data-action="blast">Exportar a Voladuras</button><a class="bl-open-blast" href="https://minecad-apps.github.io/reporte-operativo-mina/voladuras/" target="_blank" rel="noopener">Abrir Voladuras BL · prueba</a><button data-action="holes">Importar barrenos de Voladuras</button><button data-action="export">Exportar zona JSON</button><button data-action="import">Importar zona JSON</button></div>
  <p role="status" class="bl-status"></p><div class="bl-library"><label>Rebajes guardados <select name="saved"><option value="">Selecciona un rebaje</option></select></label><div class="bl-actions"><button data-action="open">Abrir seleccionado</button><button data-action="new">Nueva zona</button></div><p class="bl-note">Guardado local en este navegador. Exporta JSON para respaldar o cambiar de equipo. Las mallas originales permanecen intactas; los recortes no incluyen tapas ni certifican un volumen cerrado.</p></div>`;
  const detected=document.createElement('dialog');detected.className='bl-detected';detected.setAttribute('aria-label','Geometría detectada en la zona');
  detected.innerHTML='<h2>Geometría detectada en la zona</h2><p>Se incluyen superficies que intersectan ambos polígonos, aunque sus vértices originales estén fuera. Revisa las casillas y resalta cada modelo.</p><div class="bl-model-list"></div><p class="bl-detect-note"></p><footer><button data-review="cancel">Cancelar</button><button data-review="accept">Usar geometría seleccionada</button></footer>';
  document.body.append(dialog,detected);
  const $=s=>dialog.querySelector(s),status=$('.bl-status'),views=[];
  let zone=null,models=[],worker=null,token=0,results=new Map(),reviewed=false,busy=false,dirty=false,angle=null,highlight=null,selection=new Set(),pendingSelection=new Set(),library=[],generation=0,sourceWarning='';
  let roles=new Map(),pendingRoles=new Map();
  function message(text,error=false){status.textContent=text;status.classList.toggle('error',error);}
  function loadLibrary(){try{const raw=JSON.parse(localStorage.getItem(STORAGE)||'[]');if(!Array.isArray(raw))throw Error();library=raw.map(parseZone);}catch{library=[];message('No se pudo leer la biblioteca local. Puedes recuperar un respaldo JSON.',true);}renderLibrary();}
  function renderLibrary(){const select=$('[name=saved]');select.replaceChildren(new Option('Selecciona un rebaje',''));for(const saved of library)select.add(new Option(`${saved.mine} · ${saved.level} · ${saved.name}`,saved.id));}
  function readFields(){zone.level=$('[name=level]').value.trim();zone.name=$('[name=name]').value.trim();}
  function effective(){return angle===null?zone:{...zone,azimuth:angle};}
  function invalidate(){reviewed=false;results.clear();highlight=null;dirty=true;token++;worker?.terminate();worker=null;busy=false;updateButtons();drawAll();}
  function updateButtons(){for(const a of ['detect','save','export','sections','stl','blast','holes'])$(`[data-action=${a}]`).disabled=!zone||busy||angle!==null;for(const a of ['apply-angle','cancel-angle'])$(`[data-action=${a}]`).hidden=angle===null;}
  function checkedPolygons(){validatePolygon(zone.plan);validatePolygon(zone.profile);}
  function protect(){return !dirty||confirm('Hay cambios sin guardar. ¿Descartarlos?');}
  function stop(){generation++;token++;worker?.terminate();worker=null;busy=false;}
  function close(){if(!protect())return;stop();dialog.close();}
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  detected.addEventListener('close',()=>{highlight=null;drawAll();});

  async function collectModels(current) {
    const collected=[];
    for(const m of current.models.filter(m=>['topografia','geologia'].includes(m.category)&&m.mesh)) {
      const geometry=m.mesh.geometry,p=geometry.getAttribute('position'),index=geometry.getIndex(),n=index?index.count:p.count,array=new Float64Array(n*3);
      // parseSTL already rotated the raw CAD mesh to (X,Z,-Y). Mesh centering and
      // scene rotations are display transforms and must not affect the design.
      for(let i=0;i<n;i++){const j=index?index.getX(i):i;array[i*3]=p.getX(j);array[i*3+1]=-p.getZ(j);array[i*3+2]=p.getY(j);}
      if(array.some(v=>!Number.isFinite(v)))throw Error('Coordenadas inválidas en '+m.name);
      collected.push({name:m.displayName||m.name,path:m.path,category:m.category,positions:array,fingerprint:await fingerprint(array.buffer)});
    }
    return collected;
  }
  async function setMine(name,saved=null) {
    stop();const stamp=++generation;models=[];results.clear();zone=null;reviewed=false;angle=null;updateButtons();message('Cargando geometría de la mina…');
    try {
      if(context.zone()?.name!==name)await context.setMine(name);
      const current=context.zone();if(!current||current.name!==name)throw Error('No se pudo cargar la mina seleccionada.');
      const data=await collectModels(current);if(stamp!==generation)return;
      if(!data.length)throw Error('La mina no tiene modelos de topografía o geología cargados.');
      models=data;
      const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
      for(const m of models)for(let i=0;i<m.positions.length;i++) {const k=i%3;low[k]=Math.min(low[k],m.positions[i]);high[k]=Math.max(high[k],m.positions[i]);}
      const anchor=[(low[0]+high[0])/2,(low[1]+high[1])/2];
      zone=saved?copy(saved):{schema:'minecad-bl-zone/1',id:crypto.randomUUID(),mine:name,level:'',name:'',updatedAt:new Date().toISOString(),anchor,azimuth:context.azimuth(),plan:rectangle([[low[0],high[0]],[low[1],high[1]]]),profile:[],sources:[]};
      if(!saved){const corners=rectangle([[low[0],high[0]],[low[1],high[1]]]).flatMap(p=>[[...p,low[2]],[...p,high[2]]]);zone.profile=rectangle(bounds(corners.map(p=>longitudinal(p,zone))));}
      selection=new Set(zone.sources.filter(s=>s.selected).map(s=>s.path));
      roles=new Map(models.map(m=>[m.path,zone.sources.find(s=>s.path===m.path)?.role||(m.category==='geologia'?'veta':'contexto')]));
      $('[name=mine]').value=name;$('[name=level]').value=zone.level;$('[name=name]').value=zone.name;$('[name=azimuth]').value=zone.azimuth;
      $('[data-info=anchor]').textContent=`Origen longitudinal E ${zone.anchor[0].toFixed(3)} · N ${zone.anchor[1].toFixed(3)} m`;
      for(const v of views){v.selected=-1;v.drawing=false;v.fit();v.sync();}
      dirty=false;updateButtons();
      const failed=current.models.filter(m=>['topografia','geologia'].includes(m.category)&&!m.mesh);
      const changed=saved?.sources.filter(s=>!models.some(m=>m.path===s.path&&m.fingerprint===s.fingerprint))||[];
      sourceWarning=[failed.length?`${failed.length} modelos no se pudieron cargar.`:'',changed.length?`Cambiaron o faltan ${changed.length} fuentes del rebaje guardado. La selección utiliza la geometría disponible actualmente.`:''].filter(Boolean).join(' ');
      message(`${models.length} modelos disponibles, incluida la geología oculta en el visor.${failed.length?' '+failed.length+' modelos sin cargar; revisa el visor antes de continuar.':''}${changed.length?' Cambiaron o faltan '+changed.length+' fuentes del rebaje. Revisa nuevamente la selección.':''}`,failed.length>0||changed.length>0);
      if(saved)detect(false);
    }catch(error){if(stamp===generation){message(error.message,true);updateButtons();}}
  }
  function drawAll(){if(zone)for(const view of views)view.draw();}
  function sourceRecords(){return models.filter(m=>results.get(m.path)?.length).map(m=>({path:m.path,category:m.category,fingerprint:m.fingerprint,selected:selection.has(m.path),role:roles.get(m.path)||'contexto'}));}
  function detect(show=true) {
    try{checkedPolygons();}catch(error){message(error.message,true);return;}
    worker?.terminate();worker=new Worker(new URL('./bl-zone-worker.js',import.meta.url),{type:'module'});
    const job=++token;busy=true;reviewed=false;results.clear();updateButtons();message('Calculando intersecciones en segundo plano…');
    worker.onerror=e=>{if(job!==token)return;worker.terminate();worker=null;busy=false;updateButtons();message('No se pudo ejecutar el recorte: '+e.message,true);};
    worker.onmessage=({data})=>{
      if(data.token!==token)return;
      if(data.type==='model'){results.set(data.path,data.positions);message(`Revisados ${results.size} de ${models.length} modelos…`);}
      if(data.type==='error'){busy=false;worker.terminate();worker=null;updateButtons();message(data.message,true);}
      if(data.type==='done') {
        busy=false;worker.terminate();worker=null;updateButtons();drawAll();
        const found=models.filter(m=>results.get(m.path)?.length);
        message(`${found.length} modelos con superficies dentro de la zona. Revisa la selección antes de guardar. ${sourceWarning}`,!!sourceWarning);
        if(show){pendingSelection=new Set(found.filter(m=>!zone.sources.some(s=>s.path===m.path)||selection.has(m.path)).map(m=>m.path));showReview(found);}
      }
    };
    worker.postMessage({type:'models',models:models.map(m=>({path:m.path,positions:m.positions}))});worker.postMessage({type:'detect',zone,token:job});
  }
  function showReview(found) {
    pendingRoles=new Map(roles);
    const list=detected.querySelector('.bl-model-list');list.replaceChildren();
    for(const [category,title] of [['topografia','Obra minera'],['geologia','Geología']]) {
      const heading=document.createElement('h3');heading.textContent=title;list.append(heading);
      const group=found.filter(m=>m.category===category);
      if(!group.length){const p=document.createElement('p');p.textContent='Sin superficies detectadas.';list.append(p);}
      for(const model of group) {
        const row=document.createElement('div');row.className='bl-model';row.dataset.path=model.path;const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=pendingSelection.has(model.path);check.onchange=()=>{if(check.checked)pendingSelection.add(model.path);else pendingSelection.delete(model.path);drawAll();};label.append(check,document.createTextNode(model.name));
        const role=document.createElement('select');role.setAttribute('aria-label','Función de '+model.name);for(const name of model.category==='geologia'?['veta','contexto']:['contexto','inferior','superior','niveles'])role.add(new Option(SOURCE_ROLES[name],name));role.value=pendingRoles.get(model.path)||'contexto';role.onchange=()=>pendingRoles.set(model.path,role.value);
        const button=document.createElement('button');button.textContent='Resaltar';button.onclick=()=>{highlight=highlight===model.path?null:model.path;for(const r of list.querySelectorAll('.bl-model'))r.classList.remove('highlight');row.classList.toggle('highlight',!!highlight);drawAll();};
        row.append(label,role,button);list.append(row);
      }
    }
    detected.querySelector('.bl-detect-note').textContent=sourceWarning+' Solo se recortan superficies existentes. No se crean tapas ni se deduce la pertenencia a un sólido que envuelva por completo la zona sin cruzarla.';
    detected.showModal();
  }
  detected.querySelector('[data-review=cancel]').onclick=()=>detected.close();
  detected.querySelector('[data-review=accept]').onclick=()=>{
    if(!pendingSelection.size){detected.querySelector('.bl-detect-note').textContent='Selecciona al menos un modelo para continuar.';return;}
    selection=new Set(pendingSelection);roles=new Map(pendingRoles);zone.sources=sourceRecords();reviewed=true;dirty=true;detected.close();drawAll();message(`${selection.size} modelos seleccionados. La zona está lista para guardar.${zone.rebaje&&zone.rebaje.basis!==designBasis(zone)?' Revisa los contornos: cambiaron las referencias del rebaje.':''}`);
  };

  function createView(key,title) {
    const node=document.createElement('section');node.className='bl-view';node.dataset.view=key;
    node.innerHTML=`<h3>${title}</h3><div class="bl-view-tools"><button data-tool="draw">Dibujar polígono</button><button data-tool="finish" hidden>Cerrar polígono</button><button data-tool="cancel" hidden>Cancelar dibujo</button><button data-tool="fit">Encuadrar mina</button><button data-tool="area">Encuadrar zona</button></div><canvas tabindex="0" aria-label="${title}: polígono editable"></canvas><span class="bl-coordinates"></span><div class="bl-view-tools"><label>Vértice <select data-vertex></select></label><label>${key==='plan'?'Este':'Distancia'} <input data-coordinate="0" type="number" step="any"></label><label>${key==='plan'?'Norte':'Z'} <input data-coordinate="1" type="number" step="any"></label><button data-tool="add">Insertar después</button><button data-tool="remove">Quitar vértice</button></div>`;
    $('.bl-views').append(node);const canvas=node.querySelector('canvas'),select=node.querySelector('[data-vertex]'),readout=node.querySelector('.bl-coordinates'),contextCanvas=document.createElement('canvas');
    let ctx=canvas.getContext('2d'),contextStamp='';
    const view={key,selected:-1,drawing:false,backup:null,center:[0,0],scale:1,width:600,height:400,pointer:null,draw,fit,sync};
    const project=p=>key==='plan'?[p[0],p[1]]:longitudinal(p,effective());
    const screen=p=>[(p[0]-view.center[0])*view.scale+view.width/2,view.height/2-(p[1]-view.center[1])*view.scale];
    const world=p=>[(p[0]-view.width/2)/view.scale+view.center[0],(view.height/2-p[1])/view.scale+view.center[1]];
    const eventPoint=e=>{const rect=canvas.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top];};
    function fit(area=false) {
      if(!zone)return;const lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
      function add(p){for(let k=0;k<2;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}}
      if(area)zone[key].forEach(add);else for(const model of models)for(let i=0;i<model.positions.length;i+=3)add(project([model.positions[i],model.positions[i+1],model.positions[i+2]]));
      view.center=lo.map((v,k)=>(v+hi[k])/2);view.scale=Math.min((view.width-60)/Math.max(hi[0]-lo[0],1),(view.height-60)/Math.max(hi[1]-lo[1],1));draw();
    }
    function sync() {
      if(!zone)return;
      if(select.options.length!==zone[key].length){select.replaceChildren();zone[key].forEach((_,i)=>select.add(new Option(String(i+1),i)));}
      select.value=String(view.selected);
      for(const input of node.querySelectorAll('[data-coordinate]')) {input.disabled=view.selected<0||view.drawing;input.value=view.selected>=0?zone[key][view.selected][Number(input.dataset.coordinate)].toFixed(3):'';}
      for(const tool of ['add','remove'])node.querySelector(`[data-tool=${tool}]`).disabled=view.selected<0||view.drawing;
      node.querySelector('[data-tool=finish]').hidden=!view.drawing;node.querySelector('[data-tool=cancel]').hidden=!view.drawing;
      node.querySelector('[data-tool=draw]').disabled=view.drawing;
    }
    function drawMesh(positions,color,fill=false) {
      ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=.6;ctx.beginPath();
      // Context rendering is sampled on very large meshes; detection always uses every triangle.
      const stride=Math.max(1,Math.ceil(positions.length/9/18000))*9;
      for(let i=0;i<positions.length;i+=stride) {
        const triangle=[0,3,6].map(j=>[positions[i+j],positions[i+j+1],positions[i+j+2]]);
        const points=triangle.map(p=>screen(project(p)));
        if(points.every(p=>p[0]<0)||points.every(p=>p[0]>view.width)||points.every(p=>p[1]<0)||points.every(p=>p[1]>view.height))continue;
        ctx.moveTo(...points[0]);ctx.lineTo(...points[1]);ctx.lineTo(...points[2]);ctx.closePath();
      }
      if(fill)ctx.fill();else ctx.stroke();
    }
    function draw() {
      if(view.width<=0||view.height<=0)return;
      ctx.clearRect(0,0,view.width,view.height);ctx.fillStyle='#0a1521';ctx.fillRect(0,0,view.width,view.height);if(!zone)return;
      const step=10**Math.floor(Math.log10(100/view.scale));ctx.strokeStyle='#1c3044';ctx.lineWidth=1;ctx.beginPath();
      const min=world([0,view.height]),max=world([view.width,0]);
      for(let k=0;k<2;k++){let count=0;for(let v=Math.ceil(min[k]/step)*step;v<=max[k]&&count++<300;v+=step){const a=k===0?screen([v,min[1]]):screen([min[0],v]),b=k===0?screen([v,max[1]]):screen([max[0],v]);ctx.moveTo(...a);ctx.lineTo(...b);}}ctx.stroke();
      const stamp=JSON.stringify([generation,view.center,view.scale,view.width,view.height,effective().azimuth]);
      if(stamp!==contextStamp){
        contextStamp=stamp;contextCanvas.width=Math.ceil(view.width);contextCanvas.height=Math.ceil(view.height);
        const main=ctx;ctx=contextCanvas.getContext('2d');
        for(const model of models)drawMesh(model.positions,model.category==='geologia'?'#763e49':'#284939');
        ctx=main;
      }
      ctx.drawImage(contextCanvas,0,0);
      for(const model of models) {
        const positions=results.get(model.path);if(!positions?.length)continue;
        const chosen=detected.open?pendingSelection.has(model.path):selection.has(model.path);
        drawMesh(positions,highlight===model.path?'#ffe06b':chosen?(model.category==='geologia'?'#ff777e':'#7cdd8f'):'#47627a');
      }
      if(zone.rebaje&&angle===null&&zone.rebaje.basis===designBasis(zone)){
        const rings=[...zone.rebaje.sections].sort((a,b)=>a.station-b.station).map(s=>s.contour.map(p=>screen(project(sectionToCAD(zone,s.station,p)))));ctx.strokeStyle='#3aafff';ctx.lineWidth=2;ctx.beginPath();
        for(const [i,ring] of rings.entries()){ring.forEach((p,j)=>ctx[j?'lineTo':'moveTo'](...p));ctx.closePath();if(i&&rings[i-1].length===ring.length)ring.forEach((p,j)=>{ctx.moveTo(...rings[i-1][j]);ctx.lineTo(...p);});}ctx.stroke();
      }
      if(key==='plan') {
        const a=effective().azimuth*Math.PI/180,r=Math.max(view.width,view.height)/view.scale;
        ctx.strokeStyle='#7bb5ef';ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(...screen([zone.anchor[0]-Math.sin(a)*r,zone.anchor[1]-Math.cos(a)*r]));ctx.lineTo(...screen([zone.anchor[0]+Math.sin(a)*r,zone.anchor[1]+Math.cos(a)*r]));ctx.stroke();ctx.setLineDash([]);
      }
      const poly=zone[key];if(poly.length){ctx.beginPath();poly.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...screen(p)));if(!view.drawing)ctx.closePath();ctx.fillStyle='#42bde312';if(!view.drawing)ctx.fill();ctx.strokeStyle=angle===null?'#65d6f1':'#ffba67';ctx.lineWidth=2;ctx.stroke();}
      poly.forEach((p,i)=>{const q=screen(p);ctx.beginPath();ctx.arc(...q,i===view.selected?7:5,0,Math.PI*2);ctx.fillStyle=i===view.selected?'#fff2a8':'#65d6f1';ctx.fill();ctx.fillStyle='#e7f4ff';ctx.font='12px system-ui';ctx.fillText(String(i+1),q[0]+9,q[1]-8);});
      ctx.fillStyle='#c2d6e6';ctx.font='12px system-ui';ctx.fillText(`Escala gráfica: ${(100/view.scale).toFixed(1)} m`,12,view.height-12);
      if(key==='plan'){ctx.fillText('N ↑ · E →',12,20);}else ctx.fillText(`Azimuth ${effective().azimuth.toFixed(1)}° · distancia desde origen / Z`,12,20);
    }
    const observer=new ResizeObserver(()=>{const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio,2);if(rect.width<1||rect.height<1)return;view.width=rect.width;view.height=rect.height;canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);draw();});observer.observe(canvas);
    select.onchange=()=>{view.selected=Number(select.value);sync();draw();};
    for(const input of node.querySelectorAll('[data-coordinate]'))input.onchange=()=>{
      if(!zone||view.selected<0)return;const value=Number(input.value);if(!input.value.trim()||!Number.isFinite(value)||Math.abs(value)>1e8){sync();return;}
      zone[key][view.selected][Number(input.dataset.coordinate)]=value;invalidate();sync();
    };
    node.addEventListener('click',e=>{
      const tool=e.target.dataset.tool;if(!tool||!zone||angle!==null)return;
      if(tool==='fit'||tool==='area'){fit(tool==='area');return;}
      if(tool==='draw'){view.backup=copy(zone[key]);view.drawing=true;view.selected=-1;zone[key]=[];invalidate();}
      if(tool==='cancel'){zone[key]=view.backup;view.drawing=false;view.selected=-1;invalidate();}
      if(tool==='finish'){try{validatePolygon(zone[key]);view.drawing=false;view.backup=null;message('Polígono cerrado. Revisa la geometría de la zona.');}catch(error){message(error.message,true);}}
      if(tool==='add'){if(zone[key].length>=128){message('Máximo 128 vértices por polígono.',true);return;}const i=view.selected,p=zone[key][i],q=zone[key][(i+1)%zone[key].length];zone[key].splice(i+1,0,p.map((v,k)=>(v+q[k])/2));view.selected++;invalidate();}
      if(tool==='remove'){if(zone[key].length<=3){message('El polígono requiere al menos tres vértices.',true);return;}zone[key].splice(view.selected,1);view.selected=Math.min(view.selected,zone[key].length-1);invalidate();}
      sync();draw();
    });
    canvas.oncontextmenu=e=>e.preventDefault();
    canvas.onpointerdown=e=>{
      if(!zone||angle!==null)return;const p=eventPoint(e);canvas.setPointerCapture(e.pointerId);
      if(e.button===1||e.shiftKey){view.pointer={kind:'pan',at:p,center:[...view.center]};e.preventDefault();return;}
      if(e.button!==0)return;
      if(view.drawing){if(zone[key].length>=128){message('Máximo 128 vértices.',true);return;}zone[key].push(world(p));view.selected=zone[key].length-1;invalidate();sync();draw();return;}
      const i=zone[key].findIndex(q=>{const s=screen(q);return Math.hypot(s[0]-p[0],s[1]-p[1])<12;});view.selected=i;
      if(i>=0)view.pointer={kind:'vertex',index:i};sync();draw();
    };
    canvas.onpointermove=e=>{
      if(!zone)return;const p=eventPoint(e),w=world(p);readout.textContent=key==='plan'?`E ${w[0].toFixed(3)} · N ${w[1].toFixed(3)} m`:`Distancia ${w[0].toFixed(3)} · Z ${w[1].toFixed(3)} m`;
      if(view.pointer?.kind==='pan'){view.center=[view.pointer.center[0]-(p[0]-view.pointer.at[0])/view.scale,view.pointer.center[1]+(p[1]-view.pointer.at[1])/view.scale];draw();}
      if(view.pointer?.kind==='vertex'){zone[key][view.pointer.index]=w;invalidate();sync();}
    };
    canvas.onpointerup=canvas.onpointercancel=()=>{view.pointer=null;};
    canvas.addEventListener('wheel',e=>{e.preventDefault();if(!zone)return;const p=eventPoint(e),before=world(p);view.scale=Math.max(.001,Math.min(10000,view.scale*Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.002)));const after=world(p);view.center=view.center.map((v,k)=>v+before[k]-after[k]);draw();},{passive:false});
    views.push(view);
  }
  createView('plan','Planta · polígono XY');createView('profile','Longitudinal · polígono distancia / Z');

  function serializable() {
    readFields();if(views.some(v=>v.drawing))throw Error('Cierra ambos polígonos antes de guardar.');
    if(!reviewed)throw Error('Revisa la geometría detectada y confirma las casillas antes de guardar.');
    zone.updatedAt=new Date().toISOString();zone.sources=sourceRecords();return parseZone(zone);
  }
  function download(data,name) {const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  async function action(name) {
    try {
      if(name==='close'){close();return;}
      if(name==='detect'){if(views.some(v=>v.drawing))throw Error('Cierra ambos polígonos antes de revisar la geometría.');detect();}
      if(name==='save'){const data=serializable(),next=[...library.filter(s=>s.id!==data.id),data];localStorage.setItem(STORAGE,JSON.stringify(next));library=next;dirty=false;renderLibrary();$('[name=saved]').value=data.id;message('Rebaje guardado en este navegador.');const preview=models.filter(m=>selection.has(m.path)).map(m=>({...m,positions:results.get(m.path)}));if(data.rebaje?.sections.length>=2){try{preview.push({name:'Envolvente de diseño BL',category:'rebaje',positions:buildRebaje(data).positions});}catch(error){message('Zona guardada. Envolvente pendiente: '+error.message,true);}}if(data.drilling){if(data.drilling.basis===blastBasis(data)&&data.drilling.holes.length)preview.push({name:'Barrenación BL',category:'barrenos',primitive:'lines',positions:new Float64Array(data.drilling.holes.flatMap(h=>[...h.collar,...h.toe]))});else if(data.drilling.basis!==blastBasis(data))message('Zona guardada. La barrenación tiene referencias anteriores y requiere volver a importarse.',true);}context.onSaved?.(data,preview);}
      if(name==='export'){const data=serializable();download(data,`${data.name.replace(/[^\p{L}\p{N} _-]/gu,'_')}-zona-BL.json`);message('Zona exportada. Las mallas se recuperan desde las fuentes al reabrir.');}
      if(name==='blast'){const data=serializable(),base=createBlastProject(data,models.filter(m=>selection.has(m.path)).map(m=>({...m,role:roles.get(m.path)||'contexto',positions:results.get(m.path)})));download(base,data.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+'-base-voladuras.json');message('Base exportada. En Barrenación y voladuras usa Importar JSON para abrir los cortes reales.');}
      if(name==='holes'){
        const data=serializable(),input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{try{const file=input.files?.[0];if(!file)return;if(file.size>5e6)throw Error('El archivo supera 5 MB.');const drilling=parseDrilling(JSON.parse(await file.text()));if(drilling.zoneId!==data.id||drilling.basis!==blastBasis(data))throw Error('La barrenación pertenece a otra zona o a referencias diferentes. Exporta una base actualizada desde este rebaje.');zone.drilling=drilling;dirty=true;message(`${drilling.holes.length} barrenos importados. Guarda el rebaje para mostrarlos en el visor general.`);}catch(error){message(error.message,true);}};input.click();
      }
      if(name==='sections'){const data=serializable();createSectionReview({zone:data,models:models.filter(m=>selection.has(m.path)).map(m=>({...m,role:roles.get(m.path)||'contexto',positions:results.get(m.path)})),onGenerated:spec=>{zone.sectionSpec=spec;dirty=true;message('Serie de secciones configurada. Guarda el rebaje para conservarla.');},onDesign:design=>{zone.rebaje=design;dirty=true;drawAll();message('Contornos del rebaje actualizados. Guarda el rebaje para conservarlos y mostrarlos en el visor general.');}});}
      if(name==='stl'){const data=serializable(),mesh=buildRebaje(data),url=URL.createObjectURL(new Blob([asciiSTL(mesh.positions)],{type:'model/stl'})),a=document.createElement('a');a.href=url;a.download=data.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+'-envolvente-BL.stl';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message(`Envolvente de diseño exportada: ${mesh.sectionCount} secciones, en coordenadas CAD.`);}
      if(name==='new'){if(protect())await setMine($('[name=mine]').value);}
      if(name==='open'){const saved=library.find(s=>s.id===$('[name=saved]').value);if(!saved)throw Error('Selecciona un rebaje guardado.');if(protect())await setMine(saved.mine,saved);}
      if(name==='preview'){const value=Number($('[name=azimuth]').value);if(!$('[name=azimuth]').value.trim()||!Number.isFinite(value))throw Error('Captura un azimuth válido.');if(views.some(v=>v.drawing))throw Error('Termina el dibujo antes de cambiar la orientación.');angle=((value%360)+360)%360;updateButtons();drawAll();message('Previsualización: el polígono longitudinal conserva distancia y Z, y gira alrededor del origen indicado. Aplica o cancela el cambio.');}
      if(name==='apply-angle'){zone.azimuth=angle;angle=null;invalidate();$('[name=azimuth]').value=zone.azimuth;message('Orientación aplicada. Revisa nuevamente la geometría detectada.');}
      if(name==='cancel-angle'){angle=null;$('[name=azimuth]').value=zone.azimuth;updateButtons();drawAll();message('Se conservó la orientación anterior.');}
      if(name==='import'){
        const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{try{if(!input.files?.length)return;if(input.files[0].size>2e6)throw Error('El JSON supera 2 MB.');const saved=parseZone(JSON.parse(await input.files[0].text()));if(!context.mines().includes(saved.mine))throw Error('La mina del archivo no está disponible en este visor.');if(protect()){await setMine(saved.mine,saved);dirty=true;}}catch(error){message(error.message,true);}};input.click();
      }
    }catch(error){message(error.name==='QuotaExceededError'?'No hay espacio para guardar. Exporta JSON como respaldo.':error.message,true);}
  }
  dialog.addEventListener('click',e=>{const name=e.target.closest('[data-action]')?.dataset.action;if(name)action(name);});
  for(const name of ['name','level'])$(`[name=${name}]`).oninput=()=>{dirty=true;};
  $('[name=mine]').onchange=async()=>{const previous=zone?.mine;if(!protect()){$('[name=mine]').value=previous;return;}await setMine($('[name=mine]').value);};
  window.addEventListener('beforeunload',e=>{if(dialog.open&&dirty){e.preventDefault();e.returnValue='';}});
  return {get active(){return dialog.open;},async open(){if(dialog.open)return;const current=context.zone();if(!current){alert('Carga una mina antes de abrir el editor BL.');return;}$('[name=mine]').replaceChildren(...context.mines().map(name=>new Option(name,name)));dialog.showModal();loadLibrary();await setMine(current.name);}};
}
