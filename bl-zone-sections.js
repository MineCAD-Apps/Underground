import {longitudinal} from './bl-zone-geometry.js';
import {createSectionContourEditor} from './bl-section-contour.js';
import {designBasis} from './bl-rebaje-geometry.js';

// Sections are intersections with existing surfaces, not closed mineable solids.
export function sectionSegments(positions,zone,station) {
  const a=zone.azimuth*Math.PI/180,segments=[],seen=new Set(),epsilon=1e-6;
  const project=p=>[(p[0]-zone.anchor[0])*Math.cos(a)-(p[1]-zone.anchor[1])*Math.sin(a),p[2]];
  for(let i=0;i<positions.length;i+=9) {
    const points=[0,3,6].map(j=>[positions[i+j],positions[i+j+1],positions[i+j+2]]),ds=points.map(p=>longitudinal(p,zone)[0]-station),hits=[];
    if(ds.every(d=>Math.abs(d)<epsilon))continue;
    const add=p=>{if(!hits.some(q=>Math.hypot(...q.map((v,k)=>v-p[k]))<epsilon))hits.push(p);};
    for(let j=0;j<3;j++){
      const k=(j+1)%3;if(Math.abs(ds[j])<epsilon)add(points[j]);
      if(ds[j]*ds[k]<0){const t=ds[j]/(ds[j]-ds[k]);add(points[j].map((v,n)=>v+(points[k][n]-v)*t));}
    }
    if(hits.length===2){const pair=hits.map(project),key=pair.map(p=>p.map(v=>v.toFixed(5)).join(',')).sort().join('|');if(!seen.has(key)){seen.add(key);segments.push(pair);}}
  }
  return segments;
}
export function sectionStations(start,end,spacing) {
  if(![start,end,spacing].every(Number.isFinite)||end<start||spacing<=0)throw Error('Revisa inicio, fin y separación de secciones.');
  const count=Math.floor((end-start)/spacing+1e-8)+1;
  if(count>200)throw Error('Máximo 200 secciones por serie. Aumenta la separación o reduce el intervalo.');
  return Array.from({length:count},(_,i)=>start+i*spacing);
}

export function createSectionReview({zone,models,onGenerated,onDesign}) {
  const dialog=document.createElement('dialog');dialog.className='bl-detected bl-section-review';dialog.style.width='min(1000px,96vw)';dialog.setAttribute('aria-label','Secciones de evaluación BL');
  dialog.innerHTML='<h2>Secciones de evaluación BL</h2><p>Contornos de las superficies recortadas. No representan todavía el límite final del rebaje ni incluyen barrenos.</p><div class="bl-section-fields" style="display:flex;gap:12px;flex-wrap:wrap"><label>Inicio (m) <input name="start" type="number" step="any"></label><label>Fin (m) <input name="end" type="number" step="any"></label><label>Separación (m) <input name="spacing" type="number" min="0.1" value="2" step="any"></label><button data-section="generate">Generar secciones</button></div><p class="section-status" role="status"></p><label>Sección <select name="section"></select></label><canvas style="width:100%;height:390px;background:#fff;border-radius:5px;margin-top:12px" width="1200" height="650" aria-label="Contornos de la sección transversal"></canvas><footer><button data-section="pdf-current" disabled>PDF de esta sección</button><button data-section="pdf" disabled>PDF de todas las secciones</button><button data-section="close">Cerrar</button></footer>';
  const heading=dialog.querySelector('h2'),header=document.createElement('div');header.className='bl-section-header';heading.before(header);header.append(heading);const back=document.createElement('button');back.type='button';back.textContent='Volver al editor BL';back.dataset.section='back';header.append(back);
  const help=document.createElement('p');help.textContent='Guarda el contorno para aplicar su edición. Al volver al editor BL, pulsa Guardar rebaje para conservar las secciones y los contornos.';header.after(help);
  document.body.append(dialog);const $=s=>dialog.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d');let sections=[],contourEditor=null,frame=null,frameStation=null;
  const savedContour=section=>zone.rebaje?.sections.find(s=>Math.abs(s.station-section.station)<1e-7)?.contour||[];
  let first=Infinity,last=-Infinity;
  for(const model of models)for(let i=0;i<model.positions.length;i+=3){const s=longitudinal([model.positions[i],model.positions[i+1],model.positions[i+2]],zone)[0];first=Math.min(first,s);last=Math.max(last,s);}
  if(!Number.isFinite(first)){first=Math.min(...zone.profile.map(p=>p[0]));last=Math.max(...zone.profile.map(p=>p[0]));}
  $('[name=start]').value=zone.sectionSpec?.start??first.toFixed(3);$('[name=end]').value=zone.sectionSpec?.end??last.toFixed(3);$('[name=spacing]').value=zone.sectionSpec?.spacing??2;
  function drawing(section,painter){
    const points=[...section.models.flatMap(m=>m.segments.flat()),...savedContour(section)],lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
    if(!points.length)return false;
    for(const p of points)for(let k=0;k<2;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}
    painter(section,lo,hi);return true;
  }
  function draw(reset=false){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);const section=sections[Number($('[name=section]').value)];if(!section)return;ctx.font='20px Arial';ctx.fillStyle='#17354c';ctx.fillText(`${zone.name} · S${section.index+1} · estación ${section.station.toFixed(2)} m`,30,35);
    if(reset===true||!frame||frameStation!==section.station){
      const a=zone.azimuth*Math.PI/180,points=[...section.models.flatMap(m=>m.segments.flat()),...(contourEditor?.points||[])];
      if(!points.length)for(const p of zone.plan)for(const z of zone.profile.map(q=>q[1]))points.push([(p[0]-zone.anchor[0])*Math.cos(a)-(p[1]-zone.anchor[1])*Math.sin(a),z]);
      const lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];for(const p of points)for(let k=0;k<2;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}
      const scale=Math.min(1100/Math.max(hi[0]-lo[0],1),520/Math.max(hi[1]-lo[1],1)),origin=[60-lo[0]*scale,590+lo[1]*scale];frame={scale,origin,lo,hi,project:p=>[frame.origin[0]+p[0]*frame.scale,frame.origin[1]-p[1]*frame.scale]};frameStation=section.station;
    }
    if(reset&&typeof reset==='object'){
      if(reset.origin)frame.origin=reset.origin;
      if(reset.zoom){const point=reset.point,t=(point[0]-frame.origin[0])/frame.scale,z=(frame.origin[1]-point[1])/frame.scale;frame.scale=Math.max(.001,Math.min(10000,frame.scale*reset.zoom));frame.origin=[point[0]-t*frame.scale,point[1]+z*frame.scale];}
    }
    for(const model of section.models){ctx.strokeStyle=model.category==='geologia'?'#c13d54':'#32704b';ctx.lineWidth=1.5;ctx.beginPath();for(const [a,b] of model.segments){ctx.moveTo(...frame.project(a));ctx.lineTo(...frame.project(b));}ctx.stroke();}
    contourEditor?.draw(ctx,frame);ctx.font='16px Arial';ctx.fillStyle='#17354c';ctx.fillText(`Transversal · Z ${frame.lo[1].toFixed(2)} a ${frame.hi[1].toFixed(2)} m · ancho ${(frame.hi[0]-frame.lo[0]).toFixed(2)} m`,30,630);
  }
  let selectedIndex='0';
  $('[name=section]').onchange=()=>{const select=$('[name=section]');if(!contourEditor.choose(sections[Number(select.value)])){select.value=selectedIndex;return;}selectedIndex=select.value;draw(true);};
  $('[data-section=generate]').onclick=()=>{try{
    const values=['start','end','spacing'].map(name=>{const input=$(`[name=${name}]`);return input.value.trim()?Number(input.value):NaN;});
    if(contourEditor.dirty)throw Error('Guarda o cancela el contorno en edición antes de regenerar las secciones.');
    const stations=sectionStations(...values);for(const saved of zone.rebaje?.sections||[])if(!stations.some(s=>Math.abs(s-saved.station)<1e-7))stations.push(saved.station);stations.sort((a,b)=>a-b);if(stations.length>200)throw Error('La serie y los contornos conservados superan 200 secciones. Reduce la serie o elimina contornos que no usarás.');
    sections=stations.map((station,index)=>({station,index,models:models.map(m=>({name:m.name,path:m.path,role:m.role,category:m.category,segments:sectionSegments(m.positions,zone,station)}))}));
    $('[name=section]').replaceChildren(...sections.map(s=>new Option(`S${s.index+1} · ${s.station.toFixed(2)} m`,s.index)));selectedIndex='0';contourEditor.choose(sections[0]);for(const name of ['pdf','pdf-current'])$(`[data-section=${name}]`).disabled=false;$('.section-status').textContent=`${sections.length} secciones generadas. Distancias desde el origen longitudinal de la zona.`;onGenerated?.({start:values[0],end:values[1],spacing:values[2]});draw(true);
  }catch(error){$('.section-status').textContent=error.message;}};
  for(const name of ['start','end','spacing'])$(`[name=${name}]`).oninput=()=>{for(const action of ['pdf','pdf-current'])$(`[data-section=${action}]`).disabled=true;$('.section-status').textContent='Regenera las secciones para aplicar los cambios.';};
  async function exportPDF(current=false){try{
    if(contourEditor.dirty)throw Error('Guarda o cancela el contorno en edición antes de exportar el PDF.');
    if(zone.rebaje?.sections.length&&zone.rebaje.basis!==designBasis(zone))throw Error('Las referencias del rebaje cambiaron. Revisa los contornos y confirma las referencias antes de exportar.');
    if(!window.jspdf){await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='./print/vendor/jspdf.umd.min.js';script.onload=resolve;script.onerror=()=>reject(Error('No se pudo cargar el generador PDF.'));document.head.append(script);});}
    const pdf=new window.jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4'}),date=new Date().toLocaleString('es-MX');
    const exported=current?[sections[Number($('[name=section]').value)]]:sections;
    for(const [i,section] of exported.entries()){
      if(i)pdf.addPage();pdf.setFontSize(15);pdf.setTextColor(20,45,65);pdf.text(`BL · ${zone.name} · S${section.index+1}`,15,15);pdf.setFontSize(9);
      pdf.text(`${zone.mine} · Nivel ${zone.level} · Estación ${section.station.toFixed(3)} m · Azimuth longitudinal ${zone.azimuth}°`,15,23);
      pdf.text(`Origen E ${zone.anchor[0].toFixed(3)} / N ${zone.anchor[1].toFixed(3)} m · ${date}`,15,29);
      const a=zone.azimuth*Math.PI/180;pdf.text(`Referencia del plano E ${(zone.anchor[0]+Math.sin(a)*section.station).toFixed(3)} / N ${(zone.anchor[1]+Math.cos(a)*section.station).toFixed(3)} m`,15,35);
      if(!drawing(section,(s,lo,hi)=>{
        const scale=Math.min(260/Math.max(hi[0]-lo[0],1),125/Math.max(hi[1]-lo[1],1)),map=p=>[18+(p[0]-lo[0])*scale,170-(p[1]-lo[1])*scale];pdf.setLineWidth(.2);
        for(const m of s.models){pdf.setDrawColor(...(m.category==='geologia'?[193,61,84]:[50,112,75]));for(const [p,q] of m.segments){const x=map(p),y=map(q);pdf.line(x[0],x[1],y[0],y[1]);}}
        const contour=savedContour(s);if(contour.length){pdf.setDrawColor(8,121,186);pdf.setLineWidth(.5);for(let j=0;j<contour.length;j++){const p=map(contour[j]),q=map(contour[(j+1)%contour.length]);pdf.line(p[0],p[1],q[0],q[1]);pdf.setTextColor(8,91,145);pdf.text(String(j+1),p[0]+1,p[1]-1);}}
        pdf.setTextColor(20,45,65);pdf.text(`Escala 1:${(1000/scale).toFixed(1)} en A4 al 100% · Z ${lo[1].toFixed(3)} a ${hi[1].toFixed(3)} m`,15,181);
        const bar=10**Math.floor(Math.log10(40/scale));pdf.setDrawColor(20,45,65);pdf.line(230,181,230+bar*scale,181);pdf.text(`${bar} m`,230,178);
      }))pdf.text('Sin intersecciones en esta estación.',15,60);
      pdf.setFontSize(8);pdf.text('Verde: obra minera · rojo: geología · azul: contorno de diseño del rebaje. Barrenos pendientes.',15,190);pdf.text(`Zona ${zone.id} · revisión ${zone.updatedAt}`,15,196);
    }
    pdf.save(`${zone.name.replace(/[^\p{L}\p{N} _-]/gu,'_')}-${current?'S'+(Number($('[name=section]').value)+1):'secciones'}-evaluacion.pdf`);
  }catch(error){$('.section-status').textContent=error.message;}}
  $('[data-section=pdf]').onclick=()=>exportPDF();$('[data-section=pdf-current]').onclick=()=>exportPDF(true);
  contourEditor=createSectionContourEditor({zone,dialog,canvas,getSection:()=>sections[Number($('[name=section]').value)],redraw:draw,onDesign,onStatus:text=>{$('.section-status').textContent=text;}});
  const close=()=>{if(contourEditor.canLeave())dialog.close();};$('[data-section=back]').onclick=close;$('[data-section=close]').onclick=close;dialog.addEventListener('cancel',event=>{if(!contourEditor.canLeave())event.preventDefault();});dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
