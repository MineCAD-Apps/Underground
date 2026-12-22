const {chromium}=require(process.env.MINECAD_PLAYWRIGHT_MODULE||'playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(name==='/'?'/index.html':name));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end();}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
const points=[[0,0,0],[200,0,0],[200,200,0],[0,200,0],[0,0,30],[200,0,30],[200,200,30],[0,200,30]],faces=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
const stl='solid test\n'+faces.map(f=>'facet normal 0 0 1\nouter loop\n'+f.map(i=>'vertex '+points[i].join(' ')).join('\n')+'\nendloop\nendfacet').join('\n')+'\nendsolid';
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{
const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/Proy_Diseno_General.json',r=>r.fulfill({status:404,body:''}));
await page.route('**/*.xlsx',r=>r.fulfill({status:404,body:''}));
await page.route('**/superficie.json',r=>r.fulfill({status:404,body:''}));
await page.route('https://api.github.com/**',r=>r.fulfill({json:[]}));await page.route('**/models.json',r=>r.fulfill({json:{models:['synthetic.stl']}}));await page.route('**/synthetic.stl',r=>r.fulfill({body:stl}));
await page.route('**/vendor/three.min.js',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8')+`;(()=>{const R=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){const self=new R(...args),render=self.render;self.render=function(scene,camera){const result=render.call(this,scene,camera);if(self.domElement.parentElement?.id==='canvas-container'&&scene.children.some(o=>o.isAmbientLight))window.__sectionUiCamera={direction:camera.getWorldDirection(new THREE.Vector3()).toArray(),planes:self.clippingPlanes.length,constants:self.clippingPlanes.map(p=>p.constant),height:camera.top*2,aspect:self.domElement.clientWidth/self.domElement.clientHeight};if(self.domElement.parentElement?.id==='section-reference'&&scene.children.some(o=>o.isAmbientLight)){const v=new THREE.Vector3(0,-7.5,0).project(camera),r=self.domElement.getBoundingClientRect();window.__bankTarget={x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2};}return result};return self};THREE.WebGLRenderer.prototype=R.prototype})();`}));
await page.route('**/section-contours.js?*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'section-contours.js'),'utf8').replace('export function createSectionContours(','function originalContours(')+'\nexport function createSectionContours(...args){const api=originalContours(...args),render=api.render;api.render=function(camera,models,planes){window.__sectionContourPlanes=planes.length;return render.call(api,camera,models,planes);};return api;}'}));
await page.goto('http://127.0.0.1:'+server.address().port+'/?zone=Unificacion');await page.waitForFunction(()=>document.querySelector('#loading-overlay.hidden'));
assert(await page.getByRole('button',{name:'Seccionar',exact:true}).isVisible());assert.equal(await page.locator('#section-controls').isVisible(),false);assert.equal(await page.locator('#section-align,#section-highlight,#section-mode').count(),0);
const serviceBoxes=await page.locator('#network-controls>button').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().top));assert(serviceBoxes.every(y=>Math.abs(y-serviceBoxes[0])<1),'three utility buttons share a row');
if(process.env.MINECAD_TEST_OUTPUT)await page.screenshot({path:process.env.MINECAD_TEST_OUTPUT+'-vistas.png',fullPage:true});

async function assertExtent(mode){
 await page.click(mode==='planta'?'#btn-plan':'#btn-longitudinal');
 await page.waitForFunction(()=>Number.isFinite(window.__sectionUiCamera?.height));await page.waitForTimeout(80);
 const camera=await page.evaluate(()=>window.__sectionUiCamera),projected=200*(Math.cos(Math.PI/12)+Math.sin(Math.PI/12));
 const expected=Math.max(mode==='planta'?projected:30,projected/camera.aspect)*1.12;
 assert(Math.abs(camera.height-expected)<.01,mode+' fits projected bounds: '+JSON.stringify({camera,expected}));
 return camera.height;
}
for(const mode of ['planta','longitudinal']){
 const fitted=await assertExtent(mode),canvas=await page.locator('#canvas-container>canvas').boundingBox();
 await page.mouse.move(canvas.x+canvas.width/2,canvas.y+canvas.height/2);await page.mouse.wheel(0,500);await page.waitForTimeout(100);
 assert.notEqual(await page.evaluate(()=>window.__sectionUiCamera.height),fitted,'manual zoom changes scale');
 assert.equal(await assertExtent(mode),fitted,'pressing view again restores extent');
}
await page.setViewportSize({width:390,height:844});await page.click('#btn-tools-toggle');await assertExtent('planta');await assertExtent('longitudinal');
await page.setViewportSize({width:1440,height:900});

await page.getByRole('button',{name:'Seccionar',exact:true}).click();assert.equal(await page.locator('#viewer-view-controls').isVisible(),false);assert(await page.getByRole('button',{name:'Salir de seccionar',exact:true}).isVisible());
await page.waitForFunction(()=>window.__sectionUiCamera?.planes===2&&window.__sectionContourPlanes===2);assert.equal(await page.locator('#section-type-transverse').getAttribute('aria-pressed'),'true');
const initial=await page.evaluate(()=>window.__sectionUiCamera.direction);await page.fill('#section-azimuth','30');await page.waitForFunction(before=>window.__sectionUiCamera.direction.some((n,i)=>Math.abs(n-before[i])>.1),initial);
const rows=await page.locator('#section-controls').evaluate(root=>{const rect=id=>root.querySelector('#'+id).getBoundingClientRect();return {limits:[rect('section-front-distance').top,rect('section-back-distance').top],movement:[rect('section-step').bottom,rect('section-previous').bottom,rect('section-next').bottom]};});
assert(Math.abs(rows.limits[0]-rows.limits[1])<1);assert(rows.movement.every(y=>Math.abs(y-rows.movement[0])<1),'step and movement buttons share a row');
await page.fill('#section-step','2');const before=Number(await page.locator('#section-x').inputValue());await page.locator('#section-next').focus();await page.keyboard.press('Enter');const after=Number(await page.locator('#section-x').inputValue());assert(after>before);await page.locator('#section-previous').focus();await page.keyboard.press('Enter');assert(Math.abs(Number(await page.locator('#section-x').inputValue())-before)<.002);
await page.click('#section-pick');const reference=await page.locator('#section-reference').boundingBox();await page.mouse.click(reference.x+reference.width/2,reference.y+reference.height/2);await page.waitForFunction(()=>document.querySelector('#section-pick').getAttribute('aria-pressed')==='false');
await page.click('#section-type-bank');await page.waitForFunction(()=>Math.abs(window.__sectionUiCamera.direction[1]+1)<.001);assert.equal(await page.locator('#section-transverse').isVisible(),false);assert(await page.locator('#section-z').isVisible());
await page.fill('#section-z','15');const z=Number(await page.locator('#section-z').inputValue());await page.locator('#section-next').focus();await page.keyboard.press('Enter');assert.equal(Number(await page.locator('#section-z').inputValue()),z+2);

const xy=await page.locator('#section-x,#section-y').evaluateAll(inputs=>inputs.map(e=>e.value));
await page.click('#section-pick');
const empty=await page.locator('#section-reference canvas').boundingBox();await page.mouse.click(empty.x+5,empty.y+5);
assert.equal(await page.locator('#section-pick').getAttribute('aria-pressed'),'true','empty reference space does not set elevation');
const target=await page.evaluate(()=>window.__bankTarget);
await page.mouse.move(target.x,target.y);await page.mouse.down();await page.mouse.move(target.x+20,target.y);await page.mouse.up();
assert.equal(await page.locator('#section-pick').getAttribute('aria-pressed'),'true','drag is not a pick');
await page.mouse.click(target.x,target.y);await page.waitForFunction(()=>document.querySelector('#section-pick').getAttribute('aria-pressed')==='false');
assert(Math.abs(Number(await page.locator('#section-z').inputValue())-7.5)<.01,'longitudinal object pick sets CAD Z');
assert.deepEqual(await page.locator('#section-x,#section-y').evaluateAll(inputs=>inputs.map(e=>e.value)),xy,'bank pick retains XY');
await page.waitForTimeout(100);const planes=await page.evaluate(()=>window.__sectionUiCamera.constants);
await page.click('#section-next');assert.equal(Number(await page.locator('#section-z').inputValue()),9.5);
await page.waitForFunction(before=>window.__sectionUiCamera.constants.some((n,i)=>Math.abs(n-before[i])>1),planes);
await page.click('#section-previous');assert.equal(Number(await page.locator('#section-z').inputValue()),7.5);
await page.click('#section-pick');assert(await page.locator('#section-previous').isEnabled());
await page.click('#section-previous');assert.equal(Number(await page.locator('#section-z').inputValue()),5.5);assert.equal(await page.locator('#section-pick').getAttribute('aria-pressed'),'false');
const nextBox=await page.locator('#section-next').boundingBox();await page.mouse.move(nextBox.x+nextBox.width/2,nextBox.y+nextBox.height/2);await page.mouse.down();await page.waitForTimeout(570);await page.mouse.up();
const held=Number(await page.locator('#section-z').inputValue());assert(held>=9.5,'held button repeats bank movement');await page.waitForTimeout(200);assert.equal(Number(await page.locator('#section-z').inputValue()),held,'release stops movement');
await page.fill('#section-step','0');await page.click('#section-next');assert.equal(Number(await page.locator('#section-z').inputValue()),held,'invalid step cannot move bank');await page.fill('#section-step','2');

if(process.env.MINECAD_TEST_OUTPUT)await page.screenshot({path:process.env.MINECAD_TEST_OUTPUT+'-seccion.png',fullPage:true});
await page.click('#section-exit');await page.waitForFunction(()=>window.__sectionUiCamera.planes===0&&window.__sectionContourPlanes===0);assert(await page.locator('#viewer-view-controls').isVisible());assert.equal(await page.locator('#section-reference').isVisible(),false);
await page.setViewportSize({width:390,height:844});await page.click('#btn-tools-toggle');await page.click('#section-enter');await page.click('#section-type-transverse');assert(await page.locator('#section-controls').isVisible());assert.equal(await page.locator('#section-controls').evaluate(e=>e.scrollWidth>e.clientWidth),false);await page.click('#section-exit');assert(await page.locator('#viewer-view-controls').isVisible());
assert.deepEqual(errors,[]);console.log('PASS: plant/profile extent with viewport aspect and repeated reset on desktop/mobile, compact view/section modes, aligned input rows, automatic front orientation for both types and azimuth, always-on contours, object Z picking without XY changes, actual bank clipping displacement, repeated/keyboard movement, empty/drag rejection, exit cleanup and mobile panel.');
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
