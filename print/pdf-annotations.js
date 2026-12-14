import { projectProfile } from '../project-profile.js';

export function groupAnnotationWorks(works) {
  const groups=new Map();
  for(const work of works){
    const method=['CR','BL'].includes(work.type)?work.type:work.type==='CP'?'CP':'tunnel';
    const key=JSON.stringify([work.width,work.height,method,['CR','BL'].includes(method)?work.dip:null,work.activity,work.material,work.geology,work.structure,work.notes,work.profileImage]);
    if(!groups.has(key))groups.set(key,{...work,names:[]});groups.get(key).names.push(work.name);
  }
  return [...groups.values()].map(group=>({...group,name:group.names.join(' / ')}));
}
export function annotationPanel(pageWidth,pageHeight,availableHeight=pageHeight-48) {
  const w=Math.min(110,Math.max(42,(pageWidth-20)*.12)),gap=4;
  return {mainWidth:pageWidth-20-w-gap,panel:{x:pageWidth-10-w,y:8,w,h:availableHeight}};
}
function cardMetrics(doc,work,width,scale) {
  const padding=1.4*scale,textX=22*scale,textWidth=width-textX-padding;
  doc.setFont('helvetica','bold');doc.setFontSize(4.8*scale);
  const names=doc.splitTextToSize(work.name,textWidth);
  doc.setFont('helvetica','normal');doc.setFontSize(4*scale);
  const details=[work.activity+' · '+work.material,'Ancho '+Number(work.width).toFixed(2)+' m · Alto '+Number(work.height).toFixed(2)+' m',work.geology&&'Geología: '+work.geology,work.structure&&'Estructura: '+work.structure,work.notes&&'Observaciones: '+work.notes].filter(Boolean).flatMap(t=>doc.splitTextToSize(String(t),textWidth));
  return {work,names,details,padding,textX,height:Math.max(14*scale,names.length*1.9*scale+details.length*1.6*scale+scale)+padding*2};
}
function largeCardMetrics(doc,work,width,scale) {
  const padding=2*scale,profileWidth=36*scale,textX=padding+profileWidth+4*scale,textWidth=width-textX-padding;
  doc.setFont('helvetica','bold');doc.setFontSize(8*scale);
  const names=doc.splitTextToSize(work.name,textWidth);
  doc.setFont('helvetica','normal');doc.setFontSize(7*scale);
  const details=[work.activity+' · '+work.material,'Ancho '+Number(work.width).toFixed(2)+' m · Alto '+Number(work.height).toFixed(2)+' m',work.geology&&'Geología: '+work.geology,work.structure&&'Estructura: '+work.structure,work.notes&&'Observaciones: '+work.notes].filter(Boolean).flatMap(t=>doc.splitTextToSize(String(t),textWidth));
  return {work,names,details,padding,profileWidth,textX,profileHeight:30*scale,height:padding*2+Math.max(30*scale,names.length*3.2*scale+details.length*2.8*scale+scale)};
}
export function annotationPanelLayout(doc,works,panel,{large=false}={}) {
  const header=5,available=panel.h-header;
  let scale=1,rows=[];
  // Reflow and reduce the whole table together; annotations never create extra pages.
  for(let attempt=0;attempt<100;attempt++){
    rows=works.map(work=>(large?largeCardMetrics:cardMetrics)(doc,work,panel.w,scale));
    const height=rows.reduce((sum,row)=>sum+row.height,0);
    if(height<=available)return {scale,rows,height:height+header,header};
    scale*=Math.min(.95,available/height);
  }
  throw Error('No se pudo ajustar el cuadro de anotaciones a la hoja.');
}
function drawProfile(doc,work,box,scale,large=false){
  if(work.profileImage){
    const aspect=work.profileAspect||1,w=Math.min(box.w,box.h*aspect),h=w/aspect;
    doc.addImage(work.profileImage,'JPEG',box.x+(box.w-w)/2,box.y,w,h,undefined,'FAST');return;
  }
  const points=projectProfile(work),minX=Math.min(...points.map(p=>p.u)),maxX=Math.max(...points.map(p=>p.u)),minY=Math.min(...points.map(p=>p.v)),maxY=Math.max(...points.map(p=>p.v));
  const factor=Math.min((box.w-(large?9:5)*scale)/(maxX-minX),(box.h-(large?7:4)*scale)/(maxY-minY)),w=(maxX-minX)*factor,h=(maxY-minY)*factor,x=box.x+(box.w-w)/2-(large?2:1)*scale,top=box.y;
  const at=p=>[x+(p.u-minX)*factor,top+(maxY-p.v)*factor];doc.setDrawColor(40);doc.setLineWidth(.17*scale);
  if(work.type==='CP')doc.circle(x+w/2,top+h/2,w/2);
  else for(let i=0;i<points.length;i++)doc.line(...at(points[i]),...at(points[(i+1)%points.length]));
  doc.setLineWidth(.1*scale);doc.line(x,top+h+scale,x+w,top+h+scale);
  for(const xx of [x,x+w])doc.line(xx,top+h+.4*scale,xx,top+h+1.6*scale);
  doc.line(x+w+scale,top,x+w+scale,top+h);for(const yy of [top,top+h])doc.line(x+w+.4*scale,yy,x+w+1.6*scale,yy);
  doc.setFont('helvetica','normal');doc.setFontSize((large?8.5:3.5)*scale);
  doc.text(Number(work.width).toFixed(2)+' m',x+w/2,top+h+(large?5:2.7)*scale,{align:'center'});
  const heightLabel=Number(work.height).toFixed(2)+' m';
  // jsPDF applies centered alignment before rotation, which shifts the label into the profile.
  doc.text(heightLabel,x+w+(large?5:2.8)*scale,top+h/2+doc.getTextWidth(heightLabel)/2,{angle:90});
}
export function drawAnnotationPanel(doc,works,panel,{large=false}={}){
  const layout=annotationPanelLayout(doc,works,panel,{large}),s=layout.scale;
  doc.setTextColor(25);doc.setDrawColor(65);doc.setLineWidth(.15);doc.rect(panel.x,panel.y,panel.w,layout.height);
  doc.setFont('helvetica','bold');doc.setFontSize(large?6.5:5.5);doc.text('SECCIONES Y DATOS DE OBRAS',panel.x+2,panel.y+3.3);
  let y=panel.y+layout.header;doc.line(panel.x,y,panel.x+panel.w,y);
  for(const row of layout.rows){
    if(large){
      drawProfile(doc,row.work,{x:panel.x+row.padding,y:y+row.padding,w:row.profileWidth,h:row.profileHeight},s,true);
      const x=panel.x+row.textX,textY=y+row.padding+2.5*s;
      doc.setTextColor(25);doc.setFont('helvetica','bold');doc.setFontSize(8*s);doc.text(row.names,x,textY,{lineHeightFactor:1.12});
      doc.setFont('helvetica','normal');doc.setFontSize(7*s);doc.text(row.details,x,textY+row.names.length*3.2*s,{lineHeightFactor:1.12});
      y+=row.height;doc.line(panel.x,y,panel.x+panel.w,y);continue;
    }
    drawProfile(doc,row.work,{x:panel.x+row.padding,y:y+row.padding,w:18*s,h:14*s},s);
    const x=panel.x+row.textX;
    doc.setTextColor(25);doc.setFont('helvetica','bold');doc.setFontSize(4.8*s);doc.text(row.names,x,y+row.padding+1.5*s,{lineHeightFactor:1.12});
    doc.setFont('helvetica','normal');doc.setFontSize(4*s);doc.text(row.details,x,y+row.padding+row.names.length*1.9*s+2*s,{lineHeightFactor:1.12});
    doc.setDrawColor(100);doc.setLineWidth(.1);doc.line(panel.x+20*s,y,panel.x+20*s,y+row.height);
    y+=row.height;doc.line(panel.x,y,panel.x+panel.w,y);
  }
  return layout;
}
