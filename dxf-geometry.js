// MineCAD drawings share WCS and metres. Never rescale by $INSUNITS or $INSBASE.
export const DXF_LIMITS={bytes:30*1024*1024,groups:4000000,vertices:3000000,sessionVertices:6000000,instances:100000,depth:16,layers:1000,batches:2048};
const supported=new Set(['LINE','LWPOLYLINE','POLYLINE','ARC','CIRCLE','ELLIPSE','3DFACE','SOLID','MESH','HATCH','INSERT']);
function preflight(text){
  const types=new Set(),colors=new Map();let cursor=0,count=0,type='',layer='',rgb;
  const line=()=>{if(cursor>=text.length)return null;let end=text.indexOf('\n',cursor);if(end<0)end=text.length;const value=text.slice(cursor,end).trim();cursor=end+1;return value;};
  const finish=()=>{if(type==='LAYER'&&layer&&Number.isInteger(rgb))colors.set(layer,rgb);};
  for(;;){const raw=line();if(raw===null||raw===''&&cursor>=text.length)break;const value=line();if(value===null||!/^\d+$/.test(raw))throw Error('DXF de texto inválido: pares de códigos incompletos.');const code=Number(raw);if(++count>DXF_LIMITS.groups)throw Error('El DXF contiene demasiados datos.');
    if(code===0){finish();type=value;layer='';rgb=undefined;if(/^[A-Z0-9_]+$/.test(value))types.add(value);}
    else if(type==='LAYER'&&code===2)layer=value;else if(type==='LAYER'&&code===420)rgb=Number(value);
  }finish();return {types,colors};
}
function rawHandler(type){return class{
  constructor(){this.ForEntityName=type;}
  parseEntity(scanner){const groups=[];let group=scanner.next();while(!scanner.isEOF()&&group.code!==0){groups.push(group);group=scanner.next();}
    const get=code=>groups.find(g=>g.code===code)?.value;
    return {type,groups,handle:get(5),layer:get(8)||'0',color:get(420),colorIndex:get(62),inPaperSpace:!!get(67),visible:get(60)!==1,extrusionDirection:{x:get(210)||0,y:get(220)||0,z:get(230)??1},elevation:get(30)||0};
  }
};}
export function parseDxf(text,{Parser,THREE,matrix,origin=[0,0,0]}={}){
  if(typeof text!=='string'||!text.trim())throw Error('El DXF está vacío.');
  if(text.startsWith('AutoCAD Binary DXF'))throw Error('Exporta el archivo como DXF de texto (ASCII). No se admite DXF binario.');
  if(new TextEncoder().encode(text).byteLength>DXF_LIMITS.bytes)throw Error('El DXF supera el límite de 30 MB.');
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const inspection=preflight(text),parser=new Parser();
  for(const type of inspection.types)if(type==='MESH'||type==='HATCH'||!parser._entityHandlers[type])parser.registerEntityHandler(rawHandler(type));
  // The upstream parser omits legacy 2D POLYLINE elevation and polygon-mesh sizes.
  const polyline=parser._entityHandlers.POLYLINE;
  parser.registerEntityHandler(class{constructor(){this.ForEntityName='POLYLINE';}parseEntity(scanner,group){
    let header=true,elevation=0,m,n;const next=scanner.next;
    scanner.next=function(){const value=next.call(this);if(header){if(value.code===0)header=false;else if(value.code===30)elevation=value.value;else if(value.code===71)m=value.value;else if(value.code===72)n=value.value;}return value;};
    try{return {...polyline.parseEntity(scanner,group),elevation,meshM:m,meshN:n};}finally{scanner.next=next;}
  }});
  const ellipse=parser._entityHandlers.ELLIPSE;
  parser.registerEntityHandler(class{constructor(){this.ForEntityName='ELLIPSE';}parseEntity(scanner,group){
    const normal={x:0,y:0,z:1},next=scanner.next;
    scanner.next=function(){const value=next.call(this);if(value.code===210)normal.x=value.value;if(value.code===220)normal.y=value.value;if(value.code===230)normal.z=value.value;return value;};
    try{return {...ellipse.parseEntity(scanner,group),extrusionDirection:normal};}finally{scanner.next=next;}
  }});
  const doc=parser.parseSync(text);if(!doc?.entities)throw Error('No se encontró la sección ENTITIES del DXF.');
  const cadToScene=matrix?new THREE.Matrix4().fromArray(matrix):new THREE.Matrix4().makeRotationX(-Math.PI/2),center=new THREE.Vector3(...origin);
  const layers=new Map(),warnings=new Map(),cadBounds=new THREE.Box3();let rendered=0,vertices=0,instances=0,batches=0;
  const warn=(type,message)=>{const key=type+': '+message;warnings.set(key,(warnings.get(key)||0)+1);};
  const point=p=>{const v=new THREE.Vector3(p?.x??p?.[0]??0,p?.y??p?.[1]??0,p?.z??p?.[2]??0);if(![v.x,v.y,v.z].every(Number.isFinite))throw Error('Coordenadas inválidas.');return v;};
  function ocs(entity){const n=point(entity.extrusionDirection||{x:entity.extrusionDirectionX??0,y:entity.extrusionDirectionY??0,z:entity.extrusionDirectionZ??1});if(n.lengthSq()<1e-16)throw Error('Normal OCS inválida.');n.normalize();const x=(Math.abs(n.x)<1/64&&Math.abs(n.y)<1/64?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1)).cross(n).normalize(),y=n.clone().cross(x);return new THREE.Matrix4().makeBasis(x,y,n);}
  function bucket(name,color){let layer=layers.get(name);if(!layer){if(layers.size>=DXF_LIMITS.layers)throw Error('El DXF tiene demasiadas capas.');const source=doc.tables?.layer?.layers?.[name];layer={name,color:inspection.colors.get(name)??source?.color??0xffffff,visible:source?.visible!==false&&!source?.frozen,entities:0,groups:new Map()};layers.set(name,layer);}if(!layer.groups.has(color)){if(++batches>DXF_LIMITS.batches)throw Error('El DXF genera demasiados grupos de dibujo.');layer.groups.set(color,{color,lines:[],triangles:[],areas:[]});}return layer.groups.get(color);}
  function emit(target,values){vertices+=values.length;if(vertices>DXF_LIMITS.vertices)throw Error('El DXF genera demasiados vértices para esta importación.');for(const value of values){if(![value.x,value.y,value.z].every(Number.isFinite))throw Error('Coordenadas o transformación inválidas.');cadBounds.expandByPoint(value);const p=value.clone().applyMatrix4(cadToScene).sub(center);target.push(p.x,p.y,p.z);}}
  function edges(group,points,closed=false){for(let i=1;i<points.length;i++)emit(group.lines,[points[i-1],points[i]]);if(closed&&points.length>2&&points[0].distanceToSquared(points.at(-1))>1e-12)emit(group.lines,[points.at(-1),points[0]]);}
  function clean(points){const result=[];for(const p of points)if(!result.length||p.distanceToSquared(result.at(-1))>1e-14)result.push(p);if(result.length>2&&result[0].distanceToSquared(result.at(-1))<1e-14)result.pop();return result;}
  function fill(group,rings,allowNonPlanar=false){
    rings=rings.map(clean).filter(r=>r.length>=3);if(!rings.length)return;
    const anchor=rings[0][0],normal=new THREE.Vector3();for(let i=0;i<rings[0].length;i++)normal.add(new THREE.Vector3().crossVectors(rings[0][i].clone().sub(anchor),rings[0][(i+1)%rings[0].length].clone().sub(anchor)));
    if(normal.lengthSq()<1e-14){warn('ÁREA','contorno sin superficie válida; se conserva la línea');return;}normal.normalize();
    if(!allowNonPlanar&&rings.some(r=>r.some(p=>Math.abs(p.clone().sub(anchor).dot(normal))>.02))){warn('ÁREA','contorno no plano; se conserva la línea');return;}
    const x=rings[0][1].clone().sub(anchor).normalize(),y=normal.clone().cross(x).normalize();
    const projected=rings.map(r=>r.map(p=>{const v=p.clone().sub(anchor);return new THREE.Vector2(v.dot(x),v.dot(y));}));
    const flat=rings.flat(),indices=THREE.ShapeUtils.triangulateShape(projected[0],projected.slice(1));if(!indices.length){warn('ÁREA','no se pudo generar el relleno');return;}
    const expected=Math.abs(THREE.ShapeUtils.area(projected[0]))-projected.slice(1).reduce((sum,r)=>sum+Math.abs(THREE.ShapeUtils.area(r)),0),flat2d=projected.flat();
    const covered=indices.reduce((sum,[i,j,k])=>{const a=flat2d[i],b=flat2d[j],c=flat2d[k];return sum+Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))/2;},0);
    if(expected<=0||Math.abs(covered-expected)>Math.max(1e-5,expected*1e-5)){warn('ÁREA','contorno o huecos ambiguos; se conserva la línea');return;}
    for(const face of indices)emit(allowNonPlanar?group.triangles:group.areas,face.map(i=>flat[i]));
  }
  function steps(radius,sweep){const angle=Math.min(Math.PI/24,2*Math.acos(Math.max(-1,1-.02/Math.max(radius,.02))));return Math.min(4096,Math.max(2,Math.ceil(Math.abs(sweep)/Math.max(angle,.001))));}
  function arc(center,radius,start,sweep){if(!Number.isFinite(radius)||radius<=0)throw Error('Radio inválido.');const count=steps(radius,sweep),values=[];for(let i=0;i<=count;i++){const a=start+sweep*i/count;values.push(new THREE.Vector3(center.x+radius*Math.cos(a),center.y+radius*Math.sin(a),center.z));}return values;}
  function bulged(values,closed,z){const result=[];for(let i=0;i<values.length;i++){const a=point({...values[i],z}),b=point({...values[(i+1)%values.length],z});result.push(a);if(i===values.length-1&&!closed)break;const bulge=values[i].bulge||0;if(!bulge)continue;const dx=b.x-a.x,dy=b.y-a.y,chord=Math.hypot(dx,dy);if(chord<1e-10)continue;const c=new THREE.Vector3((a.x+b.x)/2-dy*(1-bulge*bulge)/(4*bulge),(a.y+b.y)/2+dx*(1-bulge*bulge)/(4*bulge),z),curve=arc(c,chord*(1+bulge*bulge)/(4*Math.abs(bulge)),Math.atan2(a.y-c.y,a.x-c.x),4*Math.atan(bulge));result.push(...curve.slice(1,-1));}return result;}
  function rawMesh(entity){const values=entity.groups,at=values.findIndex(g=>g.code===92),count=Number(values[at]?.value);if(at<0||!Number.isInteger(count)||count<3||count>DXF_LIMITS.vertices)throw Error('Lista de vértices MESH inválida.');let index=at+1;const points=[];
    for(let i=0;i<count;i++){if(values[index]?.code!==10||values[index+1]?.code!==20||values[index+2]?.code!==30)throw Error('Vértices MESH incompletos.');points.push(point({x:values[index++].value,y:values[index++].value,z:values[index++].value}));}
    if(values[index]?.code!==93)throw Error('Lista de caras MESH ausente.');let remaining=Number(values[index++].value);if(!Number.isSafeInteger(remaining)||remaining<4||remaining>values.length)throw Error('Lista de caras MESH inválida.');const faces=[];
    while(remaining>0){if(values[index]?.code!==90)throw Error('Cara MESH inválida.');const size=Number(values[index++].value);remaining--;if(!Number.isInteger(size)||size<3||size>remaining)throw Error('Tamaño de cara MESH inválido.');const face=[];for(let i=0;i<size;i++){const item=values[index++];if(item?.code!==90||!Number.isInteger(item.value)||item.value<0||item.value>=points.length)throw Error('Índice MESH inválido.');face.push(points[item.value]);}remaining-=size;faces.push(face);}return faces;
  }
  function hatch(entity){
    const g=entity.groups;let index=g.findIndex(v=>v.code===91);if(index<0)throw Error('Límites HATCH ausentes.');const total=Number(g[index++].value),rings=[];if(!Number.isInteger(total)||total<1||total>10000)throw Error('Número de contornos HATCH inválido.');
    const take=code=>{if(g[index]?.code!==code)throw Error('Contorno HATCH no compatible.');return g[index++].value;};
    for(let ring=0;ring<total;ring++){while(index<g.length&&g[index].code!==92)index++;const flags=take(92);if(!(flags&2))throw Error('HATCH con límites de arcos/splines: exporta su contorno como polilínea cerrada.');take(72);const closed=take(73),count=take(93),points=[];if(!closed||!Number.isInteger(count)||count<3||count>DXF_LIMITS.vertices)throw Error('Contorno HATCH abierto o inválido.');for(let i=0;i<count;i++){const p={x:take(10),y:take(20)};if(g[index]?.code===42)p.bulge=g[index++].value;points.push(p);}rings.push(bulged(points,true,entity.elevation));}
    return rings;
  }
  function visit(entity,parent=new THREE.Matrix4(),inheritedLayer='0',inheritedColor=0xffffff,depth=0){
    if(++instances>DXF_LIMITS.instances)throw Error('El DXF contiene demasiadas entidades o inserciones.');
    if(entity.inPaperSpace||entity.visible===false)return;
    const name=entity.layer&&entity.layer!=='0'?entity.layer:inheritedLayer,source=doc.tables?.layer?.layers?.[name],base=inspection.colors.get(name)??source?.color??0xffffff;
    const color=entity.colorIndex===0?inheritedColor:Number.isInteger(entity.color)?entity.color:base;
    if(entity.colorIndex<0)return;
    if(entity.type==='INSERT'){
      if(source?.visible===false||source?.frozen)return;
      if(depth>=DXF_LIMITS.depth){warn('INSERT','bloque recursivo o demasiado profundo');return;}const block=doc.blocks?.[entity.name];if(!block){warn('INSERT','bloque o referencia externa no disponible');return;}const rows=entity.rowCount??1,columns=entity.columnCount??1;if(!Number.isInteger(rows)||!Number.isInteger(columns)||rows<1||columns<1||rows*columns>DXF_LIMITS.instances)throw Error('Matriz de bloques demasiado grande.');
      const basis=parent.clone().multiply(ocs(entity)).multiply(new THREE.Matrix4().makeTranslation(...point(entity.position).toArray())).multiply(new THREE.Matrix4().makeRotationZ((entity.rotation||0)*Math.PI/180));
      for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){const m=basis.clone().multiply(new THREE.Matrix4().makeTranslation(col*(entity.columnSpacing||0),row*(entity.rowSpacing||0),0)).multiply(new THREE.Matrix4().makeScale(entity.xScale??1,entity.yScale??1,entity.zScale??1)).multiply(new THREE.Matrix4().makeTranslation(...point(block.position).negate().toArray()));for(const child of block.entities||[])visit(child,m,name,color,depth+1);}return;
    }
    if(!supported.has(entity.type)){warn(entity.type,entity.type==='3DSOLID'?'convierte los sólidos a MESH antes de exportar el DXF':'tipo de entidad no representado');return;}
    const group=bucket(name,color),sizes=[group.lines.length,group.triangles.length,group.areas.length],before=sizes.reduce((a,b)=>a+b,0),oldVertices=vertices;
    const map=(values,oc=false)=>{const m=oc?parent.clone().multiply(ocs(entity)):parent;return values.map(p=>p.clone().applyMatrix4(m));};
    try{
      if(entity.type==='LINE')edges(group,map(entity.vertices.map(point)));
      else if(entity.type==='POLYLINE'&&entity.isPolyfaceMesh){const positions=entity.vertices.filter(v=>v.faceA===undefined).map(point);for(const v of entity.vertices.filter(v=>v.faceA!==undefined)){const ids=[v.faceA,v.faceB,v.faceC,v.faceD].filter(i=>i!==undefined&&i!==0).map(i=>Math.abs(i)-1);if(ids.some(i=>i<0||i>=positions.length))throw Error('Índice polyface inválido.');fill(group,[map(ids.map(i=>positions[i]))],true);}}
      else if(entity.type==='POLYLINE'&&entity.is3dPolygonMesh){const m=entity.meshM,n=entity.meshN,p=entity.vertices.map(point);if(!Number.isInteger(m)||!Number.isInteger(n)||m*n!==p.length||m<2||n<2)throw Error('Dimensiones de malla POLYLINE inválidas.');for(let i=0;i<(entity.shape?m:m-1);i++)for(let j=0;j<(entity.is3dPolygonMeshClosed?n:n-1);j++)fill(group,[map([p[i*n+j],p[((i+1)%m)*n+j],p[((i+1)%m)*n+(j+1)%n],p[i*n+(j+1)%n]])],true);}
      else if(entity.type==='LWPOLYLINE'||entity.type==='POLYLINE'){
        if(entity.includesCurveFitVertices||entity.includesSplineFitVertices)throw Error('Polilínea ajustada por spline: conviértela a polilínea simple.');
        const values=entity.is3dPolyline?entity.vertices.map(point):bulged(entity.vertices,entity.shape,entity.elevation||0),points=map(values,!entity.is3dPolyline);edges(group,points,entity.shape);if(entity.shape)fill(group,[points]);
      }else if(entity.type==='CIRCLE'||entity.type==='ARC'){let sweep=entity.type==='CIRCLE'?Math.PI*2:entity.endAngle-entity.startAngle;if(sweep<=0)sweep+=Math.PI*2;const points=map(arc(point(entity.center),entity.radius,entity.startAngle||0,sweep),true);edges(group,points);}
      else if(entity.type==='ELLIPSE'){const center=point(entity.center),major=point(entity.majorAxisEndPoint),normal=point(entity.extrusionDirection||{x:0,y:0,z:1}).normalize(),minor=normal.clone().cross(major).multiplyScalar(entity.axisRatio);let sweep=entity.endAngle-entity.startAngle;if(sweep<=0)sweep+=Math.PI*2;const count=steps(major.length(),sweep),points=[];for(let i=0;i<=count;i++){const a=entity.startAngle+sweep*i/count;points.push(center.clone().addScaledVector(major,Math.cos(a)).addScaledVector(minor,Math.sin(a)));}edges(group,map(points));}
      else if(entity.type==='3DFACE')fill(group,[map(entity.vertices.map(point))],true);
      else if(entity.type==='SOLID')fill(group,[map([entity.points[0],entity.points[1],entity.points[3]||entity.points[2],entity.points[2]].map(point),true)]);
      else if(entity.type==='MESH')for(const face of rawMesh(entity))fill(group,[map(face)],true);
      else if(entity.type==='HATCH'){
        const local=hatch(entity),rings=local.map(r=>map(r,true));for(const ring of rings)edges(group,ring,true);
        // Build a containment tree, including islands, so holes stay empty.
        const inside=(p,r)=>{let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes;}return yes;};
        const areas=local.map(r=>Math.abs(r.reduce((sum,p,i)=>{const q=r[(i+1)%r.length],a=r[0];return sum+(p.x-a.x)*(q.y-a.y)-(q.x-a.x)*(p.y-a.y);},0))),parents=local.map((r,i)=>local.map((outer,j)=>j!==i&&areas[j]>areas[i]&&inside(r[0],outer)?j:-1).filter(j=>j>=0).sort((a,b)=>areas[a]-areas[b])[0]??-1);
        const depth=i=>parents[i]<0?0:1+depth(parents[i]);for(let i=0;i<rings.length;i++)if(depth(i)%2===0)fill(group,[rings[i],...rings.filter((_,j)=>parents[j]===i)]);
      }
      if(group.lines.length+group.triangles.length+group.areas.length>before){rendered++;layers.get(name).entities++;}
    }catch(error){if(/demasiad|límite/.test(error.message))throw error;[group.lines.length,group.triangles.length,group.areas.length]=sizes;vertices=oldVertices;warn(entity.type,error.message);}
  }
  for(const entity of doc.entities)visit(entity);
  const result=[...layers.values()].map(layer=>({...layer,groups:[...layer.groups.values()].filter(g=>g.lines.length||g.triangles.length||g.areas.length).map(g=>({...g,lines:new Float32Array(g.lines),triangles:new Float32Array(g.triangles),areas:new Float32Array(g.areas)}))})).filter(layer=>layer.groups.length);
  if(!result.length)throw Error('No hay geometría DXF compatible en espacio modelo. '+[...warnings.keys()].slice(0,3).join(' · '));
  return {layers:result,entities:rendered,vertices,units:'m',cadBounds:[cadBounds.min.toArray(),cadBounds.max.toArray()],warnings:[...warnings].map(([message,count])=>message+' ('+count+')')};
}
