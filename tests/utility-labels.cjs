const {chromium}=require(process.env.MINECAD_PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const fixture=`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#101824;color:white}#canvas-container{position:relative;width:100vw;height:80vh}canvas{width:100%;height:100%}#network-controls{height:20vh;overflow:auto}.network-label-selected{outline:2px solid white}</style></head><body><div id="canvas-container"><canvas></canvas></div><div id="network-controls"><button id="utility-bombeo">Bombeo</button><button id="utility-instalacion-electrica">Eléctrica</button><button id="utility-rutas-acarreo">Acarreo</button><p id="network-status"></p></div><script src="/vendor/three.min.js"></script><script src="/vendor/LineSegmentsGeometry.js"></script><script src="/vendor/LineMaterial.js"></script><script src="/vendor/LineSegments2.js"></script><script type="module">
import {createUtilityLayers} from '/utility-layers.js';
const group=new THREE.Group(),camera=new THREE.OrthographicCamera(-20,20,20,-20,.1,100);camera.position.set(0,0,50);camera.lookAt(0,0,0);group.updateMatrixWorld(true);
window.zone={path:'Santa-María/'};window.interactions=0;window.canvasClicks=0;document.getElementById('canvas-container').onclick=()=>window.canvasClicks++;
window.api=createUtilityLayers(THREE,group,new THREE.Matrix4(),()=>{},()=>true,()=>window.interactions++);window.group=group;
api.setZone(zone,new THREE.Vector3());api.setViewport(innerWidth,innerHeight*.8);
function frame(t){api.update(t,camera);requestAnimationFrame(frame)}requestAnimationFrame(frame);window.ready=true;
</script></body></html>`;
const data={obras:[{vertices:[[-10,-5,0],[-7,-5,4],[-7,7,4]]},{vertices:[[12,-8,0],[12,8,0]]}],etiquetas:[{texto:'Pileta',posicion:[-10,-5,-1]},{texto:'Bomba',posicion:[-6,7,4]},{texto:'Sin conexión',posicion:[12,8,0]}]};
const server=http.createServer((req,res)=>{const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(url==='/fixture'){res.setHeader('Content-Type','text/html');return res.end(fixture)}if(url.endsWith('.json')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(data))}const file=path.resolve(root,'.'+url);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(file))});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE});
 try{
  for(const mobile of [false,true]){
   const context=await browser.newContext({viewport:mobile?{width:430,height:850}:{width:1200,height:850},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');await page.waitForFunction(()=>window.ready);
   await page.click('#utility-bombeo');const labels=page.locator('.network-label[data-service="bombeo"]');await labels.first().waitFor({state:'visible'});
   const original=await labels.first().boundingBox();
   const source=await page.locator('#network-labels svg g').first().locator('circle').evaluate(el=>({x:Number(el.getAttribute('cx')),y:Number(el.getAttribute('cy'))}));
   assert(!(source.x>original.x&&source.x<original.x+original.width&&source.y>original.y&&source.y<original.y+original.height),'Callout must leave its insertion point visible');
   assert.equal(await labels.first().evaluate(el=>getComputedStyle(el).transform),mobile?'matrix(0.6, 0, 0, 0.6, 0, 0)':'matrix(1, 0, 0, 1, 0, 0)');
   if(mobile){await labels.nth(0).tap();await labels.nth(1).tap();}else{await labels.nth(0).click();await labels.nth(1).click();}
   await page.waitForFunction(()=>document.getElementById('network-distance-value').textContent==='17.0 m');
   assert.equal(await page.evaluate(()=>window.canvasClicks),0,'Label clicks must not reach the existing measurement tool');
   const before=await labels.first().boundingBox(),x=before.x+before.width/2,y=before.y+before.height/2;
   if(mobile){const cdp=await context.newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+40,y:y+65}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
   else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+90,y+65,{steps:6});await page.mouse.up();}
   await page.waitForTimeout(70);const after=await labels.first().boundingBox();assert(after.y>before.y+50,'Drag must move label with mouse and touch');
   assert.equal(await page.locator('#network-distance-value').textContent(),'17.0 m','Dragging cannot alter route endpoints');
   assert(await page.evaluate(()=>localStorage.getItem('minecad-service-labels:Santa-María/:bombeo')));
   await page.reload();await page.waitForFunction(()=>window.ready);await page.click('#utility-bombeo');await labels.first().waitFor({state:'visible'});await page.waitForTimeout(30);
   const restored=await labels.first().boundingBox();assert(Math.abs(restored.y-after.y)<1,'Remember label offsets on reload');
   await page.evaluate(()=>document.getElementById('network-distances').open=true);await page.selectOption('#network-distance-from','0');await page.selectOption('#network-distance-to','2');
   assert.match(await page.locator('#network-distance-detail').textContent(),/desconectados/);assert.equal(await page.locator('#network-distance-value').textContent(),'');
   await page.evaluate(()=>{window.other={path:'Unificacion/'};api.setZone(other,new THREE.Vector3())});await page.click('#utility-bombeo');await labels.first().waitFor({state:'visible'});await page.waitForTimeout(30);
   assert(Math.abs((await labels.first().boundingBox()).y-original.y)<1,'Do not share moved labels between mines');
   await page.evaluate(()=>api.setZone(zone,new THREE.Vector3()));await page.waitForTimeout(30);assert(Math.abs((await labels.first().boundingBox()).y-after.y)<1);
   await page.locator('#network-label-reset').click();await page.waitForTimeout(30);assert(Math.abs((await labels.first().boundingBox()).y-original.y)<1);
   await page.click('#utility-instalacion-electrica');await page.evaluate(()=>document.getElementById('network-distances').open=true);await page.selectOption('#network-distance-service','instalacion-electrica');await page.selectOption('#network-distance-from','0');await page.selectOption('#network-distance-to','1');assert.equal(await page.locator('#network-distance-value').textContent(),'17.0 m');
   assert.deepEqual(errors,[]);await context.close();console.log('PASS: etiquetas, arrastre, persistencia y medición '+(mobile?'celular':'PC'));
  }
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
