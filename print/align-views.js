// Plan and profile share their horizontal azimuth axis, but have different vertical axes.
// Match drawing units per screen pixel, not frustum heights, since pane heights can differ.
export function alignViewToReference(reference, target, horizontalAxis) {
  target.halfHeight = reference.halfHeight * target.height / reference.height;
  const shift = reference.center.dot(horizontalAxis) - target.center.dot(horizontalAxis);
  target.center.addScaledVector(horizontalAxis, shift);
  target.dirty = true;
}
