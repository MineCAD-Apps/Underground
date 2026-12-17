import assert from 'node:assert/strict';
import {validatePolygon,triangulate,prepareRegion,clipTriangle,longitudinal,parseZone} from '../bl-zone-geometry.js';
import {sectionSegments,sectionStations} from '../bl-zone-sections.js';
const plan=[[0,0],[10,0],[10,10],[0,10]],profile=[[0,0],[10,0],[10,10],[0,10]];
const zone={schema:'minecad-bl-zone/1',id:'test',mine:'Unificacion',level:'1770',name:'Piloto',updatedAt:new Date().toISOString(),anchor:[0,0],azimuth:90,plan,profile,sources:[{path:'mine/vein.stl',category:'geologia',selected:true,fingerprint:'test'}]};
const area=tri=>{const [a,b,c]=tri,u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k]);return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;};
assert.throws(()=>validatePolygon([[0,0],[10,10],[0,10],[10,0]]),/cruces/);
assert.throws(()=>validatePolygon([[0,0],[0,0],[10,10]]),/repetidos/);
assert.throws(()=>validatePolygon([[0,0],[1,1],[2,2]]),/área/);
assert.equal(triangulate([...plan].reverse()).length,2);
const concave=[[0,0],[10,0],[10,3],[3,3],[3,10],[0,10]];
assert.equal(triangulate(concave).reduce((s,[a,b,c])=>s+Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2,0),51);
// All source vertices are outside, but the triangle covers the entire region.
const crossing=[[-100,-100,5],[100,-100,5],[0,100,5]],clipped=clipTriangle(crossing,prepareRegion(zone));
assert(Math.abs(clipped.reduce((s,t)=>s+area(t),0)-100)<1e-6);
const concaveClip=clipTriangle(crossing,prepareRegion({...zone,plan:concave}));
assert(Math.abs(concaveClip.reduce((s,t)=>s+area(t),0)-51)<1e-6);
const sloped=prepareRegion({...zone,profile:[[0,0],[10,0],[10,10],[0,2]]});
const cuts=clipTriangle([[-10,5,-10],[20,5,-10],[5,5,30]],sloped);
for(const p of cuts.flat()){assert(p[2]>=-1e-6);assert(p[2]<=2+p[0]*.8+1e-6);}
// A vertical face on a shared triangulation diagonal must not be counted twice.
const diagonal=[[0,10,1],[10,0,1],[5,5,9]];
assert(Math.abs(clipTriangle(diagonal,prepareRegion(zone)).reduce((s,t)=>s+area(t),0)-area(diagonal))<1e-6);
const wcs={...zone,anchor:[428800,2984000],plan:plan.map(p=>[p[0]+428800,p[1]+2984000])};
const wcsCuts=clipTriangle(crossing.map(p=>[p[0]+428800,p[1]+2984000,p[2]]),prepareRegion(wcs));
assert(Math.abs(wcsCuts.reduce((s,t)=>s+area(t),0)-100)<1e-5);
assert.deepEqual(longitudinal([428805,2984000,1770],wcs),[5,1770]);
assert.deepEqual(parseZone(JSON.parse(JSON.stringify(zone))),zone);
assert.throws(()=>parseZone({...zone,azimuth:NaN}),/inválida/);
assert.throws(()=>parseZone({...zone,level:''}),/Completa/);
const wall=new Float64Array([0,0,0,10,0,0,10,0,10,0,0,0,10,0,10,0,0,10]);
const segments=sectionSegments(wall,zone,5);
assert.equal(segments.length,2);assert.deepEqual(segments.flat().map(p=>p[1]).sort((a,b)=>a-b),[0,5,5,10]);
assert.equal(sectionSegments(wall,zone,11).length,0);
assert.deepEqual(sectionStations(0,5,2),[0,2,4]);assert.throws(()=>sectionStations(0,400,2),/200/);
assert.deepEqual(parseZone({...zone,sectionSpec:{start:0,end:10,spacing:2}}).sectionSpec,{start:0,end:10,spacing:2});
console.log('PASS: polígonos cóncavos, límites inclinados, triángulos que atraviesan la zona sin vértices interiores, WCS y persistencia validada.');
