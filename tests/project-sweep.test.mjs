import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createProjectSweep } from '../project-sweep.js';
import { createProjectAnimation } from '../project-animation.js';
import { cumulativeEvents,dayNumber } from '../project-schedule.js';
const THREE=createRequire(import.meta.url)('../vendor/three.min.js');
const origin=new THREE.Vector3(428800,2984000,1800);
const offsets=[[0,0,0],[10,0,0],[10,0,0],[18,3,1],[22,10,3],[20,17,4],[12,20,4],[0,20,1]];
for(const type of ['R','CP','CR']) {
  const line={id:'A',name:'Curva',type,dip:45,width:4,height:3,points:offsets.map(p=>p.map((v,i)=>v+origin.getComponent(i)))};
  const sweep=createProjectSweep(THREE,line,origin),p=sweep.geometry.attributes.position,s=sweep.geometry.attributes.projectStation;
  const key=v=>v.toArray().map(x=>x.toFixed(5)).join(','),edges=new Map();let internalCaps=0;
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  for(let i=0;i<p.count;i+=3){
    if(s.getX(i)===s.getX(i+1)&&s.getX(i)===s.getX(i+2)&&s.getX(i)>1e-5&&s.getX(i)<sweep.length-1e-4)internalCaps++;
    const vertices=[a.fromBufferAttribute(p,i),b.fromBufferAttribute(p,i+1),c.fromBufferAttribute(p,i+2)].map(key);
    for(let j=0;j<3;j++){const edge=[vertices[j],vertices[(j+1)%3]].sort().join('|');edges.set(edge,(edges.get(edge)||0)+1);}
  }
  assert.equal(internalCaps,0,'No cross-section faces are allowed at intermediate vertices');
  assert([...edges.values()].every(count=>count===2),'Every edge belongs to exactly two triangles: a closed continuous skin');
  const segments=sweep.pieces.length,n=sweep.profile.length;
  assert.equal(p.count,6*n*segments+6*n,'Only the two outer ends have caps');
  const animation=createProjectAnimation(THREE,new THREE.Group()),events=cumulativeEvents([{date:'2026-12-01',metres:sweep.length}]);
  animation.prepare({tasks:[{id:'A',line,events}],extra:[]},origin);
  assert(animation.group.children.every(m=>m.material.depthTest && !m.material.depthWrite && m.renderOrder===0));
  const [mesh,cap]=animation.group.children,bodyArray=mesh.geometry.attributes.position.array,capArray=cap.geometry.attributes.position.array;
  const coordinate=new THREE.Vector3(),end=new THREE.Vector3();
  for(const fraction of [.07,.29,.53,.88]) {
    animation.setTime(dayNumber('2026-12-01')+fraction);const station=sweep.length*fraction;
    const boundary=[];
    for(let i=1;i<cap.geometry.attributes.position.count;i++)boundary.push(new THREE.Vector3().fromBufferAttribute(cap.geometry.attributes.position,i).add(cap.position));
    for(let i=0;i<p.count;i+=3)for(let j=0;j<3;j++){
      const u=i+j,v=i+(j+1)%3,du=s.getX(u)-station,dv=s.getX(v)-station;
      if(du*dv>=0)continue;
      coordinate.fromBufferAttribute(p,u);end.fromBufferAttribute(p,v);coordinate.lerp(end,du/(du-dv));
      assert(boundary.some(point=>point.distanceTo(coordinate)<1e-4),'Moving front cap meets every clipped skin edge, including triangulation diagonals');
    }
  }
  assert.equal(mesh.geometry.attributes.position.array,bodyArray);assert.equal(cap.geometry.attributes.position.array,capArray);
  assert.equal(animation.group.children.length,2,'One work uses one skin and one reusable advance cap');
  animation.setTime(0,true);assert(!cap.visible);animation.clear();sweep.geometry.dispose();
}
console.log('PASS: giros 3D y CP sin tapas internas, manto cerrado continuo y frente animado sin huecos ni reasignación de buffers.');
