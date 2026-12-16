import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildUtilityRouting} from '../utility-routing.js';
import {placeUtilityLabel} from '../utility-label-layout.js';
const label=posicion=>({posicion}),near=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const lines=[[[0,0,0],[3,0,4],[3,12,4]]],snapshot=JSON.stringify(lines);
let graph=buildUtilityRouting(lines,[label([0,0,-1]),label([4,12,4])]);
near(graph.route(0,1).distance,17);near(graph.anchors[1].offset,1);
assert.equal(JSON.stringify(lines),snapshot,'Never mutate exported coordinates');
near(buildUtilityRouting(lines,[label([1.5,0,2]),label([3,6,4])]).route(0,1).distance,8.5);
graph=buildUtilityRouting([[[0,0,0],[10,0,0]],[[5,0,0],[5,6,8]]],[label([0,0,0]),label([5,6,8])]);
near(graph.route(0,1).distance,15); // Branch into the interior of another polyline.
graph=buildUtilityRouting([[[-5,0,0],[5,0,0]],[[0,-5,1],[0,5,1]]],[label([-5,0,0]),label([0,5,1])]);
assert.equal(graph.route(0,1),null,'Crossings in plan at different Z must not connect');
graph=buildUtilityRouting([[[-5,0,0],[5,0,0]],[[0,-5,0],[0,5,0]]],[label([-5,0,0]),label([0,5,0])]);
near(graph.route(0,1).distance,10);
graph=buildUtilityRouting([[[0,0,0],[10,0,0]],[[5,0,0],[15,0,0]]],[label([0,0,0]),label([15,0,0])]);
near(graph.route(0,1).distance,15);
graph=buildUtilityRouting([[[0,0,0],[0,0,0],[10,0,0]],[[0,0,0],[0,10,0],[10,0,0]]],[label([0,0,0]),label([10,0,0]),label([0,0,0])]);
near(graph.route(0,1).distance,10);near(graph.route(0,2).distance,0);
assert.equal(buildUtilityRouting([],[label([0,0,0])]).route(0,0),null);
// Published networks: all label pairs either have a finite route with snapped
// endpoints, or explicitly report disconnected. Geometry remains untouched.
for(const file of ['bombeo','instalacion-electrica']){
 const data=JSON.parse(fs.readFileSync(new URL(`../Santa-María/${file}.json`,import.meta.url),'utf8').replace(/^\uFEFF/,''));
 const before=JSON.stringify(data),network=buildUtilityRouting(data.obras.map(o=>o.vertices),data.etiquetas);
 let connected=0,disconnected=0;
 for(let a=0;a<data.etiquetas.length;a++)for(let b=a+1;b<data.etiquetas.length;b++){
  const route=network.route(a,b);if(!route){disconnected++;continue;}connected++;
  assert(Number.isFinite(route.distance)&&route.distance>=0);
  assert.deepEqual(route.points[0],network.nodes[route.from.node]);
  near(route.distance,network.route(b,a).distance);
 }
 assert(connected>0);assert.equal(JSON.stringify(data),before);
 console.log(`${file}: ${connected} pares conectados, ${disconnected} desconectados`);
}
const viewport={x:400,y:0,width:400,height:600};
let layout=placeUtilityLabel({x:600,y:300},{width:100,height:30},null,viewport);
assert(layout.left>600&&layout.top+layout.height<300);
assert.equal(layout.leader.x1,600);assert.equal(layout.leader.x2,layout.left);
layout=placeUtilityLabel({x:790,y:5},{width:100,height:30},null,viewport);
assert(layout.left+layout.width<790&&layout.top>5);
layout=placeUtilityLabel({x:600,y:300},{width:60,height:18},{x:-1000,y:1000},viewport);
assert.equal(layout.left,406);assert.equal(layout.top,576);
console.log('PASS: recorridos 3D, conexiones, proyección de referencias y llamadas desplazadas.');
