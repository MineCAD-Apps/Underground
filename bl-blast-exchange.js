import {designBasis,sectionToCAD,cadToSection} from './bl-rebaje-geometry.js';
export function blastBasis(zone){return JSON.stringify([designBasis(zone),zone.rebaje?.sections||[]]);}
export function createBlastProject(zone,models) {
  if(!zone.sectionSpec&&!zone.rebaje?.sections.length)throw Error('Genera las secciones antes de exportar a Voladuras.');
  if(zone.rebaje?.sections.length&&zone.rebaje.basis!==designBasis(zone))throw Error('Revisa las referencias de los contornos antes de exportar.');
  const stations=[];
  if(zone.sectionSpec){const {start,end,spacing}=zone.sectionSpec;for(let s=start;s<=end+spacing*1e-8;s+=spacing){stations.push(s);if(stations.length>200)throw Error('Máximo 200 secciones.');}}
  for(const s of zone.rebaje?.sections||[])if(!stations.some(v=>Math.abs(v-s.station)<1e-7))stations.push(s.station);
  stations.sort((a,b)=>a-b);if(stations.length>200)throw Error('Máximo 200 secciones.');
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];let count=0;
  const converted=models.map(m=>{count+=m.positions.length;if(count>1800000)throw Error('La base supera 200,000 triángulos. Reduce la zona de evaluación.');const positions=[];for(let i=0;i<m.positions.length;i+=3){const p=cadToSection(zone,[m.positions[i],m.positions[i+1],m.positions[i+2]]),q=[p.point[0],p.station,p.point[1]];for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],q[k]);hi[k]=Math.max(hi[k],q[k]);}positions.push(...q);}return {id:m.path,name:m.name,category:m.category,role:m.role||'contexto',fingerprint:m.fingerprint,positions};});
  for(const s of zone.rebaje?.sections||[])for(const p of s.contour)for(const [k,v] of [p[0],s.station,p[1]].entries()){lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);}
  lo[1]=Math.min(lo[1],stations[0]);hi[1]=Math.max(hi[1],stations.at(-1));
  if(!converted.length||lo.some(v=>!Number.isFinite(v)))throw Error('Selecciona geometría antes de exportar.');
  const size=hi.map((v,k)=>Math.max(.1,v-lo[k]));if(size.some(v=>v>1000))throw Error('Reduce la zona: el editor de Voladuras admite hasta 1,000 m por dimensión.');
  for(const model of converted)model.positions=model.positions.map((v,i)=>v-lo[i%3]);
  const sections=stations.map((station,i)=>{const saved=zone.rebaje?.sections.find(s=>Math.abs(s.station-station)<1e-7);return {id:saved?.id||'section-'+(i+1),station,azimuth:zone.azimuth,contour:(saved?.contour||[]).map(p=>[p[0]-lo[0],p[1]-lo[2]])};});
  const blank={advance:null,tonnes:null,explosiveKg:null,notes:''};
  return {schema:'minecad-blast/1',id:crypto.randomUUID(),name:zone.name,mine:zone.mine,location:zone.level,author:'',mode:'larga',layouts:{desarrollo:{width:4,height:4,depth:3,spacing:2,rings:1,holes:[]},larga:{width:size[0],height:size[2],depth:size[1],spacing:zone.sectionSpec?.spacing||2,rings:sections.length,holes:[]}},product:{name:'Tovex 100 · bombillo 1″ × 8″',diameterMm:25.4,lengthMm:203.2,massKg:null,price:null,currency:'MXN',source:'Peso y precio pendientes de captura.'},density:null,actual:{desarrollo:{...blank},larga:{...blank}},updatedAt:new Date().toISOString(),mineGeometry:{schema:'minecad-section-context/1',zoneId:zone.id,basis:blastBasis(zone),revision:zone.updatedAt,frame:{originCAD:sectionToCAD(zone,lo[1],[lo[0],lo[2]]),azimuth:zone.azimuth,stationOrigin:lo[1]},models:converted,sections}};
}
