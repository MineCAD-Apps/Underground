module.exports=()=>{
 const line=(name,x)=>({nombre:name,tipo:'R',categoria:'P',ancho:3.5,alto:3,vertices:[[x,2960000,1900],[x+100,2960000,1900]]});
 const cube=(id,layer,color,x)=>({id,layer,color,sourceACI:256,origin:[x,2960000,1900],vertices:[0,0,0,10,0,0,10,10,0,0,10,0,0,0,10,10,0,10,10,10,10,0,10,10],indices:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]});
 return {
  format:'MineCAD.Mesh',version:1,coordinateSystem:'WCS',vertexEncoding:'relativeXYZ',
  objects:[cube('A','Obra_Nivel','#336699',426000),cube('B','Geo_Veta','#D12F55',426020)],
  designs:{version:1,general:{version:1,lineas:[line('Rampa',426000)]},
   weekly:{format:'MineCAD.DesignPeriods',version:2,meses:{
    '2026-12':{lineas:[line('Rampa',426000)]},'2027-01':{lineas:[line('Rampa',426020)]}
   }}
  }
 };
};
