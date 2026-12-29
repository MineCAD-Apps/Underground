import { MineCADCore, MineCADBinary } from './minecad-core.js';
import { unlockMcd } from './minecad-auth.js';
import { validateDesignBundle } from './design-bundle.js';
const decoder=new TextDecoder('utf-8',{fatal:true});
export const extension = file => new URL(file,'https://minecad.invalid/').pathname.split('.').at(-1).toLowerCase();
export function mappedFile(zone,file){
  const mapping=zone?.archivosMcd;
  if(mapping&&Object.hasOwn(mapping,file)){
    const target=mapping[file];
    if(typeof target!=='string'||extension(target)!=='mcd')throw Error('Referencia MCD inválida para '+file);
    return target;
  }
  return file;
}
function sameOrigin(url){
  const resolved=new URL(url,location.href);
  if(resolved.origin!==location.origin)throw Error('Los archivos de mina deben estar en el mismo origen.');
  return resolved;
}
export async function fetchMineData(url,options={}){
  const resolved=sameOrigin(url),ext=extension(resolved.href);
  const r=await fetch(resolved,options);
  if(!r.ok)return r;
  if(ext!=='mcd')return r;
  const result=await unlockMcd(await r.arrayBuffer());
  if(result.kind!==MineCADCore.KIND.json)throw Error('Se esperaba un MCD de datos JSON, no de mallas.');
  // Synthetic response only in memory; never handed to a service-worker cache.
  return new Response(result.data,{status:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
}
export async function fetchMeshDocument(url){
  const resolved=sameOrigin(url),ext=extension(resolved.href);
  const r=await fetch(resolved);
  if(!r.ok)throw Error('HTTP '+r.status);
  let data=await r.arrayBuffer(),document;
  if(ext==='mcd'){
    const result=await unlockMcd(data);
    if(result.kind===MineCADCore.KIND.json)document=JSON.parse(decoder.decode(result.data));
    else if(result.kind===MineCADCore.KIND.mesh)data=result.data.buffer.slice(result.data.byteOffset,result.data.byteOffset+result.data.byteLength);
    else throw Error('Se esperaba un MCD de geometría MineCAD.');
  }
  document ||= ext==='json'?JSON.parse(decoder.decode(data)):MineCADBinary.decode(data);
  MineCADBinary.assertDoc(document);
  if(document.coordinateSystem&&document.coordinateSystem!=='WCS')throw Error('Sistema de coordenadas no compatible.');
  if(document.vertexEncoding&&document.vertexEncoding!=='relativeXYZ')throw Error('Codificación de vértices no compatible.');
  for(const mesh of document.objects)MineCADBinary.validMesh(mesh);
  if(document.designs)validateDesignBundle(document.designs);
  return document;
}
export function meshCategory(layer,fallback='topografia'){
  if(/^Geo_/i.test(layer))return 'geologia';
  if(/^Proy_/i.test(layer))return 'proyectos';
  return fallback;
}
export function meshColor(object,fallback=0x62bb46){
  // The exporter already resolves ByLayer/TrueColor to RGB. sourceACI may be
  // 256 (ByLayer), so it must never be interpreted as a packed RGB value.
  const color=object?.color;
  return typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)?parseInt(color.slice(1),16):fallback;
}
export function meshGeometry(THREE,object,cadToScene){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(object.vertices instanceof Float32Array?object.vertices:Float32Array.from(object.vertices),3));
  const index=ArrayBuffer.isView(object.indices)?object.indices:(object.vertices.length/3<=65536?Uint16Array.from(object.indices):Uint32Array.from(object.indices));
  geometry.setIndex(new THREE.BufferAttribute(index,1));
  geometry.applyMatrix4(cadToScene);
  geometry.computeVertexNormals();
  const position=new THREE.Vector3(...object.origin).applyMatrix4(cadToScene);
  return {geometry,position,triCount:object.indices.length/3};
}
