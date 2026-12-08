import { projectMiningPlan, drawMiningPlan } from './mining-geometry.js';
import { layoutWorkMarkers, drawWorkMarkers } from './work-markers.js';
import { createWeeklyVolumes, weeklyAnchors, drawWeeklyDates } from './weekly-volumes.js';
import { combinedPlan } from './production-data.js';

// Read-only rendering: all selections come from the repository tree in the parent.
export function createMiningPlan({ THREE, getOrigin, invalidate }) {
  let drawing = '', records = [], current = null;
  const volumes = createWeeklyVolumes(THREE);
  function update() { current = combinedPlan(records); volumes.rebuild(current, getOrigin(), 'floor'); invalidate(); }
  return {
    volumes,
    setDrawing(value) { if (value !== drawing) { drawing = value; records = []; update(); } },
    clearLines() { records = []; update(); },
    importState(value) { if (value?.drawing !== drawing) return; records = value.plans || []; update(); },
    snapshot() { return current; },
    drawDates(ctx, camera, width, height, matrix = null) {
      for (const record of records) if (record.enabled && record.labels) drawWeeklyDates(ctx, weeklyAnchors(THREE, record.plan, getOrigin()), camera, width, height, false, false, matrix);
    },
    draw(view, ctx, light = false, monochrome = false) {
      if (!current) return;
      const projected = projectMiningPlan(THREE, current.segments, view.camera, getOrigin(), view.width, view.height);
      if (monochrome) drawMiningPlan(ctx, projected, true);
      for (const record of records) if (record.enabled && record.labels) drawWeeklyDates(ctx, weeklyAnchors(THREE, record.plan, getOrigin()), view.camera, view.width, view.height, light, monochrome);
      drawWorkMarkers(ctx, layoutWorkMarkers(THREE, current.works, view.camera, getOrigin(), view.width, view.height, { elevation: 'floor', viewId: view.id, obstacles: projected.flatMap(g => g.polygons) }), light, monochrome);
    },
    bounds() {
      const box = new THREE.Box3(), origin = getOrigin(); if (!current) return box;
      for (const segment of current.segments) for (const end of [segment.a, segment.b]) {
        const radius = Math.max(segment.width, segment.height);
        for (const x of [-radius, radius]) for (const y of [-radius, radius]) for (const z of [-radius, radius]) {
          const p = new THREE.Vector3(end[0]+x,end[1]+y,end[2]+z).sub(origin); p.set(p.x,p.z,-p.y); box.expandByPoint(p);
        }
      }
      return box;
    }
  };
}
