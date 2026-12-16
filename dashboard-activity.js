const key=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase().replace(/^fte\.?\s+/,'frente ').replace(/\s*[-–—]\s*/g,'-');
export function locateDailyActivity(items,lines){
  return items.map(item=>{
    let found=lines.filter(line=>key(line.name)===key(item.name));
    if(!found.length)found=lines.filter(line=>(item.matchKeys||[]).includes(key(line.name)));
    if(found.length!==1)return {...item,reason:found.length?'Nombre ambiguo':'Sin línea semanal correspondiente'};
    // The first WCS vertex defines the start of the design line.
    return {...item,point:[...found[0].points[0]]};
  });
}
export function createDailyActivity({THREE,container,sceneGroup,cadToScene,zone,onLocated}){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:9';container.append(svg);
  const offsets=new Map();let markers=[],fontSize=8;
  function clear(){for(const m of markers)m.element.remove();markers=[];svg.replaceChildren();}
  return {clear,
    setFontSize(value){if(!Number.isFinite(value))return;fontSize=Math.max(6,Math.min(18,value));for(const marker of markers)marker.element.style.fontSize=fontSize+'px';},
    update(items,lines,date=''){
      clear();const result=locateDailyActivity(items,lines),origin=zone()?.origin;if(!origin)return;
      for(const item of result.filter(r=>r.point)){
        const id=zone().name+'|'+item.name,element=document.createElement('button'),leader=document.createElementNS(svg.namespaceURI,'line');
        const advanced=item.hasAdvance??!!item.text,color=advanced?'#64df94':'#ffcc68';leader.setAttribute('stroke',color);leader.setAttribute('stroke-width','1');svg.append(leader);
        element.className='dashboard-daily-activity'+(advanced?' has-advance':'');element.dataset.hasAdvance=String(advanced);element.type='button';element.textContent=item.name+(advanced&&item.text?' · '+item.text:'');
        element.title=(item.date||date)+(advanced?' · Con avance reportado':' · Sin avance reportado en el día de corte')+' · Referencia sobre la línea del plan semanal; arrastra la etiqueta para moverla.';
        element.style.cssText='position:absolute;z-index:10;font:8px Arial;color:#fff;background:'+(advanced?'#174c2bee':'#493719ee')+';border:1px solid '+color+';border-radius:4px;padding:2px 4px;max-width:160px;cursor:move;touch-action:none;text-align:left';
        element.style.fontSize=fontSize+'px';container.append(element);const marker={element,leader,point:new THREE.Vector3(...item.point).applyMatrix4(cadToScene).sub(origin),offset:offsets.get(id)||[32,-32-markers.length%4*30]};markers.push(marker);
        let drag=null;element.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();drag=[e.clientX,e.clientY,...marker.offset];element.setPointerCapture(e.pointerId);};
        element.onpointermove=e=>{if(!drag)return;e.stopPropagation();marker.offset=[drag[2]+e.clientX-drag[0],drag[3]+e.clientY-drag[1]];offsets.set(id,marker.offset);};
        element.onpointerup=element.onpointercancel=()=>{drag=null;};element.onclick=e=>e.stopPropagation();
      }
      onLocated(result);
    },
    draw(camera){
      const occupied=[];
      for(const m of markers){const p=m.point.clone().applyMatrix4(sceneGroup.matrixWorld).project(camera),visible=Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&Math.abs(p.z)<=1;m.element.hidden=!visible;m.leader.style.display=visible?'':'none';if(!visible)continue;
        const x=(p.x+1)/2*container.clientWidth,y=(1-p.y)/2*container.clientHeight,w=m.element.offsetWidth,h=m.element.offsetHeight;
        let left=Math.max(2,Math.min(container.clientWidth-w-2,x+m.offset[0])),top=Math.max(2,Math.min(container.clientHeight-h-2,y+m.offset[1]));
        for(let n=0;n<markers.length;n++){if(!occupied.some(r=>left<r.x+r.w&&left+w>r.x&&top<r.y+r.h&&top+h>r.y))break;top+=h+4;if(top+h>container.clientHeight)break;}
        occupied.push({x:left,y:top,w,h});m.element.style.left=left+'px';m.element.style.top=top+'px';for(const [a,v] of Object.entries({x1:x,y1:y,x2:left+w/2,y2:top+h/2}))m.leader.setAttribute(a,v);
      }
    }
  };
}
