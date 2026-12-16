import { dxfMetrics, spatialMetrics } from './dxfMetrics';
import { transformPoint, type Fit, type XY } from './controlPoints';
import { projectToLatLon } from './model';
import type { DrawingFeature } from './dxf';

export type Preview = {
  preview: XY[][];
  previewMeta: {
    type: string;
    spatial?: boolean;
    handle?: string;
    layer: string;
    color: string | null;
    text?: string | null;
    heights: number[];
  }[];
  previewLimited: boolean;
  skipped: number;
};

// Keep local model coordinates out of Leaflet until a fit has been accepted.
// For tilted drawings each vertex's original Z also affects its map location.
export function registeredFeatures(
  data: Preview,
  fit: Fit,
  target: string,
  file?: string,
): DrawingFeature[] {
  return data.preview.map((vertices, i) => {
    const meta = data.previewMeta[i];
    const transformed = vertices.map((p, j) => {
      const z = meta.heights[j];
      if (fit.mode === 'spatial' && !Number.isFinite(z))
        throw new Error('DXF · Z fehlt / missing Z');
      return transformPoint(fit, p, z);
    });
    return {
      layer: meta.layer,
      type: meta.type,
      handle: meta.handle,
      file,
      ...(transformed.length > 1 ? dxfMetrics(transformed) : {}),
      ...(meta.spatial ||
      (fit.mode === 'spatial' &&
        ['LINE', 'LWPOLYLINE', 'POLYLINE'].includes(meta.type))
        ? spatialMetrics(
            transformed,
            transformed.map((p) => p[2]),
          )
        : {}),
      approximate:
        !meta.spatial &&
        !['LINE', '3DFACE', 'SOLID', 'TRACE'].includes(meta.type),
      color: meta.color ?? 'var(--s-text)',
      kind:
        meta.text != null
          ? 'text'
          : transformed.length === 1
            ? 'point'
            : 'line',
      text: meta.text ?? undefined,
      coords: transformed.map(([x, y]) => projectToLatLon(x, y, target)),
    };
  });
}
