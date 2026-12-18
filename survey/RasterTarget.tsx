import { useState } from 'react';
import { systems, systemFor, crsLabel } from './crs';
import type { RasterJob } from './rasterExport';
import type { Ortho } from './ortho';

export function RasterTarget({
  value,
  onChange,
  de,
  disabled,
}: {
  value: string;
  onChange: (s: string) => void;
  de: boolean;
  disabled: boolean;
}) {
  return (
    <label className="raster-target">
      {de ? 'Ziel-CRS' : 'Target CRS'}
      <select
        value={value}
        title={crsLabel(value)}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {systems.map(({ id }) => (
          <option key={id} value={id}>
            {crsLabel(id)}
          </option>
        ))}
      </select>
    </label>
  );
}

export async function exportRaster(job: RasterJob, name: string, de: boolean) {
  const worker = new Worker(new URL('./fitExport.worker.ts', import.meta.url), {
    type: 'module',
  });
  try {
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(e.message));
      worker.onmessage = ({ data }) => {
        if (data instanceof ArrayBuffer) return resolve(data);
        reject(
          new Error(
            data === 'CRS_OUTSIDE'
              ? de
                ? 'Bild außerhalb des gültigen Transformationsbereichs.'
                : 'Image outside the transformation area.'
              : data,
          ),
        );
      };
      const gridUrl = new URL('./grids/BETA2007.gsb', document.baseURI).href;
      worker.postMessage({ ...job, gridUrl }, [job.pixels.buffer]);
    });
    return new File([bytes], name, { type: 'image/tiff' });
  } finally {
    worker.terminate();
  }
}

export function LayerExport({
  image,
  file,
  download,
  de,
  selection,
  onSelect,
}: {
  selection?: string;
  onSelect: (target: string) => void;
  image: Ortho;
  file: File;
  download: (file: File, name: string) => void;
  de: boolean;
}) {
  const target = selection ?? (systemFor(image.crs) ? image.crs : 'EPSG:25832');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    if (target === image.crs) {
      download(file, file.name);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { width, height, affine, crs: source } = image;
      const stem = file.name.replace(/\.tiff?$/i, '');
      const code = source.replace(':', '');
      const prefix = stem.toUpperCase().endsWith(code)
        ? stem
        : stem + '_' + code;
      const name = prefix + '_to_' + target.replace(':', '') + '.tif';
      const { pixels } = await image.readWindow([0, 0, width, height]);
      const result = await exportRaster(
        {
          source,
          target,
          affine,
          size: { width, height },
          pixels: new Uint8Array(pixels.buffer),
        },
        name,
        de,
      );
      download(result, name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="layer-export">
      <summary>GeoTIFF-Export</summary>
      <RasterTarget
        de={de}
        value={target}
        onChange={(value) => {
          onSelect(value);
          setError('');
        }}
        disabled={busy}
      />
      {target !== image.crs && (
        <small>
          {de
            ? 'Bildexport · 8 Bit je Farbkanal, mit Transparenz'
            : 'Image export · 8 bits per channel with transparency'}
        </small>
      )}
      <button
        type="button"
        className="image-download"
        disabled={busy}
        onClick={() => void save()}
      >
        {busy ? '…' : 'GeoTIFF ↓'}
      </button>
      {error && <small role="alert">{error}</small>}
    </details>
  );
}
