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
 await page.route('**/print/xlsx-reader.js*',route=>route.fulfill({contentType:'text/javascript',body:'export async function readMiningWorkbook(file){return {format:"flexible",weeks:[{month:11,yearOffset:0,startDay:24,endDay:30,advances:[{name:"Rampa",metres:5}]},{month:12,yearOffset:0,startDay:1,endDay:7,advances:[{name:"Rampa",metres:15}]}]};}'}));
 await page.route('**/Proy_Diseno_Semanal*.json',route=>/Proy_Diseno_Semanal(?:_2026-12)?\.json$/.test(route.request().url())?route.fulfill({json:{lineas:[{nombre:'Rampa',tipo:'R',categoria:'P',ancho:4,alto:3,vertices:[[428790,2984000,1780],[428830,2984000,1780]]}]}}):route.fulfill({status:404,body:'{}'}));
 await page.route('https://api.github.com/repos/MineCAD-Apps/Underground/contents/**',route=>route.fulfill({json:route.request().url().includes('Unificacion')?[]:[{type:'file',name:'plan_mensual_2026-12.xlsx'},{type:'file',name:'plan_mensual_2027-12.xlsx'},{type:'file',name:'Proy_Diseno_Semanal_2026-12.json'}]}));
 await page.route('**/plan_mensual_2027-12.xlsx',route=>route.fulfill({body:fs.readFileSync(path.join(root,'Santa-María/plan_mensual_2026-12.xlsx'))}));
 await page.route('**/vendor/three.min.js',route=>{
  const instrument=';(()=>{const Renderer=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){const self=new Renderer(...args),render=self.render;self.render=function(scene,camera){let container=false,count=0;scene.traverse(o=>{if(o.userData.productionPlan)container=true;if(o.userData.weeklyPlan)count++;});const result=render.call(this,scene,camera);if(container)window.__productionDraw={count};return result;};return self;};THREE.WebGLRenderer.prototype=Renderer.prototype;})();';
  route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8')+instrument});
 });
 try {
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>document.getElementById('loading-overlay').classList.contains('hidden'),{timeout:60000});
  assert.equal(await page.locator('input[type=file]').count(),1);assert.equal(await page.locator('input[type=file]').getAttribute('id'),'dxf-file');assert.equal(await page.locator('#mining,#mining-load,#load-design').count(),0);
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
  await frame.click('#annotations');
  const annotation=frame.locator('#annotations-rows fieldset').first();assert(await annotation.locator('p').textContent().then(t=>t.includes('Ancho')&&t.includes('Alto')));
  await annotation.locator('[data-field="geology"]').fill('Veta de prueba');await annotation.locator('[data-field="structure"]').fill('Falla de prueba');
  const profile=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=100;canvas.height=80;const c=canvas.getContext('2d');c.fillStyle='#ffffff';c.fillRect(0,0,100,80);c.strokeStyle='#ff0000';c.lineWidth=5;c.strokeRect(10,10,80,60);c.fillStyle='#3366ff';c.fillRect(50,10,10,60);return canvas.toDataURL('image/png').split(',')[1];});
  await annotation.locator('input[type=file]').setInputFiles({name:'perfil.png',mimeType:'image/png',buffer:Buffer.from(profile,'base64')});await annotation.locator('img').waitFor({state:'visible'});
  await frame.locator('#annotations-form button[type=submit]').click();await frame.click('#annotations');assert.equal(await annotation.locator('[data-field="geology"]').inputValue(),'Veta de prueba');await frame.click('#annotations-cancel');
  await frame.click('#data');await frame.fill('#data-company','Prueba MineCAD');await frame.fill('#data-mine','Santa María');await frame.fill('#data-drawn','Dibujante Prueba');await frame.fill('#data-reviewed','Revisor Prueba');await frame.fill('#data-authorized','Autoriza Prueba');await frame.selectOption('#paper','archd');await frame.locator('#plan-data-form button[type=submit]').click();
  let downloaded=0;page.on('download',()=>downloaded++);
  await frame.click('#export-pdf');await frame.waitForFunction(()=>!document.getElementById('pdf-preview-download').disabled);
  assert.equal(downloaded,0);assert.equal(await frame.locator('#pdf-preview-pages').textContent(),'1 / 1');
  await frame.evaluate(()=>{
    window.__printed=[];
    new MutationObserver(()=>{
      const f=document.getElementById('pdf-print-frame');
      if(f&&!f.dataset.testPrint){f.dataset.testPrint='true';f.contentWindow.print=()=>{window.__printed.push({pages:f.contentDocument.querySelectorAll('canvas').length,size:f.contentDocument.querySelector('style').textContent});f.contentWindow.dispatchEvent(new Event('afterprint'));};}
    }).observe(document.body,{childList:true});
  });
  await frame.click('#pdf-preview-print');await frame.waitForFunction(()=>window.__printed.length===1);
  assert.equal(await frame.evaluate(()=>window.__printed[0].pages),1);
  assert((await frame.evaluate(()=>window.__printed[0].size)).includes('@page sheet1{size:'));
  assert.equal(await frame.locator('#pdf-print-frame').count(),0);
  assert(await frame.locator('#pdf-preview-canvas').evaluate(c=>c.width>200&&c.height>100&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4!==3&&v<150)));
  await page.screenshot({path:path.join(root,'tests/pdf-preview-fit.png')});
  await frame.selectOption('#pdf-preview-zoom','200');await frame.waitForFunction(()=>document.getElementById('pdf-preview-status').textContent.includes('200%'));
  await frame.locator('#pdf-preview-body').evaluate(el=>{el.scrollLeft=el.scrollWidth;el.scrollTop=0;});await page.screenshot({path:path.join(root,'tests/pdf-preview-detail.png')});
  const wheelBefore=await frame.locator('#pdf-preview-canvas').evaluate(canvas=>{const body=document.getElementById('pdf-preview-body'),r=body.getBoundingClientRect(),c=canvas.getBoundingClientRect(),x=r.left+body.clientWidth/2,y=r.top+body.clientHeight/2;return {x,y,u:(x-c.left)/c.width,v:(y-c.top)/c.height,zoom:Number(document.getElementById('pdf-preview-zoom').value)};});
  await frame.locator('#pdf-preview-body').dispatchEvent('wheel',{deltaY:-120,deltaMode:0,clientX:wheelBefore.x,clientY:wheelBefore.y,bubbles:true,cancelable:true});
  await frame.waitForFunction(z=>Number(document.getElementById('pdf-preview-zoom').value)>z,wheelBefore.zoom);
  await frame.waitForFunction(()=>!document.getElementById('pdf-preview-status').textContent.startsWith('Preparando'));
  const wheelAfter=await frame.locator('#pdf-preview-canvas').evaluate(c=>{const body=document.getElementById('pdf-preview-body'),r=body.getBoundingClientRect(),p=c.getBoundingClientRect(),x=r.left+body.clientWidth/2,y=r.top+body.clientHeight/2;return {u:(x-p.left)/p.width,v:(y-p.top)/p.height};});assert(Math.abs(wheelAfter.u-wheelBefore.u)<.003);assert(Math.abs(wheelAfter.v-wheelBefore.v)<.003);
  const canvasBox=await frame.locator('#pdf-preview-body').boundingBox(),oldPan=await frame.locator('#pdf-preview-body').evaluate(b=>b.scrollLeft);await page.mouse.move(canvasBox.x+100,canvasBox.y+100);await page.mouse.down();await page.mouse.move(canvasBox.x+160,canvasBox.y+100);await page.mouse.up();assert(await frame.locator('#pdf-preview-body').evaluate(b=>b.scrollLeft)<oldPan);
  const [download]=await Promise.all([page.waitForEvent('download'),frame.click('#pdf-preview-download')]);await download.saveAs(path.join(root,'tests/production-tree.pdf'));await frame.click('#pdf-preview-back');
  assert(await frame.locator('#pdf-preview').isHidden());
  await frame.click('#export-pdf');await frame.locator('#pdf-preview').waitFor({state:'visible'});await frame.click('#pdf-preview-back');assert.equal(downloaded,1);

  await frame.click('#monochrome');await frame.click('#data');await frame.selectOption('#pdf-layout','mosaic');await frame.locator('#plan-data-form button[type=submit]').click();
  await frame.click('#export-pdf');await frame.waitForFunction(()=>!document.getElementById('pdf-preview-download').disabled);
  assert.equal(downloaded,1);assert.equal(await frame.locator('#pdf-preview-pages').textContent(),'1 / 4');
  await frame.click('#pdf-preview-print');await frame.waitForFunction(()=>window.__printed.length===2);
  assert.equal(await frame.evaluate(()=>window.__printed[1].pages),4);
  await frame.click('#pdf-preview-next');await frame.waitForFunction(()=>document.getElementById('pdf-preview-status').textContent.startsWith('Página 2 de 4'));
  assert.equal(await frame.locator('#pdf-preview-pages').textContent(),'2 / 4');
  const [mosaic]=await Promise.all([page.waitForEvent('download'),frame.click('#pdf-preview-download')]);await mosaic.saveAs(path.join(root,'tests/production-tree-mosaic.pdf'));await frame.click('#pdf-preview-back');

  const overflow=await frame.evaluate(async()=>{
    const {createPlanPdf}=await import('./plan-pdf.js');const {workClassification}=await import('./work-annotations.js');
    const camera=new THREE.OrthographicCamera(-100,100,50,-50,.1,1000);camera.position.set(0,200,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);camera.updateMatrixWorld();
    const canvas=document.createElement('canvas');canvas.width=40;canvas.height=20;const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,40,20);
    const source=id=>({id,camera,width:1000,height:500,grid:{enabled:false}});
    const args={THREE,jsPDF:window.jspdf.jsPDF,data:{company:'Prueba',mine:'Fichas',date:'2026-12-10'},options:{paper:'letter',layout:'combined'},sources:{profile:source('profile'),plan:source('plan')},legend:[],origin:new THREE.Vector3(),azimuth:90,capture:async()=>canvas.toDataURL(),annotations:{enabled:true,works:Array.from({length:30},(_,i)=>({name:'Obra de ensayo '+i,width:3.5,height:3,type:'R',...workClassification('D'),notes:'Nota individual '+i}))}};
    const doc=await createPlanPdf(args);const mosaic=await createPlanPdf({...args,options:{...args.options,layout:'mosaic'}});
    const single=await createPlanPdf({...args,options:{...args.options,paper:'archd'},annotations:{enabled:true,works:[{name:'Rampa By-pass UH-1780-320',width:3.5,height:3,type:'R',...workClassification('P'),geology:'Contacto de veta',structure:'Fracturas locales',notes:'Revisar sostenimiento en el frente'}]}});
    const singleLetter=await createPlanPdf({...args,annotations:{enabled:true,works:[{name:'Contrapozo UH-1772-118',width:1.8,height:1.8,type:'CP',...workClassification('P')}]}});
    const legend=['2026-12-02','2026-12-09','2026-12-16','2026-12-23'].map((week,i)=>({week,text:'Semana '+(i+1),hatch:true,color:0xff0000}));
    const mining={title:'Prueba de grises',month:'2026-12',works:[],legend,segments:legend.map((item,i)=>({a:[-80+i*40,0,0],b:[-40+i*40,0,0],width:15,height:3,color:item.color,week:item.week}))};
    const gray=await createPlanPdf({...args,annotations:null,legend,mining,options:{...args.options,monochrome:true}});
    return {pages:doc.getNumberOfPages(),pdf:doc.output('datauristring').split(',')[1],single:single.output('datauristring').split(',')[1],singleLetter:singleLetter.output('datauristring').split(',')[1],gray:gray.output('datauristring').split(',')[1],mosaicPages:mosaic.getNumberOfPages()};
  });assert.equal(overflow.pages,1);assert.equal(overflow.mosaicPages,4);fs.writeFileSync(path.join(root,'tests/annotations-compact.pdf'),Buffer.from(overflow.pdf,'base64'));
  fs.writeFileSync(path.join(root,'tests/weekly-grayscale.pdf'),Buffer.from(overflow.gray,'base64'));
  fs.writeFileSync(path.join(root,'tests/single-work-archd.pdf'),Buffer.from(overflow.single,'base64'));
  fs.writeFileSync(path.join(root,'tests/single-work-letter.pdf'),Buffer.from(overflow.singleLetter,'base64'));
  await page.getByText('Unificacion',{exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#production-tree [data-period]'));
  await frame.waitForFunction(()=>document.getElementById('mining-badge').textContent==='');
  await frame.click('#close-print');await page.getByText('Santa-María',{exact:true}).click();await page.waitForSelector('#production-tree [data-period="2026-12"]',{state:'attached'});
  assert.equal(await check('2026-12','labels').isChecked(),true);
  await page.setViewportSize({width:430,height:900});await page.click('#btn-menu-toggle');await page.screenshot({path:path.join(root,'tests/production-tree-mobile.png')});
  assert.deepEqual(errors,[]);console.log('PASS: árbol de dos años, selección independiente, geometría 3D, sincronización de impresión, PDF y cambio de mina.');
 } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
