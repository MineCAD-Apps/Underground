import { projectProfile } from '../project-profile.js';

export function groupAnnotationWorks(works) {
  const groups=new Map();
  for(const work of works){
    const key=JSON.stringify([work.width,work.height,work.type==='CP',work.activity,work.material,work.geology,work.structure,work.notes,work.profileImage]);
    if(!groups.has(key))groups.set(key,{...work,names:[]});groups.get(key).names.push(work.name);
  }
  return [...groups.values()].map(group=>({...group,name:group.names.join(' / ')}));
}
export function annotationColumns(interior, pageWidth) {
  const w=Math.min(72,Math.max(30,pageWidth*.08)),gap=4;
  return {center:{...interior,x:interior.x+w+gap,w:interior.w-2*(w+gap)},columns:[{x:interior.x,y:interior.y,w,h:interior.h},{x:interior.x+interior.w-w,y:interior.y,w,h:interior.h}]};
}
function textLines(doc,label,value,width){return value?doc.splitTextToSize(label+String(value),width):[];}
export function annotationCard(doc,work,column,y,draw=true){
  doc.setFont('helvetica','bold');doc.setFontSize(8);
  const names=doc.splitTextToSize(work.name,column.w-5);
  doc.setFont('helvetica','normal');doc.setFontSize(7);
  const detail=[work.activity+' · '+work.material,'Ancho '+Number(work.width).toFixed(2)+' m · Alto '+Number(work.height).toFixed(2)+' m',...textLines(doc,'Geología: ',work.geology,column.w-5),...textLines(doc,'Estructura: ',work.structure,column.w-5),...textLines(doc,'Observaciones: ',work.notes,column.w-5)].flatMap(t=>doc.splitTextToSize(t,column.w-5));
  const profileHeight=26,height=names.length*3.5+detail.length*3.1+profileHeight+12;
  if(!draw)return height;
  doc.setDrawColor(125);doc.setTextColor(25);doc.setLineWidth(.15);doc.rect(column.x,y,column.w,height);
  doc.setFont('helvetica','bold');doc.setFontSize(8);doc.text(names,column.x+2.5,y+4,{lineHeightFactor:1.2});
  let yy=y+names.length*3.5+6;
  const profileWidth=column.w-10;
  if(work.profileImage){
    const aspect=work.profileAspect||1,w=Math.min(profileWidth,profileHeight*aspect),h=w/aspect;
    doc.addImage(work.profileImage,'JPEG',column.x+(column.w-w)/2,yy,w,h,undefined,'FAST');
  }else{
    const points=projectProfile(work),minX=Math.min(...points.map(p=>p.u)),maxX=Math.max(...points.map(p=>p.u)),minY=Math.min(...points.map(p=>p.v)),maxY=Math.max(...points.map(p=>p.v));
    const scale=Math.min((profileWidth-7)/(maxX-minX),(profileHeight-7)/(maxY-minY)),w=(maxX-minX)*scale,h=(maxY-minY)*scale,x=column.x+(column.w-w)/2-2,top=yy;
    const at=p=>[x+(p.u-minX)*scale,top+(maxY-p.v)*scale];doc.setDrawColor(45);doc.setLineWidth(.3);
    for(let i=0;i<points.length;i++)doc.line(...at(points[i]),...at(points[(i+1)%points.length]));
    doc.setLineWidth(.12);doc.line(x,top+h+2,x+w,top+h+2);for(const xx of [x,x+w])doc.line(xx,top+h+1,xx,top+h+3);
    doc.line(x+w+2,top,x+w+2,top+h);for(const ty of [top,top+h])doc.line(x+w+1,ty,x+w+3,ty);
    doc.setFont('helvetica','normal');doc.setFontSize(6);doc.text(Number(work.width).toFixed(2)+' m',x+w/2,top+h+4.5,{align:'center'});doc.text(Number(work.height).toFixed(2)+' m',x+w+3.5,top+h/2,{angle:90,align:'center'});
  }
  yy+=profileHeight+2;doc.setFont('helvetica','normal');doc.setFontSize(7);doc.text(detail,column.x+2.5,yy,{lineHeightFactor:1.25});
  return height;
}
export function drawAnnotationColumns(doc,works,columns,start=0){
  let index=start;const used=columns.map(()=>0);
  while(index<works.length){
    const choices=columns.map((column,i)=>({column,i,height:annotationCard(doc,works[index],column,column.y,false)})).filter(c=>used[c.i]+c.height<=c.column.h).sort((a,b)=>used[a.i]-used[b.i]);
    if(!choices.length)break;
    const choice=choices[0];annotationCard(doc,works[index],choice.column,choice.column.y+used[choice.i]);used[choice.i]+=choice.height+3;index++;
  }
  return index;
}
export function annotationAppendix(doc,works,start,format,width,height){
  let index=start;
  while(index<works.length){
    doc.addPage(format,'landscape');doc.setTextColor(25);doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('Fichas de obras planeadas',10,12);
    const count=Math.max(1,Math.floor((width-20)/74)),w=(width-20-(count-1)*4)/count;
    const columns=Array.from({length:count},(_,i)=>({x:10+i*(w+4),y:20,w,h:height-30}));
    const next=drawAnnotationColumns(doc,works,columns,index);
    if(next===index)throw Error('Una anotación es demasiado larga para la hoja. Reduce su texto o usa un papel mayor.');
    index=next;
  }
}
