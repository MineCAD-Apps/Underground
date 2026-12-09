// Shared, tileable PBR maps. Generated once on first use; no external assets.
const cache = new WeakMap();
export function generateRockMaps(size = 256) {
  const heights = new Float32Array(size * size), ochres = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 4), normal = new Uint8Array(color.length), packed = new Uint8Array(color.length);
  const fract = x => x - Math.floor(x), mix = (a,b,t) => a + (b-a)*t;
  function noise(x,y,period) {
    const ix=Math.floor(x),iy=Math.floor(y),fx=fract(x),fy=fract(y),u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    const hash=(a,b)=>fract(Math.sin(((a%period+period)%period)*127.1+((b%period+period)%period)*311.7)*43758.5453);
    return mix(mix(hash(ix,iy),hash(ix+1,iy),u),mix(hash(ix,iy+1),hash(ix+1,iy+1),u),v);
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const u=x/size,v=y/size,i=y*size+x;
    const a=noise(u*8,v*8,8),b=noise(u*32,v*32,32),c=noise(u*96,v*96,96);
    const fractures=Math.pow(Math.max(0,1-Math.abs(a-.5)*16),3);
    heights[i]=a*.48+b*.15+c*.045-fractures*.16;
    ochres[i]=Math.pow(noise(u*4+1,v*4+2,4),3);
  }
  const height=(x,y)=>heights[((y+size)%size)*size+(x+size)%size];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const i=y*size+x,j=i*4,h=heights[i],o=ochres[i];
    const cavity=Math.max(0,Math.min(1,(h-.13)*3)),luminance=.19+h*.36;
    // Linear RGB: dark grey stone with sparse iron-oxide ochre veins.
    color[j]=Math.round(255*(luminance+o*.15));color[j+1]=Math.round(255*(luminance+o*.065));color[j+2]=Math.round(255*(luminance-o*.035));color[j+3]=255;
    const nx=(height(x-1,y)-height(x+1,y))*9,ny=(height(x,y-1)-height(x,y+1))*9,nz=1,length=Math.hypot(nx,ny,nz);
    normal[j]=Math.round((nx/length*.5+.5)*255);normal[j+1]=Math.round((ny/length*.5+.5)*255);normal[j+2]=Math.round((nz/length*.5+.5)*255);normal[j+3]=255;
    packed[j]=Math.round(255*(.60+cavity*.40)); // R: crevice AO
    packed[j+1]=Math.round(255*Math.min(1,.78+h*.25)); // G: roughness
    packed[j+2]=Math.round(255*Math.min(1,Math.max(0,h))); // B: visual height
    packed[j+3]=255;
  }
  return { size, color, normal, packed };
}
export function getRockTextures(THREE) {
  if(cache.has(THREE))return cache.get(THREE);
  const data=generateRockMaps();
  const texture=bytes=>{const t=new THREE.DataTexture(bytes,data.size,data.size,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;t.generateMipmaps=true;t.needsUpdate=true;return t;};
  const maps={color:texture(data.color),normal:texture(data.normal),packed:texture(data.packed),size:data.size};
  cache.set(THREE,maps);return maps;
}
