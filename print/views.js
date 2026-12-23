import {createElevationFilter} from './elevation-filter.js';
import { createCadReceiver } from './cad-receiver.js';
import { createSilhouetteRenderer } from './silhouette-renderer.js';
import { alignViewToReference } from './align-views.js';
import { gridForView, drawCoordinateGrid } from './coordinate-grid.js';
import { createPlanTools } from './plan-tools.js';
import { createMiningPlan } from './mining-plan.js';
import { createTopography } from './topography-lines.js';
import { pointerZoomDelta } from '../pointer-navigation.js?v=25';

const el = id => document.getElementById(id), bridge = window.chrome?.webview;
const cadToScene = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
const east = new THREE.Vector3(1, 0, 0).transformDirection(cadToScene);
const north = new THREE.Vector3(0, 1, 0).transformDirection(cadToScene);
const up = new THREE.Vector3(0, 0, 1).transformDirection(cadToScene);
const originCAD = new THREE.Vector3();
let models = [], azimuth = 90, background = 0x0d1117, receiving = false, scheduled = false, errors = [];
let monochrome = false, annualVisible = false, elevationDrawing = '', elevationMin = -Infinity, elevationMax = Infinity;
const elevation = createElevationFilter(THREE);
function printModels(){return elevation.models(models.map(m=>m.kind==='annual'?{...m,visible:annualVisible,dashed:true}:m),originCAD.z).sort((a,b)=>(a.kind==='annual'?-1:0)-(b.kind==='annual'?-1:0));}
function printTopography(){return elevation.lines(topography.snapshot(),originCAD.z);}
function setElevation(){
  const a=el('topo-z-min'),b=el('topo-z-max'),lo=a.value.trim()===''?-Infinity:a.valueAsNumber,hi=b.value.trim()===''?Infinity:b.valueAsNumber,valid=a.validity.valid&&b.validity.valid&&!Number.isNaN(lo)&&!Number.isNaN(hi)&&lo<=hi;
  for(const input of [a,b])input.setAttribute('aria-invalid',String(!valid));if(!valid){el('status').textContent='La cota mínima debe ser menor o igual a la máxima.';return;}
  elevationMin=lo;elevationMax=hi;elevation.setRange(lo,hi);status();invalidate();
}
el('topo-z-min').addEventListener('change',setElevation);el('topo-z-max').addEventListener('change',setElevation);
el('topo-z-clear').onclick=()=>{el('topo-z-min').value=el('topo-z-max').value='';setElevation();};
el('annual-toggle').onclick=()=>{annualVisible=!annualVisible;el('annual-toggle').textContent=annualVisible?'Ocultar plan anual':'Mostrar plan anual';el('annual-toggle').setAttribute('aria-pressed',String(annualVisible));status();invalidate();};
const views = ['plan', 'profile'].map(id => {
  const node = el(id), canvas = node.querySelector('canvas');
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 1000000);
  return { id, node, canvas, camera, renderer: createSilhouetteRenderer(THREE, canvas),
    gridCanvas: el(id + '-grid'), grid: { enabled: true, spacing: id === 'plan' ? 100 : 20 },
    center: new THREE.Vector3(), halfHeight: 100, distance: 1000, width: 1, height: 1, dirty: true,
    dragging: false, interacting: false, settleTimer: null, hasSize: false };
});
const mining = createMiningPlan({ THREE, getOrigin: () => originCAD, invalidate });
let cadSession = null;
const topography = createTopography({ THREE, getOrigin: () => originCAD });
const planTools = createPlanTools({ THREE, views, getModels: () => printModels(), getOrigin: () => originCAD, getMining: () => mining.snapshot(), getTopography: () => printTopography(),
  getMonochrome: () => monochrome,
  getAzimuth: () => azimuth, setStatus: text => { el('status').textContent = text; }, invalidate });
function drawGrid(view) {
  const ctx = view.gridCanvas.getContext('2d');
  if (!view.grid.enabled) ctx.clearRect(0, 0, view.width, view.height);
  else drawCoordinateGrid(ctx, gridForView(THREE, view, originCAD), view.width, view.height, monochrome || background === 0xffffff, monochrome);
  mining.draw(view, ctx, monochrome || background === 0xffffff, monochrome);
  topography.draw(view, ctx, monochrome || background === 0xffffff, monochrome, printTopography());
  // Transparent contours are composited after weekly bands, so real workings stay legible.
  ctx.drawImage(view.canvas,0,0,view.width,view.height);
  ctx.save();ctx.globalCompositeOperation='destination-over';ctx.fillStyle=monochrome||background===0xffffff?'#ffffff':'#0d1117';ctx.fillRect(0,0,view.width,view.height);ctx.restore();
}
function orient(view) {
  const normal = view.id === 'plan' ? up : east.clone().multiplyScalar(Math.cos(azimuth * Math.PI / 180)).addScaledVector(north, -Math.sin(azimuth * Math.PI / 180));
  const angle = azimuth * Math.PI / 180;
  view.camera.up.copy(view.id === 'plan' ? north.clone().multiplyScalar(Math.sin(angle)).addScaledVector(east, -Math.cos(angle)) : up);
  view.camera.position.copy(view.center).addScaledVector(normal, view.distance);
  view.camera.lookAt(view.center);
  const aspect = view.width / view.height;
  Object.assign(view.camera, { left: -view.halfHeight * aspect, right: view.halfHeight * aspect, top: view.halfHeight, bottom: -view.halfHeight });
  view.camera.updateProjectionMatrix(); view.camera.updateMatrixWorld(true);
  if (view.id === 'plan') {
    const right = new THREE.Vector3().setFromMatrixColumn(view.camera.matrixWorld, 0);
    const vertical = new THREE.Vector3().setFromMatrixColumn(view.camera.matrixWorld, 1);
    const degrees = Math.atan2(north.dot(right), north.dot(vertical)) * 180 / Math.PI;
    el('north-arrow').setAttribute('transform', 'rotate(' + degrees + ' 20 20)');
  }
}
function requestDraw() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    if (receiving) return;
    try {
      for (const view of views) if (view.dirty) {
        orient(view); view.renderer.draw(monochrome ? printModels().map(m => ({ ...m, color: 0 })) : printModels(), view.camera, null, view.dragging || view.interacting || dividing ? 1 : 2); drawGrid(view); view.dirty = false;
      }
    } catch (error) { el('status').textContent = 'Error al dibujar siluetas: ' + error.message; }
  });
}
function invalidate() { views.forEach(v => { v.dirty = true; }); requestDraw(); }
function bounds(view) {
  const box = new THREE.Box3();
  for (const model of printModels()) if (model.visible) box.union(model.geometry.boundingBox);
  box.union(mining.bounds());
  for(const line of printTopography())if(line.visible&&(view.id==='profile'||line.view==='both'))for(const point of line.points)box.expandByPoint(new THREE.Vector3(...point));
  return box;
}
function fit(view) {
  const box = bounds(view);
  if (box.isEmpty()) return;
  box.getCenter(view.center);
  view.distance = Math.max(box.getSize(new THREE.Vector3()).length() * 2, 10);
  orient(view);
  const right = new THREE.Vector3().setFromMatrixColumn(view.camera.matrixWorld, 0);
  const vertical = new THREE.Vector3().setFromMatrixColumn(view.camera.matrixWorld, 1);
  let w = 0, h = 0;
  const p = new THREE.Vector3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    p.set(x, y, z).sub(view.center); w = Math.max(w, Math.abs(p.dot(right))); h = Math.max(h, Math.abs(p.dot(vertical)));
  }
  view.halfHeight = Math.max(h, w / (view.width / view.height), .5) * 1.08;
  view.dirty = true;
}
function setAzimuth(value) {
  azimuth = ((value % 360) + 360) % 360; el('azimuth').value = String(Number(azimuth.toFixed(4)));
  el('profile-caption').textContent = 'Longitudinal · Azimuth ' + Number(azimuth.toFixed(2)) + '°';
  el('plan-caption').textContent = 'Planta · Azimuth ' + Number(azimuth.toFixed(2)) + '°';
  zoomExtents();
}
function zoomExtents() {
  views.forEach(fit);
  const scale = Math.max(...views.map(view => 2 * view.halfHeight / view.height));
  views.forEach(view => { view.halfHeight = scale * view.height / 2; });
  invalidate();
}
function alignTo(id) {
  const reference = views.find(view => view.id === id), target = views.find(view => view.id !== id);
  const angle = azimuth * Math.PI / 180;
  const axis = east.clone().multiplyScalar(Math.sin(angle)).addScaledVector(north, Math.cos(angle));
  alignViewToReference(reference, target, axis);
  requestDraw();
}
function status() {
  const count = topography.count();
  el('status').textContent = printModels().filter(m => m.visible).length + '/' + models.length + ' sólidos visibles' + (count.total ? ' · ' + count.visible + '/' + count.total + ' 3DPOLY topográficas' : '') + ' · Arrastra para panear · Rueda para zoom' +
    ((elevationMin!==-Infinity||elevationMax!==Infinity)?' · Topografía Z '+(Number.isFinite(elevationMin)?elevationMin:'−∞')+' a '+(Number.isFinite(elevationMax)?elevationMax:'+∞'):'') +
    (errors.length ? ' · Omitidos: ' + errors.join(' | ') : '');
}
function clear() {
  elevation.clear();for (const model of models) model.geometry.dispose();
  topography.clear();
  setSectionGrid(null);
  models = []; receiving = false; errors = []; el('drawing').textContent = ''; invalidate();
}
const receive = createCadReceiver({
  begin(message) { clear();const key=message.drawingKey||message.drawing;if(key!==elevationDrawing){elevationDrawing=key;el('topo-z-min').value=el('topo-z-max').value='';elevationMin=-Infinity;elevationMax=Infinity;elevation.setRange(elevationMin,elevationMax);} setSectionGrid(message.seccionesGeologicas); receiving = true; cadSession = message.session; originCAD.set(...message.origin); planTools.setDrawing(message.drawing); mining.setDrawing(message.drawingKey || message.drawing); mining.clearLines(); receiving = true; el('drawing').textContent = message.drawing; el('status').textContent = 'Recibiendo ' + message.count + ' sólidos…'; },
  model(meta, positions) {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.applyMatrix4(cadToScene); geometry.computeBoundingBox();
    models.push({ id: meta.id, layer: meta.layer, color: meta.color, visible: meta.visible, kind: meta.kind || 'topografia', dashed: meta.kind==='annual', geometry });
  },
  end(message) {
    receiving = false;
    if (models.length !== message.loaded) throw Error('Transferencia incompleta');
    errors = message.errors || [];el('annual-toggle').disabled=!models.some(m=>m.kind==='annual'); zoomExtents(); status();
  },
  styles(styles) {
    const byId = new Map(styles.map(s => [s.id, s])); let changed = false;
    for (const model of models) {
      const style = byId.get(model.id), visible = style?.visible ?? false;
      if (model.visible !== visible || (style && model.color !== style.color)) changed = true;
      model.visible = visible;
      if (style) { model.layer = style.layer; model.color = style.color; }
    }
    if (changed) { status(); invalidate(); }
  },
  section(_, angle) { setAzimuth(angle); }, point() {},
  status(text) { el('status').textContent = text; },
  reset(message) { clear(); cadSession = null; mining.setDrawing(''); mining.clearLines(); el('status').textContent = message.text || ''; }
});
if (bridge) {
  bridge.addEventListener('message', event => { try {
    const message = event.data;
    if (message.type === 'weekly-plan-state') { mining.importState(message.state); el('mining-badge').textContent = mining.snapshot()?.title || ''; return; }
    if (message.type === 'topography-lines') { if (cadSession && message.session === cadSession) { topography.setLines(message.lines); if (!receiving) { status(); invalidate(); } } return; }
    receive(message);
  } catch (error) { clear(); cadSession = null; mining.clearLines(); el('status').textContent = error.message; } });
  bridge.postMessage({ type: 'ready' });
} else el('status').textContent = 'Abre la paleta con MNVISTAS.';
el('refresh').addEventListener('click', () => bridge?.postMessage({ type: 'refresh' }));
el('fit').addEventListener('click', zoomExtents);
el('align-plan').addEventListener('click', () => alignTo('plan'));
el('align-profile').addEventListener('click', () => alignTo('profile'));
el('azimuth').addEventListener('change', event => {
  const input = event.target, valid = input.value.trim() !== '' && Number.isFinite(input.valueAsNumber);
  input.setAttribute('aria-invalid', String(!valid)); if (valid) setAzimuth(input.valueAsNumber);
});
el('background').addEventListener('change', event => { background = event.target.value === 'light' ? 0xffffff : 0x0d1117; invalidate(); });
el('monochrome').addEventListener('click', function() { monochrome = !monochrome; this.setAttribute('aria-pressed', String(monochrome)); invalidate(); });
function setSectionGrid(definition) {
  const view = views.find(v => v.id === 'plan');
  view.grid.sectionDefinition = definition || null; view.grid.sectionSpacing = definition?.spacing || 10; view.grid.mode = 'xy';
  el('grid-plan-mode').value = 'xy'; el('grid-plan-mode').hidden = !definition;
  el('grid-section-step').value = String(view.grid.sectionSpacing);
  el('grid-plan-toggle').textContent = definition ? 'Retícula' : 'Coordenadas X/Y';
  el('grid-section-label').hidden = true; el('grid-plan-xy-label').hidden = false;
}
el('grid-plan-mode').addEventListener('change', event => {
  const view = views.find(v => v.id === 'plan'); view.grid.mode = event.target.value;
  el('grid-section-label').hidden = view.grid.mode === 'xy';
  el('grid-plan-xy-label').hidden = view.grid.mode === 'sections';
  view.dirty = true; requestDraw();
});
el('grid-section-step').addEventListener('change', event => {
  const input = event.target, valid = input.value.trim() !== '' && Number.isFinite(input.valueAsNumber) && input.valueAsNumber >= .001;
  input.setAttribute('aria-invalid', String(!valid)); if (!valid) return;
  const view = views.find(v => v.id === 'plan'); view.grid.sectionSpacing = input.valueAsNumber; view.dirty = true; requestDraw();
});
for (const view of views) {
  el('grid-' + view.id + '-toggle').addEventListener('click', function() {
    view.grid.enabled = !view.grid.enabled; this.setAttribute('aria-pressed', String(view.grid.enabled)); view.dirty = true; requestDraw();
  });
  el('grid-' + view.id + '-step').addEventListener('change', event => {
    const input = event.target, valid = input.value.trim() !== '' && Number.isFinite(input.valueAsNumber) && input.valueAsNumber >= .001;
    input.setAttribute('aria-invalid', String(!valid)); if (!valid) return;
    view.grid.spacing = input.valueAsNumber; view.dirty = true; requestDraw();
  });
  new ResizeObserver(() => {
    const height = Math.max(1, view.node.clientHeight);
    if (view.hasSize) view.halfHeight *= height / view.height;
    view.width = Math.max(1, view.node.clientWidth); view.height = height; view.hasSize = true;
    view.renderer.resize(view.width, view.height); view.gridCanvas.width = view.width; view.gridCanvas.height = view.height; view.dirty = true; requestDraw();
  }).observe(view.node);
  let pointer = null;
  view.node.addEventListener('pointerdown', event => {
    if (event.target !== view.canvas || ![0, 1].includes(event.button)) return;
    event.preventDefault(); view.node.setPointerCapture(event.pointerId);
    view.dragging = true;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  view.node.addEventListener('pointermove', event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const scale = 2 * view.halfHeight / view.height;
    view.center.addScaledVector(new THREE.Vector3().setFromMatrixColumn(view.camera.matrixWorld, 0), -(event.clientX - pointer.x) * scale);
    view.center.addScaledVector(new THREE.Vector3().setFromMatrixColumn(view.camera.matrixWorld, 1), (event.clientY - pointer.y) * scale);
    pointer.x = event.clientX; pointer.y = event.clientY; view.dirty = true; requestDraw();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) view.node.addEventListener(event, () => {
    if (!pointer) return;
    pointer = null; view.dragging = false; view.dirty = true; requestDraw();
  });
  view.node.addEventListener('wheel', event => {
    if (event.target !== view.canvas) return;
    event.preventDefault(); const before = view.halfHeight;
    view.halfHeight = Math.max(.01, Math.min(1e7, before * (event.deltaY > 0 ? 1.1 : .9)));
    view.center.add(pointerZoomDelta(THREE, view.camera, view.canvas.getBoundingClientRect(), event.clientX, event.clientY, before, view.halfHeight));
    view.interacting = true; clearTimeout(view.settleTimer);
    view.settleTimer = setTimeout(() => { view.interacting = false; view.dirty = true; requestDraw(); }, 160);
    view.dirty = true; requestDraw();
  }, { passive: false });
  view.node.addEventListener('contextmenu', event => event.preventDefault());
}
let dividing = false;
el('divider').addEventListener('pointerdown', event => { event.preventDefault(); dividing = true; el('divider').setPointerCapture(event.pointerId); });
el('divider').addEventListener('pointermove', event => {
  if (!dividing) return;
  const rect = el('views').getBoundingClientRect(), top = Math.max(80, Math.min(rect.height - 86, event.clientY - rect.top));
  el('views').style.gridTemplateRows = top + 'px 6px minmax(80px,1fr)';
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) el('divider').addEventListener(event, () => {
  if (!dividing) return;
  dividing = false; invalidate();
});
invalidate();
