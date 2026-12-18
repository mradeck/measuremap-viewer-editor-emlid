import proj4 from 'proj4';
import { translate as t } from '../ui/translations';
export type Affine = [number, number, number, number, number, number];
export function pixelToWorld(
  a: Affine,
  x: number,
  y: number,
): [number, number] {
  return [a[0] * x + a[1] * y + a[2], a[3] * x + a[4] * y + a[5]];
}
export function worldToPixel(
  a: Affine,
  x: number,
  y: number,
): [number, number] {
  const det = a[0] * a[4] - a[1] * a[3];
  if (!Number.isFinite(det) || Math.abs(det) < 1e-20)
    throw new Error(t('GeoTIFF: ungültige Georeferenzierung.'));
  return [
    (a[4] * (x - a[2]) - a[1] * (y - a[5])) / det,
    (-a[3] * (x - a[2]) + a[0] * (y - a[5])) / det,
  ];
}
export function rasterCrs(keys: Record<string, any>): string {
  const projected = Number(keys.ProjectedCSTypeGeoKey),
    geographic = Number(keys.GeographicTypeGeoKey);
  const code =
    projected && projected !== 32767
      ? projected
      : keys.GTModelTypeGeoKey === 2
        ? geographic
        : 0;
  if (
    (code >= 32601 && code <= 32660) ||
    (code >= 32701 && code <= 32760) ||
    (code >= 25828 && code <= 25838)
  ) {
    const zone = code % 100;
    proj4.defs(
      `EPSG:${code}`,
      `+proj=utm +zone=${zone} ${code >= 32701 && code <= 32760 ? '+south ' : ''}+ellps=${code >= 25828 && code <= 25838 ? 'GRS80' : 'WGS84'} +units=m +no_defs`,
    );
  }
  const crs = `EPSG:${code}`;
  if (!code || !proj4.defs(crs))
    throw new Error(
      t(
        'GeoTIFF: fehlendes oder nicht unterstütztes CRS ({crs}). Bitte als ETRS89/UTM, WGS84/UTM, EPSG:4326 oder EPSG:3857 exportieren.',
        { crs: code || '—' },
      ),
    );
  return crs;
}
