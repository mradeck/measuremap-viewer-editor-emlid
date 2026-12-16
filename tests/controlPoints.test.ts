import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  type Pair,
  solve,
  applyFit,
  transformPoint,
} from '../survey/controlPoints.ts';

const pair = (x: number, y: number, error = 0, check = false): Pair => ({
  name: 'P',
  source: [4448600 + x, 5377200 + y],
  target: [691000 - 2 * y + error, 5350000 + 2 * x],
  check,
});
const base = [pair(-10, 0), pair(10, 0)];
test('rotation and scale at a large offset, with independent check', () => {
  const fit = solve({ pairs: [...base, pair(0, 5, 0.1, true)], fixed: false });
  assert.ok(fit);
  assert.deepEqual(applyFit(fit, [4448601, 5377205]), [690990, 5350002]);
  assert.equal(fit.rotationDegrees, 90);
  assert.equal(fit.scale, 2);
  assert.equal(fit.rms, 0);
  assert.ok(Math.abs(fit.residuals[2] - 0.1) < 1e-8);
});
test('unit scale retains rotation and exposes disagreement', () => {
  const fit = solve({ pairs: base, fixed: true });
  assert.ok(fit);
  assert.equal(fit.scale, 1);
  assert.equal(fit.rms, 10);
  assert.equal(fit.rotationDegrees, 90);
});
test('multiple controls contribute equally to least squares', () => {
  const fit = solve({ pairs: [...base, pair(0, 0, 3)], fixed: false });
  assert.ok(fit);
  assert.deepEqual(fit.residuals, [1, 1, 2]);
  assert.equal(fit.rms, Math.sqrt(2));
});
test('insufficient, coincident or non-finite controls cannot be used', () => {
  for (const pairs of [
    [],
    [base[0], pair(0, 0, 0, true)],
    [...base, base[0]],
    [...base, pair(NaN, 1)],
    [...base, { ...pair(2, 2), target: base[0].target }],
  ])
    assert.equal(solve({ pairs, fixed: false }), null);
});

test('height offset averages controls only, without scaling Z', () => {
  const pairs = [...base, pair(0, 5, 0, true)].map((p, i) => ({
    ...p,
    sourceZ: 10 * i,
    targetZ: 10 * i + [99, 101, 107][i],
  }));
  const fit = solve({ pairs, fixed: false, mode: 'offset' });
  assert.ok(fit);
  assert.equal(fit.scale, 2);
  assert.equal(fit.targetHeight - fit.sourceHeight, 100);
  assert.equal(fit.heightRms, 1);
  assert.deepEqual(fit.heightResiduals, [1, -1, -7]);
  assert.equal(solve({ pairs: base, mode: 'offset', fixed: false }), null);
});
const spatialPair = ([x, y, z]: number[]): Pair => ({
  name: 'P',
  check: false,
  source: [x, y],
  sourceZ: z,
  target: [691000 + 2 * z, 5350000 + 2 * x],
  targetZ: 500 + 2 * y,
});
test('spatial fit maps all axes and preserves handedness with three controls', () => {
  const pairs = [
    [0, 0, 0],
    [10, 0, 0],
    [0, 10, 0],
  ].map(spatialPair);
  const fit = solve({ pairs, mode: 'spatial', fixed: false });
  assert.ok(fit);
  assert.ok(Math.abs(fit.scale - 2) < 1e-10);
  const q = transformPoint(fit, [4, 5], 6);
  assert.ok(Math.hypot(q[0] - 691012, q[1] - 5350008, q[2] - 510) < 1e-8);
  assert.equal(solve({ pairs, mode: 'spatial', fixed: true })?.scale, 1);
});
test('invalid, collinear and insufficient spatial controls cannot be exported', () => {
  const pairs = [
    [0, 0, 0],
    [1, 1, 1],
    [2, 2, 2],
  ].map(spatialPair);
  for (const points of [
    pairs,
    pairs.slice(0, 2),
    [...pairs, { ...spatialPair([0, 5, 0]), targetZ: NaN }],
    [...pairs, { ...spatialPair([0, 5, 0]), check: true }],
  ]) {
    assert.equal(solve({ pairs: points, mode: 'spatial', fixed: false }), null);
  }
});

import { registeredFeatures } from '../survey/registeredDrawing';
import { projectToLatLon } from '../survey/model';
test('the map uses each vertex height after a spatial rotation', () => {
  const pairs = [
    [0, 0, 0],
    [10, 0, 0],
    [0, 10, 0],
  ].map(spatialPair);
  const fit = solve({ pairs, mode: 'spatial', fixed: false });
  assert.ok(fit);
  const [line] = registeredFeatures(
    {
      preview: [
        [
          [4, 5],
          [4, 5],
        ],
      ],
      previewMeta: [{ layer: 'A', type: 'LINE', color: null, heights: [0, 6] }],
      skipped: 0,
      previewLimited: false,
    },
    fit,
    'EPSG:25832',
  );
  for (const [i, x] of [691000, 691012].entries()) {
    const [lat, lon] = projectToLatLon(x, 5350008, 'EPSG:25832');
    assert.ok(
      Math.hypot(line.coords[i][0] - lat, line.coords[i][1] - lon) < 1e-9,
    );
  }
  const planar = solve({ ...fit, mode: 'plan' });
  assert.equal(planar?.heightRms, undefined);
});
