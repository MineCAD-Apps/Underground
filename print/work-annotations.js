import { workKey } from './mining-geometry.js';

export function workClassification(category) {
  const key=String(category||'').trim().toUpperCase();
  const values={D:['Desarrollo','Mineral'],P:['Preparación','Tepetate'],T:['Tumbe','Tepetate']};
  const [activity,material]=values[key]||['Sin clasificar','Sin clasificar'];
  return {activity,material};
}
export function workAnnotations(works, config={}) {
  return works.filter(w=>config.works?.[workKey(w.name)]?.include!==false).map(w=>{
    const saved=config.works?.[workKey(w.name)]||{};
    return {...w,...workClassification(w.category),geology:saved.geology??w.geology??'',structure:saved.structure??w.structure??'',notes:saved.notes??w.notes??'',profileImage:saved.profileImage||null,profileAspect:saved.profileAspect||1};
  });
}
export function createAnnotationsEditor(getMining) {
  const el=id=>document.getElementById(id),dialog=el('annotations-dialog'),rows=el('annotations-rows');
  let drawing='',draft={};
  const key=()=> 'minecad-annotations:'+drawing+':'+(getMining()?.month||'');
  function read(){try{const value=JSON.parse(localStorage.getItem(key())||'{}');return value&&typeof value==='object'?value:{};}catch{return {};}}
  function render(){
    draft=read();draft.works=draft.works||{};rows.replaceChildren();el('annotations-enabled').checked=draft.enabled!==false;
    const works=getMining()?.works||[];el('annotations-empty').hidden=works.length>0;
    for(const work of works){
      const saved=draft.works[workKey(work.name)]||{},group=document.createElement('fieldset');group.dataset.work=workKey(work.name);
      const title=document.createElement('legend');title.textContent=work.name;group.append(title);
      const include=document.createElement('input');include.type='checkbox';include.checked=saved.include!==false;include.dataset.field='include';
      const label=document.createElement('label');label.className='annotation-include';label.append(include,document.createTextNode('Incluir ficha en el PDF'));group.append(label);
      const info=document.createElement('p'),classification=workClassification(work.category);info.textContent='Ancho '+Number(work.width).toFixed(2)+' m · Alto '+Number(work.height).toFixed(2)+' m · '+classification.activity+' · '+classification.material;group.append(info);
      for(const [field,text] of [['geology','Geología'],['structure','Estructura'],['notes','Observaciones']]){
        const node=document.createElement('label');node.textContent=text;const input=document.createElement('textarea');input.rows=2;input.maxLength=600;input.value=saved[field]??work[field]??'';input.dataset.field=field;node.append(input);group.append(node);
      }
      const fileLabel=document.createElement('label');fileLabel.textContent='Perfil geológico o estructural (imagen opcional)';
      const file=document.createElement('input');file.type='file';file.accept='image/png,image/jpeg';fileLabel.append(file);group.append(fileLabel);
      const image=document.createElement('img');image.alt='Perfil de '+work.name;image.hidden=!saved.profileImage;if(saved.profileImage)image.src=saved.profileImage;group.append(image);
      const remove=document.createElement('button');remove.type='button';remove.textContent='Quitar perfil adjunto';remove.hidden=image.hidden;group.append(remove);
      const setImage=(src,aspect)=>{group._profileImage=src;group._profileAspect=aspect;image.hidden=!src;remove.hidden=!src;if(src)image.src=src;else image.removeAttribute('src');};
      setImage(saved.profileImage||null,saved.profileAspect||1);
      remove.onclick=()=>setImage(null,1);
      file.onchange=async()=>{try{const selected=file.files[0];if(!selected)return;const bitmap=await createImageBitmap(selected),scale=Math.min(1,600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);setImage(canvas.toDataURL('image/jpeg',.85),canvas.width/canvas.height);bitmap.close();}catch{el('annotations-status').textContent='No se pudo leer la imagen. Usa PNG o JPG.';}};
      rows.append(group);
    }
    el('annotations-status').textContent='';
  }
  el('annotations').onclick=()=>{render();dialog.showModal();};
  el('annotations-cancel').onclick=()=>dialog.close();
  el('annotations-form').onsubmit=event=>{
    event.preventDefault();draft.enabled=el('annotations-enabled').checked;
    for(const group of rows.children){const entry={};for(const input of group.querySelectorAll('[data-field]'))entry[input.dataset.field]=input.type==='checkbox'?input.checked:input.value.trim();entry.profileImage=group._profileImage;entry.profileAspect=group._profileAspect;draft.works[group.dataset.work]=entry;}
    try{localStorage.setItem(key(),JSON.stringify(draft));dialog.close();}catch{el('annotations-status').textContent='No se pudieron guardar las fichas. Reduce o retira algunas imágenes.';}
  };
  return {setDrawing(value){drawing=value;dialog.close();},snapshot(){const config=read();return {enabled:config.enabled!==false,works:workAnnotations(getMining()?.works||[],config)};}};
}
export async function printAnnotations(annotations,monochrome){
  if(!monochrome)return annotations;
  const works=await Promise.all(annotations.works.map(async work=>{
    if(!work.profileImage)return work;
    const image=new Image();image.src=work.profileImage;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const data=ctx.getImageData(0,0,canvas.width,canvas.height);for(let i=0;i<data.data.length;i+=4){const gray=Math.round(.2126*data.data[i]+.7152*data.data[i+1]+.0722*data.data[i+2]);data.data[i]=data.data[i+1]=data.data[i+2]=gray;}ctx.putImageData(data,0,0);return {...work,profileImage:canvas.toDataURL('image/jpeg',.9)};
  }));return {...annotations,works};
}
