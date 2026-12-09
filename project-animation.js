import { projectProfile } from './project-profile.js?v=33';
import { distanceAt } from './project-schedule.js';
export function createProjectAnimation(THREE,sceneGroup) {
  const group=new THREE.Group();group.userData.annualProjects=true;sceneGroup.add(group);let entries=[];
  const rotation=new THREE.Matrix4().makeRotationX(-Math.PI/2);
  function clear(){for(const mesh of [...group.children]){mesh.geometry.dispose();mesh.material.dispose();group.remove(mesh);}entries=[];}
  function show(e){e.mesh.visible=e.enabled&&e.last>0;e.cap.visible=e.enabled&&!e.complete&&e.last>0&&e.last<e.length;}
  return {group,clear,
    prepare(review,origin){
      clear();
      for(const task of [...review.tasks,...review.extra.map(line=>({id:'extra-'+line.id,line,events:[]}))].filter(t=>t.line && !t.line.closed && t.line.points.length>1 && t.line.width>0 && t.line.height>0 && Number.isFinite(t.line.width) && Number.isFinite(t.line.height))){
        const line=task.line,positions=[],normals=[],stations=[],pieces=[],circular=line.type==='CP',profile=projectProfile(line);let station=0;
        for(let i=1;i<line.points.length;i++){
          const a=new THREE.Vector3(...line.points[i-1]),b=new THREE.Vector3(...line.points[i]),length=a.distanceTo(b);if(length<1e-8)continue;
          const tangent=b.clone().sub(a).normalize(),side=new THREE.Vector3(-tangent.y,tangent.x,0);if(side.lengthSq()<1e-10)side.set(1,0,0);else side.normalize();
          const vertical=new THREE.Vector3().crossVectors(tangent,side).normalize();
          const rings=[a,b].map(center=>profile.map(p=>center.clone().addScaledVector(side,p.u).addScaledVector(vertical,p.v)));
          const capOffset=vertical.clone().multiplyScalar(circular?0:line.height/2),centers=[a.clone().add(capOffset),b.clone().add(capOffset)];
          const front=tangent.clone().transformDirection(rotation),back=front.clone().negate();
          const vertex=(p,s,n)=>{const q=p.clone().sub(origin).applyMatrix4(rotation);positions.push(q.x,q.y,q.z);stations.push(s);normals.push(n.x,n.y,n.z);};
          for(let k=0;k<profile.length;k++){
            const j=(k+1)%profile.length,pk=profile[k],pj=profile[j];
            vertex(centers[0],station,back);vertex(rings[0][j],station,back);vertex(rings[0][k],station,back);
            vertex(centers[1],station+length,front);vertex(rings[1][k],station+length,front);vertex(rings[1][j],station+length,front);
            let nk,nj;
            if(pk.nx!==undefined&&pj.nx!==undefined){nk=side.clone().multiplyScalar(pk.nx).addScaledVector(vertical,pk.ny);nj=side.clone().multiplyScalar(pj.nx).addScaledVector(vertical,pj.ny);}
            else {const du=pj.u-pk.u,dv=pj.v-pk.v;nk=side.clone().multiplyScalar(dv).addScaledVector(vertical,-du).normalize();nj=nk.clone();}
            nk.transformDirection(rotation);nj.transformDirection(rotation);
            vertex(rings[0][k],station,nk);vertex(rings[0][j],station,nj);vertex(rings[1][k],station+length,nk);
            vertex(rings[0][j],station,nj);vertex(rings[1][j],station+length,nj);vertex(rings[1][k],station+length,nk);
          }
          pieces.push({drawEnd:positions.length/3,start:station,end:station+length,a:a.sub(origin).applyMatrix4(rotation),b:b.sub(origin).applyMatrix4(rotation),offset:new THREE.Vector3(),basis:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side.transformDirection(rotation),vertical.transformDirection(rotation),tangent.transformDirection(rotation)))});
          station+=length;
        }
        if(!pieces.length)continue;
        const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('projectStation',new THREE.Float32BufferAttribute(stations,1));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.computeBoundingBox();
        const advance={value:station};
        const material=new THREE.MeshPhongMaterial({color:0x248bd1,transparent:true,opacity:.28,depthTest:false,depthWrite:false,side:THREE.FrontSide});
        material.onBeforeCompile=shader=>{shader.uniforms.projectAdvance=advance;shader.vertexShader='attribute float projectStation; varying float vProjectStation;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvProjectStation=projectStation;');shader.fragmentShader='uniform float projectAdvance; varying float vProjectStation;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(vProjectStation>projectAdvance+max(0.0001,abs(projectAdvance)*0.000001))discard;');};
        material.customProgramCacheKey=()=> 'project-station-v2';
        const mesh=new THREE.Mesh(geometry,material);mesh.renderOrder=6;mesh.userData.annualWork=task.id;
        const shape=new THREE.Shape();profile.forEach((p,i)=>i?shape.lineTo(p.u,p.v):shape.moveTo(p.u,p.v));shape.closePath();
        const cap=new THREE.Mesh((circular?new THREE.CircleGeometry(line.height/2,12):new THREE.ShapeGeometry(shape)),new THREE.MeshBasicMaterial({color:0x71e8ff,transparent:true,opacity:.75,depthTest:false,depthWrite:false,side:THREE.DoubleSide}));cap.renderOrder=7;group.add(mesh,cap);
        let key=String(line.id||task.id);if(entries.some(e=>e.key===key))key+='@'+task.id;
        entries.push({key,task,mesh,cap,pieces,advance,length:station,last:-1,complete:false,enabled:line.visible!==false,opacity:.28});
      }
    },
    setTime(time,complete=false){
      for(const e of entries){e.complete=complete;const metres=complete?e.length:Math.min(e.length,distanceAt(e.task.events,time));if(metres===e.last){show(e);continue;}e.last=metres;e.advance.value=metres;show(e);
        let lo=0,hi=e.pieces.length;while(lo<hi){const mid=(lo+hi)>>1;if(e.pieces[mid].end<metres)lo=mid+1;else hi=mid;}const index=Math.min(lo,e.pieces.length-1),piece=e.pieces[index];
        e.mesh.geometry.setDrawRange(0,piece?.drawEnd||0);
        if(piece&&!complete&&metres>0&&metres<e.length){const fraction=(metres-piece.start)/(piece.end-piece.start);e.cap.position.lerpVectors(piece.a,piece.b,fraction).add(piece.offset);e.cap.quaternion.copy(piece.basis);}
      }
    },
    get works(){return entries.map(e=>({key:e.key,name:e.task.line.name,enabled:e.enabled,opacity:e.opacity}));},
    setWorkVisible(key,value){const e=entries.find(e=>e.key===key);if(e){e.enabled=!!value;show(e);}},
    setAllVisible(value){for(const e of entries){e.enabled=!!value;show(e);}},
    setWorkOpacity(key,value){const e=entries.find(e=>e.key===key);if(e){e.opacity=Math.max(.05,Math.min(1,value));e.mesh.material.opacity=e.opacity;e.cap.material.opacity=Math.min(1,e.opacity*(.75/.28));}},
    bounds(box){group.updateMatrixWorld(true);let found=false;for(const e of entries)if(e.enabled){box.expandByObject(e.mesh);found=true;}return found;},
    get meshCount(){return entries.length;}
  };
}
