import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {projectMiningPlan,drawMiningPlan} from '../print/mining-geometry.js';
const THREE=createRequire(import.meta.url)('../vendor/three.min.js');
const area=p=>Math.abs(p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[1]-b[0]*a[1];},0))/2;
function intersection(subject,clip){
 const signed=clip.reduce((sum,a,i)=>{const b=clip[(i+1)%clip.length];return sum+a[0]*b[1]-b[0]*a[1];},0),sign=Math.sign(signed);
 for(let i=0;i<clip.length;i++){
  const a=clip[i],b=clip[(i+1)%clip.length],cross=p=>sign*((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]));
  if(!subject.length)break;const out=[];let previous=subject.at(-1),d0=cross(previous);
  for(const p of subject){const d1=cross(p);if((d0>=0)!==(d1>=0)){const t=d0/(d0-d1);out.push(previous.map((v,k)=>v+(p[k]-v)*t));}if(d1>=0)out.push(p);previous=p;d0=d1;}
  subject=out;
 }return subject;
}
for(const viewId of ['plan','profile'])for(const type of ['R','CP'])for(const angle of [90,345]){
 const camera=new THREE.OrthographicCamera(-50,50,40,-40,.1,500);camera.up.set(0,1,0);
 if(viewId==='plan'){camera.position.set(0,100,0);camera.up.set(0,0,-1);}else{const a=angle*Math.PI/180;camera.position.set(Math.cos(a)*100,0,Math.sin(a)*100);}
 camera.lookAt(0,0,0);camera.updateMatrixWorld();
 const points=type==='CP'?[[0,0,0],[2,1,12],[4,3,24]]:[[0,0,0],[10,10,3],[18,25,6]];
 const segments=points.slice(1).map((b,i)=>({a:points[i],b,type,width:type==='CP'?2:4,height:type==='CP'?2:3,name:'Obra',week:'2026-12-'+(i?'09':'02'),color:i?0x00ff00:0xff0000}));
 const original=JSON.stringify(segments),groups=projectMiningPlan(THREE,segments,camera,new THREE.Vector3(),1000,800,'floor',viewId);
 assert.equal(JSON.stringify(segments),original);assert.equal(groups.length,2);
 const [a,b]=groups.map(g=>g.polygons[0]);assert(area(a)>0&&area(b)>0);
 assert(area(intersection(a,b))<1e-6,'Las semanas consecutivas no comparten superficie: '+viewId+' '+type+' '+angle);
 const common=a.filter(p=>b.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<1e-6));assert.equal(common.length,2,'La frontera semanal debe coincidir exactamente');
 assert(groups.every(g=>g.boundaries.length===4));
 const merged=projectMiningPlan(THREE,segments.map(s=>({...s,week:'2026-12-02'})),camera,new THREE.Vector3(),1000,800,'floor',viewId);assert.equal(merged[0].boundaries.length,6,'No se dibuja una tapa en cada vértice');
 let strokes=0;const colors=[],ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){colors.push([this.fillStyle,this.globalAlpha]);},stroke(){strokes++;}};drawMiningPlan(ctx,groups);assert.deepEqual(colors,[['#ff0000',1],['#00ff00',1]]);assert.equal(strokes,1);
}
console.log('PASS: rampas oblicuas y contrapozos con bandas planas, frontera compartida sin solapes, sin divisiones falsas por vértice, colores opacos y coordenadas originales conservadas.');
