import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {gridGeometry,gridForView,gridLabel,gridLabelAnchors,gridTextAngle,layoutGridLabels,gridLabelsOverlap} from '../print/coordinate-grid.js';
const THREE=createRequire(import.meta.url)('../vendor/three.min.js');
for (const [mine, expectedSign] of [['Santa-María', 1], ['Unificacion', -1]]) {
const definition=JSON.parse(readFileSync(new URL('../'+mine+'/models.json',import.meta.url))).seccionesGeologicas;
const dx=definition.end[0]-definition.start[0],dy=definition.end[1]-definition.start[1],len=Math.hypot(dx,dy),normal=[-dy/len,dx/len];
assert(normal[0]*expectedSign>0&&normal[1]>0);
assert.equal(gridLabel({axis:'S',value:0}),'0+000');assert.equal(gridLabel({axis:'S',value:10}),'0+010');assert.equal(gridLabel({axis:'S',value:-100}),'0-100');assert.equal(gridLabel({axis:'S',value:1234.5}),'1+234.5');
const origin=new THREE.Vector3(...definition.start,1800),width=1000,height=700,inverse=new THREE.Matrix4().makeRotationX(Math.PI/2);
for(const azimuth of [0,90,345]) {
 const camera=new THREE.OrthographicCamera(-400,400,280,-280,.1,5000);camera.position.set(0,1000,0);const a=azimuth*Math.PI/180;camera.up.set(-Math.cos(a),0,-Math.sin(a));camera.lookAt(0,0,0);camera.updateMatrixWorld();
 const geometry=gridGeometry(THREE,'plan',camera,origin,width,height,10,definition);
 const labels=layoutGridLabels(geometry,width,height,t=>t.length*6);
 assert(labels.length>0);
 for(const [i,label] of labels.entries()) {
  assert(label.angle>=-Math.PI/2&&label.angle<Math.PI/2);
  const expected=Math.atan2(label.line.b[1]-label.line.a[1],label.line.b[0]-label.line.a[0]);assert(Math.abs(Math.sin(label.angle-expected))<1e-10);
  assert(label.corners.every(p=>p[0]>=-1e-7&&p[0]<=width+1e-7&&p[1]>=-1e-7&&p[1]<=height+1e-7));
  assert(labels.slice(0,i).every(other=>!gridLabelsOverlap(label,other)));
 }
 const xy=gridGeometry(THREE,'plan',camera,origin,width,height,100);
 const xyLabels=layoutGridLabels(xy,width,height,t=>t.length*6);assert(xyLabels.some(l=>l.line.axis==='X'));assert(xyLabels.some(l=>l.line.axis==='Y'));
 for(const label of xyLabels)assert.equal(label.angle,gridTextAngle(label.line));
 assert(!geometry.dense);assert(geometry.lines.some(l=>l.value===0));assert(geometry.lines.some(l=>l.value===-100));assert(geometry.lines.some(l=>l.value===10));
 for(const line of geometry.lines)for(const p of [line.a,line.b]) {
  const wcs=new THREE.Vector3(p[0]/width*2-1,1-p[1]/height*2,0).unproject(camera).applyMatrix4(inverse).add(origin);
  assert(Math.abs((wcs.x-definition.start[0])*normal[0]+(wcs.y-definition.start[1])*normal[1]-line.value)<1e-7);
  assert(p[0]>=-1e-4&&p[0]<=width+1e-4&&p[1]>=-1e-4&&p[1]<=height+1e-4);
  assert.equal(gridLabelAnchors(line).length,2);
 }
 const view={id:'plan',camera,width,height,grid:{spacing:100,sectionSpacing:10,sectionDefinition:definition,mode:'both'}};
 const both=gridForView(THREE,view,origin);assert(both.lines.some(l=>l.axis==='X'));assert(both.lines.some(l=>l.axis==='Y'));assert(both.lines.some(l=>l.axis==='S'));
 view.grid.mode='sections';assert(gridForView(THREE,view,origin).lines.every(l=>l.axis==='S'));
 view.grid.mode='xy';assert(gridForView(THREE,view,origin).lines.every(l=>l.axis!=='S'));
 view.id='profile';assert(gridForView(THREE,view,origin).lines.every(l=>l.axis==='Z'));
 assert(gridGeometry(THREE,'plan',camera,origin,width,height,.001,definition).dense);
 assert.throws(()=>gridGeometry(THREE,'plan',camera,origin,width,height,0,definition));
}
}
const a={x:50,y:50,w:80,h:10,angle:Math.PI/4};
assert(!gridLabelsOverlap(a,{...a,x:50-15/Math.sqrt(2),y:50+15/Math.sqrt(2)}));
assert(gridLabelsOverlap(a,{...a,x:50-5/Math.sqrt(2),y:50+5/Math.sqrt(2)}));
console.log('PASS: Santa María NE / Unificación NW, offsets perpendiculares positivos al lado correcto, línea cero exacta, azimuths 0/90/345, etiquetas en ambos bordes, modos XY/secciones/ambas y protección de densidad.');
