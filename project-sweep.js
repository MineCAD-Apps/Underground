import { projectProfile } from './project-profile.js?v=60';

// A single closed skin: neighboring segments share exactly the same joint ring.
// Original design vertices remain the floor center (or the circular CP axis).
export function createProjectSweep(THREE,line,origin) {
  const profile=projectProfile(line),points=[];
  for(const raw of line.points){const p=new THREE.Vector3(...raw);if(!points.length||p.distanceToSquared(points.at(-1))>1e-16)points.push(p);}
  if(points.length<2)return null;
  const rotation=new THREE.Matrix4().makeRotationX(-Math.PI/2),directions=[],distances=[0];
  for(let i=1;i<points.length;i++){
    const delta=points[i].clone().sub(points[i-1]),length=delta.length();
    directions.push(delta.divideScalar(length));distances.push(distances.at(-1)+length);
  }
  function frame(tangent,previous){
    let side;
    if(line.type==='CP'&&previous)side=previous.clone().addScaledVector(tangent,-previous.dot(tangent));
    else side=new THREE.Vector3(-tangent.y,tangent.x,0);
    if(side.lengthSq()<1e-10){side=new THREE.Vector3(1,0,0).addScaledVector(tangent,-tangent.x);if(side.lengthSq()<1e-10)side.set(0,1,0);}
    side.normalize();return {side,vertical:new THREE.Vector3().crossVectors(tangent,side).normalize()};
  }
  const frames=[];
  for(const tangent of directions)frames.push(frame(tangent,frames.at(-1)?.side));
  const rings=points.map((center,i)=>{
    const incoming=directions[Math.max(0,i-1)],outgoing=directions[Math.min(i,directions.length-1)];
    const tangent=incoming.clone().add(outgoing);if(tangent.lengthSq()<1e-10)tangent.copy(outgoing);else tangent.normalize();
    const base=frames[Math.max(0,i-1)],denominator=incoming.dot(tangent);
    const joinAxis=axis=>{
      const value=axis.clone();
      if(Math.abs(denominator)>.001)value.addScaledVector(incoming,-axis.dot(tangent)/denominator);
      // Avoid unbounded miters at a near reversal; the skin remains connected.
      if(value.length()>2)value.setLength(2);
      return value;
    };
    const u=joinAxis(base.side),v=joinAxis(base.vertical);
    const vertices=profile.map(p=>center.clone().addScaledVector(u,p.u).addScaledVector(v,p.v));
    const sideNormal=new THREE.Vector3().crossVectors(v,tangent),upNormal=new THREE.Vector3().crossVectors(tangent,u);
    const normals=profile.map((p,k)=>{
      if(p.nx!==undefined&&profile[(k+1)%profile.length].nx!==undefined)return sideNormal.clone().multiplyScalar(p.nx).addScaledVector(upNormal,p.ny).normalize();
      const q=profile[(k+1)%profile.length];return u.clone().multiplyScalar(q.u-p.u).addScaledVector(v,q.v-p.v).cross(tangent).normalize();
    });
    return {center,tangent,u,v,vertices,normals,sideNormal,upNormal};
  });
  const positions=[],normals=[],stations=[],pieces=[];
  const vertex=(p,station,normal)=>{const q=p.clone().sub(origin).applyMatrix4(rotation),n=normal.clone().transformDirection(rotation);positions.push(q.x,q.y,q.z);normals.push(n.x,n.y,n.z);stations.push(station);};
  function endCap(ring,station,reverse){
    const center=profile.reduce((sum,p)=>sum.addScaledVector(ring.u,p.u).addScaledVector(ring.v,p.v),ring.center.clone().multiplyScalar(profile.length)).divideScalar(profile.length),normal=ring.tangent.clone().multiplyScalar(reverse?-1:1);
    for(let k=0;k<profile.length;k++){const j=(k+1)%profile.length;vertex(center,station,normal);vertex(ring.vertices[reverse?j:k],station,normal);vertex(ring.vertices[reverse?k:j],station,normal);}
  }
  endCap(rings[0],0,true);
  for(let i=1;i<rings.length;i++){
    const a=rings[i-1],b=rings[i];
    for(let k=0;k<profile.length;k++){
      const j=(k+1)%profile.length;
      const normal=(ring,index)=>{
        const p=profile[index];return p.nx!==undefined&&profile[k].nx!==undefined&&profile[j].nx!==undefined
          ?ring.sideNormal.clone().multiplyScalar(p.nx).addScaledVector(ring.upNormal,p.ny).normalize():ring.normals[k];
      };
      const ak=normal(a,k),aj=normal(a,j),bk=normal(b,k),bj=normal(b,j);
      vertex(a.vertices[k],distances[i-1],ak);vertex(a.vertices[j],distances[i-1],aj);vertex(b.vertices[k],distances[i],bk);
      vertex(a.vertices[j],distances[i-1],aj);vertex(b.vertices[j],distances[i],bj);vertex(b.vertices[k],distances[i],bk);
    }
    pieces.push({drawEnd:positions.length/3,start:distances[i-1],end:distances[i],
      a:a.center.clone().sub(origin).applyMatrix4(rotation),b:b.center.clone().sub(origin).applyMatrix4(rotation),
      u0:a.u.clone().transformDirection(rotation).multiplyScalar(a.u.length()),u1:b.u.clone().transformDirection(rotation).multiplyScalar(b.u.length()),
      v0:a.v.clone().transformDirection(rotation).multiplyScalar(a.v.length()),v1:b.v.clone().transformDirection(rotation).multiplyScalar(b.v.length()),
      tangent:directions[i-1].clone().transformDirection(rotation)});
  }
  endCap(rings.at(-1),distances.at(-1),false);pieces.at(-1).drawEnd=positions.length/3;
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('projectStation',new THREE.Float32BufferAttribute(stations,1));geometry.computeBoundingBox();
  return {geometry,pieces,profile,length:distances.at(-1)};
}
