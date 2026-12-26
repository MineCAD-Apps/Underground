const {chromium}=require(process.env.MINECAD_PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
(async()=>{
 const {MineCADCore:C}=await import('../minecad-core.js');
 const password='Colores sintéticos MineCAD 2026!',root=path.resolve(__dirname,'..');
 const cube=(id,layer,color,x)=>({id,layer,color,sourceACI:256,origin:[1000+x,2000,1800],vertices:[0,0,0,8,0,0,8,4,0,0,4,0,0,0,4,8,0,4,8,4,4,0,4,4],indices:[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]});
 const objects=[cube('A','Nivel color','#00BFFF',0),cube('B','Proy_Tunel','#FF00FF',8),cube('C','Geo_Veta','#FF9500',16),cube('D','Nivel sin color',undefined,24)];
 const pack=async values=>(await C.pack(new TextEncoder().encode(JSON.stringify({format:'MineCAD.Mesh',version:1,coordinateSystem:'WCS',vertexEncoding:'relativeXYZ',objects:values})),{password})).data;
 const original=await pack(objects),updated=await pack(objects.map(o=>o.id==='A'?{...o,color:'#BDAAFF'}:o));let revision=1;
 const legacy='solid t\nfacet normal 0 0 1\nouter loop\nvertex 1000 2000 1800\nvertex 1001 2000 1800\nvertex 1000 2001 1800\nendloop\nendfacet\nendsolid t';
 const server=http.createServer((req,res)=>{const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let data;
  if(url==='/zones.json')data={zones:['Mina A','Mina B']};
  if(url.endsWith('/models.json'))data={models:['geometria.mcd','legacy.stl'],planMensual:[]};
  if(url.endsWith('/geometria.mcd'))return res.end(Buffer.from(url.startsWith('/Mina A/')&&revision===2?updated:original));
  if(url.endsWith('/legacy.stl'))return res.end(legacy);
  if(url.endsWith('/bombeo.json'))data={obras:[{vertices:[[1001,2002,1802],[1007,2002,1802]]}],etiquetas:[]};
  if(data){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(data));}
  const f=path.resolve(root,'.'+(url==='/'?'/index.html':url));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.statusCode=404;return res.end();}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1400,height:900},serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
  await page.addInitScript(()=>{window.__printNative=[];window.addEventListener('message',e=>{if(e.data?.type==='minecad-print-message'&&e.data.data.type==='model-begin')window.__printNative.push(e.data.data);});});
  await page.route('**/vendor/three.min.js',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8')+';(()=>{const R=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){const self=new R(...args),render=self.render;self.render=function(scene,camera){if(self.domElement.parentElement?.id==="canvas-container"){const models=[];scene.traverse(o=>{if(o.isMesh&&o.material?.isMeshStandardMaterial)models.push({color:o.material.color.getHex(),opacity:o.material.opacity,visible:o.visible});});if(models.length)window.__cadColors=models;}return render.call(this,scene,camera);};return self;};THREE.WebGLRenderer.prototype=R.prototype;})();'}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.locator('.mcd-dialog').waitFor();await page.locator('[name=password]').fill(password);await page.locator('.mcd-dialog').getByRole('button',{name:'Desbloquear'}).click();
  await page.waitForFunction(()=>document.querySelector('#stat-models').textContent.trim()==='4'&&window.__cadColors?.some(m=>m.color===0x00bfff));
  const colors=()=>page.evaluate(()=>window.__cadColors.map(m=>m.color).sort((a,b)=>a-b));
  assert.deepEqual(await colors(),[0x00bfff,0xff00ff,0xff9500,0x62bb46,0x62bb46].sort((a,b)=>a-b));
  assert.equal(await page.evaluate(()=>window.__cadColors.find(m=>m.color===0xff00ff).opacity),.18);
  await page.click('#utility-bombeo');await page.waitForFunction(()=>window.__cadColors.filter(m=>m.color===0x248bd1&&m.opacity===.18).length===3);
  await page.click('#utility-bombeo');await page.waitForFunction(()=>window.__cadColors.some(m=>m.color===0x00bfff&&m.opacity===1));
  await page.click('#btn-prepare-print');const frame=await(await page.waitForSelector('#print-workspace')).contentFrame();await frame.waitForFunction(()=>window.__printNative?.length===5);
  const printed=await frame.evaluate(()=>window.__printNative.map(m=>({name:m.layer,color:m.color})));assert.equal(printed.find(m=>m.name==='Nivel color').color,0x00bfff);assert.equal(printed.find(m=>m.name==='Tunel').color,0xff00ff);assert.equal(printed.find(m=>m.name==='Veta').color,0xff9500);
  await frame.click('#close-print');await page.locator('#print-workspace').waitFor({state:'hidden'});revision=2;
  await page.locator('.zone-item').filter({hasText:'Mina B'}).click();await page.waitForFunction(()=>document.getElementById('loading-overlay').classList.contains('hidden'));
  await page.locator('.zone-item').filter({hasText:'Mina A'}).click();await page.waitForFunction(()=>window.__cadColors.some(m=>m.color===0xbdaaff));
  assert.deepEqual(errors,[]);console.log('PASS: RGB ByLayer en mallas MCD, proyectos transparentes, STL sin color, azul de servicios, restauración, impresión y actualización de color al cambiar de mina.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
