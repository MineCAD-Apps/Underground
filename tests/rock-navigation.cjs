const { chromium } = require(process.env.MINECAD_PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost'), pathname = decodeURIComponent(url.pathname), file = path.resolve(root, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file));
  } catch (e) { res.writeHead(500); res.end(e.message); }
});
function cubeStl() {
  const points = [[428790,2983990,1797],[428810,2983990,1797],[428810,2984010,1797],[428790,2984010,1797],[428790,2983990,1803],[428810,2983990,1803],[428810,2984010,1803],[428790,2984010,1800]];
  const faces = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  return 'solid test\n' + faces.map(f => { const [a,b,c]=f.map(i=>points[i]),u=b.map((v,i)=>v-a[i]),v=c.map((n,i)=>n-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n);return 'facet normal '+n.map(x=>x/length).join(' ')+'\nouter loop\n'+f.map(i=>'vertex '+points[i].join(' ')).join('\n')+'\nendloop\nendfacet';}).join('\n') + '\nendsolid';
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
  const page=await browser.newPage({viewport:{width:1400,height:850},serviceWorkers:'block'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/Shader|VALIDATE|program/i.test(m.text()))errors.push(m.text());});
  await page.route('**/models.json',r=>r.fulfill({json:{models:['synthetic.stl'],proyectos:[],geologia:[]}}));
  await page.route('**/proyectos_diseno.json',r=>r.fulfill({json:{lineas:[]}}));
  await page.route('**/bombeo.json',r=>r.fulfill({json:{obras:[{vertices:[[428795,2984000,1803],[428805,2984000,1800]]}]}}));
  await page.route('**/*.stl',r=>r.fulfill({body:cubeStl()}));
  await page.route('https://api.github.com/repos/MineCAD-Apps/Underground/contents/**',r=>r.fulfill({json:[]}));
  await page.route('**/vendor/three.min.js',r=>{
   const instrument=`;(()=>{const R=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){const self=new R(...args),render=self.render;self.render=function(scene,camera){const result=render.call(this,scene,camera);scene.traverse(o=>{if(o.isMesh&&o.material.userData.rockEnabled){window.__rock={mesh:o,group:o.parent,camera,renderer:self};}});return result;};return self;};THREE.WebGLRenderer.prototype=R.prototype;})();`;
   r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8')+instrument});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>window.__rock&&document.getElementById('loading-overlay').classList.contains('hidden'));
  await page.selectOption('#visual-style','rock');await page.waitForFunction(()=>window.__rock.mesh.material.userData.rockEnabled.value===1);
  assert(await page.evaluate(()=>window.__rock.mesh.material.isMeshStandardMaterial));
  await page.click('#btn-shadows');await page.waitForFunction(()=>window.__rock.renderer.shadowMap.enabled&&window.__rock.mesh.castShadow);
  await page.screenshot({path:path.join(root,'tests/rock-material.png')});
  // Zoom and middle-button pan, then orbit: the point at the camera target stays at screen center.
  const canvas=page.locator('#canvas-container>canvas'),b=await canvas.boundingBox(),x=b.x+b.width*.62,y=b.y+b.height*.45;
  await page.mouse.move(x,y);await page.mouse.wheel(0,-500);await page.waitForTimeout(100);
  await page.mouse.down({button:'middle'});await page.mouse.move(x+85,y+35,{steps:5});await page.mouse.up({button:'middle'});await page.waitForTimeout(100);
  // Preserve the actual view center through a small rotation by extracting the scene's fixed point.
  const before=await page.evaluate(()=>({matrix:window.__rock.group.matrixWorld.toArray(),camera:window.__rock.camera.position.toArray(),direction:new THREE.Vector3().set(0,0,-1).applyQuaternion(window.__rock.camera.quaternion).toArray()}));
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+40,y+20,{steps:6});await page.mouse.up();await page.waitForTimeout(100);
  const stable=await page.evaluate(before=>{const a=new THREE.Matrix4().fromArray(before.matrix),b=window.__rock.group.matrixWorld;const transform=b.clone().multiply(a.clone().invert());const pos=new THREE.Vector3(...before.camera),dir=new THREE.Vector3(...before.direction);const first=pos.clone().applyMatrix4(transform).sub(pos);const rotated=dir.clone().transformDirection(transform).sub(dir);const distance=-first.dot(rotated)/rotated.lengthSq();const target=pos.addScaledVector(dir,distance);return {error:target.clone().applyMatrix4(transform).distanceTo(target),distance};},before);
  assert(stable.distance>0&&stable.error<1e-5,'Orbit must fix a point on the center camera ray after zoom and pan');
  await page.click('#utility-bombeo');await page.waitForFunction(()=>window.__rock.mesh.material.opacity===.18&&window.__rock.mesh.material.userData.rockEnabled.value===0);
  assert.equal(await page.evaluate(()=>window.__rock.mesh.material.color.getHex()),0x248bd1);
  await page.click('#utility-bombeo');await page.waitForFunction(()=>window.__rock.mesh.material.userData.rockEnabled.value===1);
  await page.selectOption('#section-mode','bank');await page.waitForFunction(()=>window.__rock.mesh.material.userData.rockEnabled.value===0&&!window.__rock.renderer.shadowMap.enabled);
  await page.selectOption('#section-mode','off');await page.waitForFunction(()=>window.__rock.mesh.material.userData.rockEnabled.value===1);
  await page.selectOption('#visual-style','cad');await page.waitForFunction(()=>window.__rock.mesh.material.userData.rockEnabled.value===0);
  assert.equal(await page.locator('#visual-style option').count(),4);
  await page.selectOption('#visual-style','holographic');await page.waitForFunction(()=>window.__rock.mesh.material.opacity===.32);
  await page.selectOption('#visual-style','rock-detail');await page.waitForFunction(()=>window.__rock.mesh.material.userData.visualUniforms.rockDetail.value===1);
  await page.selectOption('#visual-style','cad');await page.waitForFunction(()=>window.__rock.mesh.material.opacity===1);
  await page.click('#btn-reset');await page.click('#btn-ortho');
  await canvas.evaluate(el=>{const r=el.getBoundingClientRect();for(let i=0;i<45;i++)el.dispatchEvent(new WheelEvent('wheel',{clientX:r.x+r.width/2,clientY:r.y+r.height/2,deltaY:-100,bubbles:true,cancelable:true}));});
  await page.waitForTimeout(150);
  const depth=await page.evaluate(()=>{const {mesh,camera}=window.__rock,p=mesh.geometry.getAttribute('position');let minimum=Infinity,maximum=-Infinity;for(let i=0;i<p.count;i++){const v=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).project(camera);minimum=Math.min(minimum,v.z);maximum=Math.max(maximum,v.z);}return {minimum,maximum,ortho:camera.isOrthographicCamera};});
  assert(depth.ortho&&depth.minimum>-1&&depth.maximum<1,'Maximum orthographic zoom must not clip any face in depth');
  assert.deepEqual(errors,[]);console.log('PASS: roca procedural, shader PBR, sombras, pivote automático y retorno a sección técnica.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
