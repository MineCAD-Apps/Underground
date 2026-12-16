import { buildUtilityRouting } from './utility-routing.js';
import { placeUtilityLabel } from './utility-label-layout.js';
const LAYERS = [
  { key: 'bombeo', label: 'Bombeo', color: 0xfff34b },
  { key: 'instalacion-electrica', label: 'Instalación eléctrica', color: 0xff70e8 },
  { key: 'rutas-acarreo', label: 'Rutas de acarreo', color: 0x4dffb0 }
];
const LINE_WIDTH = 4;

export function parseUtilityPolylines(text) {
  return parseUtilityNetwork(text).polylines;
}

export function parseUtilityNetwork(text) {
  const data = JSON.parse(text.replace(/^\uFEFF/, ''));
  const obras = Array.isArray(data) ? data : data?.obras;
  if (!Array.isArray(obras)) {
    throw new Error('El JSON debe contener una lista de obras con vértices 3D.');
  }

  const polylines = obras.map((obra, index) => {
    const vertices = obra?.vertices;
    if (!Array.isArray(vertices) || vertices.length < 2 || vertices.some(point =>
      !Array.isArray(point) || point.length !== 3 || !point.every(Number.isFinite)
    ) || vertices.every(point => point.every((value, axis) => value === vertices[0][axis]))) {
      throw new Error(`Línea ${index + 1}: se requieren al menos dos vértices [X, Y, Z].`);
    }
    return vertices;
  });
  const sourceLabels = Array.isArray(data) ? [] : (data.etiquetas ?? []);
  if (!Array.isArray(sourceLabels)) throw new Error('Las etiquetas deben ser una lista.');
  const etiquetas = sourceLabels.map((label, index) => {
    if (typeof label?.texto !== 'string' || !label.texto.trim() ||
        !Array.isArray(label.posicion) || label.posicion.length !== 3 ||
        !label.posicion.every(Number.isFinite) ||
        (label.prioridad !== undefined && !Number.isFinite(label.prioridad))) {
      throw new Error(`Etiqueta ${index + 1}: se requieren texto y posicion [X, Y, Z].`);
    }
    return label;
  });
  if (!polylines.length && !etiquetas.length) throw new Error('La red no contiene líneas ni etiquetas.');
  return { polylines, etiquetas };
}

export function createUtilityLayers(THREE, sceneGroup, cadToScene, onVisibilityChange = () => {}, isPointVisible = () => true, onLabelInteraction = () => {}) {
  const zoneStates = new WeakMap();
  const wideLines = THREE.LineSegments2 && THREE.LineSegmentsGeometry && THREE.LineMaterial;
  let active = null;
  const container = document.getElementById('canvas-container');
  const labelOverlay = document.createElement('div');
  labelOverlay.id = 'network-labels';
  // Keep labels positioned even when an older HTML stylesheet is cached.
  Object.assign(labelOverlay.style, {
    position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden', zIndex: '3'
  });
  container.appendChild(labelOverlay);
  const mainCanvas = container.querySelector('canvas');
  const svgNS = 'http://www.w3.org/2000/svg', leaders = document.createElementNS(svgNS, 'svg');
  Object.assign(leaders.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});
  leaders.setAttribute('aria-hidden','true');labelOverlay.append(leaders);
  let dragging = null, nextEndpoint = 'from';
  const coneAxis = new THREE.Vector3(0, 1, 0);
  const transform = new THREE.Object3D();
  const worldPoint = new THREE.Vector3();
  const cameraPoint = new THREE.Vector3();
  const pathPoint = new THREE.Vector3();
  let viewportHeight = 1;
  let animationTime = 0;
  let lastTimestamp = null;

  const status = document.getElementById('network-status');
  const layers = LAYERS.map(({ key, label, color }) => {
    const group = new THREE.Group();
    const style = { color, transparent: true, depthTest: false, depthWrite: false };
    const material = wideLines
      ? new THREE.LineMaterial({ ...style, linewidth: LINE_WIDTH, alphaToCoverage: true })
      : new THREE.LineBasicMaterial(style);
    const toggle = document.getElementById(`utility-${key}`);
    toggle.disabled = true;
    const layer = { key, label, color, group, material, toggle, paths: [], labels: [], cones: null, routeLine:null, routeMarkers:null };
    sceneGroup.add(group);
    toggle.addEventListener('click', async () => {
      if (!active) return;
      const context = active;
      const state = context.states[key];
      if (!state.polylines) {
        toggle.disabled = true;
        toggle.setAttribute('aria-busy', 'true');
        status.textContent = 'Cargando ' + label.toLowerCase() + '…';
        try {
          const response = await fetch(context.zone.path + key + '.json', { cache: 'no-store' });
          if (!response.ok) throw new Error(response.status === 404 ? 'Falta ' + key + '.json en la carpeta de esta mina.' : 'HTTP ' + response.status);
          const data = parseUtilityNetwork(await response.text());
          if (active !== context) return;
          Object.assign(state, data);
          state.routing = buildUtilityRouting(data.polylines,data.etiquetas);
        } catch (error) {
          if (active === context) status.textContent = label + '. ' + error.message;
          return;
        } finally {
          if (active === context) {
            toggle.disabled = false;
            toggle.removeAttribute('aria-busy');
          }
        }
      }
      if (active !== context) return;
      state.visible = !state.visible;
      status.textContent = '';
      render(layer);
      notify();
    });
    return layer;
  });
  const tools = document.createElement('div');tools.id='network-label-tools';tools.hidden=true;
  tools.innerHTML='<p class="network-help">Arrastra las etiquetas con mouse o dedo. La guía conserva su punto original.</p><button type="button" class="ctrl-btn" id="network-label-reset">Restablecer etiquetas</button><details id="network-distances"><summary>Distancias entre elementos</summary><label>Red<select id="network-distance-service"></select></label><label>Desde<select id="network-distance-from"></select></label><label>Hasta<select id="network-distance-to"></select></label><p class="network-help">Selecciona dos etiquetas o elige los elementos de la lista.</p><output id="network-distance-value" aria-live="polite"></output><p id="network-distance-detail" class="network-help"></p><button type="button" class="ctrl-btn" id="network-distance-clear">Limpiar medición</button></details>';
  document.getElementById('network-controls').append(tools);
  const find=id=>tools.querySelector('#'+id),distanceDetails=find('network-distances'),serviceSelect=find('network-distance-service'),fromSelect=find('network-distance-from'),toSelect=find('network-distance-to'),distanceValue=find('network-distance-value'),distanceDetail=find('network-distance-detail');
  const metres=value=>value.toLocaleString('es-MX',{minimumFractionDigits:1,maximumFractionDigits:1})+' m';
  const storageKey=layer=>'minecad-service-labels:'+active.zone.path+':'+layer.key;
  function offsetsFor(layer){try{const data=JSON.parse(localStorage.getItem(storageKey(layer))||'{}');return data&&typeof data==='object'?data:{};}catch{return {};}}
  function saveOffsets(layer){if(!active)return;const offsets=Object.create(null);for(const label of layer.labels)if(label.offset)offsets[label.id]=label.offset;try{localStorage.setItem(storageKey(layer),JSON.stringify(offsets));}catch{}}
  function removeRoute(layer){
    if(layer.routeLine){layer.group.remove(layer.routeLine);layer.routeLine.geometry.dispose();layer.routeLine.material.dispose();layer.routeLine=null;}
    layer.routeMarkers?.remove();layer.routeMarkers=null;
  }
  function routeVisible(layer){return layer.group.visible&&distanceDetails.open&&serviceSelect.value===layer.key;}
  function drawRoute(layer,route){
    removeRoute(layer);if(!route)return;
    const positions=[],a=new THREE.Vector3(),b=new THREE.Vector3();
    for(let i=1;i<route.points.length;i++){a.set(...route.points[i-1]).applyMatrix4(cadToScene).sub(active.origin);b.set(...route.points[i]).applyMatrix4(cadToScene).sub(active.origin);positions.push(a.x,a.y,a.z,b.x,b.y,b.z);}
    if(positions.length){
      const material=wideLines?new THREE.LineMaterial({color:0xffffff,linewidth:2.5,transparent:true,opacity:.95,depthTest:false,depthWrite:false}):new THREE.LineBasicMaterial({color:0xffffff,depthTest:false,depthWrite:false});
      if(wideLines)material.resolution.copy(layer.material.resolution);
      layer.routeLine=wideLines?new THREE.LineSegments2(new THREE.LineSegmentsGeometry().setPositions(positions),material):new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(positions,3)),material);
      layer.routeLine.renderOrder=7;layer.group.add(layer.routeLine);
    }
    const group=document.createElementNS(svgNS,'g');
    for(const point of [route.from.position,route.to.position]){const circle=document.createElementNS(svgNS,'circle');circle.setAttribute('r','4');circle.setAttribute('stroke','#ffffff');circle.setAttribute('stroke-width','1.5');circle.setAttribute('fill','#'+layer.color.toString(16).padStart(6,'0'));circle.position=new THREE.Vector3(...point).applyMatrix4(cadToScene).sub(active.origin);group.append(circle);}
    leaders.append(group);layer.routeMarkers=group;
  }
  function updateMeasurement(){
    const layer=layers.find(l=>l.key===serviceSelect.value),state=active?.states[layer?.key];
    for(const other of layers){if(other.routeLine)other.routeLine.visible=routeVisible(other);if(other.routeMarkers)other.routeMarkers.style.display=routeVisible(other)?'':'none';for(const label of other.labels)label.element.classList.remove('network-label-selected');}
    distanceValue.textContent='';distanceDetail.textContent='';if(!layer||!state)return;
    const m=state.measurement||{from:null,to:null};
    for(const index of [m.from,m.to])if(index!==null)layer.labels[index]?.element.classList.add('network-label-selected');
    if(m.from===null||m.to===null){removeRoute(layer);distanceDetail.textContent=state.etiquetas.length?'Elige el origen y el destino.':'Esta red no tiene etiquetas de elementos.';return;}
    const route=state.routing?.route(m.from,m.to);drawRoute(layer,route);
    if(!route){distanceDetail.textContent='Los elementos están en tramos desconectados. Revisa las uniones de la red en AutoCAD.';return;}
    distanceValue.textContent=metres(route.distance);
    distanceDetail.textContent='Recorrido mínimo por la red 3D. Referencias a '+metres(route.from.offset)+' y '+metres(route.to.offset)+' de la línea; extremos marcados en blanco.';
    if(layer.routeLine)layer.routeLine.visible=routeVisible(layer);if(layer.routeMarkers)layer.routeMarkers.style.display=routeVisible(layer)?'':'none';
  }
  function refreshTools(){
    tools.hidden=!layers.some(l=>l.group.visible);
    const available=layers.filter(l=>l.group.visible&&l.key!=='rutas-acarreo'),selected=serviceSelect.value;
    serviceSelect.replaceChildren(...available.map(layer=>new Option(layer.label,layer.key)));if(available.some(l=>l.key===selected))serviceSelect.value=selected;
    distanceDetails.hidden=!available.length;
    const layer=available.find(l=>l.key===serviceSelect.value),state=active?.states[layer?.key];
    for(const [select,key] of [[fromSelect,'from'],[toSelect,'to']]){
      select.replaceChildren(new Option(key==='from'?'Selecciona origen':'Selecciona destino',''));
      if(state){state.measurement??={from:null,to:null};for(const [i,label] of state.etiquetas.entries())select.add(new Option(label.texto.trim()+' · Z '+label.posicion[2].toFixed(1),String(i)));select.value=state.measurement[key]===null?'':String(state.measurement[key]);}select.disabled=!state?.etiquetas.length;
    }
    updateMeasurement();
  }
  function pickLabel(layer,index){
    if(layer.key==='rutas-acarreo')return;
    serviceSelect.value=layer.key;distanceDetails.open=true;const state=active.states[layer.key];state.measurement??={from:null,to:null};
    if(nextEndpoint==='from'){state.measurement={from:index,to:null};nextEndpoint='to';}else{state.measurement.to=index;nextEndpoint='from';}
    refreshTools();
  }
  serviceSelect.onchange=()=>{nextEndpoint='from';refreshTools();};
  for(const [select,key] of [[fromSelect,'from'],[toSelect,'to']])select.onchange=()=>{const state=active?.states[serviceSelect.value];if(!state)return;state.measurement??={from:null,to:null};state.measurement[key]=select.value===''?null:Number(select.value);nextEndpoint=state.measurement.from===null?'from':'to';updateMeasurement();};
  distanceDetails.addEventListener('toggle',updateMeasurement);
  find('network-distance-clear').onclick=()=>{const state=active?.states[serviceSelect.value];if(state)state.measurement={from:null,to:null};nextEndpoint='from';refreshTools();};
  find('network-label-reset').onclick=()=>{for(const layer of layers){for(const label of layer.labels)label.offset=null;if(active)try{localStorage.removeItem(storageKey(layer));}catch{}}};

  function render(layer) {
    const { key, group, material, toggle } = layer;
    if(dragging?.layer===layer)dragging=null;
    layer.labels.forEach(({ element, leaderGroup }) => {element.remove();leaderGroup.remove();});
    removeRoute(layer);
    layer.labels = [];
    layer.paths = [];
    if (layer.cones) {
      layer.cones.material.dispose();
      layer.cones = null;
    }
    for (const line of group.children.slice()) {
      group.remove(line);
      line.geometry.dispose();
      if (line.isInstancedMesh) line.dispose();
    }

    const state = active?.states[key];
    const polylines = state?.polylines;
    toggle.disabled = !active;
    toggle.removeAttribute('aria-busy');
    group.visible = Boolean(polylines && state.visible);
    toggle.classList.toggle('active', group.visible);
    toggle.setAttribute('aria-pressed', String(group.visible));
    if (!polylines) return;

    const segments = [];
    const previous = new THREE.Vector3();
    const point = new THREE.Vector3();
    // Use the STL transform and offset so CAD service lines share the same scene.
    for (const vertices of polylines) {
      const path = { segments: [], length: 0 };
      previous.set(...vertices[0]).applyMatrix4(cadToScene).sub(active.origin);
      for (let i = 1; i < vertices.length; i++) {
        point.set(...vertices[i]).applyMatrix4(cadToScene).sub(active.origin);
        if (point.equals(previous)) continue;
        const length = previous.distanceTo(point);
        path.segments.push({
          start: previous.clone(), direction: point.clone().sub(previous).divideScalar(length),
          offset: path.length, length
        });
        path.length += length;
        segments.push(previous.x, previous.y, previous.z, point.x, point.y, point.z);
        previous.copy(point);
      }
      path.count = Math.max(1, Math.min(32, Math.ceil(path.length / 60)));
      layer.paths.push(path);
    }

    if (segments.length) {
      const positions = new Float32Array(segments);
      const line = wideLines
        ? new THREE.LineSegments2(new THREE.LineSegmentsGeometry().setPositions(positions), material)
        : new THREE.LineSegments(new THREE.BufferGeometry()
          .setAttribute('position', new THREE.BufferAttribute(positions, 3)), material);
      line.renderOrder = 5;
      group.add(line);
      const count = layer.paths.reduce((total, path) => total + path.count, 0);
      layer.cones = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.45, 1.5, 10),
        new THREE.MeshBasicMaterial({ color: layer.color, depthTest: false, depthWrite: false, transparent: true }),
        count
      );
      layer.cones.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      layer.cones.frustumCulled = false;
      layer.cones.visible = false;
      layer.cones.renderOrder = 6;
      group.add(layer.cones);
    }
    const savedOffsets=offsetsFor(layer);
    for (const [index,label] of state.etiquetas.entries()) {
      const element = document.createElement('div');
      element.className = 'network-label';
      Object.assign(element.style, {
        position: 'absolute', padding: '4px 8px', border: '1px solid', borderRadius: '4px',
        background: 'rgba(5, 14, 24, 0.94)', color: '#f3f8ff', fontSize: '13px',
        lineHeight: '1.35', whiteSpace: 'pre', maxWidth: '300px', overflow: 'hidden',
        textOverflow: 'ellipsis', boxShadow: '0 1px 6px #000',pointerEvents:'auto',cursor:'grab',touchAction:'none',userSelect:'none'
      });
      element.textContent = label.texto.replace(/%%d/gi, '°').replace(/%%p/gi, '±')
        .replace(/%%c/gi, '⌀').replace(/%%[uok]/gi, '');
      element.style.borderColor = '#' + layer.color.toString(16).padStart(6, '0');
      const id=String(label.id||label.handle||JSON.stringify([label.texto,label.posicion,index]));
      const leaderGroup=document.createElementNS(svgNS,'g'),leader=document.createElementNS(svgNS,'line'),dot=document.createElementNS(svgNS,'circle');
      leader.setAttribute('stroke',element.style.borderColor);leader.setAttribute('stroke-width','1');dot.setAttribute('r','2.5');dot.setAttribute('fill',element.style.borderColor);leaderGroup.append(leader,dot);leaders.append(leaderGroup);
      const saved=savedOffsets[id],offset=saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.y)?saved:null;
      element.setAttribute('role','button');element.tabIndex=0;element.title=element.textContent+' · Arrastra para mover. Toca dos etiquetas para medir por la red.';element.dataset.service=layer.key;element.dataset.labelIndex=index;
      element.hidden = true;
      element.style.display = 'none';
      labelOverlay.appendChild(element);
      const record={
        id,element,leaderGroup,leader,dot,offset,prioridad: label.prioridad ?? 0,
        position: new THREE.Vector3(...label.posicion).applyMatrix4(cadToScene).sub(active.origin)
      };layer.labels.push(record);
      element.addEventListener('pointerdown',event=>{if(event.button!==0||!record.rect)return;event.preventDefault();event.stopPropagation();onLabelInteraction();record.suppressClick=false;dragging={record,layer,pointer:event.pointerId,x:event.clientX,y:event.clientY,start:{...record.rect.offset},previous:record.offset,moved:false};element.setPointerCapture(event.pointerId);element.style.cursor='grabbing';});
      element.addEventListener('pointermove',event=>{if(dragging?.record!==record||event.pointerId!==dragging.pointer)return;event.preventDefault();event.stopPropagation();const dx=event.clientX-dragging.x,dy=event.clientY-dragging.y;if(Math.hypot(dx,dy)>3)dragging.moved=true;if(dragging.moved)record.offset={x:dragging.start.x+dx,y:dragging.start.y+dy};});
      const end=event=>{if(dragging?.record!==record||event.pointerId!==dragging.pointer)return;event.stopPropagation();const gesture=dragging;dragging=null;element.style.cursor='grab';if(element.hasPointerCapture(event.pointerId))element.releasePointerCapture(event.pointerId);if(event.type==='pointerup'){record.suppressClick=gesture.moved;if(gesture.moved)saveOffsets(layer);}else record.offset=gesture.previous;};
      for(const type of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(type,end);
      element.addEventListener('click',event=>{event.stopPropagation();if(record.suppressClick){record.suppressClick=false;return;}pickLabel(layer,index);});
      element.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();pickLabel(layer,index);}});
    }
  }

  function notify() {
    refreshTools();
    onVisibilityChange(layers.some(({ group }) => group.visible));
  }

  return {
    update(timestamp, camera) {
      // Freeze when hidden or the browser suspends animation, avoiding a large jump on return.
      if (lastTimestamp !== null && layers.some(layer => layer.group.visible)) {
        animationTime += Math.min(0.1, Math.max(0, (timestamp - lastTimestamp) / 1000));
      }
      lastTimestamp = timestamp;
      camera.updateMatrixWorld(true);
      const containerRect=container.getBoundingClientRect(),canvasRect=mainCanvas?.getBoundingClientRect()||containerRect;
      const viewport={x:canvasRect.left-containerRect.left,y:canvasRect.top-containerRect.top,width:Math.max(1,canvasRect.width),height:Math.max(1,canvasRect.height)};
      const labelScale = window.matchMedia('(max-width: 600px), (pointer: coarse)').matches ? 0.6 : 1;
      const labels = layers.flatMap(layer => layer.labels.map(label => ({label, visible:layer.group.visible}))).sort((a,b)=>b.label.prioridad-a.label.prioridad);
      let rank = labels.length;
      for (const {label,visible} of labels) {
        const {element,position,leader,leaderGroup,dot}=label;
        element.style.zIndex = String(dragging?.record===label?10000:rank--);
        element.style.transformOrigin = 'top left';
        element.style.transform = 'scale(' + labelScale + ')';
        element.style.maxWidth=Math.max(24,Math.min(300,(viewport.width-16)/labelScale))+'px';
        worldPoint.copy(position).applyMatrix4(sceneGroup.matrixWorld);
        const clipped = !isPointVisible(worldPoint);
        worldPoint.project(camera);
        element.hidden = clipped || !visible || worldPoint.z < -1 || worldPoint.z > 1 ||
          Math.abs(worldPoint.x) > 1 || Math.abs(worldPoint.y) > 1;
        element.style.display = element.hidden ? 'none' : 'block';
        leaderGroup.style.display=element.hidden?'none':'';
        if (element.hidden) continue;

        const x = viewport.x+(worldPoint.x+1)*.5*viewport.width,y=viewport.y+(1-worldPoint.y)*.5*viewport.height;
        const layout=placeUtilityLabel({x,y},{width:element.offsetWidth*labelScale,height:element.offsetHeight*labelScale},label.offset,viewport);label.rect=layout;
        element.style.left=layout.left+'px';element.style.top=layout.top+'px';
        for(const [key,value] of Object.entries(layout.leader))leader.setAttribute(key,String(value));dot.setAttribute('cx',x);dot.setAttribute('cy',y);
      }
      for(const layer of layers)if(layer.routeMarkers){
        layer.routeMarkers.style.display=routeVisible(layer)?'':'none';
        for(const marker of layer.routeMarkers.children){worldPoint.copy(marker.position).applyMatrix4(sceneGroup.matrixWorld);const clipped=!isPointVisible(worldPoint);worldPoint.project(camera);marker.style.display=clipped||Math.abs(worldPoint.x)>1||Math.abs(worldPoint.y)>1||Math.abs(worldPoint.z)>1?'none':'';marker.setAttribute('cx',viewport.x+(worldPoint.x+1)*.5*viewport.width);marker.setAttribute('cy',viewport.y+(1-worldPoint.y)*.5*viewport.height);}
      }
      for (const layer of layers) {
        if (!layer.group.visible || !layer.cones) continue;
        let index = 0;
        for (const path of layer.paths) {
          pathPoint.copy(path.segments[0].start).applyMatrix4(sceneGroup.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
          const pathViewHeight = camera.isOrthographicCamera ? (camera.top - camera.bottom) / camera.zoom :
            2 * Math.max(camera.near, -pathPoint.z) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
          // Keep cones apart at overview zoom, where overlapping cones can obscure their direction.
          const visibleCount = Math.max(1, Math.min(path.count, Math.floor(path.length * viewportHeight / pathViewHeight / 60)));
          for (let i = 0; i < visibleCount; i++) {
            const speed = Math.min(8, path.length / 5);
            const distance = (i * path.length / visibleCount + animationTime * speed) % path.length;
            let lower = 0;
            let upper = path.segments.length - 1;
            while (lower < upper) {
              const middle = Math.ceil((lower + upper) / 2);
              if (path.segments[middle].offset <= distance) lower = middle;
              else upper = middle - 1;
            }
            const segment = path.segments[lower];
            transform.position.copy(segment.start).addScaledVector(segment.direction, distance - segment.offset);
            transform.quaternion.setFromUnitVectors(coneAxis, segment.direction);
            worldPoint.copy(transform.position).applyMatrix4(sceneGroup.matrixWorld);
            cameraPoint.copy(worldPoint).applyMatrix4(camera.matrixWorldInverse);
            const viewHeight = camera.isOrthographicCamera ? (camera.top - camera.bottom) / camera.zoom :
              2 * Math.max(camera.near, -cameraPoint.z) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
            transform.scale.setScalar(12 * viewHeight / viewportHeight);
            transform.updateMatrix();
            layer.cones.setMatrixAt(index++, transform.matrix);
          }
        }
        layer.cones.instanceMatrix.needsUpdate = true;
        layer.cones.count = index;
        layer.cones.visible = true;
      }
    },
    setViewport(width, height) {
      viewportHeight = Math.max(1, height);
      if (!wideLines) return;
      for (const { material } of layers) {
        material.resolution.set(Math.max(1, width), Math.max(1, height));
      }
      for(const layer of layers)layer.routeLine?.material.resolution?.set(Math.max(1,width),Math.max(1,height));
    },
    setZone(zone, origin) {
      if (zone && !zoneStates.has(zone)) {
        zoneStates.set(zone, Object.fromEntries(LAYERS.map(({ key }) =>
          [key, { polylines: null, visible: false }]
        )));
      }
      active = zone ? { zone, origin, states: zoneStates.get(zone) } : null;
      dragging=null;nextEndpoint='from';
      status.textContent = '';
      layers.forEach(render);
      notify();
    }
  };
}
