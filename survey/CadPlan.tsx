import { dxfHover } from './dxfHover';
import { DrawingEye } from './DxfMerge';
import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import proj4 from 'proj4';
import type { DrawingFeature, DrawingDocument } from './dxf';
import { coordinateGrid } from './coordinateGrid';
import { usePreferences } from '../ui/preferences';

export function renderCad(
  group: L.LayerGroup,
  features: DrawingFeature[],
  labels: boolean,
  foreground: string,
) {
  for (const f of features) {
    const color = f.color === 'var(--s-text)' ? foreground : f.color;
    if (f.kind === 'line')
      L.polyline(f.coords, {
        color,
        weight: 2,
        opacity: 0.9,
        interactive: false,
      }).addTo(group);
    else if (f.kind === 'point')
      L.circleMarker(f.coords[0], {
        radius: 2,
        color,
        weight: 1,
        interactive: false,
      }).addTo(group);
    else if (labels) {
      const el = document.createElement('span');
      el.textContent = f.text || '';
      el.style.color = color;
      L.marker(f.coords[0], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: 'dxf-label',
          html: el,
          iconSize: [110, 20],
        }),
      }).addTo(group);
    }
  }
}

export function CadPlan({
  view,
  features,
  crs,
  grid,
  fit,
  labels,
  show,
}: {
  view: React.MutableRefObject<(() => L.LatLngBounds) | null>;
  features: DrawingFeature[];
  crs: string;
  grid: boolean;
  fit: number;
  labels: boolean;
  show: boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const { theme, language } = usePreferences();
  const project = useMemo(() => proj4('EPSG:4326', crs), [crs]);
  const origin = useRef([0, 0]);
  const coordinates = useMemo(() => {
    const projected = features
      .map((f) => ({
        ...f,
        coords: f.coords.map(([lat, lon]): [number, number] => {
          const [x, y] = project.forward([lon, lat]);
          return [y, x];
        }),
      }))
      .filter((f) => f.coords.every(([y, x]) => Number.isFinite(x + y)));
    return projected;
  }, [features, project]);
  useEffect(() => {
    const m = L.map(host.current!, {
      crs: L.CRS.Simple,
      minZoom: -18,
      maxZoom: 32,
      preferCanvas: true,
      zoomSnap: 0.25,
    });
    map.current = m;
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(host.current!);
    return () => {
      observer.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const m = map.current!,
      b = L.latLngBounds([]);
    for (const f of coordinates)
      if (labels || f.kind !== 'text') for (const pt of f.coords) b.extend(pt);
    if (!b.isValid())
      for (const f of coordinates) for (const pt of f.coords) b.extend(pt);
    if (!b.isValid()) {
      if (!m.getZoom()) m.setView([0, 0], 1);
      return;
    }
    const center = b.getCenter();
    origin.current = [center.lng, center.lat];
    m.fitBounds(
      L.latLngBounds(
        [b.getSouth() - center.lat, b.getWest() - center.lng],
        [b.getNorth() - center.lat, b.getEast() - center.lng],
      ),
      {
        padding: [42, 42],
        maxZoom:
          crs === 'EPSG:4326' || crs === 'EPSG:4258' || crs === 'EPSG:5681'
            ? 26
            : 9,
        animate: false,
      },
    );
  }, [crs, fit]);
  useEffect(() => {
    view.current = () => {
      const bounds = map.current!.getBounds();
      const [x,y] = origin.current;
      return L.latLngBounds([bounds.getNorthWest(), bounds.getNorthEast(), bounds.getSouthEast(), bounds.getSouthWest()].map(p => {
        const [lng,lat] = project.inverse([x+p.lng,y+p.lat]);
        return L.latLng(lat,lng);
      }));
    };
    return () => { view.current = null; };
  },[project,view]);
  useEffect(() => {
    if (grid) return coordinateGrid(map.current!, crs, origin.current);
  }, [grid, crs, fit]);
  useEffect(() => {
    if (!show) return;
    const [ox, oy] = origin.current;
    const group = L.layerGroup().addTo(map.current!);
    const paths = coordinates.map((f) => ({
      ...f,
      coords: f.coords.map(([y, x]): [number, number] => [y - oy, x - ox]),
    }));
    renderCad(
      group,
      paths,
      labels,
      getComputedStyle(host.current!).getPropertyValue('--s-text').trim(),
    );
    const detach = dxfHover(
      map.current!,
      paths.filter((f) => labels || f.kind !== 'text'),
      language === 'de',
    );
    return () => {
      detach();
      group.remove();
    };
  }, [coordinates, show, labels, theme, fit, language]);
  return <div ref={host} className="survey-map cad-plan" />;
}

export function CadLayers({
  docs,
  update,
}: {
  docs: DrawingDocument[];
  update: React.Dispatch<React.SetStateAction<DrawingDocument[]>>;
}) {
  const { language } = usePreferences();
  const layers = useMemo(
    () =>
      docs.map((doc) => {
        const colors = new Map<string, string>();
        for (const f of doc.features)
          if (!colors.has(f.layer)) colors.set(f.layer, f.color);
        return [...colors];
      }),
    [docs],
  );
  return (
    <>
      {docs.map((doc, i) => (
        <div className="viewer-drawing" key={doc.id}>
          <DrawingEye
            visible={doc.visible}
            name={doc.name}
            de={language === 'de'}
            toggle={() =>
              update((old) =>
                old.map((d) =>
                  d.id === doc.id ? { ...d, visible: !d.visible } : d,
                ),
              )
            }
          />
          <details className="viewer-layers">
            <summary>
              {language === 'de' ? 'DXF-Layer' : 'DXF layers'} ·{' '}
              {layers[i].length} {docs.length > 1 && ' · ' + doc.name}
            </summary>
            <div className="dxf-layers">
              {layers[i].map(([layer, color]) => (
                <label key={layer}>
                  <input
                    type="checkbox"
                    aria-label={doc.name + ' · ' + layer}
                    checked={!doc.hiddenLayers.includes(layer)}
                    onChange={(e) => {
                      const checked = e.currentTarget.checked;
                      update((old) =>
                        old.map((d) =>
                          d.id === doc.id
                            ? {
                                ...d,
                                hiddenLayers: checked
                                  ? d.hiddenLayers.filter((l) => l !== layer)
                                  : [...d.hiddenLayers, layer],
                              }
                            : d,
                        ),
                      );
                    }}
                  />
                  <i className="dxf-color" style={{ background: color }} />
                  {layer}
                </label>
              ))}
            </div>
          </details>
        </div>
      ))}
    </>
  );
}
