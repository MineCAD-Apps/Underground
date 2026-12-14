import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {normalizeDesignLines} from '../print/design-lines.js';
import {projectProfile,dipOffset} from '../project-profile.js';
import {createProjectAnimation} from '../project-animation.js';
import {cumulativeEvents,dayNumber} from '../project-schedule.js';
import {buildMonthlyPlan} from '../print/mining-geometry.js';
import {prismVertices} from '../print/weekly-volumes.js';
const THREE=createRequire(import.meta.url)('../vendor/three.min.js');
const raw={nombre:'Rebaje',tipo:'CR',categoria:'T',ancho:3,alto:4,echado:45,vertices:[[0,0,0],[10,0,0]]};
for(const type of ['CR','BL','TU'])for(const dip of [-80,-45,0,45,80,90]){
 const [line]=normalizeDesignLines({lineas:[{...raw,tipo:type,echado:dip}]});
 assert.equal(line.type,type==='TU'?'CR':type);assert.equal(line.category,'T');assert.equal(line.dip,dip);
 const profile=projectProfile(line),shift=line.type==='BL'?0:-dipOffset(line);
 assert.equal(profile.length,4);assert(Math.abs(profile[2].u-profile[1].u-shift)<1e-9);
 assert.equal(profile[2].v,4);assert.equal(profile[0].v,0);
}
assert.throws(()=>normalizeDesignLines({lineas:[{...raw,echado:undefined}]}),/echado/);
assert.throws(()=>normalizeDesignLines({lineas:[{...raw,echado:100}]}),/echado/);
for(const dip of [-45,45]){
 const [line]=normalizeDesignLines({lineas:[{...raw,echado:dip}]});
 const animation=createProjectAnimation(THREE,new THREE.Group()),events=cumulativeEvents([{date:'2026-12-01',metres:10}]);
 animation.prepare({tasks:[{id:'CR',line,events}],extra:[]},new THREE.Vector3());
 animation.setTime(dayNumber('2026-12-01')+.5);
 const [mesh,cap]=animation.group.children;cap.updateWorldMatrix(true,false);
 // Eastward polyline: right is south (negative CAD Y = positive Three Z).
 const upper=[];for(let i=1;i<cap.geometry.attributes.position.count;i++){const p=new THREE.Vector3().fromBufferAttribute(cap.geometry.attributes.position,i);if(p.y>3.99)upper.push(p.z);}
 const upperCenter=(Math.min(...upper)+Math.max(...upper))/2;assert(Math.abs(upperCenter-dipOffset(line))<1e-5);
 const body=mesh.geometry.attributes.position;let volume=0;
 const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
 for(let i=0;i<body.count;i+=3){a.fromBufferAttribute(body,i);b.fromBufferAttribute(body,i+1);c.fromBufferAttribute(body,i+2);volume+=a.dot(b.cross(c))/6;}
 assert(Math.abs(volume-120)<1e-4,'El paralelogramo conserva ancho, alto y volumen');
 const plan=buildMonthlyPlan([{name:'Rebaje',week:'2026-12-01',date:'2026-12-01',metres:5}],[line],'2026-12');
 assert.equal(plan.works[0].dip,dip);assert.equal(plan.segments[0].dip,dip);
 const vertices=prismVertices(THREE,plan.segments[0],new THREE.Vector3());
 const tops=[];for(let i=0;i<vertices.length;i+=3)if(vertices[i+1]>3.99)tops.push(vertices[i+2]);
 assert(Math.abs((Math.min(...tops)+Math.max(...tops))/2-dipOffset(line))<1e-5);
 animation.clear();
}
console.log('PASS: CR/BL independientes de D/P/T, TU compatible, paralelogramo CR con echado y referencia BL sin desplazamiento adicional.');
