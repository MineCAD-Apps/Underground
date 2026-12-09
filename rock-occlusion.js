// Optional half-resolution SSAO reuses the color pass depth buffer.
// No additional STL draw pass; fallback is the material's crevice AO.
export function createRockOcclusion(THREE, renderer) {
  const supported=renderer.capabilities.isWebGL2||renderer.extensions.has('WEBGL_depth_texture');
  const size=new THREE.Vector2(),quadScene=new THREE.Scene(),quadCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const vertex='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const uniforms={depth:{value:null},inverseProjection:{value:new THREE.Matrix4()},projection:{value:new THREE.Matrix4()},radius:{value:1.2}};
  const ao=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,extensions:{derivatives:true},uniforms,vertexShader:vertex,fragmentShader:`
precision highp float;
uniform sampler2D depth;uniform mat4 inverseProjection,projection;uniform float radius;varying vec2 vUv;
vec3 pointAt(vec2 uv){float d=texture2D(depth,uv).x;vec4 p=inverseProjection*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
void main(){
  float d=texture2D(depth,vUv).x;
  vec3 p=pointAt(vUv),normal=normalize(cross(dFdx(p),dFdy(p)));
  if(dot(normal,-p)<0.)normal=-normal;
  float sum=0.,weight=0.;
  vec4 projected=projection*vec4(p,1.);
  vec2 scale=abs(vec2(projection[0][0],projection[1][1]))*radius/max(abs(projected.w),.001)*.5;
  for(int i=0;i<8;i++){
    float angle=float(i)*2.39996323;
    vec2 uv=vUv+vec2(cos(angle),sin(angle))*scale*(.35+float(i)*.085);
    if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){
      float neighbor=texture2D(depth,uv).x;
      vec3 delta=pointAt(uv)-p;
      float dist=length(delta);
      float contribution=max(dot(normal,delta/max(dist,.0001))-.12,0.);
      float falloff=1.-smoothstep(radius*.2,radius*1.6,dist);
      sum+=contribution*falloff*step(neighbor,.999999);weight+=1.;
    }
  }
  float shade=1.-min(.45,sum/max(weight,1.)*1.5);
  if(d>.999999)shade=1.;
  gl_FragColor=vec4(vec3(shade),1.);
}`});
  const combine=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{color:{value:null},occlusion:{value:null},depth:{value:null},texel:{value:new THREE.Vector2()}},vertexShader:vertex,fragmentShader:`uniform sampler2D color,occlusion,depth;uniform vec2 texel;varying vec2 vUv;
float luminance(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){
 vec4 c=texture2D(color,vUv);
 vec3 left=texture2D(color,vUv-vec2(texel.x,0.)).rgb,right=texture2D(color,vUv+vec2(texel.x,0.)).rgb;
 vec3 above=texture2D(color,vUv-vec2(0.,texel.y)).rgb,below=texture2D(color,vUv+vec2(0.,texel.y)).rgb;
 float center=luminance(c.rgb),edge=max(max(abs(luminance(left)-center),abs(luminance(right)-center)),max(abs(luminance(above)-center),abs(luminance(below)-center)));
 vec3 softened=mix(c.rgb,(left+right+above+below+c.rgb*4.)/8.,smoothstep(.12,.35,edge)*.5);
 float ao=texture2D(depth,vUv).r>.999999?1.:texture2D(occlusion,vUv).r;
 gl_FragColor=vec4(softened*ao,c.a);
}`});
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),ao);quadScene.add(quad);
  let colorTarget=null,aoTarget=null,width=0,height=0,active=false;
  function release(){colorTarget?.dispose();aoTarget?.dispose();colorTarget=aoTarget=null;width=height=0;active=false;}
  return {
    get supported(){return supported;},get active(){return active;},suspend:release,
    render(scene,camera,enabled){
      if(!enabled||!supported){if(active)release();renderer.render(scene,camera);return;}
      renderer.getDrawingBufferSize(size);
      if(size.x!==width||size.y!==height){
        release();width=size.x;height=size.y;
        colorTarget=new THREE.WebGLRenderTarget(width,height,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
        colorTarget.depthTexture=new THREE.DepthTexture(width,height,THREE.UnsignedIntType);
        aoTarget=new THREE.WebGLRenderTarget(Math.max(1,Math.ceil(width/2)),Math.max(1,Math.ceil(height/2)),{depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
      }
      active=true;
      const target=renderer.getRenderTarget(),autoClear=renderer.autoClear;
      renderer.autoClear=true;
      renderer.setRenderTarget(colorTarget);renderer.render(scene,camera);
      uniforms.depth.value=colorTarget.depthTexture;uniforms.projection.value.copy(camera.projectionMatrix);uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
      quad.material=ao;renderer.setRenderTarget(aoTarget);renderer.render(quadScene,quadCamera);
      combine.uniforms.texel.value.set(1/width,1/height);combine.uniforms.depth.value=colorTarget.depthTexture;combine.uniforms.color.value=colorTarget.texture;combine.uniforms.occlusion.value=aoTarget.texture;
      quad.material=combine;renderer.setRenderTarget(target);renderer.render(quadScene,quadCamera);renderer.autoClear=autoClear;
    },
    dispose(){release();quad.geometry.dispose();ao.dispose();combine.dispose();}
  };
}
