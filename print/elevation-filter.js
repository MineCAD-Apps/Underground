import {intersectSection} from '../section-contours.js';

function clip(poly, level, sign) {
  const out=[];let a=poly.at(-1),da=sign*(a[1]-level);
  for(const b of poly){const db=sign*(b[1]-level);if((da>=0)!==(db>=0)){const t=da/(da-db);out.push(a.map((v,k)=>v+(b[k]-v)*t));}if(db>=0)out.push(b);a=b;da=db;}return out;
}
// Close the clipped mesh at each elevation, including vertical shafts whose
// side faces alone have no projected area in plan. Source STL data stays intact.
function caps(THREE,geometry,level,output){
  const segments=intersectSection(THREE,geometry,new THREE.Matrix4(),new THREE.Plane(new THREE.Vector3(0,1,0),-level)),nodes=new Map(),edges=new Map();
  const key=p=>Math.round(p[0]*1e4)+':'+Math.round(p[2]*1e4);
  for(let i=0;i<segments.length;i+=6){const a=segments.slice(i,i+3),b=segments.slice(i+3,i+6),ka=key(a),kb=key(b);if(ka===kb)continue;nodes.set(ka,a);nodes.set(kb,b);for(const [x,y] of [[ka,kb],[kb,ka]]){if(!edges.has(x))edges.set(x,new Set());edges.get(x).add(y);}}
  const rings=[];
  for(const [first,adj] of edges)while(adj.size){const ring=[],start=first;let current=start,closed=false;
    for(let n=0;n<=nodes.size;n++){ring.push(nodes.get(current));const next=edges.get(current)?.values().next().value;if(!next)break;edges.get(current).delete(next);edges.get(next)?.delete(current);current=next;if(current===start){closed=true;break;}}
    if(closed&&ring.length>=3)rings.push(ring);
  }
  const inside=(p,ring)=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[2]>p[2])!==(b[2]>p[2])&&p[0]<(b[0]-a[0])*(p[2]-a[2])/(b[2]-a[2])+a[0])hit=!hit;}return hit;};
  const depth=rings.map(r=>rings.filter(other=>other!==r&&inside(r[0],other)).length);
  for(let i=0;i<rings.length;i++)if(depth[i]%2===0){const outer=rings[i],holes=rings.filter((r,j)=>depth[j]===depth[i]+1&&inside(r[0],outer)),points=[outer,...holes].flat();
    const faces=THREE.ShapeUtils.triangulateShape(outer.map(p=>new THREE.Vector2(p[0],p[2])),holes.map(r=>r.map(p=>new THREE.Vector2(p[0],p[2]))));for(const face of faces)for(const k of face)output.push(...points[k]);
  }
}
export function clipElevationGeometry(THREE,geometry,min,max){
  const p=geometry.getAttribute('position'),index=geometry.getIndex(),count=index?index.count:p.count,output=[];
  for(let i=0;i<count;i+=3){let poly=[0,1,2].map(j=>{const k=index?index.getX(i+j):i+j;return [p.getX(k),p.getY(k),p.getZ(k)];});if(Number.isFinite(min))poly=clip(poly,min,1);if(poly.length&&Number.isFinite(max))poly=clip(poly,max,-1);for(let k=1;k+1<poly.length;k++)output.push(...poly[0],...poly[k],...poly[k+1]);}
  for(const level of [min,max])if(Number.isFinite(level)&&level>geometry.boundingBox.min.y&&level<geometry.boundingBox.max.y)caps(THREE,geometry,level,output);
  const result=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(output,3));result.computeBoundingBox();return result;
}
export function elevationLines(lines,min,max){
  return lines.map(line=>{const points=[],pairs=line.segments?line.points.length/2:line.points.length-(line.closed?0:1);
    for(let i=0;i<pairs;i++){const a=line.points[line.segments?2*i:i],b=line.points[line.segments?2*i+1:(i+1)%line.points.length],d=b[1]-a[1];let lo=0,hi=1;
      if(d===0){if(a[1]<min||a[1]>max)continue;}else{const x=(min-a[1])/d,y=(max-a[1])/d;lo=Math.max(0,Math.min(x,y));hi=Math.min(1,Math.max(x,y));if(lo>hi)continue;}
      points.push(a.map((v,k)=>v+(b[k]-v)*lo),a.map((v,k)=>v+(b[k]-v)*hi));
    }return {...line,points,segments:true,closed:false};
  }).filter(line=>line.points.length>=2);
}
export function createElevationFilter(THREE){
  let min=-Infinity,max=Infinity;const cache=new Map();let lastLines=null,lastOrigin=null,clippedLines=[];
  const clear=()=>{lastLines=null;for(const geometry of cache.values())geometry.dispose();cache.clear();};
  return {clear,setRange(a,b){clear();min=a;max=b;},
    models(values,originZ){return values.map(model=>{if(model.kind&&model.kind!=='topografia'||!model.visible||min===-Infinity&&max===Infinity)return model;const lo=min-originZ,hi=max-originZ,box=model.geometry.boundingBox;if(box.max.y<lo||box.min.y>hi)return {...model,visible:false};if(box.min.y>=lo&&box.max.y<=hi)return model;if(!cache.has(model.geometry))cache.set(model.geometry,clipElevationGeometry(THREE,model.geometry,lo,hi));const geometry=cache.get(model.geometry);return {...model,geometry,visible:geometry.getAttribute('position').count>0};});},
    lines(values,originZ){if(min===-Infinity&&max===Infinity)return values;if(lastLines!==values||lastOrigin!==originZ){lastLines=values;lastOrigin=originZ;clippedLines=elevationLines(values,min-originZ,max-originZ);}return clippedLines;}
  };
}
