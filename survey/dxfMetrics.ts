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
