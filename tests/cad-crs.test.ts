import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inferDrawingCrs, installGrid, systems } from '../survey/crs';
import { projectToLatLon } from '../survey/model';
import proj4 from 'proj4';

const sample = (x: number) =>
  [
    0,
    'SECTION',
    2,
    'ENTITIES',
    0,
    'POINT',
    10,
    x,
    20,
    5349738,
    0,
    'ENDSEC',
    0,
    'EOF',
  ].join('\n');
test('DXF source, filename suffix, UTM zone and GK prefix', () => {
  assert.equal(inferDrawingCrs(sample(4468000), 'pond.dxf'), 'EPSG:31468');
  assert.equal(
    inferDrawingCrs(sample(4468000), 'UTM32_EPSG31468.dxf'),
    'EPSG:31468',
  );
  assert.equal(inferDrawingCrs(sample(33410000), 'site.dxf'), 'EPSG:5650');
  assert.equal(inferDrawingCrs(sample(410000), 'UTM33.dxf'), 'EPSG:25833');
  assert.equal(inferDrawingCrs(sample(4468000), 'DB_REF_GK4.dxf'), 'EPSG:5684');
  assert.equal(inferDrawingCrs(sample(4468000), 'EPSG9934.dxf'), 'EPSG:5684');
  assert.equal(inferDrawingCrs(sample(50), 'local.dxf'), 'LOCAL');
  assert.equal(inferDrawingCrs(sample(4468000), 'Teich_lok_KS_25.dxf'), 'LOCAL');
  assert.equal(inferDrawingCrs(sample(410000), 'Teich_lok_KS_clean_LOCAL_to_EPSG25833.dxf'), 'EPSG:25833');
  assert.equal(inferDrawingCrs(sample(50), 'unknown.dxf'), 'LOCAL');
  assert.throws(() => inferDrawingCrs('', 'unknown.dxf'));
});
test('BeTA2007 and DB_REF yield distinct horizontal coordinates', () => {
  installGrid(readFileSync('public/grids/BETA2007.gsb').buffer as ArrayBuffer);
  const a = projectToLatLon(4468000, 5335000, 'EPSG:31468');
  const b = projectToLatLon(691026.107722843, 5336409.329898657, 'EPSG:25832');
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-8);
  const db = projectToLatLon(4468490.317324155, 5348320.463062346, 'EPSG:5684');
  const ref = projectToLatLon(690995.828, 5349738.501, 'EPSG:25832');
  assert.ok(Math.hypot(db[0] - ref[0], db[1] - ref[1]) < 1e-7);
  for (const s of systems)
    assert.ok(proj4('EPSG:4326', s.id, [12, 51]).every(Number.isFinite), s.id);
});

import { gridStep } from '../survey/coordinateGrid';
import { parseDrawing } from '../survey/dxf';

test('grid chooses readable decimal intervals at different scales', () => {
  assert.equal(gridStep(2.2), 2.5);
  assert.equal(gridStep(90), 100);
  // Node versions can round powers of ten one floating-point step apart.
  const expected = 0.00005;
  assert.ok(Math.abs(gridStep(0.00003) - expected) <= Number.EPSILON * expected);
});
test('3DFACE preview closes the perimeter and discards parser padding', () => {
  const text =
    [
      0,
      'SECTION',
      2,
      'ENTITIES',
      0,
      '3DFACE',
      8,
      'base',
      10,
      691000,
      20,
      5353000,
      30,
      0,
      11,
      691002,
      21,
      5353000,
      31,
      0,
      12,
      691002,
      22,
      5353002,
      32,
      0,
      13,
      691000,
      23,
      5353002,
      33,
      0,
      0,
      'ENDSEC',
      0,
      'EOF',
    ].join('\n') + '\n';
  const f = parseDrawing(text, 'test.dxf', 'EPSG:25832').features[0];
  assert.equal(f.coords.length, 5);
  assert.deepEqual(f.coords[0], f.coords[4]);
});
