import {prepareRegion,clipTriangle} from './bl-zone-geometry.js';
let sources=[];
self.onmessage=event=>{
  const {type,models,zone,token}=event.data;
  if(type==='models'){sources=models;return;}
  try {
    const region=prepareRegion(zone);
    for(const model of sources) {
      const positions=[],p=model.positions;
      for(let i=0;i<p.length;i+=9) {
        const triangle=[[p[i],p[i+1],p[i+2]],[p[i+3],p[i+4],p[i+5]],[p[i+6],p[i+7],p[i+8]]];
        for(const tri of clipTriangle(triangle,region))for(const v of tri)positions.push(...v);
        if(positions.length>9000000)throw Error('El recorte supera un millón de triángulos por modelo. Reduce la zona.');
      }
      const array=new Float64Array(positions);
      self.postMessage({type:'model',token,path:model.path,positions:array},[array.buffer]);
    }
    self.postMessage({type:'done',token});
  }catch(error){self.postMessage({type:'error',token,message:error.message});}
};
