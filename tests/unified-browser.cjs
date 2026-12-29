const {chromium}=require(process.env.MINECAD_PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {pathToFileURL}=require('node:url'),fixture=require('./unified-fixture.cjs');
(async()=>{
 const root=path.resolve(__dirname,'..'),{MineCADCore:C,MineCADBinary:B}=await import('../minecad-core.js'),{createMonthlyPlanDocument}=await import('../print/monthly-plan-package.js');
 const password='Unified synthetic MineCAD only!',document=fixture();
 const month=period=>createMonthlyPlanDocument({filename:'Plan.xlsx',format:'flexible',days:[],weeks:[{month:Number(period.slice(5)),yearOffset:0,startDay:1,endDay:7,advances:[{name:'Rampa',metres:15}]}]},period);
 const monthly={};for(const period of ['2026-12','2027-01'])monthly[period]=(await C.pack(new TextEncoder().encode(JSON.stringify(month(period))),{password,representation:'json'})).data;
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});let server;
 try{
  const context=await browser.newContext({serviceWorkers:'block'}),encoder=await context.newPage(),errors=[];encoder.on('pageerror',e=>errors.push(e.message));
  await context.route(/^https?:/,route=>route.abort());
  await encoder.goto(pathToFileURL(path.join(root,'exportadores/MineCAD_Encoder_Local.html')).href);
  await encoder.locator('#pick').setInputFiles({name:'mina.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(document))});
  await encoder.fill('#password',password);await encoder.fill('#confirm',password);await encoder.click('#run');
  await encoder.waitForFunction(()=>document.getElementById('state').textContent.includes('Proceso terminado.'));
  assert.match(await encoder.locator('#state').textContent(),/1 correctos, 0 errores/);
  assert.match(await encoder.locator('#results').textContent(),/Paquete mina/);
  const promise=encoder.waitForEvent('download');await encoder.locator('a.download').click();const downloaded=await promise,bytes=fs.readFileSync(await downloaded.path());
  const opened=await C.unpack(bytes,password);assert.deepEqual(B.decode(opened.data.buffer).designs,document.designs);
  await context.unroute(/^https?:/);let packageReads=0,externalDesignReads=0;
  server=http.createServer((req,res)=>{
   const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let json;
   if(url==='/zones.json')json={zones:['Prueba']};
   if(url==='/Prueba/models.json')json={models:['mina.mcd'],planMensual:['plan_mensual_2026-12.mcd','plan_mensual_2027-01.mcd'],planAnual:'annual.xlsx'};
   if(url==='/Prueba/mina.mcd'){packageReads++;return res.end(bytes);}
   const period=url.match(/plan_mensual_(\d{4}-\d{2})\.mcd$/)?.[1];if(period&&monthly[period])return res.end(monthly[period]);
   if(/Proy_Diseno/.test(url)){externalDesignReads++;res.statusCode=404;return res.end();}
   if(url.endsWith('/annual.xlsx'))return res.end('fixture');
   if(json){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(json));}
   const target=path.resolve(root,'.'+(url==='/'?'/index.html':url));if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.statusCode=404;return res.end();}
   res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream');fs.createReadStream(target).pipe(res);
  });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const page=await context.newPage({viewport:{width:1500,height:950}});page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://api.github.com/**',route=>route.fulfill({json:[]}));
  await page.route('**/print/xlsx-reader.js*',route=>route.fulfill({contentType:'text/javascript',body:'export async function readMiningWorkbook(file){if(file.name!=="annual.xlsx")throw Error("Unexpected workbook");return {activities:[{id:"R",name:"Rampa",unit:"m",type:"R",start:"2026-12-01",end:"2026-12-10",quantity:100}],days:[{id:"R",name:"Rampa",date:"2026-12-01",metres:100}]};}'}));
  await page.route('**/weekly-plan-layer.js*',route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'weekly-plan-layer.js'),'utf8').replace(/\r\n/g,'\n').replace('  return {\n    tree, exportState:state,','  window.__unifiedState=state;\n  return {\n    tree, exportState:state,')}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/');const dialog=page.locator('.mcd-dialog');await dialog.waitFor();await dialog.locator('[name=password]').fill(password);await dialog.getByRole('button',{name:'Desbloquear'}).click();
  await page.waitForFunction(()=>window.__unifiedState?.().plans.length===2);
  assert.deepEqual(await page.evaluate(()=>__unifiedState().plans.map(p=>[p.period,p.plan.shown,p.designLines[0].points[0][0]])),[['2026-12',15,426000],['2027-01',15,426020]]);
  await page.waitForFunction(()=>document.querySelector('.annual-status')?.textContent.includes('1 listas'));
  assert.equal(await page.locator('.annual-gantt').isDisabled(),false);
  assert.equal(packageReads,1);assert.equal(externalDesignReads,0);
  await page.locator('#production-tree>summary').click({position:{x:40,y:12}});await page.locator('#production-tree .plan-year[data-year="2026"]>summary').click();
  await page.locator('#production-tree [data-period="2026-12"] [data-control="enabled"]').check();
  await page.click('#btn-prepare-print');const frame=await(await page.waitForSelector('#print-workspace')).contentFrame();await frame.waitForFunction(()=>document.getElementById('mining-badge').textContent.includes('diciembre de 2026'));
  assert.deepEqual(errors,[]);
  console.log('PASS offline unified Encoder, single MCD geometry/design load, monthly volumes, annual project/Gantt and print synchronization; no external design downloads');
 }finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exit(1)});
