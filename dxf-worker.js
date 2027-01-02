/* Classic worker: vendored parser and Three.js run locally, off the UI thread. */
importScripts('./vendor/three.min.js','./vendor/dxf-parser.js');
self.onmessage=async event=>{
  try{
    const {parseDxf}=await import('./dxf-geometry.js');
    const bytes=new Uint8Array(event.data.buffer);let text;
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{text=new TextDecoder('windows-1252').decode(bytes);}
    const result=parseDxf(text,{Parser:self.DxfParser,THREE:self.THREE,matrix:event.data.matrix,origin:event.data.origin});
    self.postMessage({result},result.layers.flatMap(layer=>layer.groups.flatMap(group=>[group.lines.buffer,group.triangles.buffer,group.areas.buffer])));
  }catch(error){self.postMessage({error:error.message});}
};
