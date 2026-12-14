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
 const page=await browser.newPage({viewport:{width:1500,height:950},serviceWorkers:'block'}); const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try {
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>document.getElementById('loading-overlay').classList.contains('hidden'),{timeout:60000});
  await page.getByText('Santa-María',{exact:true}).click();
  await page.waitForSelector('#production-tree [data-period="2026-12"]',{state:'attached',timeout:60000});
  await page.locator('#production-tree>summary').click({position:{x:40,y:12}});
  await page.locator('#production-tree .plan-year[data-year="2026"]>summary').click();
  const row=page.locator('#production-tree [data-period="2026-12"]');
  console.log('PUBLICADO',await row.innerText());
  await row.locator('[data-control="enabled"]').check();await row.locator('[data-control="labels"]').check();
  await page.getByRole('button',{name:'Planta',exact:true}).click();await page.screenshot({path:path.join(root,'tests/published-santa-plan.png')});
  await page.click('#btn-prepare-print');const frame=await(await page.waitForSelector('#print-workspace')).contentFrame();
  await frame.waitForFunction(()=>document.getElementById('mining-badge').textContent.includes('diciembre de 2026'),{timeout:60000});
  console.log('IMPRESION',await frame.locator('#mining-badge').textContent());
  const viewsBox=await frame.locator('#views').boundingBox(),divider=await frame.locator('#divider').boundingBox();
  await page.mouse.move(divider.x+100,divider.y+3);await page.mouse.down();await page.mouse.move(divider.x+100,viewsBox.y+viewsBox.height*.3);await page.mouse.up();
  await frame.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const split=await frame.evaluate(()=>{const a=document.getElementById('profile').clientHeight,b=document.getElementById('plan').clientHeight;return a/(a+b);});assert(Math.abs(split-.3)<.02);console.log('PROPORCION LONGITUDINAL',split);
  await page.screenshot({path:path.join(root,'tests/published-santa-print.png')});
  await frame.click('#data'); await frame.fill('#data-company','MineCAD'); await frame.fill('#data-mine','Santa María');await frame.fill('#data-drawn','Dibujante Prueba');await frame.fill('#data-reviewed','Revisor Prueba');await frame.fill('#data-authorized','Autoriza Prueba'); await frame.selectOption('#paper','archd'); await frame.locator('#plan-data-form button[type=submit]').click();
  await frame.click('#export-pdf');await frame.waitForFunction(()=>!document.getElementById('pdf-preview-download').disabled);
  const [download]=await Promise.all([page.waitForEvent('download'),frame.click('#pdf-preview-download')]); await download.saveAs(path.join(root,'tests/published-santa-print.pdf'));await frame.click('#pdf-preview-back');
  await frame.click('#monochrome');await page.screenshot({path:path.join(root,'tests/published-santa-grayscale.png')});
  await frame.click('#export-pdf');await frame.waitForFunction(()=>!document.getElementById('pdf-preview-download').disabled);
  const [gray]=await Promise.all([page.waitForEvent('download'),frame.click('#pdf-preview-download')]);await gray.saveAs(path.join(root,'tests/published-santa-gray.pdf'));await frame.click('#pdf-preview-back');await frame.click('#monochrome');
  await frame.waitForSelector('#grid-plan-mode',{state:'visible'});
  await frame.selectOption('#grid-plan-mode','sections');assert(await frame.locator('#grid-plan-xy-label').isHidden());assert(await frame.locator('#grid-section-label').isVisible());
  assert.equal(await frame.inputValue('#grid-section-step'),'10');
  await page.screenshot({path:path.join(root,'tests/geological-grid-10m.png')});
  await frame.fill('#grid-section-step','50');await frame.locator('#grid-section-step').dispatchEvent('change');
  await frame.selectOption('#grid-plan-mode','both');assert(await frame.locator('#grid-plan-xy-label').isVisible());
  await frame.selectOption('#grid-plan-mode','sections');
  await frame.fill('#azimuth','345');await frame.locator('#azimuth').dispatchEvent('change');
  await page.screenshot({path:path.join(root,'tests/geological-grid-rotated.png')});
  await frame.fill('#azimuth','90');await frame.locator('#azimuth').dispatchEvent('change');
  await page.screenshot({path:path.join(root,'tests/geological-grid-50m.png')});
  await frame.click('#export-pdf');await frame.waitForFunction(()=>!document.getElementById('pdf-preview-download').disabled);
  const [geology]=await Promise.all([page.waitForEvent('download'),frame.click('#pdf-preview-download')]);await geology.saveAs(path.join(root,'tests/geological-grid.pdf'));await frame.click('#pdf-preview-back');
  await page.getByText('Unificacion',{exact:true}).click();await frame.waitForFunction(()=>document.getElementById('drawing').textContent==='Unificacion');
  assert(await frame.locator('#grid-plan-mode').isVisible());
  await frame.selectOption('#grid-plan-mode','sections'); assert(await frame.locator('#grid-section-label').isVisible());
  assert.equal(await frame.inputValue('#grid-section-step'),'10');
  await page.screenshot({path:path.join(root,'tests/geological-grid-unificacion.png')});
  console.log('PASS: retícula geológica por mina, separaciones independientes, giro, ambos sistemas y PDF.');
  assert.deepEqual(errors,[]);
 } catch(e) { console.error('ESTADO',await page.locator('#production-tree').textContent());throw e; }
 finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
