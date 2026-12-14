const {chromium}=require(process.env.MINECAD_PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
 try{const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',/\.m?js$/.test(file)?'text/javascript':/\.html$/.test(file)?'text/html':'application/octet-stream');res.end(fs.readFileSync(file));
 }catch(e){res.writeHead(500);res.end(e.message);}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:850},serviceWorkers:'block'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGLProgram/i.test(m.text()))errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/print/index.html');
  const target=await page.evaluate(async()=>{
   const {readMiningWorkbook}=await import('./xlsx-reader.js');
   const filename='MINECAD - Base de planeacion y escenarios - 2026-12-09.xlsx',response=await fetch('../Unificacion/'+encodeURIComponent(filename));
   const book=await readMiningWorkbook(new File([await response.arrayBuffer()],filename),{annual:true,scenario:'eed79026-818c-4e1f-844c-7df5f8a26969'});
   const record=book.quantities.find(d=>d.unit==='t'&&d.quantity>0);if(!record)throw Error('Faltan las toneladas del escenario real');
   if(book.days.some(d=>d.unit&&d.unit!=='m'))throw Error('Se mezclaron toneladas con metros');
   return {id:record.id,name:record.name,filename};
  });
  const line=(suffix,vertices)=>({nombre:target.name+'_'+suffix,idObra:target.id,tipo:'BL',categoria:'T',ancho:3,alto:4,echado:80,vertices});
  await page.route('**/BL-test.json',r=>r.fulfill({json:{lineas:[line('A',[[0,0,0],[10,0,0],[20,0,0]]),line('B',[[0,5,10],[20,5,10]])]}}));
  const report=await page.evaluate(async target=>{
   const {createAnnualProjects}=await import('../annual-projects.js');
   const group=new THREE.Group(),api=createAnnualProjects({THREE,sceneGroup:group,cadToScene:new THREE.Matrix4(),onAnimationMode(){}});
   document.body.append(api.panel);await api.setZone({path:'../Unificacion/',planAnual:target.filename,planAnualEscenario:'eed79026-818c-4e1f-844c-7df5f8a26969',proyectosDiseno:'BL-test.json'},new THREE.Vector3());
   window.__blApi=api;window.__blGroup=group;
   return {designs:api.designs,status:api.panel.querySelector('.annual-status').textContent};
  },target);
  assert.equal(report.designs.length,1);assert.equal(report.designs[0].name,target.name);assert(report.status.startsWith('1 listas'));
  await page.locator('#annual-projects .annual-review').click();
  const review=page.getByRole('dialog',{name:'Revisión de proyectos'});const rows=await review.locator('tbody tr').allTextContents();assert.equal(rows.filter(t=>t.includes(target.name)).length,1);assert(!rows.some(t=>t.includes(target.name+'_A')||t.includes(target.name+'_B')));await review.locator('.annual-close').click();
  await page.locator('#annual-projects .annual-gantt').click();const gantt=page.getByRole('dialog',{name:'Gantt anual'});assert.equal((await gantt.locator('.annual-gantt-labels>div').allTextContents()).filter(t=>t===target.name).length,1);await gantt.locator('.annual-close').click();
  const pixels=await page.evaluate(async()=>{
   const {normalizeDesignLines}=await import('./design-lines.js'),{reviewProjects,dayNumber}=await import('../project-schedule.js'),{createProjectAnimation}=await import('../project-animation.js');
   const raw={tipo:'BL',categoria:'T',ancho:3,alto:4,echado:-10};
   const lines=normalizeDesignLines({lineas:[{...raw,nombre:'Prueba_A',vertices:[[0,0,0],[10,0,0],[20,0,0]]},{...raw,nombre:'Prueba_B',vertices:[[0,5,10],[20,5,10]]}]});
   const scene=new THREE.Scene(),group=new THREE.Group();scene.add(group);scene.add(new THREE.AmbientLight(0xffffff,1));
   const animation=createProjectAnimation(THREE,group);animation.prepare(reviewProjects({activities:[{id:'BL',name:'Prueba',unit:'t'}],days:[],quantities:[{id:'BL',name:'Prueba',unit:'t',quantity:1000,date:'2026-12-01'}]},lines),new THREE.Vector3());
   const camera=new THREE.OrthographicCamera(-14,14,9,-9,.1,100);camera.position.set(10,5,40);camera.lookAt(10,5,0);camera.updateMatrixWorld();
   const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setClearColor(0x0d1117);renderer.setSize(700,450);renderer.domElement.id='bl-test-canvas';document.body.append(renderer.domElement);
   const p=new THREE.Vector3(10,7,0).project(camera),x=Math.round((p.x+1)*350),y=Math.round((p.y+1)*225),pixel=()=>{renderer.render(scene,camera);const bytes=new Uint8Array(4);renderer.getContext().readPixels(x,y,1,1,renderer.getContext().RGBA,renderer.getContext().UNSIGNED_BYTE,bytes);return [...bytes];};
   animation.setTime(dayNumber('2026-12-01')+.25);const quarter=pixel();
   animation.setTime(dayNumber('2026-12-02'));const full=pixel();
   const blocker=new THREE.Mesh(new THREE.BoxGeometry(30,20,1),new THREE.MeshBasicMaterial({color:0xff0000}));blocker.position.set(10,5,10);scene.add(blocker);const behind=pixel();blocker.position.z=-15;const front=pixel();blocker.visible=false;
   animation.setTime(dayNumber('2026-12-01')+.5);pixel();
   return {quarter,full,behind,front};
  });
  assert.deepEqual(pixels.quarter.slice(0,3),[13,17,23]);assert(pixels.full[2]>pixels.quarter[2]+10);assert(pixels.behind[0]>250&&pixels.behind[1]<5);assert(pixels.front[2]>30);
  await page.locator('#bl-test-canvas').screenshot({path:path.join(root,'tests/blast-hole-half.png')});assert.deepEqual(errors,[]);
  console.log('PASS: escenario Excel real con toneladas BL, una obra en filtros/revisión/Gantt, shader WebGL entre límites reales y oclusión correcta. '+JSON.stringify(pixels));
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
