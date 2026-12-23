import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {clipElevationGeometry,createElevationFilter,elevationLines} from '../print/elevation-filter.js';
const THREE=createRequire(import.meta.url)('../vendor/three.min.js');
const geometry=new THREE.BoxGeometry(10,20,10).translate(0,10,0);geometry.computeBoundingBox();
const original=[...geometry.attributes.position.array];
const clipped=clipElevationGeometry(THREE,geometry,5,15),p=clipped.attributes.position;
assert(p.count>0);assert.equal(clipped.boundingBox.min.y,5);assert.equal(clipped.boundingBox.max.y,15);
for(const y of [5,15]){let area=0;for(let i=0;i<p.count;i+=3)if([0,1,2].every(k=>Math.abs(p.getY(i+k)-y)<1e-6)){const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,i+1),c=new THREE.Vector3().fromBufferAttribute(p,i+2);area+=b.sub(a).cross(c.sub(a)).length()/2;}assert(Math.abs(area-100)<1e-5,'Cut caps keep vertical shafts visible in plan');}
assert.deepEqual([...geometry.attributes.position.array],original,'Original STL vertices remain intact');
const filter=createElevationFilter(THREE),model={geometry,visible:true,kind:'topografia'},annual={...model,kind:'annual'};
filter.setRange(1895,1905);let result=filter.models([model,annual],1890);assert.notEqual(result[0].geometry,geometry);assert.equal(result[1].geometry,geometry,'Annual projects are outside the topography filter');assert.equal(filter.models([model],1890)[0].geometry,result[0].geometry,'Derived geometry is cached');
filter.setRange(1920,1930);assert.equal(filter.models([model],1890)[0].visible,false);
filter.setRange(-Infinity,Infinity);assert.equal(filter.models([model],1890)[0].geometry,geometry);
const lines=elevationLines([{points:[[0,0,0],[10,20,0]],visible:true}],5,15);assert.deepEqual(lines[0].points,[[2.5,5,0],[7.5,15,0]]);
console.log('PASS: límites WCS Z, recorte y tapas de sólidos, caché, líneas y conservación de geometría original.');
