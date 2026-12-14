import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {normalizeDesignLines} from '../print/design-lines.js';
import {pairBlastHoles,createBlastHoleGeometry} from '../blast-hole.js';
import {reviewProjects,dayNumber} from '../project-schedule.js';
import {createProjectAnimation} from '../project-animation.js';
import {savedScenarioWorkbook} from '../print/saved-scenario.js';
const THREE=createRequire(import.meta.url)('../vendor/three.min.js');
const origin=new THREE.Vector3(428800,2984000,1750),name='Rebaje BL 1750-410';
const raw=(suffix,vertices)=>({nombre:name+'_'+suffix,tipo:'BL',categoria:'T',ancho:3,alto:4,echado:80,vertices:vertices.map(p=>p.map((v,i)=>v+origin.getComponent(i)))});
const input={lineas:[raw('A',[[0,0,0],[10,0,0],[20,0,0]]),raw('B',[[0,5,10],[20,5,10]])]};
const lines=normalizeDesignLines(input),original=JSON.stringify(lines),pairs=pairBlastHoles(lines),line=pairs[0];
assert.equal(pairs.length,1);assert.equal(line.name,name);assert.equal(line.blError,null);assert.equal(line.height,10);assert.equal(line.lowerPoints.length,3);assert.equal(line.upperPoints.length,3);
assert.equal(JSON.stringify(lines),original,'No se modifican los vértices de diseño');
assert.deepEqual(pairBlastHoles(pairs),pairs);
const geometry=createBlastHoleGeometry(THREE,line,origin),positions=geometry.attributes.position,base=geometry.attributes.blastBase;
assert.equal(geometry.boundingBox.min.y,0);assert.equal(geometry.boundingBox.max.y,10);
let volume=0;const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),edges=new Map();
for(let i=0;i<positions.count;i+=3){
 a.fromBufferAttribute(positions,i);b.fromBufferAttribute(positions,i+1);c.fromBufferAttribute(positions,i+2);volume+=a.dot(b.clone().cross(c))/6;
 const keys=[a,b,c].map(p=>p.toArray().map(v=>v.toFixed(5)).join(','));
 for(let j=0;j<3;j++){const edge=[keys[j],keys[(j+1)%3]].sort().join('|');edges.set(edge,(edges.get(edge)||0)+1);}
}
assert(Math.abs(volume-600)<1e-5);assert([...edges.values()].every(n=>n===2),'Manto cerrado, sin tapas internas');
assert.equal(positions.count,60,'Solo la superficie exterior, sin caras por estación interior');
const alternate=pairBlastHoles(lines.map(l=>({...l,dip:-15,height:999})))[0];
const alternateGeometry=createBlastHoleGeometry(THREE,alternate,origin);
assert.deepEqual(alternateGeometry.attributes.position.array,positions.array,'Echado y alto de referencia no desplazan los límites reales');
const book={activities:[{id:'RB1',name,unit:'t',quantity:1000,start:'2026-12-01',end:'2026-12-04'}],days:[],quantities:[{id:'RB1',name,date:'2026-12-01',unit:'t',quantity:250},{id:'RB1',name,date:'2026-12-04',unit:'t',quantity:750}]};
const review=reviewProjects(book,lines);assert.equal(review.ready.length,1);assert.equal(review.extra.length,0);assert.equal(review.tasks.length,1);assert.equal(review.tasks[0].total,1000);
const animation=createProjectAnimation(THREE,new THREE.Group());animation.prepare(review,origin);
assert.equal(animation.meshCount,1);assert.equal(animation.works[0].name,name);assert.equal(animation.group.children.length,1);
const mesh=animation.group.children[0],uuid=mesh.geometry.uuid;let shader={uniforms:{},vertexShader:'#include <begin_vertex>'};mesh.material.onBeforeCompile(shader);
const advance=shader.uniforms.blastAdvance;assert(shader.vertexShader.includes('mix(blastBase,position,blastAdvance)'));
for(const [date,progress] of [['2026-11-30',0],['2026-12-02',.25],['2026-12-03',.25],['2026-12-05',1]]){
 animation.setTime(dayNumber(date));assert.equal(advance.value,progress);assert.equal(mesh.visible,progress>0);
 const worldBounds=new THREE.Box3();for(let i=0;i<positions.count;i++){a.fromBufferAttribute(mesh.geometry.attributes.blastBase,i);b.fromBufferAttribute(mesh.geometry.attributes.position,i);worldBounds.expandByPoint(a.lerp(b,progress));}
 assert(Math.abs(worldBounds.max.y-10*progress)<1e-6);
}
assert.equal(mesh.geometry.uuid,uuid);animation.setWorkVisible(line.id,false);animation.setTime(0,true);assert.equal(mesh.visible,false);animation.setWorkVisible(line.id,true);assert.equal(mesh.visible,true);animation.setWorkOpacity(line.id,.6);assert.equal(mesh.material.opacity,.6);
const incomplete=reviewProjects(book,[lines[0]]);assert.equal(incomplete.tasks[0].status,'par_bl');assert.match(incomplete.tasks[0].warnings[0],/Falta.*_B/);assert.equal(incomplete.missing.length,1);
animation.prepare(incomplete,origin);assert.equal(animation.meshCount,0);
assert.match(pairBlastHoles([lines[0],{...lines[1],width:4}])[0].blError,/anchos/);
assert.match(pairBlastHoles([lines[0],lines[1],lines[1]])[0].blError,/duplicados/);
assert.match(pairBlastHoles([{...lines[0],name:'Sin sufijo'}])[0].blError,/sufijos/);
const swapped=pairBlastHoles([lines[0],{...lines[1],points:lines[1].points.map(p=>[p[0],p[1],origin.z-5])}])[0];assert.match(swapped.blError,/encima/);
const reversed=pairBlastHoles([lines[0],{...lines[1],points:[...lines[1].points].reverse()}])[0];assert.equal(reversed.blError,null);assert.equal(reversed.blWarnings.length,1);
const saved=savedScenarioWorkbook({id:'test',works:{RB1:{quantity:1000}},leveledSegments:[{workId:'RB1',unit:'t',quantity:1000,start:1,end:3}]},[{id:'RB1',name,unit:'t'}],'test.xlsx');
assert.equal(saved.days.length,0);assert.equal(saved.quantities.reduce((sum,d)=>sum+d.quantity,0),1000);assert.equal(saved.activities[0].quantity,1000);assert.equal(reviewProjects(saved,lines).ready.length,1);
animation.clear();geometry.dispose();alternateGeometry.dispose();
console.log('PASS: BL A/B como una obra, geometría cerrada entre límites reales sin aplicar echado, toneladas y pausas, avance GPU reutilizable y diagnóstico de pares incompletos.');
