// Cross-section coordinates: u = across the work, v = above its floor.
// CP is the exception: its circular section remains centered on its axis.
export function projectProfile(line, segments = 6) {
  const width=line.width,height=line.height;
  if (!(width>0&&height>0&&Number.isFinite(width)&&Number.isFinite(height))) throw Error('Sección de proyecto inválida.');
  if(line.type==='CP')return Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return {u:Math.cos(a)*height/2,v:Math.sin(a)*height/2,nx:Math.cos(a),ny:Math.sin(a)};});
  const half=width/2,radius=Math.min(width,height)/4;
  const points=[{u:-half,v:0},{u:half,v:0},{u:half,v:height-radius,nx:1,ny:0}];
  for(let i=1;i<=segments;i++){const a=i*Math.PI/(2*segments);points.push({u:half-radius+radius*Math.cos(a),v:height-radius+radius*Math.sin(a),nx:Math.cos(a),ny:Math.sin(a)});}
  points.push({u:-half+radius,v:height,nx:0,ny:1});
  for(let i=1;i<=segments;i++){const a=Math.PI/2+i*Math.PI/(2*segments);points.push({u:-half+radius+radius*Math.cos(a),v:height-radius+radius*Math.sin(a),nx:Math.cos(a),ny:Math.sin(a)});}
  return points;
}
