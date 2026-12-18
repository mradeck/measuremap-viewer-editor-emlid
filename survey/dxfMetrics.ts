export function dxfMetrics(points: readonly (readonly number[])[]): {
  length: number;
  area?: number;
} {
  if (points.length < 2) return { length: 0 };

  const [originX, originY] = points[0];
  const [endX, endY] = points[points.length - 1];
  const closed = points.length >= 4 && originX === endX && originY === endY;
  let length = 0;
  let twiceArea = 0;

  for (let i = 1; i < points.length; i++) {
    const [previousX, previousY] = points[i - 1];
    const [x, y] = points[i];
    length += Math.hypot(x - previousX, y - previousY);
    if (closed) {
      // Translate before multiplying to preserve precision at large projected coordinates.
      twiceArea +=
        (previousX - originX) * (y - originY) -
        (x - originX) * (previousY - originY);
    }
  }

  return closed ? { length, area: Math.abs(twiceArea) / 2 } : { length };
}

// Sum individual sloping segments. A rise followed by a fall cannot be
// represented by the difference in elevation between the two endpoints.
export function spatialMetrics(
  points: readonly (readonly number[])[],
  heights?: number[],
) {
  if (
    !heights ||
    points.length < 2 ||
    heights.length !== points.length ||
    !heights.every(Number.isFinite)
  )
    return {};
  // Signed grade in DXF vertex order, independent of screen projection.
  const grades: (number | null)[] = [];
  let length3d = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const rise = heights[i] - heights[i - 1];
    grades.push(run ? (100 * rise) / run : null);
    length3d += Math.hypot(run, rise);
  }
  return { length3d, heights, grades };
}

type Point = { x: number; y: number };
export function segmentHeight(
  a: Point,
  b: Point,
  p: Point,
  z0: number,
  z1: number,
) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    den = dx * dx + dy * dy;
  if (!den) return z0 === z1 ? z0 : null;
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / den),
  );
  return z0 + t * (z1 - z0);
}
