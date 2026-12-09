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
 try {for(const mixed of [false,true]) {
  const page=await browser.newPage({viewport:{width:1500,height:950},serviceWorkers:'block'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/models.json',r=>r.fulfill({json:{models:['synthetic.stl'],proyectos:mixed?['Proy_Legacy.stl']:[],planAnual:'plan_anual_2026.xlsx'}}));
  await page.route('**/*.stl',r=>r.fulfill({body:cubeStl()}));
  await page.route('https://api.github.com/repos/MineCAD-Apps/Underground/contents/**',r=>r.fulfill({json:[]}));
  await page.route('**/Proy_Diseno_General.json',r=>r.fulfill({json:{lineas:[{id:'a',nombre:'Rampa Negativa General',ancho:3.5,alto:3,vertices:[[428750,2984000,1790],[428850,2984000,1790]]},{id:'b',nombre:'Xro Acceso a 1750 Pte',ancho:3.5,alto:3,vertices:[[428850,2984000,1790],[428870,2984000,1790]]}]}}));
  await page.route('**/vendor/three.min.js',r=>{const code=';(()=>{const R=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){const self=new R(...args),render=self.render;self.render=function(scene,camera){const meshes=[];scene.traverse(o=>{if(o.userData.annualWork)meshes.push({id:o.userData.annualWork,visible:o.visible,opacity:o.material.opacity,uuid:o.geometry.uuid});});const result=render.call(this,scene,camera);if(meshes.length)window.__filtersMeshes=meshes;return result;};return self;};THREE.WebGLRenderer.prototype=R.prototype;})();';r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8')+code});});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForSelector('[data-category="proyectos"] [data-design-key="a"]',{state:'attached',timeout:60000});
  const category=page.locator('[data-category="proyectos"]');await category.locator('summary').click({position:{x:30,y:12}});
  const row=key=>category.locator('[data-design-key="'+key+'"]');
  assert.equal(await category.locator('.category-empty').count(),0);assert.equal(await row('a').locator('.model-name').textContent(),'Rampa Negativa General');
  const selected=key=>row(key).locator('input[type=checkbox]');
  await selected('a').uncheck();assert(await selected('b').isChecked());
  await page.waitForFunction(()=>window.__filtersMeshes?.find(m=>m.id==='RPA-GEN-01')?.visible===false);
  if(mixed)assert(await category.locator('.model-item:not([data-design-key])').evaluate(el=>el.classList.contains('visible')));
  await category.locator('.category-toggle').click();assert.equal(await category.locator('.model-item.visible').count(),0);
  await category.locator('.category-toggle').click();assert(await selected('a').isChecked());assert(await selected('b').isChecked());
  const slider=page.getByRole('slider',{name:'Opacidad de Rampa Negativa General'});await slider.evaluate(el=>{el.value='43';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>window.__filtersMeshes?.find(m=>m.id==='RPA-GEN-01')?.opacity===.43);
  await selected('a').uncheck();
  await page.locator('#production-tree>summary').click({position:{x:30,y:12}});
  await page.locator('#annual-projects .annual-mode').selectOption('time');await page.locator('#annual-projects .annual-play').click();await page.waitForTimeout(250);await page.locator('#annual-projects .annual-play').click();
  assert.equal(await selected('a').isChecked(),false);await selected('b').uncheck();assert.equal(await page.locator('#weekly-dates').evaluate(el=>el.hidden),false);await selected('b').check();await page.waitForFunction(()=>window.__filtersMeshes.find(m=>m.id==='RPA-GEN-01').visible===false);
  await page.click('.annual-refresh');await page.waitForFunction(()=>document.querySelector('#annual-projects .annual-status')?.textContent.includes('2 listas'));
  assert.equal(await selected('a').isChecked(),false);await selected('a').check();assert.equal(await slider.inputValue(),'43');
  await page.getByText('Santa-María',{exact:true}).click();await page.waitForFunction(()=>document.querySelector('#annual-projects .annual-status')?.textContent.includes('2 diseños'));
  assert.equal(await category.locator('[data-design-key]').count(),2);assert(await page.locator('#annual-projects .annual-gantt').isDisabled());
  if(!await category.evaluate(el=>el.open))await category.locator('summary').click({position:{x:30,y:12}});
  await selected('a').uncheck();assert(await selected('b').isChecked());assert.deepEqual(errors,[]);
  await page.close();console.log('PASS: filtros por nombre, categoría, opacidad, animación, recarga y geometría sin Excel; STL presentes: '+mixed);
 }} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
