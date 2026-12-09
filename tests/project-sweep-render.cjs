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
if(!fs.existsSync(path.join(root,'Unificacion/Proy_Diseno_General.json'))){console.log('SKIP: pendiente la nueva exportación general de Unificación; la continuidad se valida en project-sweep.test.mjs.');process.exit(0);}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1000,height:700}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/Shader|VALIDATE|program/i.test(m.text()))errors.push(m.text());});
  const base='http://127.0.0.1:'+server.address().port;await page.goto(base+'/manifest.json');await page.addScriptTag({url:base+'/vendor/three.min.js'});
  const result=await page.evaluate(async()=>{
   const {normalizeDesignLines}=await import('/print/design-lines.js'),{createProjectAnimation}=await import('/project-animation.js');
   const lines=normalizeDesignLines(await(await fetch('/Unificacion/Proy_Diseno_General.json')).json()),line=lines.find(l=>/Rampa Positiva/i.test(l.name));if(!line)throw Error('Falta la rampa de prueba');
   document.body.innerHTML='';document.body.style.cssText='margin:0;background:#0d1117';
   const scene=new THREE.Scene(),group=new THREE.Group();scene.add(group);scene.add(new THREE.AmbientLight(0xffffff,.8));const light=new THREE.DirectionalLight(0xffffff,.7);light.position.set(12,8,5);scene.add(light);
   const model=createProjectAnimation(THREE,group);model.prepare({tasks:[],extra:[line]},new THREE.Vector3(...line.points[0]));model.setTime(0,true);
   const box=new THREE.Box3();model.bounds(box);const center=box.getCenter(new THREE.Vector3()),span=Math.max(...box.getSize(new THREE.Vector3()).toArray())*.65;
   const camera=new THREE.OrthographicCamera(-span*10/7,span*10/7,span,-span,.1,10000);camera.position.copy(center).add(new THREE.Vector3(15,90,55));camera.lookAt(center);
   const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(1000,700);renderer.setClearColor(0x0d1117);document.body.append(renderer.domElement);renderer.render(scene,camera);
   const geometry=model.group.children[0].geometry,p=geometry.attributes.position,s=geometry.attributes.projectStation;let caps=0;
   for(let i=0;i<p.count;i+=3)if(s.getX(i)===s.getX(i+1)&&s.getX(i)===s.getX(i+2)&&s.getX(i)>1e-4&&s.getX(i)<line.points.reduce((sum,q,j)=>j?sum+Math.hypot(...q.map((v,k)=>v-line.points[j-1][k])):0,0)-1e-4)caps++;
   return {name:line.name,vertices:line.points.length,internalCaps:caps,triangles:p.count/3};
  });
  await page.screenshot({path:path.join(root,'tests/project-continuous-curve.png')});assert.equal(result.internalCaps,0);assert.deepEqual(errors,[]);console.log('PASS: '+JSON.stringify(result));
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
