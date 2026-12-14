// BL geometry comes exclusively from the two WCS boundaries, never from dip.
const key=name=>String(name||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('es');
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
function stations(points){
  const clean=points.filter((p,i)=>!i||distance(p,points[i-1])>1e-8),values=[0];
  for(let i=1;i<clean.length;i++)values.push(values.at(-1)+distance(clean[i-1],clean[i]));
  if(values.at(-1)<1e-8)throw Error('Una de las líneas BL tiene longitud cero.');
  return {points:clean,values:values.map(v=>v/values.at(-1))};
}
function pointAt(path,t){
  let i=1;while(i<path.values.length-1&&path.values[i]<t)i++;
  const f=(t-path.values[i-1])/(path.values[i]-path.values[i-1]);
  return path.points[i-1].map((v,k)=>v+(path.points[i][k]-v)*f);
}
export function pairBlastHoles(lines){
  const result=[],groups=new Map();
  for(const line of lines){
    if(line.type!=='BL'||line.blPair){result.push(line);continue;}
    const match=line.name.trim().match(/^(.*?)_([AB])$/i),name=(match?.[1]||line.name).trim(),id=key(name);
    if(!groups.has(id))groups.set(id,{name,A:[],B:[],unknown:[]});
    groups.get(id)[match?match[2].toUpperCase():'unknown'].push(line);
  }
  for(const group of groups.values()){
    const all=[...group.A,...group.B,...group.unknown],a=group.A[0],b=group.B[0];
    const line={...(a||b||all[0]),id:'BL:'+key(group.name),name:group.name,sourceIds:all.map(l=>l.id),blPair:true,blError:null,blWarnings:[]};
    try{
      if(group.unknown.length)throw Error('Los límites BL requieren sufijos _A (inferior) y _B (superior).');
      if(group.A.length>1||group.B.length>1)throw Error('Hay límites _A o _B duplicados para este rebaje BL.');
      if(!a||!b)throw Error('Falta la línea compañera '+group.name+(!a?'_A (inferior).':'_B (superior).'));
      if(a.closed||b.closed)throw Error('Ambos límites BL deben ser líneas abiertas.');
      if(!(a.width>0&&Number.isFinite(a.width)&&b.width>0&&Number.isFinite(b.width)))throw Error('Falta ancho válido en una de las líneas BL.');
      if(Math.abs(a.width-b.width)>1e-6)throw Error('Los anchos de las líneas BL no coinciden.');
      if(a.category!==b.category)throw Error('Las clasificaciones D/P/T de las líneas BL no coinciden.');
      if(a.workId&&b.workId&&a.workId!==b.workId)throw Error('Los ID de obra de las líneas BL no coinciden.');
      if(a.points.length<2||b.points.length<2)throw Error('Cada límite BL requiere al menos dos vértices.');
      let upper=b.points;
      const direct=distance(a.points[0],b.points[0])+distance(a.points.at(-1),b.points.at(-1));
      const reverse=distance(a.points[0],b.points.at(-1))+distance(a.points.at(-1),b.points[0]);
      if(reverse+1e-6<direct){upper=[...upper].reverse();line.blWarnings.push('Se invirtió _B solo para la representación, para hacer corresponder ambos extremos.');}
      const lowerPath=stations(a.points),upperPath=stations(upper);
      const ticks=[...new Set([...lowerPath.values,...upperPath.values])].sort((x,y)=>x-y).filter((v,i,arr)=>!i||v-arr[i-1]>1e-8);
      line.lowerPoints=ticks.map(t=>pointAt(lowerPath,t));line.upperPoints=ticks.map(t=>pointAt(upperPath,t));
      for(let i=0;i<ticks.length;i++){
        if(line.upperPoints[i][2]<=line.lowerPoints[i][2]+1e-6)throw Error('_B debe estar por encima de _A a lo largo de todo el rebaje. Revisa límites cruzados o cotas invertidas.');
        if(i){
          const p=line.lowerPoints[i-1],q=line.lowerPoints[i],u=line.upperPoints[i-1],v=line.upperPoints[i];
          const dx=(q[0]-p[0]+v[0]-u[0])/2,dy=(q[1]-p[1]+v[1]-u[1])/2;
          if(Math.hypot(dx,dy)<1e-8)throw Error('No se puede definir el ancho BL: el trazado no tiene rumbo horizontal.');
          if((q[0]-p[0])*(v[0]-u[0])+(q[1]-p[1])*(v[1]-u[1])<0)throw Error('Los límites BL recorren direcciones incompatibles o se cruzan.');
        }
      }
      line.points=a.points;line.workId=a.workId||b.workId;line.visible=a.visible!==false&&b.visible!==false;
      line.referenceHeight=a.height;line.height=line.upperPoints.reduce((sum,p,i)=>sum+p[2]-line.lowerPoints[i][2],0)/ticks.length;
      line.referenceDip={lower:a.dip,upper:b.dip};
    }catch(error){line.blError=error.message;}
    result.push(line);
  }
  return result;
}
export function createBlastHoleGeometry(THREE,line,origin){
  if(line.blError||!line.lowerPoints||!line.upperPoints)return null;
  const lower=line.lowerPoints,upper=line.upperPoints,count=lower.length,directions=[];
  for(let i=1;i<count;i++){
    const a=lower[i-1],b=lower[i],c=upper[i-1],d=upper[i],dx=(b[0]-a[0]+d[0]-c[0])/2,dy=(b[1]-a[1]+d[1]-c[1])/2,len=Math.hypot(dx,dy);
    directions.push([-dy/len,dx/len]);
  }
  const rings=lower.map((p,i)=>{
    const a=directions[Math.max(0,i-1)],b=directions[Math.min(i,directions.length-1)],sum=[a[0]+b[0],a[1]+b[1]],den=sum[0]*b[0]+sum[1]*b[1];
    let side=den>.1?sum.map(v=>v/den):b;const len=Math.hypot(...side);if(len>4)side=side.map(v=>v*4/len);
    return [p,upper[i]].flatMap(center=>[-.5,.5].map(sign=>[center[0]+side[0]*line.width*sign,center[1]+side[1]*line.width*sign,center[2]]));
  });
  const positions=[],base=[];
  function vertex(i,k){const p=rings[i][k],q=rings[i][k%2];for(const [out,point] of [[positions,p],[base,q]])out.push(point[0]-origin.x,point[2]-origin.z,-(point[1]-origin.y));}
  function quad(a,b,c,d){for(const [i,k] of [a,c,b,a,d,c])vertex(i,k);}
  // Ring order: lower right/left, upper right/left. Only the outer shell has faces.
  quad([0,0],[0,1],[0,3],[0,2]);
  for(let i=1;i<count;i++){
    const j=i-1;
    quad([j,0],[i,0],[i,1],[j,1]);
    quad([j,2],[j,3],[i,3],[i,2]);
    quad([j,0],[j,2],[i,2],[i,0]);
    quad([j,1],[i,1],[i,3],[j,3]);
  }
  const n=count-1;quad([n,0],[n,2],[n,3],[n,1]);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('blastBase',new THREE.Float32BufferAttribute(base,3));geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  return geometry;
}
