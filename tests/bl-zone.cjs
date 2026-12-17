const {chromium}=require(process.env.MINECAD_PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.setHeader('Content-Type',/\.m?js$/.test(file)?'text/javascript':/\.html$/.test(file)?'text/html':/\.css$/.test(file)?'text/css':'application/octet-stream');res.end(fs.readFileSync(file));}catch(e){res.writeHead(500).end(e.message);}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 console.log('BL browser: servidor iniciado');
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:1000},serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.locator('#loading-overlay').waitFor({state:'hidden',timeout:60000});
  console.log('BL browser: mina cargada');
  await page.locator('#btn-bl-zone').click();const editor=page.getByRole('dialog',{name:'Editor BL · Zona de evaluación',exact:true});
  await page.waitForFunction(()=>document.querySelector('.bl-status').textContent!=='Cargando geometría de la mina…',null,{timeout:60000});
  console.log('BL browser: estado '+await editor.locator('.bl-status').textContent());
  assert((await editor.locator('.bl-status').textContent()).includes('modelos disponibles'));
  console.log('BL browser: editor abierto');
  assert.equal(await editor.locator('[name=mine]').inputValue(),'Unificacion');assert.equal(await editor.locator('[name=azimuth]').inputValue(),'345');
  await editor.locator('[name=level]').fill('1770');await editor.locator('[name=name]').fill('Piloto BL');
  // Draw a small zone over real Unificacion workings using numerical vertex editing.
  const editPoly=async(key,points)=>{const v=editor.locator(`[data-view=${key}]`);for(let i=0;i<points.length;i++){await v.locator('[data-vertex]').selectOption({value:String(i)});for(let k=0;k<2;k++){await v.locator(`[data-coordinate="${k}"]`).fill(String(points[i][k]));await v.locator(`[data-coordinate="${k}"]`).blur();}}};
  await editPoly('plan',[[428780,2983980],[428850,2983980],[428850,2984100],[428780,2984100]]);
  console.log('BL browser: polígono editado');
  // Keep full longitudinal coverage initially, and verify non-horizontal editing.
  const profile=editor.locator('[data-view=profile]');await profile.locator('[data-vertex]').selectOption({value:'2'});await profile.locator('[data-coordinate="1"]').fill('1815');await profile.locator('[data-coordinate="1"]').blur();
  await editor.locator('[data-action=detect]').click();const review=page.getByRole('dialog',{name:'Geometría detectada en la zona',exact:true});
  await page.waitForFunction(()=>document.querySelector('.bl-detected').open||document.querySelector('.bl-status').classList.contains('error'),null,{timeout:60000}).catch(async error=>{console.log('BL browser: estado al fallar '+await editor.locator('.bl-status').textContent());throw error;});
  console.log('BL browser: detección '+await editor.locator('.bl-status').textContent());await review.waitFor({timeout:1000});
  const found=await review.locator('.bl-model').count();assert(found>=2);assert((await review.textContent()).includes('Proyección veta'));
  console.log('BL browser: detectados '+found);
  await review.locator('.bl-model button').first().click();assert.equal(await review.locator('.bl-model.highlight').count(),1);
  if(found>2)await review.locator('.bl-model input').first().uncheck();
  await review.locator('[data-review=accept]').click();await editor.locator('[data-action=save]').click();
  assert((await editor.locator('.bl-status').textContent()).includes('guardado'));
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('minecad-bl-zones-v1'))[0]);assert.equal(saved.name,'Piloto BL');assert.equal(saved.plan[0][0],428780);assert(saved.sources.some(s=>s.category==='geologia'&&s.selected));
  assert.equal(await page.locator('#bl-result-models input').count(),saved.sources.filter(s=>s.selected).length);
  await editor.locator('[data-action=sections]').click();const sections=page.getByRole('dialog',{name:'Secciones de evaluación BL',exact:true});
  const angle=saved.azimuth*Math.PI/180,station=(428815-saved.anchor[0])*Math.sin(angle)+(2984040-saved.anchor[1])*Math.cos(angle);
  for(const [name,value] of [['start',station-20],['end',station+20],['spacing',10]])await sections.locator(`[name=${name}]`).fill(String(value));
  await sections.locator('[data-section=generate]').click();assert.equal(await sections.locator('[name=section] option').count(),5);
  const pdfDownload=page.waitForEvent('download');await sections.locator('[data-section=pdf]').click();const pdf=await pdfDownload;await pdf.saveAs(path.join(root,'tests/bl-zone-sections.pdf'));
  const pdfBytes=fs.readFileSync(path.join(root,'tests/bl-zone-sections.pdf'));assert(pdfBytes.subarray(0,4).toString()==='%PDF');assert.equal((pdfBytes.toString('latin1').match(/\/Type \/Page\b/g)||[]).length,5);
  const rendered=await page.evaluate(async bytes=>{const lib=await import('./print/vendor/pdfjs/pdf.mjs');lib.GlobalWorkerOptions.workerSrc=new URL('./print/vendor/pdfjs/pdf.worker.mjs',location.href).href;const doc=await lib.getDocument({data:new Uint8Array(bytes)}).promise,p=await doc.getPage(3),viewport=p.getViewport({scale:1.5}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise;const text=(await p.getTextContent()).items.map(i=>i.str).join(' '),png=canvas.toDataURL();await doc.destroy();return {png,text};},Array.from(pdfBytes));
  assert(rendered.text.includes('Piloto BL'));assert(rendered.text.includes('Escala 1:'));fs.writeFileSync(path.join(root,'tests/bl-zone-pdf-render.png'),Buffer.from(rendered.png.split(',')[1],'base64'));
  await sections.locator('[name=section]').selectOption({value:'2'});await sections.screenshot({path:path.join(root,'tests/bl-zone-section-preview.png')});
  const currentDownload=page.waitForEvent('download');await sections.locator('[data-section=pdf-current]').click();await (await currentDownload).saveAs(path.join(root,'tests/bl-zone-section.pdf'));assert.equal((fs.readFileSync(path.join(root,'tests/bl-zone-section.pdf'),'latin1').match(/\/Type \/Page\b/g)||[]).length,1);
  await sections.locator('[data-section=close]').click();await editor.locator('[data-action=save]').click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('minecad-bl-zones-v1'))[0].sectionSpec.spacing),10);
  const downloadPromise=page.waitForEvent('download');await editor.locator('[data-action=export]').click();const downloaded=await downloadPromise;assert(downloaded.suggestedFilename().endsWith('-zona-BL.json'));
  // Preview must leave the saved geometry unchanged until explicitly applied.
  await editor.locator('[name=azimuth]').fill('320');await editor.locator('[data-action=preview]').click();assert(await editor.locator('[data-action=save]').isDisabled());await editor.locator('[data-action=cancel-angle]').click();assert.equal(await editor.locator('[name=azimuth]').inputValue(),'345');
  await editor.locator('[data-action=close]').click();await page.reload();await page.locator('#loading-overlay').waitFor({state:'hidden',timeout:60000});await page.locator('#btn-bl-zone').click();await page.waitForFunction(()=>document.querySelector('.bl-status').textContent.includes('modelos disponibles'));
  await editor.locator('[name=saved]').selectOption(saved.id);await editor.locator('[data-action=open]').click();await page.waitForFunction(()=>document.querySelector('.bl-status').textContent.includes('superficies dentro'),{timeout:60000});assert.equal(await editor.locator('[name=name]').inputValue(),'Piloto BL');
  for(const key of ['plan','profile'])await editor.locator(`[data-view=${key}] [data-tool=area]`).click();await editor.evaluate(el=>{el.scrollTop=0;});await editor.screenshot({path:path.join(root,'tests/bl-zone-desktop.png')});
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(150);assert(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+2));await editor.screenshot({path:path.join(root,'tests/bl-zone-mobile.png')});
  await page.setViewportSize({width:1500,height:1000});const planView=editor.locator('[data-view=plan]');await planView.locator('[data-tool=area]').click();await planView.locator('[data-vertex]').selectOption({value:'0'});
  const canvas=planView.locator('canvas'),rect=await canvas.boundingBox(),scale=Math.min((rect.width-60)/70,(rect.height-60)/120),vx=rect.x+rect.width/2-35*scale,vy=rect.y+rect.height/2+60*scale;
  await page.mouse.move(vx,vy);await page.mouse.down();await page.mouse.move(vx+10,vy-8,{steps:3});await page.mouse.up();assert(Number(await planView.locator('[data-coordinate="0"]').inputValue())>428780);
  await planView.locator('[data-tool=draw]').click();for(const [x,y] of [[80,80],[200,90],[170,210]])await canvas.click({position:{x,y}});await planView.locator('[data-tool=finish]').click();assert.equal(await planView.locator('[data-vertex] option').count(),3);await planView.locator('[data-tool=add]').click();assert.equal(await planView.locator('[data-vertex] option').count(),4);await planView.locator('[data-tool=remove]').click();assert.equal(await planView.locator('[data-vertex] option').count(),3);
  const chooserPromise=page.waitForEvent('filechooser');await editor.locator('[data-action=import]').click();const chooser=await chooserPromise;await chooser.setFiles({name:'zona.json',mimeType:'application/json',buffer:fs.readFileSync(await downloaded.path())});await page.waitForFunction(()=>document.querySelector('.bl-status').textContent.includes('superficies dentro'),null,{timeout:60000});assert.equal(await editor.locator('[name=name]').inputValue(),'Piloto BL');
  assert.deepEqual(errors,[]);console.log('PASS: visor real, recorte de nivel completo, geología oculta, edición numérica y por arrastre, dibujo, selección, guardado, JSON ida/vuelta, recarga, móvil y PDF vectorial de 1/5 páginas renderizado. Modelos detectados: '+found);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
