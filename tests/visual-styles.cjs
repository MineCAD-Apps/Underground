const { chromium } = require(process.env.MINECAD_PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),name=pathname==='/'?'/index.html':pathname,file=path.resolve(root,'.'+name);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',name.endsWith('.html')?'text/html':name.endsWith('.js')?'text/javascript':name.endsWith('.json')?'application/json':'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{
 const page=await browser.newPage({viewport:{width:1100,height:700}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/Shader|VALIDATE|program/i.test(m.text()))errors.push(m.text());});
 await page.addInitScript(force=>{window.__forceGL1=force;},Boolean(process.env.MINECAD_WEBGL1));
 const url='http://127.0.0.1:'+server.address().port;await page.goto(url+'/manifest.json');await page.addScriptTag({url:url+'/vendor/three.min.js'});
 await page.evaluate(async()=>{
 const {createRockMaterial,setRockStyle}=await import('/rock-material.js'),{createRockOcclusion}=await import('/rock-occlusion.js');
 const buffer=await(await fetch('/Santa-Mar%C3%ADa/Frente-SM-1912-122.stl')).arrayBuffer(),raw=new DataView(buffer),count=raw.getUint32(80,true),p=[],n=[];
 for(let i=0;i<count;i++)for(let j=0;j<3;j++)for(let a=0;a<3;a++){p.push(raw.getFloat32(84+i*50+12+j*12+a*4,true));n.push(raw.getFloat32(84+i*50+a*4,true));}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));geometry.rotateX(-Math.PI/2);geometry.center();geometry.computeBoundingBox();
 const original=Array.from(geometry.attributes.position.array),normals=Array.from(geometry.attributes.normal.array);
 document.body.innerHTML='';document.body.style.cssText='margin:0;background:#0d1117';
 const scene=new THREE.Scene(),mesh=new THREE.Mesh(geometry,createRockMaterial(THREE,{color:0x62bb46,side:THREE.DoubleSide}));scene.add(mesh);
 scene.add(new THREE.AmbientLight(0xffffff,.65));const key=new THREE.DirectionalLight(0xfff0d9,.9);key.position.set(10,30,20);scene.add(key);const fill=new THREE.HemisphereLight(0xcbd8e8,0x342d24,.4);scene.add(fill);
 const bounds=geometry.boundingBox.getSize(new THREE.Vector3()),camera=new THREE.OrthographicCamera(-38,38,24,-24,.1,1000);camera.position.set(8,28,42);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
 const canvas=document.createElement('canvas'),context=canvas.getContext(window.__forceGL1?'webgl':'webgl2',{antialias:true,preserveDrawingBuffer:true});
 const renderer=new THREE.WebGLRenderer({canvas,context,antialias:true,preserveDrawingBuffer:true});renderer.setSize(1100,700);renderer.setClearColor(0x0d1117);document.body.append(renderer.domElement);const effects=createRockOcclusion(THREE,renderer);
 const setTarget=renderer.setRenderTarget;renderer.setRenderTarget=function(target){if(target&&!target.depthTexture)window.__lastAO=target;return setTarget.call(this,target);};
 window.__prototype={scene,mesh,camera,renderer,effects,createRockMaterial,setRockStyle,original,normals,triangles:count,reports:[]};
 });
 for(const style of ['cad','rock','rock-detail','holographic']){
  const report=await page.evaluate(style=>{const p=window.__prototype;p.setRockStyle(THREE,p.mesh.material,style);p.effects.render(p.scene,p.camera,style==='rock-detail');const gl=p.renderer.getContext(),pixel=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);const start=performance.now();for(let i=0;i<3;i++){p.effects.render(p.scene,p.camera,style==='rock-detail');gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);}const report={style,msPerFrame:(performance.now()-start)/3,triangles:p.triangles,webgl2:p.renderer.capabilities.isWebGL2,textures:p.renderer.info.memory.textures,ao:p.effects.active,geometryUnchanged:p.original.every((v,i)=>v===p.mesh.geometry.attributes.position.array[i])&&p.normals.every((v,i)=>v===p.mesh.geometry.attributes.normal.array[i]),uv:p.mesh.geometry.hasAttribute('uv')};if(style==='rock-detail'){const target=window.__lastAO,bytes=new Uint8Array(target.width*target.height*4);p.renderer.readRenderTargetPixels(target,0,0,target.width,target.height,bytes);let darkest=255;for(let i=0;i<bytes.length;i+=4)darkest=Math.min(darkest,bytes[i]);report.aoMinimum=darkest;report.aoWidth=target.width;}p.reports.push(report);return report;},style);
  assert(report.geometryUnchanged);assert(!report.uv);assert(report.msPerFrame>0);if(style==='rock-detail'){assert(report.aoMinimum<255,'SSAO must darken real concavities');assert.equal(report.aoWidth,550);}await page.screenshot({path:path.join(root,'tests/visual-'+style+'.png')});
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify(await page.evaluate(()=>window.__prototype.reports),null,2));
 const stress=await page.evaluate(()=>{const p=window.__prototype,refs=[];p.setRockStyle(THREE,p.mesh.material,'rock-detail');for(let i=1;i<32;i++){const m=new THREE.Mesh(p.mesh.geometry.clone(),p.createRockMaterial(THREE,{color:0x62bb46,side:THREE.DoubleSide}));m.position.x=i*.03;p.setRockStyle(THREE,m.material,'rock-detail');p.scene.add(m);refs.push(m);}p.renderer.info.autoReset=false;p.renderer.info.reset();p.effects.render(p.scene,p.camera,true);const calls=p.renderer.info.render.calls,uniqueMaps=new Set([p.mesh,...refs].map(m=>m.material.userData.visualUniforms.rockColor.value)).size;for(const m of refs){p.scene.remove(m);m.geometry.dispose();m.material.dispose();}p.effects.dispose();return {solids:32,calls,uniqueMaps};});
 assert.equal(stress.calls,34,'Detail renders each STL once plus two fullscreen passes');assert.equal(stress.uniqueMaps,1);console.log('MULTI_STL '+JSON.stringify(stress));
 await page.route('https://api.github.com/repos/MineCAD-Apps/Underground/contents/**',r=>r.fulfill({json:[]}));
 await page.route('**/vendor/three.min.js',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8')+`;(()=>{const R=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){if(window.__forceGL1){const canvas=document.createElement('canvas');args[0]={...args[0],canvas,context:canvas.getContext('webgl',{antialias:true})};}const renderer=new R(...args),render=renderer.render;renderer.render=function(scene,camera){const meshes=[];scene.traverse(o=>{if(o.isMesh&&o.material.userData.visualUniforms)meshes.push(o);});if(meshes.length)window.__liveMeshes=meshes;return render.call(this,scene,camera);};return renderer;};THREE.WebGLRenderer.prototype=R.prototype;})();`}));
 await page.goto(url+'/?zone=Santa-Mar%C3%ADa');
 await page.waitForFunction(()=>window.__liveMeshes?.length===21&&document.getElementById('loading-overlay').classList.contains('hidden'),{timeout:60000});
 const hashes=()=>page.evaluate(async()=>Promise.all(window.__liveMeshes.map(async m=>({uuid:m.geometry.uuid,hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',m.geometry.attributes.position.array))).join(',')}))));
 const before=await hashes();
 for(const style of ['rock','rock-detail','holographic','cad']){await page.selectOption('#visual-style',style);await page.waitForFunction(style=>window.__liveMeshes.every(m=>m.material.userData.visualStyle===style),style);assert.deepEqual(await hashes(),before);}
 await page.selectOption('#visual-style','rock-detail');await page.waitForFunction(()=>window.__liveMeshes.every(m=>m.material.userData.visualStyle==='rock-detail'));
 assert.equal(await page.evaluate(()=>new Set(window.__liveMeshes.map(m=>m.material.userData.visualUniforms.rockColor.value)).size),1);
 await page.selectOption('#section-mode','bank');await page.waitForFunction(()=>window.__liveMeshes.every(m=>m.material.userData.visualStyle==='cad'));
 await page.selectOption('#section-mode','off');await page.waitForFunction(()=>window.__liveMeshes.every(m=>m.material.userData.visualStyle==='rock-detail'));
 await page.setViewportSize({width:430,height:850});await page.waitForTimeout(150);
 assert.deepEqual(await hashes(),before);assert.deepEqual(errors,[]);console.log('PASS: 21 STL reales de Santa María, cuatro estilos, geometría idéntica, secciones y pantalla móvil.');
}finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
