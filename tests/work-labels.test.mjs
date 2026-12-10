import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {layoutWorkMarkers,boxesOverlap,boxTouchesPolygon,combineWorkLegend,dateLabelObstacles} from '../print/work-markers.js';
import {refreshViewer} from '../viewer-update.js';
const THREE=createRequire(import.meta.url)('../vendor/three.min.js');
const camera=new THREE.OrthographicCamera(-100,100,60,-60,.1,1000);camera.position.set(0,200,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);camera.updateMatrixWorld();
const works=Array.from({length:18},(_,i)=>({name:'Crucero de prueba '+(i+1),point:[i%3,Math.floor(i/3),0],height:3}));
const obstacles=[[[350,200],[450,200],[450,280],[350,280]]];
for(const scale of [1,.25]) {
 const poly=obstacles.map(p=>p.map(a=>a.map(v=>v*scale)));
 const labels=layoutWorkMarkers(THREE,works,camera,new THREE.Vector3(),800*scale,480*scale,{fontSize:10*scale,gap:3*scale,maxWidth:135*scale,obstacles:poly});
 assert.equal(labels.length,works.length);
 for(const [i,label] of labels.entries()) {
  assert.equal(label.lines.join(' '),works[i].name);assert(!('number' in label));assert(label.leader);
  assert(poly.every(p=>!boxTouchesPolygon(label.bounds,p)));
  for(const other of labels.slice(0,i))assert(!boxesOverlap(label.bounds,other.bounds,3*scale));
 }
}
const dates=dateLabelObstacles([{point:new THREE.Vector3(0,0,0),text:'01/12/2026 - 07/12/2026'}],camera,800,480,t=>t.length*5,10,8);
const withDates=layoutWorkMarkers(THREE,works,camera,new THREE.Vector3(),800,480,{obstacles:[...obstacles,...dates]});
assert.equal(withDates.length,works.length);assert(withDates.every(label=>dates.every(poly=>!boxTouchesPolygon(label.bounds,poly))));
assert.equal(layoutWorkMarkers(THREE,works,camera,new THREE.Vector3(),800,480,{viewId:'profile'}).length,0);
assert(boxTouchesPolygon({x:0,y:0,w:10,h:10},[[-20,4],[20,4],[20,5],[-20,5]]));
assert(boxTouchesPolygon({x:0,y:0,w:10,h:10},[[-20,-20],[20,-20],[20,20],[-20,20]]));
assert.deepEqual(combineWorkLegend([{hatch:true,text:'Semana 1'},{text:'Leyenda manual'},{number:1,text:'Anterior'}]).map(x=>x.text),['Semana 1','Leyenda manual']);
globalThis.location={href:'https://example.test/Underground/?mina=santa'};
const events=[],options={base:new URL('./',location.href),now:()=>123,navigator:{serviceWorker:{getRegistrations:async()=>[{scope:'https://example.test/Underground/',unregister:async()=>events.push('unregister')},{scope:'https://example.test/other/',unregister:async()=>assert.fail('Other application changed')}] }},cacheStorage:{keys:async()=>['visor-mina-v40','other-app'],delete:async k=>events.push(k)},fetcher:async(url,opts)=>{assert.equal(opts.cache,'no-store');assert(url.includes('actualizar=123'));events.push('network');return {ok:true};},navigate:url=>events.push(new URL(url).search)};
await refreshViewer(options);assert.deepEqual(events,['network','unregister','visor-mina-v40','?mina=santa&actualizar=123']);
events.length=0;await assert.rejects(refreshViewer({...options,fetcher:async()=>{throw Error('offline');}}),/offline/);assert.deepEqual(events,[]);
events.length=0;await assert.rejects(refreshViewer({...options,fetcher:async()=>({ok:false})}),/versión publicada/);assert.deepEqual(events,[]);
console.log('PASS: 18 nombres próximos sin empalmes ni cobertura del plan en pantalla/PDF, leyenda sin números y actualización aislada con protección sin conexión.');
