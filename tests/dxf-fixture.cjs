const pair=(...values)=>values.flat(Infinity).join('\n')+'\n';
const vertex=(x,y,z=1900)=>[10,x,20,y,30,z];
function document(entities,blocks=[]){
 return pair(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1027',9,'$INSUNITS',70,4,9,'$INSBASE',vertex(1000,2000,3000),0,'ENDSEC',
  0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,3,
  0,'LAYER',2,'Ruta',70,0,62,3,420,0x3388ee,6,'CONTINUOUS',
  0,'LAYER',2,'Área',70,0,62,2,6,'CONTINUOUS',
  0,'LAYER',2,'Apagada',70,0,62,-1,6,'CONTINUOUS',0,'ENDTAB',0,'ENDSEC',
  0,'SECTION',2,'BLOCKS',blocks,0,'ENDSEC',0,'SECTION',2,'ENTITIES',entities,0,'ENDSEC',0,'EOF');
}
const line=(layer='Ruta',x=426000)=>[0,'LINE',8,layer,vertex(x,2960000),11,x+10,21,2960000,31,1900];
const poly=(layer='Área',x=426000,y=2960000,z=1900)=>[0,'LWPOLYLINE',8,layer,90,4,70,1,38,z,10,x,20,y,10,x+10,20,y,10,x+10,20,y+10,10,x,20,y+10];
const mesh=()=>[0,'MESH',8,'Malla',100,'AcDbSubDMesh',71,2,72,0,91,0,92,3,vertex(426000,2960000),vertex(426005,2960000),vertex(426000,2960005),93,4,90,3,90,0,90,1,90,2,94,0];
const basic=()=>document([line(),poly(),mesh(),0,'3DSOLID',8,'NoCompatible',1,'unsupported fixture',0,'LINE',8,'Papel',67,1,vertex(0,0),11,1,21,1,31,0]);
module.exports={document,line,poly,mesh,basic,pair,vertex};
