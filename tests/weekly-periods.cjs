const {chromium}=require(process.env.MINECAD_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
(async()=>{
 const root=path.resolve(__dirname,'..'),{MineCADCore:C}=await import('../minecad-core.js');
 const line=x=>({nombre:'Frente 1',ancho:3,alto:3,vertices:[[x,0,1900],[x+20,0,1900]]});
 const data={format:'MineCAD.DesignPeriods',version:2,coordenadas:'WCS',unidades:'m',meses:{'2026-12':{lineas:[line(10)]},'2027-12':{lineas:[line(30)]}}};
 const password='Synthetic Monthly MineCAD!',packed=(await C.pack(new TextEncoder().encode(JSON.stringify(data)),{password,representation:'json'})).data;
 const server=http.createServer((req,res)=>{
  const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(url==='/harness.html'){res.setHeader('Content-Type','text/html');return res.end('<script src="/vendor/three.min.js"></script><div id="model-list"></div><div id="view"></div>');}
  if(url.endsWith('.xlsx'))return res.end(fs.readFileSync(path.join(root,'Santa-María/plan_mensual_2026-12.xlsx')));
  if(url.endsWith('.mcd'))return res.end(Buffer.from(packed));
  if(url==='/Mina/Proy_Diseno_Semanal.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(data));}
  const target=path.resolve(root,'.'+url);if(!target.startsWith(root+path.sep)||!fs.existsSync(target)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css'})[path.extname(target)]||'application/octet-stream');fs.createReadStream(target).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
  const page=await browser.newPage({serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const origin='http://127.0.0.1:'+server.address().port;
  await page.goto(origin+'/exportadores/cifrar-diseno.html');
  await page.locator('#file').setInputFiles({name:'Proy_Diseno_Semanal.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.waitForFunction(()=>!document.querySelector('#save').disabled);
  assert.match(await page.locator('#status').textContent(),/2027-12: 1/);
  const downloadPromise=page.waitForEvent('download');await page.click('#save');
  await page.locator('input[name=password]').fill(password);await page.locator('button[value=unlock]').click();
  const download=await downloadPromise;assert.equal(download.suggestedFilename(),'Proy_Diseno_Semanal.mcd');
  const opened=await C.unpack(fs.readFileSync(await download.path()),password);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(opened.data)),data);
  await page.route('https://api.github.com/**',route=>route.fulfill({json:[]}));
  await page.goto(origin+'/harness.html');
  await page.evaluate(async()=>{
   const {createWeeklyPlanLayer}=await import('/weekly-plan-layer.js');
   window.layer=createWeeklyPlanLayer({THREE,container:document.querySelector('#view'),sceneGroup:new THREE.Group(),cadToScene:new THREE.Matrix4(),onChange(){}});
   layer.mount();layer.setZone({path:'./Mina/',planDiseno:'Proy_Diseno_Semanal.json',planMensual:['plan_mensual_2026-12.xlsx','plan_mensual_2027-12.xlsx']},new THREE.Vector3());
  });
  await page.waitForFunction(()=>layer.exportState().plans.filter(p=>p.period.endsWith('-12')).length===2);
  assert.deepEqual(await page.evaluate(()=>layer.exportState().plans.filter(p=>p.period.endsWith('-12')).map(p=>[p.period,p.designLines[0].points[0][0]])),[['2026-12',10],['2027-12',30]]);
  assert.equal(await page.evaluate(()=>layer.exportState().plans.filter(p=>p.period.endsWith('-11')).every(p=>!p.available&&p.designLines.length===0)),true);
  await page.evaluate(()=>layer.setZone({path:'./Mina/',planDiseno:'Proy_Diseno_Semanal.mcd',embeddedDesigns:{weekly:{lineas:[{nombre:'Desactualizado',ancho:3,alto:3,vertices:[[999,0,1900],[1019,0,1900]]}]}},planMensual:['plan_mensual_2026-12.xlsx','plan_mensual_2027-12.xlsx']},new THREE.Vector3()));
  await page.locator('input[name=password]').fill(password);await page.locator('button[value=unlock]').click();
  await page.waitForFunction(()=>layer.exportState().plans.filter(p=>p.period.endsWith('-12')).length===2);
  assert.deepEqual(await page.evaluate(()=>layer.dashboardLines('2027-12-15')[0].points[0]),[30,0,1900]);
  assert.deepEqual(errors,[]);
  console.log('PASS browser: monthly JSON/MCD selection, dashboard source, authenticated publisher and downloaded MCD round trip');
 } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exit(1)});
