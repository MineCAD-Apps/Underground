import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {projectProfile} from '../project-profile.js';
import {createProjectAnimation} from '../project-animation.js';
import {cumulativeEvents,dayNumber} from '../project-schedule.js';
const THREE=createRequire(import.meta.url)('../vendor/three.min.js');
const line={id:'A',name:'Túnel',width:4,height:3,type:'R',points:[[420000,2960000,1500],[420010,2960000,1500]],closed:false};
const profile=projectProfile(line);
assert.equal(Math.min(...profile.map(p=>p.v)),0);assert.equal(Math.max(...profile.map(p=>p.v)),3);
assert.equal(Math.min(...profile.map(p=>p.u)),-2);assert.equal(Math.max(...profile.map(p=>p.u)),2);
assert(!profile.some(p=>Math.abs(p.u)===2&&p.v===3));
assert(profile.filter(p=>p.v>2.25&&p.v<3&&Math.abs(p.u)<2).length>=8);
const area=profile.reduce((n,p,i)=>{const q=profile[(i+1)%profile.length];return n+p.u*q.v-q.u*p.v;},0)/2;
assert(area>10.8&&area<12);
const animation=createProjectAnimation(THREE,new THREE.Group()),origin=new THREE.Vector3(...line.points[0]);
const events=cumulativeEvents([{date:'2026-12-01',metres:10}]);
animation.prepare({tasks:[{id:'A',line,events}],extra:[]},origin);
const [mesh,cap]=animation.group.children,position=mesh.geometry.attributes.position,station=mesh.geometry.attributes.projectStation;
assert(Math.abs(mesh.geometry.boundingBox.min.y)<1e-6);assert.equal(mesh.geometry.boundingBox.max.y,3);
assert.equal(position.count,station.count);
let volume=0;const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
for(let i=0;i<position.count;i+=3){a.fromBufferAttribute(position,i);b.fromBufferAttribute(position,i+1);c.fromBufferAttribute(position,i+2);volume+=a.dot(b.cross(c))/6;}
assert(Math.abs(volume-area*10)<1e-4,'Las tapas y el manto tienen orientación exterior y cierran la sección.');
animation.setTime(dayNumber('2026-12-01')+.5);cap.updateWorldMatrix(true,false);
assert.equal(cap.position.x,5);assert.equal(cap.position.y,0);
const bounds=new THREE.Box3().setFromObject(cap);assert(Math.abs(bounds.min.y)<1e-6&&Math.abs(bounds.max.y-3)<1e-6);
const ray=new THREE.Raycaster(new THREE.Vector3(6,2.99,-1.99),new THREE.Vector3(-1,0,0));
assert.equal(ray.intersectObject(cap).length,0,'La tapa no rellena la esquina superior eliminada.');
ray.set(new THREE.Vector3(6,2.99,0),new THREE.Vector3(-1,0,0));assert(ray.intersectObject(cap).length>0);
animation.clear();
const slope={...line,points:[[420000,2960000,1500],[420010,2960000,1505]]};
animation.prepare({tasks:[{id:'A',line:slope,events}],extra:[]},origin);
const geometry=animation.group.children[0].geometry,tangent=new THREE.Vector3(10,5,0).normalize(),vertical=new THREE.Vector3(-5,10,0).normalize();
for(let i=0;i<geometry.attributes.position.count;i++){
  const p=new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,i).addScaledVector(tangent,-geometry.attributes.projectStation.getX(i));
  assert(p.dot(vertical)>-1e-5&&p.dot(vertical)<3.00001,'El piso sigue el eje inclinado y toda la sección crece hacia arriba.');
}
const cp=projectProfile({...line,type:'CP'});assert.equal(Math.min(...cp.map(p=>p.v)),-1.5);assert.equal(Math.max(...cp.map(p=>p.v)),1.5);
animation.clear();console.log('PASS: túnel sobre el piso, esquinas redondeadas, dimensiones conservadas, tapa coincidente y CP centrado.');
