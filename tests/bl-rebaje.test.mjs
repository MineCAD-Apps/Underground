import assert from 'node:assert/strict';
import {designBasis,sectionToCAD,cadToSection,validateSectionContour,buildRebaje,asciiSTL} from '../bl-rebaje-geometry.js';
import {closedSectionLoops} from '../bl-section-contour.js';
import {parseZone} from '../bl-zone-geometry.js';
const zone={schema:'minecad-bl-zone/1',id:'box',name:'BL prueba',mine:'Unificacion',level:'1770',updatedAt:'2026-12-17T01:00:00Z',anchor:[428800,2984000],azimuth:90,plan:[[428800,2984000],[428830,2984000],[428830,2984030],[428800,2984030]],profile:[[0,1750],[30,1750],[30,1800],[0,1800]],sources:[{path:'lower.stl',fingerprint:'1',category:'topografia',role:'inferior',selected:true},{path:'vein.stl',fingerprint:'2',category:'geologia',role:'veta',selected:true}]};
const contour=[[-10,1770],[-4,1770],[-4,1780],[-10,1780]];
zone.rebaje={basis:designBasis(zone),sections:[{id:'S1',station:2,contour},{id:'S2',station:22,contour}]};
for(const azimuth of [0,90,345]){const frame={...zone,azimuth},point=[-12.4,1775.8],cad=sectionToCAD(frame,25.6,point),back=cadToSection(frame,cad);assert(Math.abs(back.station-25.6)<1e-8);assert(Math.hypot(...back.point.map((v,k)=>v-point[k]))<1e-8);}
assert.deepEqual(parseZone(JSON.parse(JSON.stringify(zone))),zone);
const mesh=buildRebaje(zone);assert.equal(mesh.triangleCount,12);assert.equal(mesh.sectionCount,2);
const edges=new Map(),p=mesh.positions,reference=sectionToCAD(zone,2,contour[0]);let volume=0;
for(let i=0;i<p.length;i+=9){const tri=[Array.from(p.slice(i,i+3)),Array.from(p.slice(i+3,i+6)),Array.from(p.slice(i+6,i+9))],points=tri.map(q=>q.map((v,k)=>v-reference[k])),[a,b,c]=points;volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;for(let j=0;j<3;j++){const key=[tri[j],tri[(j+1)%3]].map(q=>q.map(v=>v.toFixed(6)).join(',')).sort().join('|');edges.set(key,(edges.get(key)||0)+1);}}
assert([...edges.values()].every(n=>n===2),'Malla cerrada: cada arista tiene dos caras');assert(Math.abs(volume-1200)<1e-5,'Orientación y volumen geométrico de caja conocida');
const reversed=structuredClone(zone);reversed.rebaje.sections[1].contour=[contour[0],...contour.slice(1).reverse()];assert.equal(buildRebaje(reversed).triangleCount,12);
assert.throws(()=>buildRebaje({...zone,azimuth:89}),/cambiaron/);
const mismatch=structuredClone(zone);mismatch.rebaje.sections[1].contour=[[-10,1770],[-4,1770],[-4,1780]];assert.throws(()=>buildRebaje(mismatch),/mismo número/);
const twisted=structuredClone(zone);twisted.rebaje.sections[1].contour=[...contour.slice(2),...contour.slice(0,2)];assert.throws(()=>buildRebaje(twisted),/invertida/);
assert.throws(()=>validateSectionContour(zone,2,[[-40,1770],[-4,1770],[-4,1780],[-40,1780]]),/rebasa/);
// A contour edge may leave a concave evaluation mask even with its endpoints inside.
const notch={...zone,anchor:[0,0],azimuth:0,plan:[[0,0],[30,0],[30,30],[20,30],[20,10],[10,10],[10,30],[0,30]],profile:[[0,1750],[30,1750],[30,1800],[0,1800]]};
assert.throws(()=>validateSectionContour(notch,20,[[5,1770],[25,1770],[25,1780],[5,1780]]),/rebasa/);
const stl=asciiSTL(mesh.positions);assert.equal((stl.match(/facet normal/g)||[]).length,12);assert(stl.includes('428802.000000'));
const loop=closedSectionLoops([[[0,0],[1,0]],[[1.0001,0],[1,1]],[[1,1],[0,1]],[[0,1],[0,0]]]);assert.equal(loop.length,1);assert.equal(loop[0].points.length,4);
assert.equal(closedSectionLoops([[[0,0],[1,0]],[[1,0],[1,1]]]).length,0,'No se cierran huecos de la fuente');
assert.throws(()=>parseZone({...zone,sources:[{...zone.sources[0],role:'veta'}]}),/Función/);
console.log('PASS: roles, coordenadas WCS reversibles, contornos fuera de zona, envolvente cerrada orientada, correspondencia, referencias obsoletas, STL y recuperación de contornos de veta.');
