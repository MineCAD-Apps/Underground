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
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:950},serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGLProgram/i.test(m.text()))errors.push(m.text());});
  await page.route('https://api.github.com/repos/MineCAD-Apps/Underground/contents/**',r=>r.fulfill({json:[]}));
  const base='http://127.0.0.1:'+server.address().port;
  await page.goto(base+'/');
  await page.waitForFunction(()=>document.querySelector('#annual-projects .annual-status')?.textContent.includes('jumbo en marzo'),{timeout:60000});
  const report=await page.evaluate(async()=>{
   const {readMiningWorkbook}=await import('/print/xlsx-reader.js');
   const file='MINECAD - Base de planeacion y escenarios - 2026-12-09.xlsx',response=await fetch('/Unificacion/'+encodeURIComponent(file)),buffer=await response.arrayBuffer();
   const book=await readMiningWorkbook(new File([buffer],file),{annual:true,scenario:'eed79026-818c-4e1f-844c-7df5f8a26969'});
   const sum=book.days.filter(d=>d.id==='RPA-GEN-01').reduce((s,d)=>s+d.metres,0),rampa=book.activities.find(a=>a.id==='RPA-GEN-01');
   if(book.days.some(d=>new Date(d.date+'T00:00:00Z').getUTCDay()===0))throw Error('Hay avances asignados a domingo');
   if(Math.abs(sum-101)>1e-6)throw Error('No se conservaron los 101 metros guardados de la rampa');
   for(const id of ['S-1750-P','S-1750-O']){const metres=book.days.filter(d=>d.id===id).reduce((a,d)=>a+d.metres,0);if(Math.abs(metres-100)>1e-6)throw Error(id+': el escenario debe programar 100 m, no 150 m');}
   let missingSelection=false;try{await readMiningWorkbook(new File([buffer],file),{annual:true});}catch(e){missingSelection=/Escenario/.test(e.message);}
   if(!missingSelection)throw Error('Debe pedir una selección explícita del escenario');
   return {scenario:book.scenario.name,activities:book.activities.length,days:book.days.length,rampaStart:rampa.start,rampaEnd:rampa.end,rampaMetres:sum};
  });
  assert.equal(report.activities,42);assert.equal(report.rampaStart,'2026-11-02');
  await page.locator('#production-tree>summary').click({position:{x:30,y:12}});await page.click('.annual-gantt');
  const gantt=page.getByRole('dialog',{name:'Gantt anual'});assert.equal(await gantt.locator('.annual-gantt-labels>div').count(),43);assert.match(await gantt.locator('.annual-scenario').textContent(),/jumbo en marzo/);
  await page.screenshot({path:path.join(root,'tests/saved-scenario-gantt.png')});await gantt.locator('.annual-close').click();
  const controls=page.locator('#annual-projects');await controls.locator('.annual-speed').selectOption('10');await controls.locator('.annual-play').click();await page.waitForTimeout(500);await controls.locator('.annual-play').click();
  assert.equal(await controls.locator('.annual-mode').inputValue(),'time');assert.deepEqual(errors,[]);
  console.log('PASS: '+JSON.stringify(report));console.log('ESTADO '+await controls.locator('.annual-status').textContent());
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
