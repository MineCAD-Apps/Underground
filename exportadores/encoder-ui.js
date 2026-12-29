(()=>{
const $=id=>document.getElementById(id),C=globalThis.MineCADCore,M=globalThis.MineCADMonthly;
let files=[],urls=[],busy=false,stop=false;
const fmt=n=>n>=1e6?(n/1e6).toFixed(2)+' MB':(n/1000).toFixed(1)+' KB';
const isExcel=file=>/\.xlsx$/i.test(file.name);
function update(){
 const root=$('files');root.replaceChildren();
 for(const file of files){const div=document.createElement('div');div.className='item';const title=document.createElement('strong');title.textContent=file.name;const info=document.createElement('small');info.textContent=fmt(file.size)+(isExcel(file)?' · Excel de plan mensual':'');div.append(title,info);root.append(div);}
 if(!files.length)root.textContent='Sin archivos seleccionados.';
 $('run').disabled=busy||!files.length;$('monthlybox').hidden=!files.some(isExcel);
}
function mode(){const m=$('mode').value;$('repbox').hidden=m!=='pack';$('pwbox').hidden=m==='mesh';$('confirmbox').hidden=m!=='pack';$('warning').hidden=m==='pack';}
$('mode').onchange=mode;
$('pick').onchange=event=>{if(!busy){for(const file of event.target.files)if(!files.some(x=>x.name===file.name&&x.size===file.size&&x.lastModified===file.lastModified))files.push(file);update();}event.target.value='';};
$('clear').onclick=()=>{if(!busy){files=[];update();}};
$('cancel').onclick=()=>{stop=true;$('state').textContent='Cancelación solicitada; se terminará el archivo actual.';};
function clearResults(){for(const url of urls)URL.revokeObjectURL(url);urls=[];$('results').replaceChildren();}
function result(name,source,data,caption){
 const row=document.createElement('div');row.className='item';const line=document.createElement('div');line.className='line';const left=document.createElement('div');const title=document.createElement('strong');title.textContent=name;const info=document.createElement('small');info.textContent=fmt(source.size)+' → '+fmt(data.length)+' · '+caption;left.append(title,info);
 const link=document.createElement('a');link.className='download';link.textContent='Guardar';link.download=name;link.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));urls.push(link.href);line.append(left,link);row.append(line);$('results').append(row);
}
function error(file,e){const box=document.createElement('div');box.className='item error';box.textContent=file.name+': '+e.message;$('results').append(box);}
$('run').onclick=async()=>{
 if(busy||!files.length)return;
 const operation=$('mode').value,representation=$('rep').value,gzip=$('gzip').checked,password=$('password').value,manualPeriod=$('plan-period').value;
 if(operation!=='mesh'&&password.length<12){$('state').textContent='Introduce una frase de contraseña de al menos 12 caracteres.';return;}
 if(operation==='pack'&&password!==$('confirm').value){$('state').textContent='Las contraseñas no coinciden.';return;}
 if(operation==='mesh'&&!confirm('MCDB no está cifrado. ¿Continuar?'))return;
 busy=true;stop=false;update();for(const id of ['clear','pick','mode','rep','gzip','plan-period'])$(id).disabled=true;$('cancel').disabled=false;clearResults();$('progress').max=files.length;$('progress').value=0;
 let ok=0,fail=0;
 try{
  for(const file of files){
   if(stop)break;$('state').textContent='Procesando '+file.name;await new Promise(resolve=>requestAnimationFrame(resolve));
   try{
    if(file.size>512*1024*1024+80)throw Error('Archivo superior al límite experimental.');
    let raw=new Uint8Array(await file.arrayBuffer()),output,name=file.name.replace(/\.[^/.]+$/,''),ext,caption,bundleSignature;
    if(operation==='pack'&&/\.json$/i.test(file.name)){
     const document=JSON.parse(new TextDecoder().decode(raw));
     if(document.format==='MineCAD.Mesh'&&document.designs){
      const summary=M.validateDesignBundle(document.designs);bundleSignature=JSON.stringify(document.designs);
      caption='Paquete mina · '+document.objects.length+' mallas · '+summary.general+' proyectos generales · '+summary.periods.length+' periodos semanales';
     }
    }
    if(isExcel(file)){
     if(operation!=='pack')throw Error('Para Excel mensual selecciona Proteger — .mcd.');
     if(representation==='mesh')throw Error('El plan mensual contiene datos. Selecciona Automático o JSON original.');
     let period;try{period=M.planFilePeriod(file.name);}catch{period=manualPeriod;}
     if(!period)throw Error('Indica el periodo del plan, o usa el nombre plan_mensual_AAAA-MM.xlsx.');
     const document=M.createMonthlyPlanDocument(await M.readMiningWorkbook(file),period);
     raw=new TextEncoder().encode(JSON.stringify(document));name='plan_mensual_'+period;
     const summary=M.monthlyPlanSummary(document);
     caption='Plan mensual · '+summary.map(row=>row.period+': '+row.metres.toFixed(2)+' m').join(' / ');
    }
    if(operation==='pack'){
     const packed=await C.pack(raw,{password,gzip,representation:isExcel(file)?'json':representation});
     output=packed.data;ext='.mcd';caption=(caption||(packed.kind===1?'MCDB':'JSON original'))+' · '+(packed.compressed?'GZIP · ':'')+'AES-GCM';
     if(bundleSignature){
      const verified=await C.unpack(output,password),document=verified.kind===C.KIND.mesh?C.mesh.decode(verified.data.buffer.slice(verified.data.byteOffset,verified.data.byteOffset+verified.data.byteLength)):JSON.parse(new TextDecoder().decode(verified.data));
      if(JSON.stringify(document.designs)!==bundleSignature)throw Error('No se conservaron los diseños dentro del MCD.');
      M.validateDesignBundle(document.designs);
     }
     if(isExcel(file)){
      const verified=await C.unpack(output,password);
      if(verified.kind!==C.KIND.json||new TextDecoder().decode(verified.data)!==new TextDecoder().decode(raw))throw Error('No se pudo verificar el plan cifrado.');
      M.readMonthlyPlanDocument(JSON.parse(new TextDecoder().decode(verified.data)),name+'.mcd');
     }
    }else if(operation==='mesh'){const prepared=C.prepare(raw,'mesh');output=prepared.data;ext='.mcdb';caption='SIN CIFRADO';}
    else{const opened=await C.unpack(raw,password);output=opened.data;ext=opened.kind===1?'.mcdb':'.json';caption='DESCIFRADO · SIN CIFRADO';}
    result(name+ext,file,output,caption);ok++;
   }catch(e){error(file,e);fail++;}
   $('progress').value++;
  }
 }finally{
  busy=false;$('password').value='';$('confirm').value='';$('cancel').disabled=true;for(const id of ['clear','pick','mode','rep','gzip','plan-period'])$(id).disabled=false;update();$('state').textContent=(stop?'Proceso detenido. ':'Proceso terminado. ')+ok+' correctos, '+fail+' errores.';
 }
};
mode();update();
})();
