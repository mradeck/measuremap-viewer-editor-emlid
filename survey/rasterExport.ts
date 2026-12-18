import proj4 from 'proj4';
import { writeArrayBuffer } from 'geotiff';
import { prepareCrs, systemFor } from './crs';
import {
  type Affine,
  pixelToWorld,
  worldToPixel,
  rasterCrs,
} from './rasterCoordinates';
import { warpGrid } from './ortho-warp';
import { sampleRaster } from './ortho-sampling';

export interface RasterJob {
  size: { width: number; height: number };
  source: string;
  target: string;
  affine: Affine;
  pixels: Uint8Array;
  gridUrl?: string;
}

function reproject({ source, target, affine, size, pixels }: RasterJob) {
  const { width: w, height: h } = size;
  const transform = proj4(source, target);
  const check = (p: number[]) => {
    if (!p || !Number.isFinite(p[0] + p[1])) throw new Error('CRS_OUTSIDE');
    return p;
  };
  function forward(x: number, y: number) {
    return check(transform.forward(pixelToWorld(affine, x, y)));
  }

  // Orient the new raster along the projected midlines, including convergence.
  // Densify the boundary so curved edges have room in the new pixel grid.
  const centre = forward(w / 2, h / 2);
  const left = forward(0, h / 2),
    right = forward(w, h / 2),
    top = forward(w / 2, 0),
    bottom = forward(w / 2, h);
  const axes: Affine = [
    (right[0] - left[0]) / w,
    (bottom[0] - top[0]) / h,
    centre[0],
    (right[1] - left[1]) / w,
    (bottom[1] - top[1]) / h,
    centre[1],
  ];
  let halfW = w / 2,
    halfH = h / 2;
  for (let i = 0; i <= 64; i++) {
    for (const p of [
      forward((w * i) / 64, 0),
      forward((w * i) / 64, h),
      forward(0, (h * i) / 64),
      forward(w, (h * i) / 64),
    ]) {
      const [x, y] = worldToPixel(axes, p[0], p[1]);
      halfW = Math.max(halfW, Math.abs(x));
      halfH = Math.max(halfH, Math.abs(y));
    }
  }
  const a = (axes[0] * 2 * halfW) / w,
    b = (axes[1] * 2 * halfH) / h,
    d = (axes[3] * 2 * halfW) / w,
    e = (axes[4] * 2 * halfH) / h;
  const output: Affine = [
    a,
    b,
    centre[0] - (a * w + b * h) / 2,
    d,
    e,
    centre[1] - (d * w + e * h) / 2,
  ];
  const src = {
    ...size,
    pixels: new Uint8ClampedArray(
      pixels.buffer,
      pixels.byteOffset,
      pixels.byteLength,
    ),
  };
  const result = new Uint8ClampedArray(pixels.length);
  // Inverse mapping avoids holes. Reuse the map's alpha-aware interpolation.
  const tile = 128;
  for (let y = 0; y < h; y += tile)
    for (let x = 0; x < w; x += tile) {
      const nx = Math.min(tile, w - x),
        ny = Math.min(tile, h - y);
      const xy = warpGrid(
        nx,
        (i, j) => {
          const p = check(
            transform.inverse(pixelToWorld(output, x + i + 0.5, y + j + 0.5)),
          );
          return worldToPixel(affine, p[0], p[1]);
        },
        0.01,
        ny,
      );
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const n = (j * nx + i) * 2,
            u = xy[n],
            v = xy[n + 1];
          if (u >= 0 && u < w && v >= 0 && v < h)
            sampleRaster(
              src,
              u - 0.5,
              v - 0.5,
              result,
              ((y + j) * w + x + i) * 4,
            );
        }
    }
  return { matrix: output, rgba: new Uint8Array(result.buffer) };
}

export async function encodeRaster(job: RasterJob) {
  const { size, pixels, source, target, gridUrl } = job;
  const system = systemFor(target);
  if (!system || pixels.length !== 4 * size.width * size.height)
    throw new Error('Invalid GeoTIFF parameters');
  await Promise.all([prepareCrs(source, gridUrl), prepareCrs(target, gridUrl)]);
  if (!proj4.defs(source))
    rasterCrs({ ProjectedCSTypeGeoKey: Number(source.split(':')[1]) });
  const {
    matrix: [a, b, c, d, e, f],
    rgba,
  } = source === target ? { matrix: job.affine, rgba: pixels } : reproject(job);
  return writeArrayBuffer(rgba, {
    ...size,
    PhotometricInterpretation: 2,
    SamplesPerPixel: 4,
    BitsPerSample: [8, 8, 8, 8],
    ExtraSamples: [2],
    GTModelTypeGeoKey: 1,
    ProjectedCSTypeGeoKey: system.code,
    GTRasterTypeGeoKey: 1,
    ModelTransformation: [a, b, 0, c, d, e, 0, f, 0, 0, 1, 0, 0, 0, 0, 1],
  });
}
