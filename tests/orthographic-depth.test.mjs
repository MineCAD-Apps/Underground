import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createOrthographicDepthFitter } from '../orthographic-depth.js';
const THREE = createRequire(import.meta.url)('../vendor/three.min.js');
const fit = createOrthographicDepthFitter(THREE);
const group = new THREE.Group();
group.add(new THREE.Mesh(new THREE.BoxGeometry(200, 600, 900)));
group.rotation.set(.5, 1.2, 0); group.position.set(500, -700, 900);
for (const normal of [new THREE.Vector3(.6,.4,1),new THREE.Vector3(0,1,0),new THREE.Vector3(1,0,0)]) {
  for (const zoom of [1,5,20,1000]) for (const pan of [new THREE.Vector3(),new THREE.Vector3(12000,34000,-8000)]) {
    const camera = new THREE.OrthographicCamera(-100/zoom,100/zoom,100/zoom,-100/zoom,.1,100000);
    const target = group.position.clone().add(pan);
    camera.position.copy(target).add(normal);camera.lookAt(target);
    fit(camera, group, target);
    const before = camera.position.clone();
    const position = group.children[0].geometry.getAttribute('position');
    for (let i=0;i<position.count;i++) {
      const point=new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(group.matrixWorld).project(camera);
      assert(point.z>-1&&point.z<1,'Visible geometry must remain between near/far at every zoom and pan');
    }
    camera.left/=2;camera.right/=2;camera.top/=2;camera.bottom/=2;
    fit(camera,group,target);
    assert(before.distanceTo(camera.position)<1e-7,'Orthographic zoom must not advance the camera into geometry');
  }
}
console.log('PASS: profundidad ortogonal conserva la geometría con zoom extremo, giros, paneo y todas las orientaciones.');
