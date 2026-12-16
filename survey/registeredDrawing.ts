import { applyFit, type Fit, type XY } from './controlPoints';
import { projectToLatLon } from './model';
import type { DrawingFeature } from './dxf';

export type Preview = {
  preview: XY[][];
  previewMeta: {
    type: string;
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
): DrawingFeature[] {
  return data.preview.map((vertices, i) => {
    const meta = data.previewMeta[i];
    const coords = vertices.map((p, j) => {
      const z = meta.heights[j];
      if (fit.mode === 'spatial' && !Number.isFinite(z))
        throw new Error('DXF · Z fehlt / missing Z');
      const [x, y] = applyFit(fit, p, z);
      return projectToLatLon(x, y, target);
    });
    return {
      layer: meta.layer,
      color: meta.color ?? 'var(--s-text)',
      kind: meta.text != null ? 'text' : coords.length === 1 ? 'point' : 'line',
      text: meta.text ?? undefined,
      coords,
    };
  });
}
