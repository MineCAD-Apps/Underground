import { validateDesignDocument } from '../print/design-lines.js';
import { unlockMcd, sealMcdJson } from '../minecad-auth.js';
const file=document.querySelector('#file'),save=document.querySelector('#save'),status=document.querySelector('#status');
let documentData=null;
file.onchange=async()=>{
  documentData=null;save.disabled=true;
  try {
    const selected=file.files[0];if(!selected)return;
    const data=JSON.parse(await selected.text()),summary=validateDesignDocument(data);
    documentData=data;status.textContent=summary.map(row=>row.period+': '+row.count+' líneas').join('\n');save.disabled=false;
  } catch(error){status.textContent=error.message;}
};
save.onclick=async()=>{
  save.disabled=true;file.disabled=true;
  try {
    const response=await fetch('../Unificacion/geometria.mcd',{cache:'no-store'});
    if(!response.ok)throw Error('No se pudo comprobar la contraseña de MineCAD: HTTP '+response.status);
    await unlockMcd(await response.arrayBuffer());
    const packed=await sealMcdJson(documentData),opened=await unlockMcd(packed.data);
    if(JSON.stringify(JSON.parse(new TextDecoder().decode(opened.data)))!==JSON.stringify(documentData))throw Error('La comprobación del archivo cifrado falló.');
    const url=URL.createObjectURL(new Blob([packed.data],{type:'application/octet-stream'})),link=document.createElement('a');
    link.href=url;link.download='Proy_Diseno_Semanal.mcd';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    status.textContent='MCD generado y comprobado. Los periodos conservan sus líneas originales.';
  } catch(error){status.textContent=error.message;}
  finally{save.disabled=!documentData;file.disabled=false;}
};
