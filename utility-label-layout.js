export function placeUtilityLabel(anchor,size,offset,viewport){
  const margin=6,w=Math.min(size.width,Math.max(1,viewport.width-margin*2)),h=Math.min(size.height,Math.max(1,viewport.height-margin*2));
  const clamp=(v,a,b)=>Math.max(a,Math.min(Math.max(a,b),v));
  let left=anchor.x+(offset?.x??w/2+24)-w/2,top=anchor.y+(offset?.y??-h/2-20)-h/2;
  if(!offset){if(left+w>viewport.x+viewport.width-margin)left=anchor.x-w-24;if(top<viewport.y+margin)top=anchor.y+20;}
  left=clamp(left,viewport.x+margin,viewport.x+viewport.width-margin-w);top=clamp(top,viewport.y+margin,viewport.y+viewport.height-margin-h);
  const x2=clamp(anchor.x,left,left+w),y2=clamp(anchor.y,top,top+h);
  return {left,top,width:w,height:h,offset:{x:left+w/2-anchor.x,y:top+h/2-anchor.y},leader:{x1:anchor.x,y1:anchor.y,x2,y2}};
}
