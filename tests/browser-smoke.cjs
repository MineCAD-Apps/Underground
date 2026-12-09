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
  const points = [[428700,2983900,1780],[428900,2983900,1780],[428900,2984100,1780],[428700,2984100,1780],[428700,2983900,1800],[428900,2983900,1800],[428900,2984100,1800],[428700,2984100,1800]];
  const faces = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  return 'solid test\n' + faces.map(f => 'facet normal 0 0 1\nouter loop\n' + f.map(i => 'vertex ' + points[i].join(' ')).join('\n') + '\nendloop\nendfacet').join('\n') + '\nendsolid';
}
(async () => {
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1500,height:950},serviceWorkers:'block'}), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/models.json',route=>route.fulfill({json:{models:['synthetic.stl']}}));
 await page.route('**/synthetic.stl',route=>route.fulfill({body:cubeStl()}));
 await page.route('https://api.github.com/repos/MineCAD-Apps/Underground/contents/**',route=>route.fulfill({json:route.request().url().includes('Unificacion')?[]:[{type:'file',name:'plan_mensual_2026-12.xlsx'},{type:'file',name:'plan_mensual_2027-12.xlsx'},{type:'file',name:'Proy_Diseno_Semanal_2026-12.json'}]}));
 await page.route('**/plan_mensual_2027-12.xlsx',route=>route.fulfill({body:fs.readFileSync(path.join(root,'Santa-María/plan_mensual_2026-12.xlsx'))}));
 await page.route('**/vendor/three.min.js',route=>{
  const instrument=';(()=>{const Renderer=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){const self=new Renderer(...args),render=self.render;self.render=function(scene,camera){let container=false,count=0;scene.traverse(o=>{if(o.userData.productionPlan)container=true;if(o.userData.weeklyPlan)count++;});const result=render.call(this,scene,camera);if(container)window.__productionDraw={count};return result;};return self;};THREE.WebGLRenderer.prototype=Renderer.prototype;})();';
  route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8')+instrument});
 });
 try {
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>document.getElementById('loading-overlay').classList.contains('hidden'),{timeout:60000});
  assert.equal(await page.locator('input[type=file]').count(),0);assert.equal(await page.locator('#mining,#mining-load,#load-design').count(),0);
  await page.getByText('Santa-María',{exact:true}).click();
  await page.waitForSelector('#production-tree [data-period="2026-12"]',{state:'attached',timeout:60000});
  await page.waitForSelector('#production-tree [data-period="2027-12"]',{state:'attached',timeout:60000});
  await page.locator('#production-tree>summary').click({position:{x:40,y:12}});
  for(const year of ['2026','2027']) await page.locator('#production-tree .plan-year[data-year="'+year+'"]>summary').click();
  assert.equal(await page.locator('#production-tree [data-period="2026-11"] [data-control="enabled"]').isDisabled(),true);
  const check=(period,control)=>page.locator('#production-tree [data-period="'+period+'"] [data-control="'+control+'"]');
  await check('2027-12','enabled').uncheck();await check('2026-12','enabled').check();await check('2026-12','labels').check();
  assert.equal(await check('2027-12','labels').isChecked(),false);
  await page.waitForFunction(()=>window.__productionDraw?.count>0);const one=await page.evaluate(()=>window.__productionDraw.count);
  await check('2027-12','enabled').check();await page.waitForFunction(n=>window.__productionDraw.count===n*2,one);
  await check('2026-12','enabled').uncheck();await check('2027-12','enabled').uncheck();await page.waitForFunction(()=>window.__productionDraw.count===0);
  await check('2026-12','enabled').check();
  await page.screenshot({path:path.join(root,'tests/production-tree.png')});
  await page.click('#btn-prepare-print');const frame=await(await page.waitForSelector('#print-workspace')).contentFrame();
  await frame.waitForFunction(()=>document.getElementById('mining-badge').textContent.includes('diciembre de 2026'),{timeout:60000});
  assert.equal(await frame.locator('#mining,#mining-load,#load-design,input[type=file]').count(),0);
  await check('2027-12','enabled').check();await frame.waitForFunction(()=>document.getElementById('mining-badge').textContent.includes('2027-12'));
  await check('2027-12','enabled').uncheck();await frame.waitForFunction(()=>!document.getElementById('mining-badge').textContent.includes('2027'));
  await frame.click('#data');await frame.fill('#data-company','Prueba MineCAD');await frame.fill('#data-mine','Santa María');await frame.selectOption('#paper','archd');await frame.locator('#plan-data-form button[type=submit]').click();
  const [download]=await Promise.all([page.waitForEvent('download'),frame.click('#export-pdf')]);await download.saveAs(path.join(root,'tests/production-tree.pdf'));
  await frame.click('#monochrome');await frame.click('#data');await frame.selectOption('#pdf-layout','mosaic');await frame.locator('#plan-data-form button[type=submit]').click();
  const [mosaic]=await Promise.all([page.waitForEvent('download'),frame.click('#export-pdf')]);await mosaic.saveAs(path.join(root,'tests/production-tree-mosaic.pdf'));
  await page.getByText('Unificacion',{exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#production-tree [data-period]'));
  await frame.waitForFunction(()=>document.getElementById('mining-badge').textContent==='');
  await frame.click('#close-print');await page.getByText('Santa-María',{exact:true}).click();await page.waitForSelector('#production-tree [data-period="2026-12"]',{state:'attached'});
  assert.equal(await check('2026-12','labels').isChecked(),true);
  await page.setViewportSize({width:430,height:900});await page.click('#btn-menu-toggle');await page.screenshot({path:path.join(root,'tests/production-tree-mobile.png')});
  assert.deepEqual(errors,[]);console.log('PASS: árbol de dos años, selección independiente, geometría 3D, sincronización de impresión, PDF y cambio de mina.');
 } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
