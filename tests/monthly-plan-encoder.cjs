const {chromium}=require(process.env.MINECAD_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {pathToFileURL}=require('node:url');
(async()=>{
 const root=path.resolve(__dirname,'..'),{MineCADCore:C}=await import('../minecad-core.js');
 const excel=fs.readFileSync(path.join(root,'Santa-María/plan_mensual_2026-12.xlsx')),password='Synthetic monthly encoder only!';
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 let server;
 try{
  const context=await browser.newContext({serviceWorkers:'block'}),encoder=await context.newPage(),errors=[];encoder.on('pageerror',e=>errors.push(e.message));
  // All offline HTML dependencies must be embedded; block network entirely.
  await context.route(/^https?:/,route=>route.abort());
  await encoder.goto(pathToFileURL(path.join(root,'exportadores/MineCAD_Encoder_Local.html')).href);
  const file={name:'Plan flexible mensual.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:excel};
  await encoder.locator('#pick').setInputFiles(file);await encoder.locator('#plan-period').fill('2026-12');
  await encoder.locator('#password').fill(password);await encoder.locator('#confirm').fill(password);await encoder.click('#run');
  await encoder.waitForFunction(()=>document.getElementById('state').textContent.includes('Proceso terminado.'));
  assert.match(await encoder.locator('#state').textContent(),/1 correctos, 0 errores/);
  const link=encoder.locator('a.download');assert.equal(await link.getAttribute('download'),'plan_mensual_2026-12.mcd');
  const downloadPromise=encoder.waitForEvent('download');await link.click();const download=await downloadPromise;
  const encrypted=fs.readFileSync(await download.path()),decoded=await C.unpack(encrypted,password),doc=JSON.parse(new TextDecoder().decode(decoded.data));
  const original=await encoder.evaluate(async base64=>{
   const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));return MineCADMonthly.readMiningWorkbook(new File([bytes],'Plan flexible mensual.xlsx'));
  },excel.toString('base64'));
  assert.deepEqual(doc.workbook,{...original,filename:'plan_mensual_2026-12.xlsx'});
  const {workbookMonths}=await import('../print/production-data.js');
  const months=workbookMonths(doc.workbook,doc.workbook.filename);
  const works=[...new Set(months.flatMap(m=>m.days.map(d=>d.name)))];
  const lines=works.map((name,i)=>({nombre:name,ancho:3,alto:3,vertices:[[426000,2960000+i*10,1900],[436000,2960000+i*10,1900]]}));
  const designs={format:'MineCAD.DesignPeriods',version:2,meses:Object.fromEntries(months.map(month=>[month.period,{lineas:lines}]))};
  await context.unroute(/^https?:/);
  let excelRequests=0;
  const stl='solid test\nfacet normal 0 0 1\nouter loop\nvertex 426000 2960000 1900\nvertex 426100 2960000 1900\nvertex 426000 2960100 1900\nendloop\nendfacet\nendsolid test';
  server=http.createServer((req,res)=>{
   const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let data;
   if(url==='/zones.json')data={zones:['Mina']};
   if(url==='/Mina/models.json')data={models:['topo.stl'],planMensual:'plan_mensual_2026-12.mcd'};
   if(url==='/Mina/topo.stl')return res.end(stl);
   if(url==='/Mina/plan_mensual_2026-12.mcd')return res.end(encrypted);
   if(url==='/Mina/plan_mensual_2026-12.xlsx'){excelRequests++;return res.end(excel);}
   if(url==='/Mina/Proy_Diseno_Semanal.json')data=designs;
   if(data){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(data));}
   const target=path.resolve(root,'.'+(url==='/'?'/index.html':url));
   if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.statusCode=404;return res.end();}
   res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream');fs.createReadStream(target).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const page=await context.newPage({viewport:{width:1500,height:950}});page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://api.github.com/**',route=>route.fulfill({json:[{type:'file',name:'plan_mensual_2026-12.xlsx'},{type:'file',name:'plan_mensual_2026-12.mcd'}]}));
  await page.route('**/weekly-plan-layer.js*',route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'weekly-plan-layer.js'),'utf8').replace(/\r\n/g,'\n').replace('  return {\n    tree, exportState:state,','  window.__monthlyState=state;\n  return {\n    tree, exportState:state,')}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const dialog=page.locator('.mcd-dialog');await dialog.waitFor();await dialog.locator('[name=password]').fill(password);await dialog.getByRole('button',{name:'Desbloquear'}).click();
  try{await page.waitForFunction(()=>window.__monthlyState?.().plans.some(p=>p.period==='2026-12'&&p.plan.shown>0));}
  catch(error){console.error(await page.evaluate(()=>({state:window.__monthlyState?.().plans.map(p=>({period:p.period,shown:p.plan.shown,requested:p.plan.requested,warnings:p.plan.warnings})),tree:document.getElementById('production-tree')?.textContent})));throw error;}
  const records=await page.evaluate(()=>__monthlyState().plans.map(p=>({period:p.period,filename:p.filename,requested:p.plan.requested,shown:p.plan.shown,legend:p.plan.legend.map(w=>w.text)})));
  const dec=records.find(r=>r.period==='2026-12');assert.equal(dec.filename,'plan_mensual_2026-12.mcd');assert(dec.shown>0);
  assert.equal(excelRequests,0);
  const expected=months.find(m=>m.period==='2026-12').days.filter(d=>(d.month||d.date.slice(0,7))==='2026-12').reduce((sum,d)=>sum+d.metres,0);assert(Math.abs(expected-dec.requested)<1e-6);
  await page.locator('#production-tree>summary').click({position:{x:40,y:12}});
  await page.locator('#production-tree .plan-year[data-year="2026"]>summary').click();
  for(const record of records)await page.locator('#production-tree [data-period="'+record.period+'"] [data-control="enabled"]').setChecked(record.period==='2026-12');
  await page.click('#btn-prepare-print');const frame=await(await page.waitForSelector('#print-workspace')).contentFrame();
  try{await frame.waitForFunction(()=>document.getElementById('mining-badge').textContent.includes('diciembre de 2026'));}
  catch(error){console.error(await frame.evaluate(()=>({badge:document.getElementById('mining-badge')?.textContent,status:document.getElementById('status')?.textContent,drawing:document.getElementById('drawing')?.textContent})));console.error(await page.evaluate(()=>__monthlyState().plans.map(p=>({period:p.period,enabled:p.enabled}))));throw error;}
  await frame.click('#data');await frame.fill('#data-company','Prueba mensual');await frame.fill('#data-mine','Mina');await frame.locator('#plan-data-form button[type=submit]').click();
  await frame.click('#export-pdf');await frame.waitForFunction(()=>!document.getElementById('pdf-preview-download').disabled);
  assert.equal(await frame.locator('#pdf-preview-pages').textContent(),'1 / 1');assert.deepEqual(errors,[]);
  console.log('PASS offline Encoder: real XLSX → verified MCD, unchanged works/metres/dates; viewer prefers MCD, displays plan and prepares printable PDF without reading XLSX');
 }finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exit(1)});
