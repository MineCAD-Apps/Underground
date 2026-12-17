// All persisted coordinates are CAD metres. No scene/camera transforms enter this module.
const EPS = 1e-7;
const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const same = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]) < EPS;
const on = (a,b,p) => Math.abs(cross(a,b,p)) < EPS && p.every((v,k)=>v>=Math.min(a[k],b[k])-EPS&&v<=Math.max(a[k],b[k])+EPS);
function intersects(a,b,c,d) {
  const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
  return (x*y<0&&z*w<0)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
}
export function validatePolygon(points) {
  if (!Array.isArray(points)||points.length<3||points.length>128) throw Error('Cada polígono requiere entre 3 y 128 vértices.');
  if(points.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||Math.abs(v)>1e8)))throw Error('Coordenadas de polígono inválidas.');
  for(let i=0;i<points.length;i++) {
    if(same(points[i],points[(i+1)%points.length]))throw Error('Hay vértices consecutivos repetidos.');
    for(let j=i+1;j<points.length;j++) {
      if(j===i+1||(i===0&&j===points.length-1))continue;
      if(intersects(points[i],points[(i+1)%points.length],points[j],points[(j+1)%points.length]))throw Error('El polígono tiene cruces o bordes superpuestos.');
    }
  }
  const area=points.reduce((s,p,i)=>s+cross(points[0],p,points[(i+1)%points.length]),0)/2;
  if(Math.abs(area)<1e-6)throw Error('El polígono no tiene área suficiente.');
  return area;
}
export function triangulate(points) {
  const area=validatePolygon(points),indices=points.map((_,i)=>i),triangles=[];
  if(area<0)indices.reverse();
  // Remove redundant straight vertices in the working copy only.
  let changed=true;
  while(changed&&indices.length>3){changed=false;for(let j=0;j<indices.length;j++)if(Math.abs(cross(points[indices[(j+indices.length-1)%indices.length]],points[indices[j]],points[indices[(j+1)%indices.length]]))<EPS){indices.splice(j,1);changed=true;break;}}
  while(indices.length>3) {
    let found=false;
    for(let j=0;j<indices.length;j++) {
      const a=indices[(j+indices.length-1)%indices.length],b=indices[j],c=indices[(j+1)%indices.length];
      if(cross(points[a],points[b],points[c])<=EPS)continue;
      if(indices.some(k=>k!==a&&k!==b&&k!==c&&cross(points[a],points[b],points[k])>=-EPS&&cross(points[b],points[c],points[k])>=-EPS&&cross(points[c],points[a],points[k])>=-EPS))continue;
      triangles.push([points[a],points[b],points[c]]);indices.splice(j,1);found=true;break;
    }
    if(!found)throw Error('No se pudo resolver el contorno. Revisa sus vértices.');
  }
  triangles.push(indices.map(i=>points[i]));return triangles;
}
export function longitudinal(point,zone) {
  const a=zone.azimuth*Math.PI/180;
  return [(point[0]-zone.anchor[0])*Math.sin(a)+(point[1]-zone.anchor[1])*Math.cos(a),point[2]];
}
export function prepareRegion(zone) {
  const xy=triangulate(zone.plan),sz=triangulate(zone.profile);
  const ownership=triangles=>triangles.map((tri,i)=>tri.flatMap((p,j)=>triangles.slice(0,i).some(other=>other.some((q,k)=>same(p,other[(k+1)%3])&&same(tri[(j+1)%3],q)))?[[p,tri[(j+1)%3]]]:[]));
  return {xy,sz,xyOwnership:ownership(xy),szOwnership:ownership(sz),zone,bounds:[0,1].map(k=>[Math.min(...zone.plan.map(p=>p[k])),Math.max(...zone.plan.map(p=>p[k]))])};
}
function clip(poly,boundary,project) {
  for(let j=0;j<3&&poly.length;j++) {
    const a=boundary[j],b=boundary[(j+1)%3],out=[];
    for(let i=0;i<poly.length;i++) {
      const p=poly[i],q=poly[(i+1)%poly.length],dp=cross(a,b,project(p)),dq=cross(a,b,project(q));
      if(dp>=-EPS)out.push(p);
      if((dp>=-EPS)!==(dq>=-EPS)) {const t=dp/(dp-dq);out.push(p.map((v,k)=>v+(q[k]-v)*t));}
    }
    poly=out;
  }
  return poly;
}
const area3 = (a,b,c) => {
  const u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k]);
  return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;
};
export function clipTriangle(triangle,region) {
  if(region.bounds.some(([lo,hi],k)=>triangle.every(p=>p[k]<lo-EPS)||triangle.every(p=>p[k]>hi+EPS)))return [];
  const result=[];
  for(const [x,xy] of region.xy.entries()) {
    const first=clip(triangle,xy,p=>p);
    if(first.length<3)continue;
    if(region.xyOwnership[x].some(([a,b])=>first.every(p=>Math.abs(cross(a,b,p))<EPS)))continue;
    for(const [s,sz] of region.sz.entries()) {
      const poly=clip(first,sz,p=>longitudinal(p,region.zone));
      if(region.szOwnership[s].some(([a,b])=>poly.every(p=>Math.abs(cross(a,b,longitudinal(p,region.zone)))<EPS)))continue;
      for(let i=1;i<poly.length-1;i++)if(area3(poly[0],poly[i],poly[i+1])>1e-9)result.push([poly[0],poly[i],poly[i+1]]);
    }
  }
  return result;
}
export function parseZone(raw) {
  if(!raw||raw.schema!=='minecad-bl-zone/1')throw Error('Archivo de zona BL incompatible.');
  for(const key of ['id','mine','level','name','updatedAt'])if(typeof raw[key]!=='string'||raw[key].length>240)throw Error('Datos del rebaje inválidos.');
  if(!raw.id||!raw.mine.trim()||!raw.level.trim()||!raw.name.trim()||!Number.isFinite(Date.parse(raw.updatedAt)))throw Error('Completa mina, nivel y nombre del rebaje.');
  if(!Array.isArray(raw.anchor)||raw.anchor.length!==2||raw.anchor.some(v=>!Number.isFinite(v)||Math.abs(v)>1e8)||!Number.isFinite(raw.azimuth)||raw.azimuth<0||raw.azimuth>=360)throw Error('Referencia longitudinal inválida.');
  validatePolygon(raw.plan);validatePolygon(raw.profile);
  if(!Array.isArray(raw.sources)||raw.sources.length>1000||raw.sources.some(s=>!s||typeof s.path!=='string'||s.path.length>1000||typeof s.fingerprint!=='string'||s.fingerprint.length>100||!['topografia','geologia'].includes(s.category)||typeof s.selected!=='boolean'))throw Error('Referencias de geometría inválidas.');
  const result={schema:raw.schema,id:raw.id,mine:raw.mine,level:raw.level,name:raw.name,updatedAt:raw.updatedAt,anchor:[...raw.anchor],azimuth:raw.azimuth,plan:raw.plan.map(p=>[...p]),profile:raw.profile.map(p=>[...p]),sources:raw.sources.map(s=>({path:s.path,category:s.category,fingerprint:s.fingerprint,selected:s.selected}))};
  for(let i=0;i<raw.sources.length;i++){const role=raw.sources[i].role;if(role!==undefined){if(!['contexto','inferior','superior','niveles','veta'].includes(role)||(role==='veta'&&raw.sources[i].category!=='geologia')||(['inferior','superior','niveles'].includes(role)&&raw.sources[i].category!=='topografia'))throw Error('Función de geometría inválida.');result.sources[i].role=role;}}
  if(raw.sectionSpec!==undefined){const spec=raw.sectionSpec;if(!spec||![spec.start,spec.end,spec.spacing].every(Number.isFinite)||spec.end<spec.start||spec.spacing<=0||(spec.end-spec.start)/spec.spacing>=200)throw Error('Serie de secciones inválida.');result.sectionSpec={start:spec.start,end:spec.end,spacing:spec.spacing};}
  if(raw.rebaje!==undefined){
    const design=raw.rebaje,stations=new Set(),ids=new Set();
    if(!design||typeof design.basis!=='string'||design.basis.length>500000||!Array.isArray(design.sections)||design.sections.length>200)throw Error('Definición de rebaje inválida.');
    result.rebaje={basis:design.basis,sections:design.sections.map(s=>{if(!s||typeof s.id!=='string'||!s.id||s.id.length>100||ids.has(s.id)||!Number.isFinite(s.station)||Math.abs(s.station)>1e8||stations.has(s.station))throw Error('Sección repetida o inválida.');stations.add(s.station);ids.add(s.id);validatePolygon(s.contour);return {id:s.id,station:s.station,contour:s.contour.map(p=>[...p])};})};
  }
  if(raw.drilling!==undefined)result.drilling=parseDrilling(raw.drilling);
  return result;
}
export function parseDrilling(raw){
  const text=(s,max=2000000)=>typeof s==='string'&&s.length>0&&s.length<=max;
  const point=p=>Array.isArray(p)&&p.length===3&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e8);
  if(!raw||raw.schema!=='minecad-bl-holes/1'||!text(raw.zoneId,240)||!text(raw.basis)||!text(raw.revision,240)||!text(raw.updatedAt,240)||!Array.isArray(raw.sections)||!raw.sections.length||raw.sections.length>200||!Array.isArray(raw.holes)||raw.holes.length>5000)throw Error('Archivo de barrenación incompatible.');
  const sections=[],ids=new Set(),holeIds=new Set();
  const inPlane=(p,s)=>{const a=s.azimuth*Math.PI/180;return Math.abs((p[0]-s.pointCAD[0])*Math.sin(a)+(p[1]-s.pointCAD[1])*Math.cos(a))<=.01;};
  for(const section of raw.sections){if(!section||!text(section.id,1000)||ids.has(section.id)||!Number.isFinite(section.station)||Math.abs(section.station)>1e8||!Number.isFinite(section.azimuth)||section.azimuth<0||section.azimuth>=360||!point(section.pointCAD))throw Error('Plano de barrenación inválido.');ids.add(section.id);const next={id:section.id,station:section.station,azimuth:section.azimuth,pointCAD:[...section.pointCAD]};if(section.dip){const dip=section.dip;if(!text(dip.modelId,1000)||!Array.isArray(dip.pointsCAD)||dip.pointsCAD.length!==2||!dip.pointsCAD.every(p=>point(p)&&inPlane(p,next))||Math.hypot(...dip.pointsCAD[0].map((v,k)=>v-dip.pointsCAD[1][k]))<.01)throw Error('Medición de echado inválida.');next.dip={modelId:dip.modelId,pointsCAD:dip.pointsCAD.map(p=>[...p])};}sections.push(next);}
  const holes=raw.holes.map(h=>{if(!h||!text(h.id,100)||holeIds.has(h.id)||!ids.has(h.sectionId)||!['produccion','contorno','alivio'].includes(h.role)||!point(h.collar)||!point(h.toe)||!Number.isInteger(h.pieces)||h.pieces<0||h.pieces>100000||(h.timeMs!==null&&(!Number.isInteger(h.timeMs)||h.timeMs<0||h.timeMs>1e7)))throw Error('Barreno inválido o sección sin correspondencia.');const section=sections.find(s=>s.id===h.sectionId);if(!inPlane(h.collar,section)||!inPlane(h.toe,section))throw Error('Un barreno no coincide con su plano de corte.');holeIds.add(h.id);return {id:h.id,sectionId:h.sectionId,role:h.role,collar:[...h.collar],toe:[...h.toe],pieces:h.pieces,timeMs:h.timeMs};});
  return {schema:raw.schema,zoneId:raw.zoneId,basis:raw.basis,revision:raw.revision,updatedAt:raw.updatedAt,sections,holes};
}
