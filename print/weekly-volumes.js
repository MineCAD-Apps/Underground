export const WEEK_DATE_STYLE = Object.freeze({ pixels: 14, pdfPoints: 8.4, offset: 10 });
import {dipOffset,miningType} from '../project-profile.js';
// Shared by the 3D viewer, the two orthographic views and the PDF capture.
export function prismVertices(THREE, segment, origin, elevation = 'floor') {
  if(miningType(segment.type)==='BL')throw Error('El volumen BL requiere sus dos líneas compañeras en el plan anual.');
  const a = new THREE.Vector3(...segment.a), b = new THREE.Vector3(...segment.b);
  const tangent = b.clone().sub(a).normalize(), side = new THREE.Vector3(-tangent.y, tangent.x, 0);
  if (side.lengthSq() < 1e-10) side.set(1, 0, 0); else side.normalize();
  const vertical = new THREE.Vector3().crossVectors(tangent, side).normalize(), corners = [];
  const shear=miningType(segment.type)==='CR'?-dipOffset(segment):0;
  for (const end of [a, b]) for (const x of [-.5, .5]) for (const z of (elevation === 'center' ? [-.5, .5] : [0, 1])) {
    const p = end.clone().addScaledVector(side, x * segment.width+z*shear).addScaledVector(vertical, z * segment.height).sub(origin);
    corners.push([p.x, p.z, -p.y]);
  }
  // Outward winding, including the two end caps.
  return [[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]].flatMap(face => face.flatMap(i => corners[i]));
}
export function createWeeklyVolumes(THREE, { occlude = false } = {}) {
  const scene = new THREE.Scene(), group = new THREE.Group(); scene.add(group); group.userData.productionPlan = true;
  scene.add(new THREE.AmbientLight(0xffffff, .8));
  const sun = new THREE.DirectionalLight(0xffffff, .6); sun.position.set(1, 3, 2); scene.add(sun);
  function clear() { for (const mesh of [...group.children]) { mesh.geometry.dispose(); mesh.material.dispose(); group.remove(mesh); } }
  return { scene, group, clear,
    rebuild(plan, origin, elevation) {
      clear(); if (!plan) return;
      const groups = new Map();
      for (const s of plan.segments) {
        const key = s.name + '\0' + s.week;
        if (!groups.has(key)) groups.set(key, { color: s.color, vertices: [] });
        groups.get(key).vertices.push(...prismVertices(THREE, s, origin, elevation));
      }
      for (const data of groups.values()) {
        const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.vertices, 3)); geometry.computeVertexNormals();
        const material = new THREE.MeshPhongMaterial({ color: data.color, transparent: true, opacity: .42, depthWrite: false, depthTest: occlude, side: THREE.FrontSide, shininess: 18 });
        const mesh = new THREE.Mesh(geometry, material); mesh.userData.weeklyPlan = true; mesh.renderOrder = occlude ? 0 : 5; group.add(mesh);
      }
    }
  };
}
export function weeklyAnchors(THREE, plan, origin, elevation = 'floor') {
  if (!plan) return [];
  const groups = new Map();
  for (const s of plan.segments) {
    const key = s.name + '\0' + s.week, len = Math.hypot(...s.a.map((v, i) => s.b[i] - v));
    if (!groups.has(key)) groups.set(key, { segments: [], length: 0, color: s.color, text: plan.legend.find(w => w.week === s.week)?.text || s.week, name: s.name });
    const g = groups.get(key); g.segments.push([s, len]); g.length += len;
  }
  return [...groups.values()].map(g => {
    let distance = g.length / 2, segment, t;
    for (const [s, len] of g.segments) { segment = s; t = len ? Math.min(1, distance / len) : 0; if (distance <= len) break; distance -= len; }
    const p = new THREE.Vector3(...segment.a).lerp(new THREE.Vector3(...segment.b), t);
    if (elevation !== 'center') p.z += segment.height / 2;
    p.sub(origin); p.set(p.x, p.z, -p.y);
    return { point: p, text: g.text, name: g.name, color: g.color };
  });
}
export function drawWeeklyDates(ctx, anchors, camera, width, height, light, monochrome = false, matrix = null) {
  ctx.save(); ctx.font = WEEK_DATE_STYLE.pixels + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  for (const anchor of anchors) {
    const p = anchor.point.clone(); if (matrix) p.applyMatrix4(matrix); p.project(camera);
    if (p.z < -1 || p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue;
    ctx.save(); ctx.translate((p.x + 1) * width / 2 + WEEK_DATE_STYLE.offset, (1 - p.y) * height / 2); ctx.rotate(-Math.PI / 2);
    ctx.lineWidth = 3; ctx.strokeStyle = light ? '#ffffff' : '#0d1117'; ctx.strokeText(anchor.text, 0, 0);
    ctx.fillStyle = monochrome ? '#000000' : '#' + anchor.color.toString(16).padStart(6, '0'); ctx.fillText(anchor.text, 0, 0); ctx.restore();
  }
  ctx.restore();
}
