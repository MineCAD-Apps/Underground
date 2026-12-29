import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import fixture from './unified-fixture.cjs';
import { MineCADCore as C, MineCADBinary as B } from '../minecad-core.js';
import {validateDesignBundle} from '../design-bundle.js';
import {selectDesignLines} from '../print/design-lines.js';
const document=fixture(),summary=validateDesignBundle(document.designs);
assert.equal(summary.general,1);assert.equal(summary.periods.length,2);
assert.equal(selectDesignLines(document.designs.weekly,'2027-01')[0].points[0][0],426020);
assert.throws(()=>validateDesignBundle({...document.designs,general:{lineas:[{...document.designs.general.lineas[0],ancho:0}]}}),/Perfil general/);
assert.throws(()=>validateDesignBundle({version:1,general:{lineas:[]}}),/incompleto/);
const password='Unified synthetic MineCAD only!';
for(const representation of ['auto','json']){
 const packed=await C.pack(new TextEncoder().encode(JSON.stringify(document)),{password,representation});
 const opened=await C.unpack(packed.data,password);
 const result=opened.kind===C.KIND.mesh?B.decode(opened.data.buffer):JSON.parse(new TextDecoder().decode(opened.data));
 assert.deepEqual(result.designs,document.designs);assert.deepEqual(result.objects.map(o=>[o.id,o.layer,o.color,o.origin]),document.objects.map(o=>[o.id,o.layer,o.color,o.origin]));
 validateDesignBundle(result.designs);
}
try{
 const cad=JSON.parse(await readFile(new URL('../../MineCAD_Exportador_Unificado/unified.json',import.meta.url),'utf8'));
 validateDesignBundle(cad.designs);assert.equal(cad.objects.length,2);
 assert.equal(cad.objects.find(o=>o.layer==='Obra_Nivel').color,'#336699');
 const packed=await C.pack(new TextEncoder().encode(JSON.stringify(cad)),{password});
 const opened=await C.unpack(packed.data,password);assert.deepEqual(B.decode(opened.data.buffer).designs,cad.designs);
 console.log('PASS actual AutoCAD unified export → MCDB/MCD with exact design metadata');
}catch(error){if(error.code!=='ENOENT')throw error;}
console.log('PASS unified geometry/design bundle: metadata, colors, periods and both MCD representations');
