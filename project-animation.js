import { createProjectSweep } from './project-sweep.js?v=60';
import { distanceAt } from './project-schedule.js';
import { createBlastHoleGeometry } from './blast-hole.js';
export function createProjectAnimation(THREE,sceneGroup) {
  const group=new THREE.Group();group.userData.annualProjects=true;sceneGroup.add(group);let entries=[];
  const capU=new THREE.Vector3(),capV=new THREE.Vector3(),capPoint=new THREE.Vector3();
  function clear(){for(const mesh of [...group.children]){mesh.geometry.dispose();mesh.material.dispose();group.remove(mesh);}entries=[];}
  function show(e){e.mesh.visible=e.enabled&&e.last>0;if(e.cap)e.cap.visible=e.enabled&&!e.complete&&e.last>0&&e.last<e.length;}
  return {group,clear,
    prepare(review,origin){
      clear();
      for(const task of [...review.tasks,...review.extra.map(line=>({id:'extra-'+line.id,line,events:[]}))].filter(t=>!['metodo','par_bl'].includes(t.status)&&t.line && !t.line.closed && t.line.points.length>1 && t.line.width>0 && t.line.height>0 && Number.isFinite(t.line.width) && Number.isFinite(t.line.height))){
        const line=task.line;
        if(line.type==='BL'){
          const geometry=createBlastHoleGeometry(THREE,line,origin);if(!geometry)continue;
          const advance={value:1},material=new THREE.MeshPhongMaterial({color:0x248bd1,transparent:true,opacity:.28,depthTest:true,depthWrite:false,side:THREE.FrontSide,flatShading:true});
          material.onBeforeCompile=shader=>{shader.uniforms.blastAdvance=advance;shader.vertexShader='attribute vec3 blastBase; uniform float blastAdvance;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=mix(blastBase,position,blastAdvance);');};
          material.customProgramCacheKey=()=> 'blast-hole-boundaries-v1';
          const mesh=new THREE.Mesh(geometry,material);mesh.renderOrder=0;mesh.userData.annualWork=task.id;mesh.userData.blastHole=true;group.add(mesh);
          let key=String(line.id||task.id);if(entries.some(e=>e.key===key))key+='@'+task.id;
          entries.push({key,task,mesh,cap:null,advance,length:1,last:-1,complete:false,enabled:line.visible!==false,opacity:.28,blastHole:true});continue;
        }
        const sweep=createProjectSweep(THREE,line,origin);if(!sweep)continue;
        const {geometry,pieces,profile,length:station}=sweep;
        const advance={value:station};
        const material=new THREE.MeshPhongMaterial({color:0x248bd1,transparent:true,opacity:.28,depthTest:true,depthWrite:false,side:THREE.FrontSide});
        material.onBeforeCompile=shader=>{shader.uniforms.projectAdvance=advance;shader.vertexShader='attribute float projectStation; varying float vProjectStation;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvProjectStation=projectStation;');shader.fragmentShader='uniform float projectAdvance; varying float vProjectStation;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(vProjectStation>projectAdvance+max(0.0001,abs(projectAdvance)*0.000001))discard;');};
        material.customProgramCacheKey=()=> 'project-station-v2';
        const mesh=new THREE.Mesh(geometry,material);mesh.renderOrder=0;mesh.userData.annualWork=task.id;
        // Reusable front cap follows the exact clipped skin, including quad diagonals.
        const capGeometry=new THREE.BufferGeometry(),capIndices=[],count=profile.length*2;
        capGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array((count+1)*3),3));
        for(let i=0;i<count;i++)capIndices.push(0,i+1,(i+1)%count+1);
        capGeometry.setIndex(capIndices);capGeometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),2*(line.width+line.height));
        const cap=new THREE.Mesh(capGeometry,new THREE.MeshBasicMaterial({color:0x71e8ff,transparent:true,opacity:.75,depthTest:true,depthWrite:false,side:THREE.DoubleSide}));cap.renderOrder=0;group.add(mesh,cap);
        let key=String(line.id||task.id);if(entries.some(e=>e.key===key))key+='@'+task.id;
        entries.push({key,task,mesh,cap,pieces,profile,advance,length:station,last:-1,complete:false,enabled:line.visible!==false,opacity:.28});
      }
    },
    setTime(time,complete=false,quantities=null){
      for(const e of entries){e.complete=complete;
        if(e.blastHole){const total=e.task.targetQuantity||e.task.total||e.task.events.reduce((sum,event)=>sum+event.metres,0);const progress=complete?1:total>0?Math.max(0,Math.min(1,(quantities?Number(quantities[e.task.id]||0):distanceAt(e.task.events,time))/total)):0;e.last=progress;e.advance.value=progress;show(e);continue;}
        const quantity=quantities?Number(quantities[e.task.id]||0):distanceAt(e.task.events,time),metres=complete?e.length:e.task.quantityProgress?e.length*Math.max(0,Math.min(1,e.task.targetQuantity>0?quantity/e.task.targetQuantity:0)):Math.min(e.length,quantity);if(metres===e.last){show(e);continue;}e.last=metres;e.advance.value=metres;show(e);
        let lo=0,hi=e.pieces.length;while(lo<hi){const mid=(lo+hi)>>1;if(e.pieces[mid].end<metres)lo=mid+1;else hi=mid;}const index=Math.min(lo,e.pieces.length-1),piece=e.pieces[index];
        e.mesh.geometry.setDrawRange(0,piece?.drawEnd||0);
        if(piece&&!complete&&metres>0&&metres<e.length){
          const fraction=(metres-piece.start)/(piece.end-piece.start),attribute=e.cap.geometry.attributes.position;
          e.cap.position.lerpVectors(piece.a,piece.b,fraction);
          capU.lerpVectors(piece.u0,piece.u1,fraction);capV.lerpVectors(piece.v0,piece.v1,fraction);
          capPoint.set(0,0,0);for(const p of e.profile)capPoint.addScaledVector(capU,p.u/e.profile.length).addScaledVector(capV,p.v/e.profile.length);attribute.setXYZ(0,capPoint.x,capPoint.y,capPoint.z);
          for(let k=0;k<e.profile.length;k++){
            const p=e.profile[k],q=e.profile[(k+1)%e.profile.length];
            capPoint.copy(capU).multiplyScalar(p.u).addScaledVector(capV,p.v);attribute.setXYZ(2*k+1,capPoint.x,capPoint.y,capPoint.z);
            capPoint.copy(piece.u0).multiplyScalar(q.u*(1-fraction)).addScaledVector(piece.v0,q.v*(1-fraction)).addScaledVector(piece.u1,p.u*fraction).addScaledVector(piece.v1,p.v*fraction);
            attribute.setXYZ(2*k+2,capPoint.x,capPoint.y,capPoint.z);
          }
          attribute.needsUpdate=true;
        }
      }
    },
    get works(){return entries.map(e=>({key:e.key,name:e.task.line.name,enabled:e.enabled,opacity:e.opacity}));},
    setWorkVisible(key,value){const e=entries.find(e=>e.key===key);if(e){e.enabled=!!value;show(e);}},
    setAllVisible(value){for(const e of entries){e.enabled=!!value;show(e);}},
    setWorkOpacity(key,value){const e=entries.find(e=>e.key===key);if(e){e.opacity=Math.max(.05,Math.min(1,value));e.mesh.material.opacity=e.opacity;if(e.cap)e.cap.material.opacity=Math.min(1,e.opacity*(.75/.28));}},
    bounds(box){group.updateMatrixWorld(true);let found=false;for(const e of entries)if(e.enabled){box.expandByObject(e.mesh);found=true;}return found;},
    get meshCount(){return entries.length;}
  };
}
