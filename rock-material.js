import { getRockTextures } from './rock-textures.js?v=37';
export const VISUAL_STYLES = ['cad', 'rock', 'rock-detail', 'holographic'];
// Extend the existing material: every mode uses the original STL and one program.
export function createRockMaterial(THREE, options) {
  const uniforms={rockEnabled:{value:0},rockDetail:{value:0},holographic:{value:0},rockColor:{value:null},rockNormal:{value:null},rockPacked:{value:null}};
  const material=new THREE.MeshStandardMaterial({...options,roughness:.94,metalness:0});
  material.userData.rockEnabled=uniforms.rockEnabled;
  material.userData.visualUniforms=uniforms;material.userData.visualStyle='cad';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='varying vec3 rockPosition,rockBasisX,rockBasisY,rockBasisZ;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrockPosition=position;rockBasisX=normalMatrix[0];rockBasisY=normalMatrix[1];rockBasisZ=normalMatrix[2];');
    shader.fragmentShader=`uniform float rockEnabled,rockDetail,holographic;
uniform sampler2D rockColor,rockNormal,rockPacked;
varying vec3 rockPosition,rockBasisX,rockBasisY,rockBasisZ;
vec3 rockWeights(vec3 n) { vec3 w=pow(abs(n),vec3(4.0));return w/max(dot(w,vec3(1.0)),.00001); }
vec4 rockSample(sampler2D tex,vec3 p,vec3 w) { return texture2D(tex,p.zy)*w.x+texture2D(tex,p.xz)*w.y+texture2D(tex,p.xy)*w.z; }
vec3 rockMappedNormal(vec3 p,vec3 n,vec3 w,float strength) {
  vec3 sx=texture2D(rockNormal,p.zy).xyz*2.0-1.0,sy=texture2D(rockNormal,p.xz).xyz*2.0-1.0,sz=texture2D(rockNormal,p.xy).xyz*2.0-1.0;
  vec3 nx=normalize(vec3(abs(n.x)*sx.z,n.y+sx.y*strength,n.z+sx.x*strength));
  vec3 ny=normalize(vec3(n.x+sy.x*strength,abs(n.y)*sy.z,n.z+sy.y*strength));
  vec3 nz=normalize(vec3(n.x+sz.x*strength,n.y+sz.y*strength,abs(n.z)*sz.z));
  nx.x*=n.x<0.0?-1.0:1.0;ny.y*=n.y<0.0?-1.0:1.0;nz.z*=n.z<0.0?-1.0:1.0;
  return normalize(nx*w.x+ny*w.y+nz*w.z);
}
`+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
float rockFootprint=max(length(dFdx(rockPosition)),length(dFdy(rockPosition)));
vec3 rockN=normalize(cross(dFdx(rockPosition),dFdy(rockPosition)))*(gl_FrontFacing?1.0:-1.0),rockW=rockWeights(rockN),rockP=rockPosition/3.0,rockData=vec3(1.0);
if(rockEnabled>.5) {
  rockData=rockSample(rockPacked,rockP,rockW).rgb;
  if(rockDetail>.5) {
    // Shallow parallax-like shift only: no vertex displacement or CAD edits.
    vec3 viewObject=normalize(vec3(dot(vViewPosition,rockBasisX),dot(vViewPosition,rockBasisY),dot(vViewPosition,rockBasisZ)));
    rockP+=viewObject*(rockData.b-.35)*.035*(1.0-smoothstep(.06,.4,rockFootprint));
    rockData=rockSample(rockPacked,rockP,rockW).rgb;
  }
  diffuseColor.rgb=rockSample(rockColor,rockP,rockW).rgb;
}
if(holographic>.5)diffuseColor.rgb=vec3(.025,.42,.72);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nif(rockEnabled>.5)roughnessFactor=rockData.g;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
if(rockEnabled>.5) {
  float strength=(rockDetail>.5?.9:.48)*(1.0-smoothstep(.1,.9,rockFootprint));
  vec3 mapped=rockMappedNormal(rockP,rockN,rockW,strength);
  if(rockDetail>.5&&rockFootprint<.3)mapped=normalize(mapped+(rockMappedNormal(rockP*4.0,rockN,rockW,strength*.25)-rockN));
  normal=normalize(mat3(rockBasisX,rockBasisY,rockBasisZ)*mapped)*faceDirection;
}`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>','#include <aomap_fragment>\nif(rockEnabled>.5)reflectedLight.indirectDiffuse*=rockData.r;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
if(holographic>.5) {
  float rim=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.0),bands=.5+.5*sin(rockPosition.y*12.0);
  totalEmissiveRadiance+=vec3(.01,.28,.48)*(.3+rim*1.8+bands*.08);
}`);
  };
  material.customProgramCacheKey=()=> 'mine-triplanar-v2';return material;
}
export function setRockStyle(THREE,material,style='cad',opacity=1) {
  if(!VISUAL_STYLES.includes(style))style='cad';
  const u=material.userData.visualUniforms;if(!u)return;
  const rock=style==='rock'||style==='rock-detail';
  if(rock&&!u.rockColor.value){const maps=getRockTextures(THREE);u.rockColor.value=maps.color;u.rockNormal.value=maps.normal;u.rockPacked.value=maps.packed;}
  u.rockEnabled.value=rock?1:0;u.rockDetail.value=style==='rock-detail'?1:0;u.holographic.value=style==='holographic'?1:0;
  material.userData.visualStyle=style;material.opacity=style==='holographic'?opacity*.32:opacity;
  const transparent=material.opacity<1;
  if(material.transparent!==transparent){material.transparent=transparent;material.needsUpdate=true;}
  material.depthWrite=!transparent;
}
