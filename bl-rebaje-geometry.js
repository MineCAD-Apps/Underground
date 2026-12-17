import {validatePolygon,triangulate,longitudinal,prepareRegion,clipTriangle} from './bl-zone-geometry.js';

const EPS=1e-6;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const distance=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
export const SOURCE_ROLES={contexto:'Contexto',inferior:'Nivel inferior',superior:'Nivel superior',niveles:'Nivel inferior y superior',veta:'Veta'};
export function designBasis(zone) {
  return JSON.stringify([zone.anchor,zone.azimuth,zone.plan,zone.profile,zone.sources.filter(s=>s.selected).map(s=>[s.path,s.fingerprint,s.role||'contexto']).sort((a,b)=>a[0].localeCompare(b[0]))]);
}
export function sectionToCAD(zone,station,point) {
  const a=zone.azimuth*Math.PI/180;
  return [zone.anchor[0]+station*Math.sin(a)+point[0]*Math.cos(a),zone.anchor[1]+station*Math.cos(a)-point[0]*Math.sin(a),point[1]];
}
export function cadToSection(zone,point) {
  const a=zone.azimuth*Math.PI/180;
  return {station:longitudinal(point,zone)[0],point:[(point[0]-zone.anchor[0])*Math.cos(a)-(point[1]-zone.anchor[1])*Math.sin(a),point[2]]};
}
function inside(point,polygon) {
  let result=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const a=polygon[j],b=polygon[i];
    if(Math.abs(cross(a,b,point))<EPS&&point.every((v,k)=>v>=Math.min(a[k],b[k])-EPS&&v<=Math.max(a[k],b[k])+EPS))return true;
    if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])result=!result;
  }
  return result;
}
function edgeInside(a,b,polygon) {
  if(!inside(a,polygon)||!inside(b,polygon))return false;
  const ts=[0,1],d=b.map((v,k)=>v-a[k]);
  for(let i=0;i<polygon.length;i++) {
    const p=polygon[i],q=polygon[(i+1)%polygon.length],e=q.map((v,k)=>v-p[k]),den=d[0]*e[1]-d[1]*e[0];
    if(Math.abs(den)>1e-12) {
      const t=((p[0]-a[0])*e[1]-(p[1]-a[1])*e[0])/den,u=((p[0]-a[0])*d[1]-(p[1]-a[1])*d[0])/den;
      if(t>0&&t<1&&u>=0&&u<=1)ts.push(t);
    }else if(Math.abs(cross(a,b,p))<EPS){const k=Math.abs(d[0])>Math.abs(d[1])?0:1;if(Math.abs(d[k])>1e-12)for(const v of [p,q]){const t=(v[k]-a[k])/d[k];if(t>0&&t<1)ts.push(t);}}
  }
  ts.sort((x,y)=>x-y);
  return ts.every((t,i)=>!i||inside(a.map((v,k)=>v+d[k]*(t+ts[i-1])/2),polygon));
}
export function validateSectionContour(zone,station,points) {
  validatePolygon(points);
  if(!Number.isFinite(station)||Math.abs(station)>1e8)throw Error('Estación inválida.');
  const cad=points.map(p=>sectionToCAD(zone,station,p));
  for(let i=0;i<points.length;i++) {
    const j=(i+1)%points.length;
    if(!edgeInside(cad[i].slice(0,2),cad[j].slice(0,2),zone.plan)||!edgeInside([station,points[i][1]],[station,points[j][1]],zone.profile))throw Error('El contorno rebasa la zona de evaluación. Amplía la zona o ajusta los vértices.');
  }
  return cad;
}
export function parseRebaje(raw) {
  if(!raw||typeof raw.basis!=='string'||raw.basis.length>500000||!Array.isArray(raw.sections)||raw.sections.length>200)throw Error('Definición de rebaje inválida.');
  const stations=new Set();
  return {basis:raw.basis,sections:raw.sections.map(section=>{
    if(!section||typeof section.id!=='string'||!section.id||section.id.length>100||!Number.isFinite(section.station)||Math.abs(section.station)>1e8||stations.has(section.station))throw Error('Sección repetida o inválida.');
    stations.add(section.station);validatePolygon(section.contour);
    return {id:section.id,station:section.station,contour:section.contour.map(p=>[...p])};
  })};
}
export function requireDesignRoles(zone) {
  const selected=zone.sources.filter(s=>s.selected);
  if(!selected.some(s=>['inferior','niveles'].includes(s.role)))throw Error('Asigna una obra como nivel inferior en Geometría detectada.');
  if(!selected.some(s=>s.role==='veta'))throw Error('Asigna una geometría como veta en Geometría detectada.');
}
function oriented(contour) {
  const result=contour.map(p=>[...p]);
  if(validatePolygon(result)<0)return [result[0],...result.slice(1).reverse()];
  return result;
}
function validateFaces(faces) {
  const sub=(a,b)=>a.map((v,k)=>v-b[k]),dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0),cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const data=faces.map(points=>{const n=cross3(sub(points[1],points[0]),sub(points[2],points[0])),len=Math.hypot(...n);if(len<1e-9)throw Error('La envolvente contiene caras degeneradas.');return {points,normal:n.map(v=>v/len),bounds:[0,1,2].map(k=>[Math.min(...points.map(p=>p[k])),Math.max(...points.map(p=>p[k]))])};});
  const projected=(p,n)=>{const k=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));return p.filter((_,j)=>j!==k);};
  function contains(p,triangle,normal,strict=false){const q=projected(p,normal),t=triangle.map(v=>projected(v,normal)),sign=Math.sign(cross(t[0],t[1],t[2]));return t.every((a,i)=>{const b=t[(i+1)%3],d=sign*cross(a,b,q)/Math.hypot(b[0]-a[0],b[1]-a[1]);return strict?d>EPS:d>=-EPS;});}
  function expected(point,shared){if(shared.some(p=>distance(p,point)<EPS))return true;if(shared.length===2){const d=sub(shared[1],shared[0]),t=dot(sub(point,shared[0]),d)/dot(d,d);if(t>=0&&t<=1&&distance(point,shared[0].map((v,k)=>v+d[k]*t))<EPS)return true;}return false;}
  function hits(a,b,shared){
    for(let i=0;i<3;i++){
      const p=a.points[i],q=a.points[(i+1)%3],dp=dot(sub(p,b.points[0]),b.normal),dq=dot(sub(q,b.points[0]),b.normal);
      if(Math.abs(dp)<EPS&&contains(p,b.points,b.normal)&&!expected(p,shared))return true;
      if(dp*dq<0){const t=dp/(dp-dq),point=p.map((v,k)=>v+(q[k]-v)*t);if(contains(point,b.points,b.normal)&&!expected(point,shared))return true;}
    }
    return false;
  }
  for(let i=0;i<data.length;i++)for(let j=i+1;j<data.length;j++){
    const a=data[i],b=data[j];if(a.bounds.some(([lo,hi],k)=>hi<b.bounds[k][0]-EPS||lo>b.bounds[k][1]+EPS))continue;
    const shared=a.points.filter(p=>b.points.some(q=>distance(p,q)<EPS));if(shared.length===3)throw Error('Hay caras superpuestas en la envolvente.');
    const coplanar=b.points.every(p=>Math.abs(dot(sub(p,a.points[0]),a.normal))<EPS);
    if(coplanar){
      if(a.points.some(p=>contains(p,b.points,b.normal)&&!expected(p,shared))||b.points.some(p=>contains(p,a.points,a.normal)&&!expected(p,shared)))throw Error('Hay caras superpuestas en la envolvente.');
      for(let x=0;x<3;x++)for(let y=0;y<3;y++){const [p,q,r,s]=[a.points[x],a.points[(x+1)%3],b.points[y],b.points[(y+1)%3]].map(p=>projected(p,a.normal)),len=Math.hypot(q[0]-p[0],q[1]-p[1]),other=Math.hypot(s[0]-r[0],s[1]-r[1]),d=[cross(p,q,r)/len,cross(p,q,s)/len,cross(r,s,p)/other,cross(r,s,q)/other];if(((d[0]>EPS&&d[1]<-EPS)||(d[0]<-EPS&&d[1]>EPS))&&((d[2]>EPS&&d[3]<-EPS)||(d[2]<-EPS&&d[3]>EPS)))throw Error('Hay caras cruzadas en la envolvente.');}
    }else if(hits(a,b,shared)||hits(b,a,shared))throw Error('Hay caras cruzadas en la envolvente. Agrega secciones intermedias o corrige la correspondencia.');
  }
}
export function buildRebaje(zone) {
  requireDesignRoles(zone);
  if(!zone.rebaje||zone.rebaje.basis!==designBasis(zone))throw Error('La zona o sus fuentes cambiaron. Revisa y confirma los contornos del rebaje.');
  const sections=parseRebaje(zone.rebaje).sections.sort((a,b)=>a.station-b.station);
  if(sections.length<2)throw Error('Define al menos dos contornos de sección para construir la envolvente.');
  const count=sections[0].contour.length;
  if(sections.some(s=>s.contour.length!==count))throw Error('Los contornos deben tener el mismo número de vértices. Haz corresponder el vértice 1 y el orden de sus lados.');
  const contours=sections.map(s=>oriented(s.contour));
  for(let i=0;i<sections.length;i++) {
    validateSectionContour(zone,sections[i].station,contours[i]);
    if(i&&sections[i].station-sections[i-1].station<.001)throw Error('Separa las secciones al menos 1 mm.');
    // Reject inverted edge correspondence and inspect intermediate rings. This is
    // a design envelope for review, not a certified Boolean mineral solid.
    if(i)for(let j=0;j<count;j++) {
      const prev=contours[i-1],next=contours[i],a=prev[j],b=prev[(j+1)%count],c=next[j],d=next[(j+1)%count];
      if((b[0]-a[0])*(d[0]-c[0])+(b[1]-a[1])*(d[1]-c[1])<=0)throw Error('Hay lados con correspondencia invertida. Reordena el vértice 1 y revisa los contornos.');
    }
    if(i)for(const t of [.25,.5,.75]) {
      const intermediate=contours[i-1].map((p,j)=>p.map((v,k)=>v+(contours[i][j][k]-v)*t));
      try{validateSectionContour(zone,sections[i-1].station+(sections[i].station-sections[i-1].station)*t,intermediate);}catch{throw Error('La unión entre secciones cruza un límite o genera un contorno inválido. Agrega secciones intermedias y revisa la correspondencia.');}
    }
  }
  const rings=sections.map((s,i)=>contours[i].map(p=>sectionToCAD(zone,s.station,p))),positions=[];
  const triangle=(a,b,c)=>{if(distance(a,b)<EPS||distance(b,c)<EPS||distance(c,a)<EPS)throw Error('La envolvente contiene caras degeneradas.');positions.push(...a,...c,...b);return [a,c,b];};
  // (transverse, Z, station) has negative orientation in CAD coordinates.
  for(let i=1;i<rings.length;i++){const faces=[];for(let j=0;j<count;j++) {
    const k=(j+1)%count;faces.push(triangle(rings[i-1][j],rings[i-1][k],rings[i][k]),triangle(rings[i-1][j],rings[i][k],rings[i][j]));
  }validateFaces(faces);}
  for(const [i,reverse] of [[0,true],[rings.length-1,false]])for(const tri of triangulate(contours[i])) {
    const p=tri.map(q=>sectionToCAD(zone,sections[i].station,q));triangle(p[0],p[reverse?2:1],p[reverse?1:2]);
  }
  // Check full faces against the evaluation region, including concave notches.
  const region=prepareRegion(zone),area=([a,b,c])=>{const u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k]);return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;};
  for(let i=0;i<positions.length;i+=9){const tri=[positions.slice(i,i+3),positions.slice(i+3,i+6),positions.slice(i+6,i+9)],size=area(tri),inside=clipTriangle(tri,region).reduce((s,t)=>s+area(t),0);if(size<1e-9||Math.abs(size-inside)>Math.max(1e-5,size*1e-7))throw Error('Una cara de la envolvente sale de la zona de evaluación. Agrega secciones intermedias o ajusta los límites.');}
  return {positions:new Float64Array(positions),sections:rings,sectionCount:sections.length,triangleCount:positions.length/9};
}
export function asciiSTL(positions) {
  const lines=['solid MineCAD_BL'];
  for(let i=0;i<positions.length;i+=9){const a=Array.from(positions.slice(i,i+3)),b=Array.from(positions.slice(i+3,i+6)),c=Array.from(positions.slice(i+6,i+9)),u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],len=Math.hypot(...n);lines.push(`facet normal ${n.map(x=>len?x/len:0).join(' ')}`,' outer loop',... [a,b,c].map(p=>'  vertex '+p.map(x=>x.toFixed(6)).join(' ')),' endloop','endfacet');}
  lines.push('endsolid MineCAD_BL');return lines.join('\n');
}
