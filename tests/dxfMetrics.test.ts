import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dxfMetrics,
  spatialMetrics,
  segmentHeight,
} from '../survey/dxfMetrics';

test('DXF metrics sum only the supplied planar segments', () => {
  assert.deepEqual(dxfMetrics([]), { length: 0 });
  assert.deepEqual(dxfMetrics([[1, 2]]), { length: 0 });
  assert.deepEqual(
    dxfMetrics([
      [0, 0, 100],
      [3, 4, 200],
      [6, 4, 300],
    ]),
    { length: 8 },
  );
  assert.deepEqual(
    dxfMetrics([
      [0, 0],
      [3, 0],
      [3, 4],
    ]),
    { length: 7 },
  );
  assert.deepEqual(
    dxfMetrics([
      [0, 0],
      [3, 0],
      [3, 4],
      [0, 0.000001],
    ]),
    { length: 7 + Math.hypot(3, 4 - 0.000001) },
  );
  assert.deepEqual(
    dxfMetrics([
      [0, 0],
      [3, 0],
      [0, 0],
    ]),
    { length: 6 },
  );
});

test('DXF metrics calculate absolute area for an explicitly closed ring at large coordinates', () => {
  const x = 696900;
  const y = 5353800;
  const ring = [
    [x, y],
    [x + 0.25, y],
    [x + 0.25, y + 0.125],
    [x, y + 0.125],
    [x, y],
  ];
  const expected = { length: 0.75, area: 0.03125 };
  assert.deepEqual(dxfMetrics(ring), expected);
  assert.deepEqual(dxfMetrics([...ring].reverse()), expected);
});

test('3D length includes every rise and fall, cursor Z clamps to the segment', () => {
  const points = [
    [0, 0],
    [3, 0],
    [6, 0],
  ];
  assert.equal(spatialMetrics(points, [100, 104, 100]).length3d, 10);
  assert.equal(spatialMetrics(points, [100, 104]).length3d, undefined);
  const a = { x: 0, y: 0 },
    b = { x: 12, y: 0 };
  assert.equal(segmentHeight(a, b, { x: 3, y: 4 }, 100, 104), 101);
  assert.equal(segmentHeight(a, b, { x: 18, y: 0 }, 104, 100), 100);
  assert.equal(segmentHeight(a, a, a, 100, 104), null);
});

test("grade uses each horizontal run in vertex order, including vertical segments", () => {
  const profile = spatialMetrics(
    [[0, 0], [3, 4], [3, 14], [6, 14], [6, 14]],
    [100, 101, 100, 100, 105],
  );
  assert.deepEqual(profile.grades, [20, -10, 0, null]);
});
