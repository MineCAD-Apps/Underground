// Shared placement in preview pixels and PDF millimetres.
export const combineWorkLegend = legend => legend.filter(item => item.number == null);
export const boxesOverlap = (a,b,gap=0) => a.x < b.x+b.w+gap && a.x+a.w+gap > b.x && a.y < b.y+b.h+gap && a.y+a.h+gap > b.y;
export function boxTouchesPolygon(box, polygon) {
  if (!polygon.length) return false;
  const inside = p => p[0]>=box.x && p[0]<=box.x+box.w && p[1]>=box.y && p[1]<=box.y+box.h;
  if (polygon.some(inside)) return true;
  for (let i=0;i<polygon.length;i++) {
    const a=polygon[i],b=polygon[(i+1)%polygon.length]; let lo=0,hi=1;
    for(let axis=0;axis<2;axis++) {
      const min=axis?box.y:box.x,max=min+(axis?box.h:box.w),d=b[axis]-a[axis];
      if(Math.abs(d)<1e-12) {if(a[axis]<min||a[axis]>max){lo=1;hi=0;break;}}
      else {const t=[(min-a[axis])/d,(max-a[axis])/d].sort((x,y)=>x-y);lo=Math.max(lo,t[0]);hi=Math.min(hi,t[1]);}
    }
    if(lo<=hi)return true;
  }
  let result=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const a=polygon[i],b=polygon[j];
    if((a[1]>box.y)!==(b[1]>box.y)&&box.x<(b[0]-a[0])*(box.y-a[1])/(b[1]-a[1])+a[0])result=!result;
  }
  return result;
}
function wrapName(name, measure, maxWidth) {
  const lines=[];let line='';
  for(const word of String(name).trim().split(/\s+/)) {
    if(line && measure(line+word)>maxWidth){lines.push(line.trim());line='';}
    for(const ch of word){if(line && measure(line+ch)>maxWidth){lines.push(line.trim());line='';}line+=ch;}
    line+=' ';
  }
  if(line.trim())lines.push(line.trim());return lines;
}
export function layoutWorkMarkers(THREE,works,camera,origin,width,height,{fontSize=10,gap=3,maxWidth=135,measureText=text=>text.length*fontSize*.6,elevation='floor',viewId='plan',obstacles=[]}={}) {
  if(viewId!=='plan')return [];
  const placed=[],point=new THREE.Vector3(),lineHeight=fontSize*1.2;
  for(const work of works||[]) {
    point.set(...work.point);if(elevation!=='center')point.z+=work.height/2;
    point.sub(origin);point.set(point.x,point.z,-point.y).project(camera);
    const anchor=[(point.x+1)*width/2,(1-point.y)*height/2];
    if(anchor[0]<0||anchor[0]>width||anchor[1]<0||anchor[1]>height)continue;
    const lines=wrapName(work.name,measureText,Math.min(maxWidth,width-gap*2));if(!lines.length)continue;
    const w=Math.max(...lines.map(measureText))+gap,h=lines.length*lineHeight+gap;
    if(w+gap*2>width||h+gap*2>height)continue;
    const boxAt=(x,y)=>({x:Math.max(gap,Math.min(width-w-gap,x-w/2)),y:Math.max(gap,Math.min(height-h-gap,y-h/2)),w,h});
    const clear=box=>!placed.some(p=>boxesOverlap(box,p.bounds,gap))&&!obstacles.some(poly=>boxTouchesPolygon({x:box.x-gap,y:box.y-gap,w:w+gap*2,h:h+gap*2},poly))&&!(anchor[0]>=box.x-gap&&anchor[0]<=box.x+w+gap&&anchor[1]>=box.y-gap&&anchor[1]<=box.y+h+gap);
    let bounds=null;const step=lineHeight+gap;
    for(let ring=1;ring*step<Math.hypot(width,height)&&!bounds;ring++) {
      for(let i=0;i<24;i++) {
        const angle=-Math.PI/2+i*Math.PI/12,box=boxAt(anchor[0]+Math.cos(angle)*ring*step,anchor[1]+Math.sin(angle)*ring*step);
        if(clear(box)){bounds=box;break;}
      }
    }
    if(!bounds)continue;
    const end=[Math.max(bounds.x,Math.min(bounds.x+w,anchor[0])),Math.max(bounds.y,Math.min(bounds.y+h,anchor[1]))];
    placed.push({name:work.name,lines,fontSize,lineHeight,x:bounds.x+gap/2,y:bounds.y+gap/2,bounds,anchor,leader:[anchor,end]});
  }
  return placed;
}
export function drawWorkMarkers(ctx,markers,light=false,monochrome=false) {
  ctx.save();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.lineWidth=.65;
  ctx.strokeStyle=ctx.fillStyle=monochrome?'#000000':light?'#20252b':'#e3e9ef';
  for(const marker of markers){ctx.beginPath();ctx.moveTo(...marker.leader[0]);ctx.lineTo(...marker.leader[1]);ctx.stroke();}
  ctx.textAlign='left';ctx.textBaseline='top';
  for(const marker of markers){ctx.font='bold '+marker.fontSize+'px Arial';marker.lines.forEach((line,i)=>ctx.fillText(line,marker.x,marker.y+i*marker.lineHeight));}
  ctx.restore();
}

// Reserve the vertical date labels too; work names must not cover them.
export function dateLabelObstacles(anchors, camera, width, height, measureText, fontSize, offset) {
  return anchors.flatMap(anchor => {
    const p = anchor.point.clone().project(camera);
    if (p.z < -1 || p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return [];
    const x = (p.x + 1) * width / 2 + offset, y = (1 - p.y) * height / 2;
    const half = measureText(anchor.text) / 2, pad = fontSize * .2;
    return [[[x - fontSize - pad, y - half - pad], [x + pad, y - half - pad], [x + pad, y + half + pad], [x - fontSize - pad, y + half + pad]]];
  });
}
