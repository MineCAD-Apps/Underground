export function projectedRectangle(THREE, box, camera, width, height) {
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  const p = new THREE.Vector3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    p.set(x, y, z).project(camera);
    left = Math.min(left, (p.x + 1) * width / 2); right = Math.max(right, (p.x + 1) * width / 2);
    bottom = Math.min(bottom, (p.y + 1) * height / 2); top = Math.max(top, (p.y + 1) * height / 2);
  }
  const x = Math.max(0, Math.floor(left) - 3), y = Math.max(0, Math.floor(bottom) - 3);
  return { x, y, width: Math.max(0, Math.min(width, Math.ceil(right) + 3) - x), height: Math.max(0, Math.min(height, Math.ceil(top) + 3) - y) };
}

// Each solid is rasterized to its own union mask. Internal mesh edges never enter the image.
// Masks remain separate so one solid cannot erase the silhouette of another at a different Z.
export function createSilhouetteRenderer(THREE, canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setPixelRatio(1); renderer.autoClear = false;
  const options = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false };
  const mask = new THREE.WebGLRenderTarget(1, 1, options), output = new THREE.WebGLRenderTarget(1, 1, options);
  // Linear reduction averages the supersampled border into the final display pixels.
  output.texture.minFilter = THREE.LinearFilter; output.texture.magFilter = THREE.LinearFilter;
  mask.texture.generateMipmaps = false; output.texture.generateMipmaps = false;
  const maskScene = new THREE.Scene();
  const maskMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const placeholder = new THREE.BufferGeometry();
  const mesh = new THREE.Mesh(placeholder, maskMaterial); mesh.frustumCulled = false; maskScene.add(mesh);
  const quadScene = new THREE.Scene(), quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.PlaneGeometry(2, 2);
  const edge = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { image: { value: mask.texture }, texel: { value: new THREE.Vector2(1, 1) }, color: { value: new THREE.Color() }, dashed: { value: false }, pixelScale: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: `uniform sampler2D image; uniform vec2 texel; uniform vec3 color; uniform bool dashed; uniform float pixelScale; varying vec2 vUv;
      void main(){
        float center=texture2D(image,vUv).r;
        if(center<0.5) discard;
        float inside=1.0;
        for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){
          inside=min(inside,texture2D(image,vUv+vec2(float(x),float(y))*texel).r);
        }
        float border=center*(1.0-inside);
        if(border<0.01) discard;
        if(dashed){
          vec2 gradient=vec2(texture2D(image,vUv+vec2(texel.x,0.0)).r-texture2D(image,vUv-vec2(texel.x,0.0)).r,texture2D(image,vUv+vec2(0.0,texel.y)).r-texture2D(image,vUv-vec2(0.0,texel.y)).r);
          vec2 tangent=length(gradient)>0.01?normalize(vec2(-gradient.y,gradient.x)):vec2(1.0,0.0);
          if(mod(dot(gl_FragCoord.xy,tangent)/pixelScale,9.0)>5.0)discard;
        }
        gl_FragColor=vec4(color,border);
      }`
  });
  const present = new THREE.MeshBasicMaterial({ map: output.texture, transparent: true, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(plane, edge); quad.frustumCulled = false; quadScene.add(quad);
  let width = 1, height = 1, renderWidth = 1, renderHeight = 1;
  function allocate(quality) {
    const limit = renderer.capabilities?.maxTextureSize || 8192;
    const scale = Math.min(quality, limit / width, limit / height);
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (w !== renderWidth || h !== renderHeight) {
      renderWidth = w; renderHeight = h; mask.setSize(w, h); output.setSize(w, h);
    }
    // Border width is one display pixel at both 1x and 2x sampling resolutions.
    edge.uniforms.texel.value.set(1 / width, 1 / height);
  }
  return {
    resize(w, h) {
      width = Math.max(1, Math.round(w)); height = Math.max(1, Math.round(h));
      renderer.setSize(width, height, false);
    },
    draw(models, camera, background, quality = 2, volumeScene = null) {
      allocate(quality);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      renderer.setRenderTarget(output); renderer.setViewport(0, 0, renderWidth, renderHeight); renderer.setScissorTest(false);
      renderer.setClearColor(background ?? 0, background === null ? 0 : 1); renderer.clear();
      if (volumeScene) renderer.render(volumeScene, camera);
      for (const model of models) {
        if (!model.visible) continue;
        const rect = projectedRectangle(THREE, model.geometry.boundingBox, camera, renderWidth, renderHeight);
        if (!rect.width || !rect.height) continue;
        renderer.setRenderTarget(mask); renderer.setViewport(0, 0, renderWidth, renderHeight); renderer.setScissorTest(false);
        renderer.setClearColor(0x000000, 0); renderer.clear();
        renderer.setScissor(rect.x, rect.y, rect.width, rect.height); renderer.setScissorTest(true);
        mesh.geometry = model.geometry; renderer.render(maskScene, camera);
        renderer.setRenderTarget(output); renderer.setViewport(0, 0, renderWidth, renderHeight);
        renderer.setScissor(rect.x, rect.y, rect.width, rect.height); renderer.setScissorTest(true);
        edge.uniforms.color.value.setHex(model.color); edge.uniforms.dashed.value = !!model.dashed; edge.uniforms.pixelScale.value = renderWidth / width; quad.material = edge;
        renderer.render(quadScene, quadCamera);
      }
      renderer.setRenderTarget(null); renderer.setScissorTest(false); renderer.setViewport(0, 0, width, height);
      renderer.setClearColor(background ?? 0, background === null ? 0 : 1); renderer.clear();
      quad.material = present; renderer.render(quadScene, quadCamera);
      // Do not retain a reference to a solid which could be disposed during the next refresh.
      mesh.geometry = placeholder;
    },
    dispose() {
      mask.dispose(); output.dispose(); maskMaterial.dispose(); placeholder.dispose(); edge.dispose(); present.dispose(); plane.dispose(); renderer.dispose();
    }
  };
}
