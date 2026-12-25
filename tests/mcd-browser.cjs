// Synthetic fixture only. Run from repository root: node tests/mcd-browser.cjs
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const {MineCADCore:C,MineCADBinary:B}=await import('../minecad-core.js');
 const password='Prueba sintética MineCAD 2026!';
 const enc=new TextEncoder(),mesh={id:'A',layer:'Nivel prueba',origin:[432000.125,2984000.25,1800],vertices:[0,0,0,10,0,0,0,10,0],indices:[0,1,2]};
 const doc={format:'MineCAD.Mesh',version:1,coordinateSystem:'WCS',vertexEncoding:'relativeXYZ',objects:[mesh,{...mesh,id:'B',layer:'Geo_prueba',origin:[432005,2984005,1800]}]};
 const pack=await C.pack(enc.encode(JSON.stringify(doc)),{password});
 const json=await C.pack(enc.encode(JSON.stringify({lineas:[]})),{password});
 const manifest=await C.pack(enc.encode(JSON.stringify({models:['mina.mcd','otro.mcdb','legacy.stl'],planDiseno:'design.mcd',proyectosDiseno:'design.mcd'})),{password});
 const legacy='solid test\nfacet normal 0 0 1\nouter loop\nvertex 432000 2984000 1800\nvertex 432010 2984000 1800\nvertex 432000 2984010 1800\nendloop\nendfacet\nendsolid test';
 const fixtures={'/zones.json':JSON.stringify({zones:['Prueba']}),'/Prueba/models.json':JSON.stringify({mcd:'models.mcd'}),'/Prueba/models.mcd':manifest.data,'/Prueba/mina.mcd':pack.data,'/Prueba/otro.mcdb':B.encode({...doc,objects:[{...mesh,id:'C',layer:'Capa binaria'}]}),'/Prueba/design.mcd':json.data,'/Prueba/legacy.stl':legacy};
 const root=path.resolve(__dirname,'..'),mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'};
 const server=http.createServer((req,res)=>{const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(Object.hasOwn(fixtures,url)){res.setHeader('Content-Type',mime[path.extname(url)]||'application/octet-stream');return res.end(Buffer.from(fixtures[url]));}const file=path.resolve(root,'.'+(url==='/'?'/index.html':url));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end('missing');}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.route('https://api.github.com/**',route=>route.fulfill({status:404,body:'{}'}));
  const url='http://127.0.0.1:'+server.address().port;
  await page.goto(url);const dialog=page.locator('.mcd-dialog');
  await dialog.waitFor({state:'visible'});
  await dialog.locator('[name=password]').fill('contraseña inválida de prueba');
  await dialog.getByRole('button',{name:'Desbloquear'}).click();
  await dialog.locator('.mcd-error').filter({hasText:'autenticar'}).waitFor();
  await dialog.locator('[name=password]').fill(password);
  await dialog.locator('[name=remember]').check();await dialog.getByRole('button',{name:'Desbloquear'}).click();
  await page.waitForFunction(()=>document.querySelector('#stat-models').textContent.trim()==='3');
  assert.match(await page.locator('#model-list').textContent(),/Veta|prueba/i);
  assert.match(await page.locator('#model-list').textContent(),/Geología \(1\)/i);
  await page.reload();await page.waitForFunction(()=>document.querySelector('#stat-models').textContent.trim()==='3');assert.equal(await dialog.isVisible(),false);
  assert.match(await page.locator('#btn-mcd-credentials').textContent(),/Olvidar/);
  page.on('dialog',d=>d.accept());
   await Promise.all([page.waitForEvent('load'),page.locator('#btn-mcd-credentials').click()]);
  await page.waitForFunction(()=>document.querySelector('#btn-mcd-credentials').textContent.includes('Bloqueado'));
   await Promise.all([page.waitForEvent('load'),page.locator('#btn-mcd-credentials').click()]);await dialog.waitFor({state:'visible'});
  await dialog.locator('[name=password]').fill(password);await dialog.getByRole('button',{name:'Desbloquear'}).click();
  await page.waitForFunction(()=>document.querySelector('#stat-models').textContent.trim()==='3');
  assert.match(await page.locator('#btn-mcd-credentials').textContent(),/Cerrar sesión/);
  await page.reload();await dialog.waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
  console.log('PASS: visor real + MCD manifest + mallas MCD/MCDB/STL + contraseña errónea + recuerdo + olvido + sesión temporal.');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
