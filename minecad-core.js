
/* MineCAD binary geometry, experimental MCDB v1 (NOT encrypted).
   16-byte little-endian header: ASCII MCDB, uint32 version, uint32 JSON
   metadata byte length, uint32 complete file length. Metadata is UTF-8.
   Payload begins at next 8-byte boundary. For each object, align to 8:
   3 Float64 origin, 3*vertexCount Float32 coordinates, then
   3*triangleCount unsigned indices (1/2/4 bytes). Zero padding as needed.
   Metadata preserves source fields excluding arrays and origin.
   Coordinates/indices become aligned typed-array views without copying.
*/
globalThis.MineCADBinary=(()=>{
 const littleEndian=new Uint8Array(new Uint16Array([1]).buffer)[0]===1;
 const MAGIC=0x4244434d,VERSION=1,HEADER=16,MAX=0xffffffff;
 const align=n=>Math.ceil(n/8)*8;
 const indexBytes=n=>n<=256?1:n<=65536?2:4;
 const indexType=n=>n===1?Uint8Array:n===2?Uint16Array:Uint32Array;
 function assert(ok,msg){if(!ok)throw Error(msg)}
 function assertDoc(doc){assert(doc&&doc.format==='MineCAD.Mesh'&&doc.version===1&&Array.isArray(doc.objects)&&doc.objects.length>0,'Formato MineCAD.Mesh v1 no reconocido o vacío.')}
 function validMesh(o){
  const v=o.vertices,i=o.indices,origin=o.origin;
  assert(origin&&origin.length===3&&Array.from(origin).every(Number.isFinite),'Origen inválido: '+o.id);
  assert(v&&v.length>0&&v.length%3===0&&i&&i.length>0&&i.length%3===0,'Arreglos inválidos: '+o.id);
  const n=v.length/3,t=i.length/3;
  assert(Number.isSafeInteger(n)&&Number.isSafeInteger(t),'Conteos inválidos: '+o.id);
  for(let j=0;j<v.length;j++)if(!Number.isFinite(v[j])||Math.abs(v[j])>3.4028234663852886e38)throw Error('Coordenada fuera de Float32: '+o.id);
  for(let j=0;j<i.length;j++)if(!Number.isInteger(i[j])||i[j]<0||i[j]>=n)throw Error('Índice inválido: '+o.id);
  if(o.vertexCount!==undefined)assert(o.vertexCount===n,'vertexCount inconsistente: '+o.id);
  if(o.triangleCount!==undefined)assert(o.triangleCount===t,'triangleCount inconsistente: '+o.id);
  return {n,t,b:indexBytes(n)};
 }
 function layout(objects,start){
  let pos=start;
  const blocks=objects.map(o=>{
   const n=o.vertexCount,t=o.triangleCount,b=o.indexBytes;
   assert(Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(t)&&t>0,'Conteo binario inválido: '+o.id);
   assert([1,2,4].includes(b)&&b===indexBytes(n),'Tipo de índice inválido: '+o.id);
   const origin=align(pos),vertices=origin+24,indices=vertices+n*12,end=indices+t*3*b;
   assert(Number.isSafeInteger(end)&&end<=MAX,'Archivo fuera del límite MCDB v1 (4 GiB).');
   pos=end;return {origin,vertices,indices,end,n,t,b};
  });
  return {blocks,end:pos};
 }
 function encode(doc){
  assert(littleEndian,'Este visor requiere una plataforma little-endian.');assertDoc(doc);
  const {objects,...root}=doc;
  const metadata={...root,objects:objects.map(o=>{
   const {n,t,b}=validMesh(o);
   const {origin,vertices,indices,...fields}=o;
   return {...fields,vertexCount:n,triangleCount:t,indexBytes:b};
  })};
  const meta=new TextEncoder().encode(JSON.stringify(metadata));
  const {blocks,end}=layout(metadata.objects,align(HEADER+meta.length));
  const buffer=new ArrayBuffer(end),dv=new DataView(buffer);
  dv.setUint32(0,MAGIC,true);dv.setUint32(4,VERSION,true);dv.setUint32(8,meta.length,true);dv.setUint32(12,end,true);
  new Uint8Array(buffer,HEADER,meta.length).set(meta);
  for(let k=0;k<objects.length;k++){
   const o=objects[k],p=blocks[k];
   new Float64Array(buffer,p.origin,3).set(o.origin);
   new Float32Array(buffer,p.vertices,p.n*3).set(o.vertices);
   new (indexType(p.b))(buffer,p.indices,p.t*3).set(o.indices);
  }
  return buffer;
 }
 function decode(buffer){
  assert(littleEndian,'Este visor requiere una plataforma little-endian.');
  assert(buffer instanceof ArrayBuffer&&buffer.byteLength>=HEADER,'Archivo MCDB incompleto.');
  const dv=new DataView(buffer);
  assert(dv.getUint32(0,true)===MAGIC,'Firma incorrecta: se esperaba MCDB.');
  assert(dv.getUint32(4,true)===VERSION,'Versión MCDB no compatible.');
  const len=dv.getUint32(8,true);
  assert(len>0&&HEADER+len<=buffer.byteLength&&dv.getUint32(12,true)===buffer.byteLength,'Longitud MCDB inválida.');
  const metadata=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,HEADER,len)));
  assertDoc(metadata);
  const {blocks,end}=layout(metadata.objects,align(HEADER+len));
  assert(end===buffer.byteLength,'La geometría declarada no coincide con el tamaño del archivo.');
  const objects=metadata.objects.map((o,k)=>{
   const p=blocks[k];
   return {...o,origin:Array.from(new Float64Array(buffer,p.origin,3)),
    vertices:new Float32Array(buffer,p.vertices,p.n*3),
    indices:new (indexType(p.b))(buffer,p.indices,p.t*3)};
  });
  return {...metadata,objects};
 }
 return {encode,decode,validMesh,assertDoc,indexBytes,indexType};
})();

/* MCD1 envelope v1. Core, browser and modern Node.js.
   Header = 64 bytes, authenticated as AES-GCM AAD; little-endian.
   [0..3] MCD1 [4] version=1 [5] kind (1 MCDB, 2 JSON)
   [6] flags (bit0 gzip, bit1 encrypted) [7] reserved
   u32 iterations @8, uncompressed bytes @12, stored bytes @16
   @20..23 reserved; @24..39 random salt; @40..51 random nonce
   @52..63 reserved. Ciphertext @64, 16-byte GCM tag at end.
   MCD1 files are always encrypted; raw MCDB remains experimental.
*/
globalThis.MineCADCore=(()=>{
 const mesh=globalThis.MineCADBinary, MAX=512*1024*1024, HEADER=64, ITER=600000,TAG=16;
 const KIND={mesh:1,json:2};
 const enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
 function check(ok,text){if(!ok)throw Error(text)}
 function bytes(input){return input instanceof Uint8Array?input:new Uint8Array(input)}
 function jsonFrom(raw){return JSON.parse(dec.decode(raw))}
 function checkSize(n){check(Number.isSafeInteger(n)&&n>0&&n<=MAX,'Archivo vacío o superior a 512 MiB (límite experimental).')}
 function checkPassword(password){check(typeof password==='string'&&password.length>=12,'Usa una contraseña de al menos 12 caracteres; se recomienda una frase larga y aleatoria.')}
 function prepare(input,representation='auto'){
  const raw=bytes(input);checkSize(raw.length);
  if(raw.length>=4&&raw[0]===77&&raw[1]===67&&raw[2]===68&&raw[3]===66){
   check(representation!=='json','Un MCDB no es JSON.');const d=mesh.decode(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));for(const o of d.objects)mesh.validMesh(o);
   return {kind:KIND.mesh,data:raw};
  }
  const doc=jsonFrom(raw);
  if(representation==='mesh'||(representation==='auto'&&doc?.format==='MineCAD.Mesh')){
   const data=new Uint8Array(mesh.encode(doc));checkSize(data.length);return {kind:KIND.mesh,data};
  }
  return {kind:KIND.json,data:raw};
 }
 async function transformStream(raw,gzip,limit){
  check(typeof CompressionStream!=='undefined'&&typeof DecompressionStream!=='undefined','El navegador no tiene compresión GZIP. Usa Edge o Chrome actualizado.');
  const stream=new Blob([raw]).stream().pipeThrough(gzip?new CompressionStream('gzip'):new DecompressionStream('gzip'));
  const reader=stream.getReader(),chunks=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();throw Error('Tamaño GZIP fuera del límite declarado.')}chunks.push(value)}}
  finally{reader.releaseLock()}
  const out=new Uint8Array(total);let off=0;for(const chunk of chunks){out.set(chunk,off);off+=chunk.length}return out;
 }
 async function key(password,salt,iterations){
  check(globalThis.crypto?.subtle,'Web Crypto no está disponible; abre el HTML en Edge o Chrome, o usa HTTPS.');
  let material=password;
  if(typeof password==='string'){checkPassword(password);const raw=enc.encode(password);try{material=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey']);}finally{raw.fill(0)}}
  check(material?.algorithm?.name==='PBKDF2'&&material.type==='secret'&&material.extractable===false&&material.usages.includes('deriveKey'),'Credencial MCD inválida.');
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 async function pack(input,{password,gzip=true,representation='auto'}={}){
  if(typeof password==='string')checkPassword(password);
  check(['auto','mesh','json'].includes(representation),'Representación desconocida.');
  const {kind,data}=prepare(input,representation),rawLength=data.length;
  let stored=data,compressed=false;
  if(gzip){const candidate=await transformStream(data,true,MAX+1024*1024);if(candidate.length<data.length){stored=candidate;compressed=true}}
  const h=new Uint8Array(HEADER),dv=new DataView(h.buffer);
  h.set([77,67,68,49,1,kind,2|(compressed?1:0)]);
  dv.setUint32(8,ITER,true);dv.setUint32(12,rawLength,true);dv.setUint32(16,stored.length,true);
  crypto.getRandomValues(h.subarray(24,40));crypto.getRandomValues(h.subarray(40,52));
  const k=await key(password,h.subarray(24,40),ITER);
  const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:h.subarray(40,52),additionalData:h,tagLength:128},k,stored));
  const out=new Uint8Array(HEADER+encrypted.length);out.set(h);out.set(encrypted,HEADER);
  return {data:out,kind,compressed,rawBytes:rawLength,storedBytes:stored.length};
 }
 function inspect(input){
  const a=bytes(input);
  check(a.length>=HEADER+TAG&&a[0]===77&&a[1]===67&&a[2]===68&&a[3]===49&&a[4]===1,'Firma o versión MCD1 no válida.');
  const d=new DataView(a.buffer,a.byteOffset,a.byteLength),kind=a[5],flags=a[6],iterations=d.getUint32(8,true),rawLength=d.getUint32(12,true),storedLength=d.getUint32(16,true);
  check([1,2].includes(kind)&&[2,3].includes(flags)&&iterations===ITER,'Parámetros MCD1 no admitidos.');
  check(a[7]===0&&a.subarray(20,24).every(x=>x===0)&&a.subarray(52,64).every(x=>x===0),'Campos reservados MCD1 no válidos.');
  checkSize(rawLength);checkSize(storedLength);check(a.length===HEADER+storedLength+TAG,'Longitud MCD1 no válida.');
  check((flags&1)!==0||rawLength===storedLength,'Longitud no comprimida inválida.');
  return {a,kind,flags,iterations,rawLength,storedLength};
 }
 async function unpack(input,password,{validate=true}={}){
  const h=inspect(input),header=h.a.subarray(0,HEADER),k=await key(password,header.subarray(24,40),h.iterations);
  let clear;
  try{clear=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:header.subarray(40,52),additionalData:header,tagLength:128},k,h.a.subarray(HEADER)))}
  catch{const e=Error('No se pudo autenticar el archivo: contraseña incorrecta, daño o modificación.');e.code='MCD_AUTH';throw e}
  const data=h.flags&1?await transformStream(clear,false,h.rawLength):clear;
  check(data.length===h.rawLength,'Longitud del contenido descifrado incorrecta.');
  if(validate){if(h.kind===KIND.json)jsonFrom(data);else{const meshdoc=mesh.decode(data.buffer);for(const o of meshdoc.objects)mesh.validMesh(o)}}
  return {kind:h.kind,data,compressed:!!(h.flags&1)};
 }
 async function readJson(url,password,{signal}={}){
  const response=await fetch(url,{credentials:'same-origin',signal});
  if(!response.ok)throw Error('Error HTTP '+response.status);
  const result=await unpack(await response.arrayBuffer(),password);
  check(result.kind===KIND.json,'El archivo no contiene JSON operativo.');return jsonFrom(result.data);
 }
 return {pack,unpack,prepare,inspect,readJson,KIND,mesh};
})();

export const MineCADCore=globalThis.MineCADCore;
export const MineCADBinary=globalThis.MineCADBinary;
