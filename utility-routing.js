// WCS metres. Routing uses the original 3D polyline lengths, not screen distances.
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]),at=(s,t)=>s.a.map((v,i)=>v+(s.b[i]-v)*t),clamp=t=>Math.max(0,Math.min(1,t));
const squared=(a,b)=>dot(sub(a,b),sub(a,b));
function project(point,segment){const v=sub(segment.b,segment.a),t=clamp(dot(sub(point,segment.a),v)/dot(v,v)),position=at(segment,t);return {t,position,squared:squared(point,position)};}
function closest(a,b){
  const u=sub(a.b,a.a),v=sub(b.b,b.a),w=sub(a.a,b.a),aa=dot(u,u),bb=dot(u,v),cc=dot(v,v),dd=dot(u,w),ee=dot(v,w),den=aa*cc-bb*bb;
  let s=den>1e-12*aa*cc?clamp((bb*ee-cc*dd)/den):0,t=(bb*s+ee)/cc;
  if(t<0){t=0;s=clamp(-dd/aa);}else if(t>1){t=1;s=clamp((bb-dd)/aa);}
  return {s,t,squared:squared(at(a,s),at(b,t))};
}
export function buildUtilityRouting(polylines,labels=[],tolerance=.01){
  if(!(tolerance>0))throw Error('La tolerancia de conexión debe ser positiva.');
  const segments=[];
  for(const vertices of polylines)for(let i=1;i<vertices.length;i++){
    const a=vertices[i-1],b=vertices[i],length=Math.sqrt(squared(a,b));if(length<1e-8)continue;
    segments.push({a,b,length,cuts:[0,1],min:a.map((v,k)=>Math.min(v,b[k])),max:a.map((v,k)=>Math.max(v,b[k]))});
  }
  const tol2=tolerance*tolerance,ordered=[...segments].sort((a,b)=>a.min[0]-b.min[0]);
  // Broad-phase bounds exclude separated runs and crossings at different elevations.
  for(let i=0;i<ordered.length;i++)for(let j=i+1;j<ordered.length&&ordered[j].min[0]<=ordered[i].max[0]+tolerance;j++){
    const a=ordered[i],b=ordered[j];if([1,2].some(k=>a.max[k]+tolerance<b.min[k]||b.max[k]+tolerance<a.min[k]))continue;
    const pair=closest(a,b);if(pair.squared<=tol2){a.cuts.push(pair.s);b.cuts.push(pair.t);}
    // Both ends are needed when two exported polylines overlap on the same run.
    for(const [one,other] of [[a,b],[b,a]])for(const t of [0,1]){const p=project(at(one,t),other);if(p.squared<=tol2){one.cuts.push(t);other.cuts.push(p.t);}}
  }
  const snapped=labels.map(label=>{
    const point=label.posicion||label.position;let best=null;
    for(const segment of segments){const hit=project(point,segment);if(!best||hit.squared<best.squared)best={...hit,segment};}
    if(best)best.segment.cuts.push(best.t);return best;
  });
  const nodes=[],edges=[],buckets=new Map();
  function node(position){
    const cell=position.map(v=>Math.floor(v/tolerance));
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
      const ids=buckets.get([cell[0]+x,cell[1]+y,cell[2]+z].join(','))||[];
      for(const id of ids)if(squared(nodes[id],position)<=tol2)return id;
    }
    const id=nodes.length,key=cell.join(',');nodes.push(position);edges.push(new Map());if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(id);return id;
  }
  for(const segment of segments){
    const cuts=segment.cuts.sort((a,b)=>a-b).filter((v,i,all)=>!i||v-all[i-1]>1e-9);let previous=node(at(segment,cuts[0]));
    for(let i=1;i<cuts.length;i++){
      const next=node(at(segment,cuts[i])),length=(cuts[i]-cuts[i-1])*segment.length;
      if(previous!==next){edges[previous].set(next,Math.min(edges[previous].get(next)??Infinity,length));edges[next].set(previous,Math.min(edges[next].get(previous)??Infinity,length));}previous=next;
    }
  }
  const anchors=snapped.map(hit=>hit?{node:node(hit.position),position:hit.position,offset:Math.sqrt(hit.squared)}:null);
  return {nodes,anchors,totalLength:segments.reduce((sum,s)=>sum+s.length,0),
    route(from,to){
      const start=anchors[from],end=anchors[to];if(!start||!end)return null;
      const distances=new Float64Array(nodes.length).fill(Infinity),previous=new Int32Array(nodes.length).fill(-1),heap=[];
      const push=(distance,id)=>{let i=heap.length;heap.push([distance,id]);while(i){const p=(i-1)>>1;if(heap[p][0]<=distance)break;heap[i]=heap[p];i=p;}heap[i]=[distance,id];};
      const pop=()=>{const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let child=i*2+1;if(child+1<heap.length&&heap[child+1][0]<heap[child][0])child++;if(heap[child][0]>=last[0])break;heap[i]=heap[child];i=child;}heap[i]=last;}return first;};
      distances[start.node]=0;push(0,start.node);
      while(heap.length){const [distance,id]=pop();if(distance>distances[id])continue;if(id===end.node)break;
        for(const [next,length] of edges[id]){const value=distance+length;if(value<distances[next]){distances[next]=value;previous[next]=id;push(value,next);}}
      }
      if(!Number.isFinite(distances[end.node]))return null;
      const ids=[];for(let id=end.node;id!==-1;id=previous[id]){ids.push(id);if(id===start.node)break;}ids.reverse();
      return {distance:distances[end.node],points:ids.map(id=>nodes[id]),from:start,to:end};
    }
  };
}
