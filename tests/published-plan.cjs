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
  await page.waitForFunction(()=>document.getElementById('mining-file').textContent==='plan_mensual_2026-12.xlsx',{timeout:60000});
  await page.click('#mining');
  console.log('PUBLICADO',await page.locator('#mining-design-status').textContent(),await page.locator('#mining-summary').textContent());
  console.log('ADVERTENCIAS',await page.locator('#mining-warnings').textContent());
  assert.equal(await page.locator('#mining-year').inputValue(),'2026'); assert.equal(await page.locator('#mining-month').inputValue(),'2026-12'); assert(await page.locator('#mining-enabled').isChecked());
  assert.match(await page.locator('#mining-summary').textContent(),/[1-9]\d* obras/);
  await page.click('#mining-close'); await page.getByRole('button',{name:'Planta',exact:true}).click();
  await page.screenshot({path:path.join(root,'tests/published-santa-plan.png')});
  await page.click('#btn-prepare-print');const frame=await(await page.waitForSelector('#print-workspace')).contentFrame();
  await frame.waitForFunction(()=>document.getElementById('mining-file').textContent==='plan_mensual_2026-12.xlsx',{timeout:60000});
  await frame.click('#mining');console.log('IMPRESION',await frame.locator('#mining-summary').textContent()); await frame.click('#mining-close');
  await page.screenshot({path:path.join(root,'tests/published-santa-print.png')});
  assert.deepEqual(errors,[]);
 } catch(e) { console.error('ESTADO',await page.locator('#mining-design-status').textContent(),await page.locator('#mining-summary').textContent());throw e; }
 finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
