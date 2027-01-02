import { DXF_LIMITS } from './dxf-geometry.js';

export function createDxfImports({THREE,sceneGroup,cadToScene,onChange=()=>{},onFit=()=>{}}){
  const states=new WeakMap(),root=new THREE.Group();root.name='MineCAD DXF imports';sceneGroup.add(root);
  const panel=document.createElement('details');panel.id='dxf-imports';panel.className='model-category';
  const summary=document.createElement('summary');summary.textContent='Información adicional';
  const toggle=document.createElement('button');toggle.type='button';toggle.className='ctrl-btn category-toggle';summary.append(toggle);panel.append(summary);
  const controls=document.createElement('div');controls.className='dxf-controls';
  const input=document.createElement('input');input.type='file';input.accept='.dxf';input.multiple=true;input.hidden=true;input.id='dxf-file';
  const add=document.createElement('button');add.id='dxf-import';add.type='button';add.className='ctrl-btn';add.textContent='Importar DXF';add.onclick=()=>input.click();
  const fit=document.createElement('button');fit.type='button';fit.className='ctrl-btn';fit.textContent='Encuadrar todo';fit.onclick=onFit;
  const note=document.createElement('p');note.className='dxf-note';note.textContent='WCS · metros · Solo esta sesión. No se sube al repositorio.';
  const status=document.createElement('p');status.id='dxf-status';status.className='dxf-note';status.setAttribute('role','status');
  const list=document.createElement('div');list.id='dxf-files';controls.append(add,fit,input,note,status);panel.append(controls,list);
  const style=document.createElement('style');style.textContent='#dxf-imports .dxf-controls{padding:8px 10px}#dxf-imports .dxf-controls button{font-size:11px;padding:5px 7px;margin:2px}#dxf-imports .dxf-note{font-size:10px;color:#aab8ca;line-height:1.4;margin:6px 0;overflow-wrap:anywhere}#dxf-imports .dxf-file{padding:6px 10px;border-top:1px solid #243044;font-size:11px}#dxf-imports .dxf-file>summary{display:flex;align-items:center;gap:5px;cursor:pointer;overflow-wrap:anywhere}#dxf-imports .dxf-file button{font-size:10px;padding:2px 5px;margin-left:auto}#dxf-imports .dxf-layer{display:grid;grid-template-columns:15px 22px minmax(40px,1fr);gap:5px;align-items:center;padding:5px 0}#dxf-imports .dxf-layer input[type=color]{padding:0;width:22px;height:19px;border:0;background:none}#dxf-imports .dxf-layer input[type=range]{grid-column:2/4;width:100%;height:12px}#dxf-imports input[type=checkbox]{accent-color:#00c8ef}#dxf-imports .dxf-warning{font-size:10px;color:#efb978;margin:5px 0;overflow-wrap:anywhere}';document.head.append(style);
  let active=null,worker=null,rejectPending=null,busy=false,serial=0,generation=0;
  const state=()=>active?.state;
  function allObjects(){return (state()?.files||[]).flatMap(file=>file.layers.flatMap(layer=>layer.objects));}
  function sync(geometry=false){
    for(const file of state()?.files||[])for(const layer of file.layers)for(const object of layer.objects){
      object.mesh.visible=file.visible&&layer.visible&&(object.primitive!=='areas'||file.fillAreas);
      object.mesh.material.opacity=layer.opacity*object.baseOpacity;object.mesh.material.transparent=object.mesh.material.opacity<1;object.mesh.material.depthWrite=object.baseOpacity===1&&layer.opacity===1;
      object.mesh.material.color.setHex(layer.override??object.originalColor);object.color=object.mesh.material.color.getHex();object.visible=object.mesh.visible;object.opacity=object.mesh.material.opacity;
    }
    onChange({geometry});
  }
  function render(){
    list.replaceChildren();add.disabled=busy||!active?.origin;fit.disabled=!state()?.files.length||busy;status.textContent=state()?.message||(!active?.origin?'Espera a que cargue la mina.':'');
    const any=(state()?.files||[]).some(file=>file.visible&&file.layers.some(layer=>layer.visible));toggle.disabled=busy||!state()?.files.length;toggle.textContent=any?'Apagar todo':'Encender todo';toggle.setAttribute('aria-label',toggle.textContent+' en Información adicional');
    for(const file of state()?.files||[]){
      const section=document.createElement('details');section.className='dxf-file';section.open=file.open;section.dataset.file=file.id;section.ontoggle=()=>{if(section.isConnected)file.open=section.open;};
      const title=document.createElement('summary'),check=document.createElement('input'),name=document.createElement('span'),remove=document.createElement('button');
      check.type='checkbox';check.checked=file.visible;check.setAttribute('aria-label','Mostrar archivo '+file.name);check.onclick=e=>e.stopPropagation();check.onchange=()=>{file.visible=check.checked;sync();render();};name.textContent=file.name;
      remove.type='button';remove.textContent='Retirar';remove.setAttribute('aria-label','Retirar archivo '+file.name);remove.onclick=e=>{e.preventDefault();e.stopPropagation();for(const layer of file.layers)for(const item of layer.objects){file.group.remove(item.mesh);item.mesh.geometry.dispose();item.mesh.material.dispose();}root.remove(file.group);state().files=state().files.filter(f=>f!==file);state().message='Archivo retirado.';sync(true);render();};title.append(check,name,remove);section.append(title);
      const info=document.createElement('p');info.className='dxf-note';info.textContent=file.entities+' entidades · '+file.layers.length+' layers';section.append(info);
      if(file.layers.some(layer=>layer.objects.some(item=>item.primitive==='areas'))){const label=document.createElement('label'),fill=document.createElement('input');label.className='dxf-note';fill.type='checkbox';fill.checked=file.fillAreas;fill.setAttribute('aria-label','Rellenar áreas de '+file.name);fill.onchange=()=>{file.fillAreas=fill.checked;sync();};label.append(fill,document.createTextNode(' Rellenar áreas'));section.append(label);}
      for(const layer of file.layers){
        const row=document.createElement('label');row.className='dxf-layer';row.dataset.layer=layer.name;
        const checkbox=document.createElement('input'),color=document.createElement('input'),label=document.createElement('span'),opacity=document.createElement('input');
        checkbox.type='checkbox';checkbox.checked=layer.visible;checkbox.setAttribute('aria-label','Mostrar layer '+layer.name);checkbox.onchange=()=>{layer.visible=checkbox.checked;sync();render();};
        color.type='color';color.value='#'+(layer.override??layer.color).toString(16).padStart(6,'0');color.setAttribute('aria-label','Color de '+layer.name);color.oninput=()=>{layer.override=parseInt(color.value.slice(1),16);sync();};
        label.textContent=layer.name+' ('+layer.entities+')';opacity.type='range';opacity.min=5;opacity.max=100;opacity.value=Math.round(layer.opacity*100);opacity.setAttribute('aria-label','Opacidad de '+layer.name);opacity.oninput=()=>{layer.opacity=Number(opacity.value)/100;sync();};row.append(checkbox,color,label,opacity);section.append(row);
      }
      for(const warning of file.warnings){const text=document.createElement('p');text.className='dxf-warning';text.textContent=warning;section.append(text);}
      list.append(section);
    }
  }
  function build(result,file,origin){
    const id='dxf-'+(++serial),group=new THREE.Group();group.name=file.name;group.userData.dxfVertices=result.vertices;
    const record={id,name:file.name,visible:true,open:true,fillAreas:true,origin:origin.clone(),group,entities:result.entities,warnings:result.warnings,layers:[]};
    for(const source of result.layers){
      const layer={name:source.name,color:source.color,visible:source.visible,entities:source.entities,opacity:1,objects:[]};
      for(const bucket of source.groups)for(const [primitive,positions] of [['lines',bucket.lines],['triangles',bucket.triangles],['areas',bucket.areas]]){
        if(!positions.length)continue;
        const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.computeBoundingBox();geometry.computeBoundingSphere();
        const baseOpacity=primitive==='areas'?.32:1;
        const material=primitive==='lines'?new THREE.LineBasicMaterial({color:bucket.color}):new THREE.MeshStandardMaterial({color:bucket.color,side:THREE.DoubleSide,roughness:.85,transparent:baseOpacity<1,opacity:baseOpacity,depthWrite:baseOpacity===1,polygonOffset:primitive==='areas',polygonOffsetFactor:1,polygonOffsetUnits:1});
        if(primitive!=='lines')geometry.computeVertexNormals();
        const mesh=primitive==='lines'?new THREE.LineSegments(geometry,material):new THREE.Mesh(geometry,material);mesh.userData.dxf={file:id,layer:layer.name,primitive};group.add(mesh);
        const object={path:id+'/'+record.layers.length+'/'+layer.objects.length,displayName:file.name+' · '+layer.name,category:'dxf',mesh,visible:record.visible&&layer.visible,opacity:baseOpacity,color:bucket.color,originalColor:bucket.color,baseOpacity,primitive};layer.objects.push(object);
      }record.layers.push(layer);
    }root.add(group);return record;
  }
  function parse(buffer,origin){return new Promise((resolve,reject)=>{
    const task=new Worker(new URL('./dxf-worker.js',import.meta.url));let settled=false;worker=task;
    const timer=setTimeout(()=>finish(Error('El DXF tardó demasiado. Divide el archivo en capas más pequeñas.')),45000);
    const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);task.terminate();if(worker===task){worker=null;rejectPending=null;}if(error)reject(error);else resolve(result);};
    rejectPending=error=>finish(error);
    task.onmessage=event=>finish(event.data.error?Error(event.data.error):null,event.data.result);task.onerror=()=>finish(Error('No se pudo interpretar el DXF. Exporta como DXF de texto ASCII.'));
    task.postMessage({buffer,matrix:cadToScene.elements,origin:origin.toArray()},[buffer]);
  });}
  input.onchange=async()=>{
    const selected=[...input.files];input.value='';if(busy||!active?.origin)return;
    const context=active,token=generation,issues=[];busy=true;panel.open=true;
    try{for(const file of selected){
      if(token!==generation)break;context.state.message='Leyendo '+file.name+'…';render();
      try{
        if(!/\.dxf$/i.test(file.name))throw Error('Solo se admiten archivos .dxf.');if(file.size>DXF_LIMITS.bytes)throw Error('El DXF supera el límite de 30 MB.');
        const buffer=await file.arrayBuffer();if(token!==generation)break;const result=await parse(buffer,context.origin);if(token!==generation)break;
        if(root.children.reduce((sum,group)=>sum+(group.userData.dxfVertices||0),result.vertices)>DXF_LIMITS.sessionVertices)throw Error('Hay demasiada geometría DXF en esta sesión. Retira archivos antes de añadir más.');
        context.state.files.push(build(result,file,context.origin));context.state.message=file.name+': '+result.entities+' entidades importadas.'+(result.warnings.length?' Revisa los avisos del archivo.':'');sync(true);
      }catch(error){if(token===generation){issues.push(file.name+': '+error.message);context.state.message=issues.at(-1);}}
      render();
    }}finally{if(token===generation&&issues.length)context.state.message=issues.join(' · ');busy=false;render();}
  };
  toggle.onclick=event=>{event.preventDefault();event.stopPropagation();const any=(state()?.files||[]).some(file=>file.visible&&file.layers.some(layer=>layer.visible));for(const file of state()?.files||[]){file.visible=!any;for(const layer of file.layers)layer.visible=!any;}sync();render();};
  render();
  return {
    panel,
    get models(){return allObjects().filter(item=>item.primitive!=='lines');},
    get referenceModels(){return allObjects();},
    get pickables(){return allObjects().filter(item=>item.visible&&item.mesh.visible).map(item=>item.mesh);},
    get printLines(){return allObjects().filter(item=>item.primitive==='lines').map(item=>{const raw=item.mesh.geometry.attributes.position.array,p=item.mesh.position,positions=new Float32Array(raw.length);for(let i=0;i<raw.length;i+=3){positions[i]=raw[i]+p.x;positions[i+1]=raw[i+1]+p.y;positions[i+2]=raw[i+2]+p.z;}return {name:item.displayName,positions,color:item.color,visible:item.visible&&item.mesh.visible};});},
    expandBounds(box){let found=false;for(const item of allObjects())if(item.visible&&item.mesh.visible){item.mesh.updateMatrixWorld(true);box.expandByObject(item.mesh);found=true;}return found;},
    setAllVisible(value){for(const file of state()?.files||[])file.visible=value;sync();render();},
    setZone(zone,origin){
      if(busy&&active)active.state.message='Importación cancelada al cambiar de mina.';
      generation++;rejectPending?.(Error('Se canceló la importación al cambiar de mina.'));worker?.terminate();worker=null;rejectPending=null;
      for(const child of root.children)child.visible=false;
      if(!zone||!origin){active=null;render();return;}
      if(!states.has(zone))states.set(zone,{files:[],message:''});active={zone,origin:origin.clone(),state:states.get(zone)};
      for(const file of active.state.files){file.group.visible=true;for(const layer of file.layers)for(const item of layer.objects)item.mesh.position.copy(file.origin).sub(origin);}
      sync(true);render();
    }
  };
}
