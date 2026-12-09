import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { generateRockMaps, getRockTextures } from '../rock-textures.js';
import { createRockMaterial, setRockStyle } from '../rock-material.js';
const THREE=createRequire(import.meta.url)('../vendor/three.min.js');
const a=generateRockMaps(64),b=generateRockMaps(64);
assert.deepEqual(a,b,'Procedural maps must be deterministic');
for(let i=0;i<a.normal.length;i+=4){
  const normal=[a.normal[i],a.normal[i+1],a.normal[i+2]].map(v=>v/255*2-1);
  assert(Math.abs(Math.hypot(...normal)-1)<.014,'Normal map vectors must have unit length');
  assert(a.packed[i+1]>=190,'Rock stays rough, never metallic or mirror-like');
}
const first=createRockMaterial(THREE,{color:0x62bb46}),second=createRockMaterial(THREE,{color:0x62bb46});
setRockStyle(THREE,first,'rock');setRockStyle(THREE,second,'rock-detail');
for(const key of ['rockColor','rockNormal','rockPacked'])assert.equal(first.userData.visualUniforms[key].value,second.userData.visualUniforms[key].value,'Maps are shared among STL materials');
setRockStyle(THREE,first,'holographic',.5);assert.equal(first.opacity,.16);assert(!first.depthWrite);
setRockStyle(THREE,first,'cad',.5);assert.equal(first.opacity,.5);
setRockStyle(THREE,first,'cad');assert.equal(first.opacity,1);assert(first.depthWrite);assert(!first.transparent);
assert.equal(first.color.getHex(),0x62bb46,'Visual styles must not overwrite the CAD color');
assert.equal(getRockTextures(THREE),getRockTextures(THREE));
console.log('PASS: mapas PBR deterministas, normales unitarias, recursos compartidos y restauración del estilo CAD.');
