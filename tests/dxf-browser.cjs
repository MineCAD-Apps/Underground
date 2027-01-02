const {chromium}=require(process.env.MINECAD_PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const fixture=require('./dxf-fixture.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),cube=x=>{const p=[[x,2960000,1890],[x+20,2960000,1890],[x+20,2960020,1890],[x,2960020,1890],[x,2960000,1910],[x+20,2960000,1910],[x+20,2960020,1910],[x,2960020,1910]],f=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];return 'solid fixture\n'+f.map(face=>'facet normal 0 0 1\nouter loop\n'+face.map(i=>'vertex '+p[i].join(' ')).join('\n')+'\nendloop\nendfacet').join('\n')+'\nendsolid';};
 let writes=0;
 const server=http.createServer((req,res)=>{
  if(req.method!=='GET')writes++;
  const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let data;
  if(url==='/zones.json')data={zones:['Prueba','Otra']};
  if(url.endsWith('/models.json'))data={models:['topo.stl'],planMensual:[]};
  if(url.endsWith('/topo.stl'))return res.end(cube(url.startsWith('/Otra/')?428000:426000));
  if(data){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(data));}
  const target=path.resolve(root,'.'+(url==='/'?'/index.html':url));if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.mjs':'text/javascript','.json':'application/json'})[path.extname(target)]||'application/octet-stream');fs.createReadStream(target).pipe(res);
 });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:950},serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
  await page.route('**/vendor/three.min.js',route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8')+'\n;(()=>{const R=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){const r=new R(...args),draw=r.render;r.render=function(scene,camera){window.__dxf=[];scene.traverse(o=>{if(o.userData.dxf){let visible=true;for(let p=o;p;p=p.parent)visible&&=p.visible;window.__dxf.push({...o.userData.dxf,visible,color:o.material.color.getHex(),opacity:o.material.opacity,points:Array.from(o.geometry.attributes.position.array).slice(0,6),offset:o.position.toArray()});}});window.__dxfCamera={position:camera.position.toArray(),top:camera.top,zoom:camera.zoom};return draw.call(this,scene,camera);};return r;};THREE.WebGLRenderer.prototype=R.prototype;})();'}));
  await page.addInitScript(()=>{window.__dxfPrint=[];window.addEventListener('message',event=>{if(event.data?.type==='minecad-print-message'&&['model-begin','topography-lines'].includes(event.data.data.type))window.__dxfPrint.push(event.data.data);});});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.waitForFunction(()=>document.getElementById('loading-overlay').classList.contains('hidden'));
  const tree=page.locator('#dxf-imports');await tree.evaluate(e=>e.open=true);await page.locator('#dxf-import').waitFor({state:'visible'});assert.equal(await page.locator('#dxf-import').isDisabled(),false);
  assert.equal(await tree.locator('select').count(),0);
  await page.waitForFunction(()=>window.__dxfCamera);const camera=await page.evaluate(()=>__dxfCamera);
  await page.locator('#dxf-file').setInputFiles({name:'Información.dxf',mimeType:'application/dxf',buffer:Buffer.from(fixture.basic())});
  await page.waitForFunction(()=>document.getElementById('dxf-status').textContent.includes('importadas'));
  await page.waitForFunction(()=>window.__dxf?.length===4);
  assert.match(await tree.textContent(),/3DSOLID/);assert.equal(await page.locator('#stat-models').textContent(),'1');
  const imported=await page.evaluate(()=>__dxf),route=imported.find(o=>o.layer==='Ruta');assert.equal(route.color,0x3388ee);
  await tree.getByLabel('Rellenar áreas de Información.dxf').uncheck();await page.waitForFunction(()=>__dxf.filter(o=>o.primitive==='areas').every(o=>!o.visible));await tree.getByLabel('Rellenar áreas de Información.dxf').check();
  // Base cube is centred at CAD (426010,2960010,1900); imported route starts 10 m west.
  assert(Math.abs(route.points[0]+10)<1e-5);assert(Math.abs(route.points[3])<1e-5);assert(Math.abs(route.points[2]-10)<1e-5);
  assert.deepEqual(await page.evaluate(()=>__dxfCamera),camera);
  await tree.getByLabel('Mostrar layer Ruta',{exact:true}).uncheck();await page.waitForFunction(()=>__dxf.find(o=>o.layer==='Ruta').visible===false);
  await tree.getByLabel('Mostrar layer Ruta',{exact:true}).check();
  await tree.getByLabel('Color de Ruta',{exact:true}).evaluate(input=>{input.value='#ff00ff';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await tree.getByLabel('Opacidad de Ruta',{exact:true}).evaluate(input=>{input.value='50';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>__dxf.find(o=>o.layer==='Ruta').color===0xff00ff&&__dxf.find(o=>o.layer==='Ruta').opacity===.5);
  await page.getByText('Otra',{exact:true}).click();await page.waitForFunction(()=>document.getElementById('loading-overlay').classList.contains('hidden'));assert.equal(await tree.locator('.dxf-file').count(),0);await page.waitForFunction(()=>__dxf.every(o=>!o.visible));
  await page.getByText('Prueba',{exact:true}).click();await page.waitForFunction(()=>document.getElementById('loading-overlay').classList.contains('hidden'));assert.equal(await tree.locator('.dxf-file').count(),1);await page.waitForFunction(()=>__dxf.some(o=>o.visible&&o.layer==='Ruta'&&o.color===0xff00ff));
  await page.click('#btn-prepare-print');const frame=await(await page.waitForSelector('#print-workspace')).contentFrame();
  await frame.waitForFunction(()=>__dxfPrint.some(m=>m.type==='model-begin'&&m.kind==='dxf')&&__dxfPrint.some(m=>m.type==='topography-lines'&&m.lines.some(l=>l.layer.includes('Información.dxf'))));
  await frame.click('#data');await frame.fill('#data-company','Prueba DXF');await frame.fill('#data-mine','Prueba');await frame.locator('#plan-data-form button[type=submit]').click();await frame.click('#export-pdf');await frame.waitForFunction(()=>!document.getElementById('pdf-preview-download').disabled);assert.equal(await frame.locator('#pdf-preview-pages').textContent(),'1 / 1');
  await frame.click('#pdf-preview-back');await frame.click('#close-print');await page.locator('#print-workspace').waitFor({state:'hidden'});
  await tree.getByRole('button',{name:'Retirar archivo Información.dxf'}).click();await page.waitForFunction(()=>__dxf.length===0);
  await page.locator('#dxf-file').setInputFiles({name:'No es DXF.dxf',mimeType:'application/dxf',buffer:Buffer.from('bad file')});await page.waitForFunction(()=>document.getElementById('dxf-status').textContent.includes('DXF de texto inválido'));assert.equal(await tree.locator('.dxf-file').count(),0);
  assert.equal(writes,0);assert.deepEqual(errors,[]);
  console.log('PASS browser: local DXF worker import, unchanged WCS/metre scale and camera, layers/color/opacity, mine isolation, print/PDF, removal and invalid-file diagnostics; no uploads');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exit(1)});
