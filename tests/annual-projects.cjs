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
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1500,height:950},serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGLProgram/i.test(m.text()))errors.push(m.text());});
 await page.route('**/models.json',route=>route.fulfill({json:{models:['synthetic.stl'],planAnual:'plan_anual_2026.xlsx'}}));
 await page.route('**/synthetic.stl',route=>route.fulfill({body:cubeStl()}));
 await page.route('https://api.github.com/repos/MineCAD-Apps/Underground/contents/**',route=>route.fulfill({json:[]}));
 let designsPublished=false;
 await page.route('**/Proy_Diseno_General.json',route=>designsPublished?route.fulfill({json:{lineas:[{nombre:'Rampa Negativa General',ancho:3.5,alto:3,vertices:[[428750,2984000,1790],[428800,2984000,1785],[428850,2984000,1790]]},{nombre:'Xro Acceso a 1750 Pte',ancho:0,alto:3,vertices:[[428850,2984000,1790],[428870,2984000,1790]]}]}}):route.fulfill({status:404,body:'No designs yet'}));
 await page.route('**/vendor/three.min.js',route=>{const code=';(()=>{const R=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){const self=new R(...args),render=self.render;self.render=function(scene,camera){const meshes=[];scene.traverse(o=>{if(o.userData.annualWork)meshes.push({id:o.userData.annualWork,uuid:o.geometry.uuid,draw:o.geometry.drawRange.count,visible:o.visible});});const result=render.call(this,scene,camera);if(meshes.length)window.__annualMeshes=meshes;return result;};return self;};THREE.WebGLRenderer.prototype=R.prototype;})();';route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8')+code});});
 try{
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>document.querySelector('#annual-projects .annual-status')?.textContent.includes('listas'),{timeout:60000});
  await page.locator('#production-tree>summary').click({position:{x:30,y:12}});
  assert((await page.locator('#annual-projects .annual-status').textContent()).includes('36 líneas faltantes'));
  designsPublished=true;await page.click('.annual-refresh');await page.waitForFunction(()=>document.querySelector('#annual-projects .annual-status').textContent.includes('1 listas'));
  console.log('REVISION',await page.locator('#annual-projects .annual-status').textContent());
  await page.click('.annual-review');const review=page.getByRole('dialog',{name:'Revisión de proyectos'});
  assert.equal(await review.locator('tbody tr').count(),42);assert((await review.locator('tbody').textContent()).includes('Falta ancho o alto en Xdata'));
  await review.locator('.annual-filter').selectOption('faltante');assert.equal(await review.locator('tbody tr').count(),34);
  await page.screenshot({path:path.join(root,'tests/project-review.png')});await review.locator('.annual-close').click();
  await page.waitForFunction(()=>window.__annualMeshes?.length===1);const uuid=await page.evaluate(()=>window.__annualMeshes[0].uuid);
  const controls=page.locator('#annual-projects');await controls.locator('.annual-mode').selectOption('time');await controls.locator('.annual-date').fill('2026-11-02');await controls.locator('.annual-date').dispatchEvent('change');assert.equal(await controls.locator('.annual-date').inputValue(),'2026-11-02');
  assert.equal(await controls.locator('.annual-speed option').count(),10);assert.equal(await controls.locator('.annual-speed').inputValue(),'6');await controls.locator('.annual-speed').selectOption('1');const start=Number(await controls.locator('.annual-range').inputValue());await controls.locator('.annual-play').click();await page.waitForTimeout(450);const slow=Number(await controls.locator('.annual-range').inputValue());await controls.locator('.annual-speed').selectOption('10');await page.waitForTimeout(450);await controls.locator('.annual-play').click();const fast=Number(await controls.locator('.annual-range').inputValue());assert(fast-slow>Math.max(3,(slow-start)*10),'El nivel 10 acelera el avance sin reiniciar la reproducción.');assert.equal(await page.evaluate(()=>window.__annualMeshes[0].uuid),uuid);
  await page.click('.annual-gantt');const gantt=page.getByRole('dialog',{name:'Gantt anual'});assert.equal(await gantt.locator('.annual-gantt-labels>div').count(),43);assert.equal(await gantt.locator('.annual-speed').inputValue(),'10');await gantt.locator('.annual-speed').selectOption('3');assert.equal(await controls.locator('.annual-speed').inputValue(),'3');await page.screenshot({path:path.join(root,'tests/project-gantt.png')});await gantt.locator('.annual-close').click();
  await controls.locator('.annual-mode').selectOption('complete');await page.screenshot({path:path.join(root,'tests/project-3d.png')});assert.deepEqual(errors,[]);
  console.log('PASS: revisión parcial, dimensiones Xdata, Gantt del Excel, shader de avance y geometría reutilizada.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
