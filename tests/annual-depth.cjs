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


(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.MINECAD_CHROMIUM_EXECUTABLE,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/print/index.html');
  const results=await page.evaluate(async()=>{
   const {createProjectAnimation}=await import('../project-animation.js');
   const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(160,160);renderer.setClearColor(0);
   const results=[];
   for(const part of ['body','cap']){
    const scene=new THREE.Scene(),root=new THREE.Group();scene.add(root);scene.add(new THREE.AmbientLight(0xffffff,1));
    const animation=createProjectAnimation(THREE,root),line={id:'A',name:'Prueba',width:2,height:2,type:'R',closed:false,points:part==='cap'?[[0,0,0],[0,-4,0]]:[[-2,0,0],[2,0,0]]};
    animation.prepare({tasks:[{id:'A',line,events:[{day:0,metres:4,before:0}]}],extra:[]},new THREE.Vector3());animation.setTime(.5,part==='body');
    if(part==='cap')animation.group.children[0].visible=false;
    const blocker=new THREE.Mesh(new THREE.BoxGeometry(5,5,1),new THREE.MeshBasicMaterial({color:0xff0000}));blocker.position.set(0,1,6);scene.add(blocker);
    for(const ortho of [false,true]){
     const camera=ortho?new THREE.OrthographicCamera(-5,5,5,-5,.1,100):new THREE.PerspectiveCamera(45,1,.1,100);camera.position.set(0,1,12);camera.lookAt(0,1,0);camera.updateMatrixWorld();
     const pixel=()=>{renderer.render(scene,camera);const gl=renderer.getContext(),bytes=new Uint8Array(4);gl.readPixels(80,80,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return [...bytes];};
     blocker.position.z=6;const behind=pixel();blocker.position.z=-4;const front=pixel();results.push({part,ortho,behind,front});
    }
    animation.clear();blocker.geometry.dispose();blocker.material.dispose();
   }
   renderer.dispose();return results;
  });
  for(const r of results){assert(r.behind[0]>250&&r.behind[1]<5&&r.behind[2]<5,'La mina debe ocultar cuerpo y frente: '+JSON.stringify(r));assert(r.front[2]>10,'El plan delante debe seguir visible: '+JSON.stringify(r));}
  console.log('PASS: cuerpo del proyecto y tapa animada del plan anual se ocultan detrás de sólidos y siguen visibles delante, en perspectiva y ortogonal.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
