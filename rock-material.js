// Procedural object-space rock: STL files need neither UVs nor image downloads.
export function createRockMaterial(THREE, options) {
  const enabled = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ ...options, roughness: .94, metalness: 0 });
  material.userData.rockEnabled = enabled;
  material.onBeforeCompile = shader => {
    shader.uniforms.rockEnabled = enabled;
    shader.vertexShader = 'varying vec3 rockPosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrockPosition = position;');
    shader.fragmentShader = `uniform float rockEnabled;
varying vec3 rockPosition;
float rockHash(vec3 p) { return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
float rockNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(rockHash(i),rockHash(i+vec3(1,0,0)),f.x),mix(rockHash(i+vec3(0,1,0)),rockHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(rockHash(i+vec3(0,0,1)),rockHash(i+vec3(1,0,1)),f.x),mix(rockHash(i+vec3(0,1,1)),rockHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
float rockRelief=0.0;
if (rockEnabled > 0.5) {
  float footprint=max(length(dFdx(rockPosition)),length(dFdy(rockPosition)));
  float coarse=mix(.5,rockNoise(rockPosition*1.7),1.0-smoothstep(.2,1.0,footprint*1.7));
  float fine=mix(.5,rockNoise(rockPosition*8.0),1.0-smoothstep(.2,1.0,footprint*8.0));
  rockRelief=coarse*.13+fine*.025;
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.42,.39,.33),.78)*(.65 + coarse*.42 + fine*.15);
}`);
    // Derivative bump mapping in view space; no displaced vertices or CAD distortion.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (rockEnabled > 0.5) {
  vec3 q0=dFdx(vViewPosition), q1=dFdy(vViewPosition);
  vec3 r0=cross(q1,normal), r1=cross(normal,q0);
  float determinant=dot(q0,r0);
  vec3 gradient=sign(determinant)*(dFdx(rockRelief)*r0+dFdy(rockRelief)*r1);
  normal=normalize(abs(determinant)*normal+gradient);
}`);
  };
  material.customProgramCacheKey = () => 'mine-rock-v1';
  return material;
}
