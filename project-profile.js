// Cross-section coordinates: u = across the work, v = above its floor.
// CP is the exception: its circular section remains centered on its axis.
export const miningType = type => String(type || '').trim().toUpperCase() === 'TU' ? 'CR' : String(type || '').trim().toUpperCase();
// Same signed angle from horizontal as AutoCAD: + right, - left.
export function dipOffset(line) {
  const value=line.dip ?? line.echado;
  const angle=value===null||value===undefined||value===''?NaN:Number(value);
  if(!Number.isFinite(angle))throw Error('Falta el ángulo de echado para '+miningType(line.type)+'.');
  if(Math.abs(angle)>90)throw Error('El echado debe estar entre -90° y 90°.');
  if(Math.abs(angle)<=.01||Math.abs(angle)>=89.99)return 0;
  return Math.sign(angle)*line.height/Math.tan(Math.abs(angle)*Math.PI/180);
}
export function projectProfile(line, segments = 6) {
  const width=line.width,height=line.height;
  if (!(width>0&&height>0&&Number.isFinite(width)&&Number.isFinite(height))) throw Error('Sección de proyecto inválida.');
  if(line.type==='CP')return Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return {u:Math.cos(a)*height/2,v:Math.sin(a)*height/2,nx:Math.cos(a),ny:Math.sin(a)};});
  if(miningType(line.type)==='BL')return [{u:-width/2,v:0},{u:width/2,v:0},{u:width/2,v:height},{u:-width/2,v:height}];
  if(miningType(line.type)==='CR'){
    // Sweep u points to the left of the original polyline direction.
    const shift=-dipOffset(line),half=width/2;
    return [{u:-half,v:0},{u:half,v:0},{u:half+shift,v:height},{u:-half+shift,v:height}];
  }
  const half=width/2,radius=Math.min(width,height)/4;
  const points=[{u:-half,v:0},{u:half,v:0},{u:half,v:height-radius,nx:1,ny:0}];
  for(let i=1;i<=segments;i++){const a=i*Math.PI/(2*segments);points.push({u:half-radius+radius*Math.cos(a),v:height-radius+radius*Math.sin(a),nx:Math.cos(a),ny:Math.sin(a)});}
  points.push({u:-half+radius,v:height,nx:0,ny:1});
  for(let i=1;i<=segments;i++){const a=Math.PI/2+i*Math.PI/(2*segments);points.push({u:-half+radius+radius*Math.cos(a),v:height-radius+radius*Math.sin(a),nx:Math.cos(a),ny:Math.sin(a)});}
  return points;
}
