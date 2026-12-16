import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import proj4 from 'proj4';
import { Maximize, Minimize, LocateFixed, Trash2, Pencil } from 'lucide-react';
import type { Preview } from './registeredDrawing';
import { prepareCrs } from './crs';
import { coordinateGrid } from './coordinateGrid';
import {
  applyFit,
  type Fit,
  type Registration,
  type XY,
} from './controlPoints';
import { useViewerFullscreen } from './useViewerFullscreen';

type MapSettings = { osm: boolean; setOsm: (v: boolean) => void };
type Props = {
  data?: Preview;
  crs: string;
  de: boolean;
  busy: boolean;
  settings: MapSettings;
  value: Registration;
  fit: Fit | null;
  change: (r: Registration) => void;
  pending: (dirty: boolean) => void;
};
const number = (s: string) =>
  s.trim() ? Number(s.trim().replace(',', '.')) : NaN;
const xy = (x: string, y: string): XY => [number(x), number(y)];
const finite = (p: XY) => p.every(Number.isFinite);
const distance = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const empty = {
  z: '',
  height: '',
  name: '',
  x: '',
  y: '',
  east: '',
  north: '',
  index: -1,
};
function mark(
  group: L.LayerGroup,
  point: L.LatLngTuple,
  text: string,
  kind: string,
) {
  const el = document.createElement('span');
  el.textContent = text;
  L.marker(point, {
    interactive: false,
    keyboard: false,
    zIndexOffset: kind === 'draft' ? 500 : 0,
    icon: L.divIcon({
      className: 'reg-pin ' + kind,
      html: el,
      iconSize: [12, 12],
    }),
  }).addTo(group);
}

export function RegistrationEditor({
  data,
  crs,
  de,
  busy,
  settings,
  value,
  fit,
  change,
  pending,
}: Props) {
  const t = (a: string, b: string) => (de ? a : b);
  const full = useViewerFullscreen();
  const planNode = useRef<HTMLDivElement>(null),
    mapNode = useRef<HTMLDivElement>(null);
  const plan = useRef<L.Map | null>(null),
    map = useRef<L.Map | null>(null);
  const [loaded, setLoaded] = useState(false),
    [error, setError] = useState('');
  const [draft, setDraft] = useState(empty),
    [snap, setSnap] = useState(true),
    [alkis, setAlkis] = useState(false);
  const [center, setCenter] = useState(''),
    [overlay, setOverlay] = useState(true);
  const [grid, setGrid] = useState(true);
  const current = useRef({ snap, busy });
  current.current = { snap, busy };
  const { pairs, fixed, mode = 'plan' } = value;
  const withZ = mode !== 'plan',
    minimum = mode === 'spatial' ? 3 : 2;
  const sourceZ = number(draft.z),
    targetZ = number(draft.height);
  const heightsValid =
    !withZ || (Number.isFinite(sourceZ) && Number.isFinite(targetZ));
  const missing = pairs.some((p) => p.sourceZ == null || p.targetZ == null);
  const sx = xy(draft.x, draft.y),
    target = xy(draft.east, draft.north);
  const dirty = draft !== empty;
  const origin = data?.preview[0]?.[0] ?? [0, 0];
  const local = ([x, y]: number[]): L.LatLngTuple => [
    y - origin[1],
    x - origin[0],
  ];
  const projection = useMemo(
    () => (loaded ? proj4(crs, 'EPSG:4326') : null),
    [crs, loaded],
  );
  const toMap = (p: XY): L.LatLngTuple | null => {
    if (!projection || !finite(p)) return null;
    try {
      const [lng, lat] = projection.forward(p);
      if (lng >= 4 && lng <= 17 && lat >= 46 && lat <= 57) return [lat, lng];
    } catch {
      /* outside grid */
    }
    return null;
  };
  const vertices = useMemo(() => {
    const points: { p: XY; name: string; fp: boolean; z?: number }[] = [];
    if (!data) return points;
    const labels = data.previewMeta.flatMap((m, i) =>
      m.text && /^FP_POINTID/i.test(m.layer)
        ? [{ name: m.text, p: data.preview[i][0] as XY }]
        : [],
    );
    data.previewMeta.forEach((m, i) => {
      if (m.text != null) return;
      const fp = m.type === 'POINT' && /^FP$/i.test(m.layer);
      for (const [j, p] of (data.preview[i] as XY[]).entries()) {
        const nearby = fp ? labels.filter((l) => distance(l.p, p) < 1) : [];
        points.push({
          p,
          z: m.heights?.[j],
          name: nearby.length === 1 ? nearby[0].name : '',
          fp,
        });
      }
    });
    return points;
  }, [data]);
  const monuments = vertices.filter((v) => v.fp);
  function chooseSource(p: XY, name = '', z?: number) {
    if (current.current.busy) return;
    setDraft((d) => ({
      ...d,
      x: String(p[0]),
      y: String(p[1]),
      z: String(z ?? ''),
      name,
    }));
    pending(true);
  }
  const bounds = useMemo(() => {
    const b = L.latLngBounds([]);
    for (const v of vertices) b.extend(local(v.p));
    return b;
  }, [vertices]);
  function fitPlan() {
    if (bounds.isValid())
      plan.current?.fitBounds(bounds, {
        padding: [28, 28],
        maxZoom: 10,
        animate: false,
      });
  }
  function fitMap() {
    const b = L.latLngBounds([]);
    for (const p of pairs) {
      const ll = toMap(p.target);
      if (ll) b.extend(ll);
    }
    const ll = toMap(target);
    if (ll) b.extend(ll);
    if (b.isValid())
      map.current?.fitBounds(b, {
        padding: [45, 45],
        maxZoom: 20,
        animate: false,
      });
  }
  useEffect(() => {
    let active = true;
    prepareCrs(crs)
      .then(() => {
        if (active) setLoaded(true);
      })
      .catch(() => {
        if (active) setError('BeTA2007');
      });
    return () => {
      active = false;
    };
  }, [crs]);
  useEffect(() => {
    if (!planNode.current || !mapNode.current || !data) return;
    const l = L.map(planNode.current, {
      crs: L.CRS.Simple,
      preferCanvas: true,
      minZoom: -16,
      maxZoom: 16,
      zoomSnap: 0.25,
      doubleClickZoom: false,
    });
    const r = L.map(mapNode.current, {
      preferCanvas: true,
      maxZoom: 26,
      zoomSnap: 0.25,
      doubleClickZoom: false,
    }).setView([51.1, 10.4], 5);
    plan.current = l;
    map.current = r;
    if (bounds.isValid()) fitPlan();
    else l.setView([0, 0], 1);
    L.control.scale({ imperial: false }).addTo(r);
    data.previewMeta.forEach((m, i) => {
      if (m.text != null) return;
      const pts = data.preview[i].map(local);
      const color = m.color ?? '#486d93';
      if (pts.length > 1)
        L.polyline(pts, { color, weight: 2, interactive: false }).addTo(l);
      else if (pts.length)
        L.circleMarker(pts[0], {
          radius: 2,
          weight: 1,
          color,
          fillOpacity: 0.65,
          interactive: false,
        }).addTo(l);
    });
    l.on('click', (e) => {
      if (current.current.busy) return;
      let best = 12,
        hit;
      if (current.current.snap) {
        for (const v of vertices) {
          const dist = l
            .latLngToContainerPoint(local(v.p))
            .distanceTo(e.containerPoint);
          if (dist < best) {
            best = dist;
            hit = v;
          }
        }
      }
      chooseSource(
        hit?.p ?? [origin[0] + e.latlng.lng, origin[1] + e.latlng.lat],
        hit?.name,
        hit?.z,
      );
    });
    const resize = new ResizeObserver(() => {
      l.invalidateSize();
      r.invalidateSize();
    });
    resize.observe(planNode.current);
    resize.observe(mapNode.current);
    return () => {
      resize.disconnect();
      l.remove();
      r.remove();
      plan.current = null;
      map.current = null;
    };
  }, [data]);
  useEffect(() => {
    const r = map.current;
    if (!r || !projection) return;
    const click = (e: L.LeafletMouseEvent) => {
      if (current.current.busy) return;
      try {
        const [x, y] = projection.inverse([e.latlng.lng, e.latlng.lat]);
        if (!toMap([x, y])) throw Error();
        setDraft((d) => ({ ...d, east: x.toFixed(4), north: y.toFixed(4) }));
        pending(true);
        setError('');
      } catch {
        setError(t('Außerhalb des Zielgebiets.', 'Outside target area.'));
      }
    };
    r.on('click', click);
    return () => {
      r.off('click', click);
    };
  }, [projection, data, de]);
  useEffect(() => {
    if (projection && data && pairs.length) fitMap();
  }, [projection, data]);
  useEffect(() => {
    if (!grid || !map.current || !plan.current || !projection) return;
    const a = coordinateGrid(plan.current, 'XY', origin),
      b = coordinateGrid(map.current, crs);
    return () => {
      a();
      b();
    };
  }, [projection, grid, data]);
  useEffect(() => {
    const r = map.current;
    if (!r || !settings.osm) return;
    const layer = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxNativeZoom: 19,
        maxZoom: 26,
        zIndex: 1,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    ).addTo(r);
    return () => {
      layer.remove();
    };
  }, [settings.osm, data]);
  useEffect(() => {
    const r = map.current;
    if (!r || !alkis) return;
    const layer = L.tileLayer
      .wms('https://geoservices.bayern.de/od/wms/alkis/v1/parzellarkarte', {
        layers: 'by_alkis_parzellarkarte_farbe',
        format: 'image/png',
        transparent: true,
        version: '1.1.1',
        opacity: 0.78,
        maxNativeZoom: 22,
        maxZoom: 26,
        zIndex: 2,
        attribution:
          '© Bayerische Vermessungsverwaltung · <a href="https://www.govdata.de/dl-de/by-2-0">dl-de/by-2-0</a>',
      })
      .addTo(r);
    return () => {
      layer.remove();
    };
  }, [alkis, data]);
  useEffect(() => {
    if (!plan.current || !map.current || !projection) return;
    const left = L.layerGroup().addTo(plan.current),
      right = L.layerGroup().addTo(map.current);
    for (const v of monuments) {
      if (
        !pairs.some((p) => distance(v.p, p.source) < 1e-6) &&
        !(finite(sx) && distance(v.p, sx) < 1e-6)
      )
        mark(left, local(v.p), v.name || 'FP', 'fp');
    }
    pairs.forEach((p, i) => {
      if (i === draft.index) return;
      const kind = p.check ? 'check' : 'control',
        name = String(i + 1);
      mark(left, local(p.source), name, kind);
      const ll = toMap(p.target);
      if (ll) mark(right, ll, name, kind);
    });
    if (finite(sx)) mark(left, local(sx), '+', 'draft');
    const ll = toMap(target);
    if (ll) mark(right, ll, '+', 'draft');
    return () => {
      left.remove();
      right.remove();
    };
  }, [projection, pairs, draft, data]);
  useEffect(() => {
    const r = map.current;
    if (!data || !fit || !projection || !r || !overlay) return;
    const group = L.layerGroup().addTo(r);
    data.preview.forEach((pts, i) => {
      if (data.previewMeta[i].text != null) return;
      const path = pts
        .map((p, j) =>
          toMap(applyFit(fit, p as XY, data.previewMeta[i].heights?.[j])),
        )
        .filter((p): p is L.LatLngTuple => !!p);
      if (!path.length || path.length !== pts.length) return;
      const opts = { color: '#0863dc', weight: 2, interactive: false };
      if (path.length === 1)
        L.circleMarker(path[0], { ...opts, radius: 1.6 }).addTo(group);
      else L.polyline(path, opts).addTo(group);
    });
    pairs.forEach((p) => {
      const a = toMap(p.target),
        b = toMap(applyFit(fit, p.source, p.sourceZ));
      if (a && b)
        L.polyline([a, b], {
          color: '#db5319',
          weight: 3,
          interactive: false,
        }).addTo(group);
    });
    return () => {
      group.remove();
    };
  }, [projection, data, fit, overlay]);
  function clear() {
    setDraft(empty);
    pending(false);
    setError('');
  }
  function commit() {
    if (!heightsValid || !finite(sx) || !toMap(target)) return;
    const next = pairs.slice(),
      i = draft.index < 0 ? next.length : draft.index;
    next[i] = {
      name: draft.name.trim() || 'P' + (i + 1),
      source: sx,
      sourceZ: Number.isFinite(sourceZ) ? sourceZ : undefined,
      targetZ: Number.isFinite(targetZ) ? targetZ : undefined,
      target,
      check: next[i]?.check ?? false,
    };
    change({ pairs: next, fixed, mode });
    fitMap();
    clear();
  }
  function jump() {
    const [lat, lon] = center
      .trim()
      .split(/[ ,;]+/)
      .map(Number);
    if (!(lat >= 46 && lat <= 57 && lon >= 4 && lon <= 17)) {
      setError(
        t(
          'Breite und Länge in Dezimalgrad mit Punkt angeben.',
          'Use latitude and longitude in decimal degrees.',
        ),
      );
      return;
    }
    setError('');
    map.current?.setView([lat, lon], 19);
  }
  const field = (
    key: 'x' | 'y' | 'east' | 'north' | 'z' | 'height',
    title: string,
  ) => (
    <label>
      {title}
      <input
        value={draft[key]}
        inputMode="decimal"
        onChange={(e) => {
          pending(true);
          setDraft({
            ...draft,
            [key]: e.target.value,
            name: key === 'x' || key === 'y' ? '' : draft.name,
          });
        }}
      />
    </label>
  );
  const count = pairs.filter((p) => !p.check).length;
  return (
    <section
      ref={full.ref}
      className={'registration' + (full.active ? ' reg-full' : '')}
    >
      <header>
        <h3>
          {t(
            'Mit Passpunkten georeferenzieren',
            'Georeference with control points',
          )}
        </h3>
        <button
          className="secondary"
          title={t('Vollbild', 'Fullscreen')}
          onClick={full.toggle}
        >
          {full.active ? <Minimize size={16} /> : <Maximize size={16} />}
        </button>
      </header>
      <p>
        {t(
          'Im Plan einen Punkt wählen, auf der Karte denselben Punkt anklicken und das Paar übernehmen. Alternativ die Koordinaten in Metern eingeben.',
          'Pick a point on the drawing, click its match on the map and add the pair. Or type coordinates in metres.',
        )}
      </p>
      <fieldset disabled={busy}>
        <div className="reg-tools">
          <label>
            {t('Transformation', 'Transformation')}
            <select
              value={mode}
              onChange={(e) =>
                change({
                  ...value,
                  mode: e.target.value as Registration['mode'],
                })
              }
            >
              <option value="plan">
                {t('2D · Z unverändert', '2D · preserve Z')}
              </option>
              <option value="offset">
                {t('2D + Höhenversatz', '2D + height offset')}
              </option>
              <option value="spatial">3D-Helmert</option>
            </select>
          </label>
        </div>
        <p>
          {mode === 'spatial'
            ? t(
                'Mindestens drei nicht kollineare Paare. Maßstab und Drehung wirken auf alle drei Achsen.',
                'At least three non-collinear pairs. Rotation and scale affect all axes.',
              )
            : t(
                'Mindestens zwei weit auseinanderliegende Paare verwenden.',
                'Use at least two widely spaced pairs.',
              )}
        </p>
        {withZ && (
          <p>
            {t(
              'Punktfang übernimmt das DXF-Z. Quellhöhe prüfen und gemessene Zielhöhe in Metern eintragen. Kartenklicks liefern keine Höhe. Auch Objekte mit Z = 0 werden transformiert.',
              'Snap reads the DXF Z. Check the source height and enter measured target height in metres. Map clicks provide no height. Objects at Z = 0 are also transformed.',
            )}
          </p>
        )}
        <div className="reg-tools">
          <label>
            <input
              type="checkbox"
              checked={snap}
              onChange={(e) => setSnap(e.target.checked)}
            />
            {t('Punktfang', 'Snap to vertices')}
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.osm}
              onChange={(e) => settings.setOsm(e.target.checked)}
            />
            OSM
          </label>
          <label>
            <input
              type="checkbox"
              checked={alkis}
              onChange={(e) => setAlkis(e.target.checked)}
            />
            ALKIS Bayern
          </label>
          <label>
            <input
              type="checkbox"
              checked={grid}
              onChange={(e) => setGrid(e.target.checked)}
            />
            {t('Raster', 'Grid')}
          </label>
          <label>
            <input
              type="checkbox"
              checked={overlay}
              onChange={(e) => setOverlay(e.target.checked)}
            />
            {t('Vorschau', 'Preview')}
          </label>
        </div>
        <div className="reg-jump">
          <input
            aria-label="WGS84"
            placeholder={t(
              'WGS84 · Breite, Länge',
              'WGS84 · latitude, longitude',
            )}
            value={center}
            onChange={(e) => setCenter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') jump();
            }}
          />
          <button className="secondary" onClick={jump}>
            <LocateFixed size={14} />
            {t('Karte zentrieren', 'Center map')}
          </button>
        </div>
        <div className="reg-panes">
          <div>
            <header>
              <b>{t('1 · Lokaler Plan', '1 · Local drawing')}</b>
              <button className="text-button" onClick={fitPlan}>
                {t('Alles zeigen', 'Fit all')}
              </button>
            </header>
            <div className="reg-pane" ref={planNode} />
          </div>
          <div>
            <header>
              <b>2 · {crs}</b>
              <button className="text-button" onClick={fitMap}>
                {t('Zielpunkte', 'Fit targets')}
              </button>
            </header>
            <div className="reg-pane" ref={mapNode} />
          </div>
        </div>
        {!!monuments.length && (
          <div className="reg-tools">
            <b>{t('Layer FP', 'FP layer')}</b>
            {monuments.slice(0, 40).map((v, i) => (
              <button
                key={i}
                className="secondary"
                onClick={() => chooseSource(v.p, v.name, v.z)}
              >
                {v.name || 'FP #' + (i + 1)}
              </button>
            ))}
          </div>
        )}
        <div className={withZ ? 'reg-fields xyz' : 'reg-fields'}>
          {field('x', 'X')}
          {field('y', 'Y')}
          {withZ && field('z', t('Quellhöhe Z (m)', 'Source Z (m)'))}
          {field('east', t('Ostwert', 'Easting'))}
          {field('north', t('Nordwert', 'Northing'))}
          {withZ && field('height', t('Zielhöhe Z (m)', 'Target Z (m)'))}
        </div>
        <div className="reg-tools">
          <button
            className="primary"
            disabled={!heightsValid || !finite(sx) || !toMap(target)}
            onClick={commit}
          >
            {draft.index < 0
              ? t('Paar übernehmen', 'Add pair')
              : t('Paar aktualisieren', 'Update pair')}
          </button>
          {dirty && (
            <button className="secondary" onClick={clear}>
              {t('Abbrechen', 'Cancel')}
            </button>
          )}
          {draft.name && <b>{draft.name}</b>}
          {finite(target) && projection && !toMap(target) && (
            <span role="alert">
              {t(
                'Zielkoordinaten und CRS prüfen.',
                'Check target coordinates and CRS.',
              )}
            </span>
          )}
          {error && <span role="alert">{error}</span>}
        </div>
        {!!pairs.length && (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>{withZ ? 'X / Y / Z' : 'X / Y'}</th>
                  <th>{crs}</th>
                  <th>{t('Lage (m)', 'XY (m)')}</th>
                  {withZ && <th>ΔZ (m)</th>}
                  <th>{t('Nur Kontrolle', 'Check only')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pairs.map((p, i) => (
                  <tr key={i}>
                    <td>
                      {i + 1} · {p.name}
                    </td>
                    {[p.source, p.target].map((v, j) => (
                      <td key={j}>
                        {v[0].toFixed(3)}
                        <br />
                        {v[1].toFixed(3)}
                        {withZ && (
                          <>
                            <br />Z{' '}
                            {(j === 0 ? p.sourceZ : p.targetZ)?.toFixed(3) ??
                              '—'}
                          </>
                        )}
                      </td>
                    ))}
                    <td>{fit ? fit.residuals[i].toFixed(3) : '—'}</td>
                    {withZ && (
                      <td>{fit?.heightResiduals?.[i].toFixed(3) ?? '—'}</td>
                    )}
                    <td>
                      <input
                        aria-label={'Check ' + (i + 1)}
                        type="checkbox"
                        disabled={dirty}
                        checked={p.check}
                        onChange={() =>
                          change({
                            fixed,
                            mode,
                            pairs: pairs.map((q, j) =>
                              i === j ? { ...q, check: !q.check } : q,
                            ),
                          })
                        }
                      />
                    </td>
                    <td>
                      <button
                        className="text-button"
                        disabled={dirty}
                        title={t('Bearbeiten', 'Edit')}
                        onClick={() => {
                          pending(true);
                          setDraft({
                            name: p.name,
                            z: String(p.sourceZ ?? ''),
                            height: String(p.targetZ ?? ''),
                            index: i,
                            x: String(p.source[0]),
                            y: String(p.source[1]),
                            east: String(p.target[0]),
                            north: String(p.target[1]),
                          });
                        }}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        className="text-button"
                        disabled={dirty}
                        title={t('Entfernen', 'Remove')}
                        onClick={() =>
                          change({
                            fixed,
                            mode,
                            pairs: pairs.filter((_, j) => i !== j),
                          })
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="reg-tools">
          <label>
            <input
              type="checkbox"
              checked={fixed}
              onChange={(e) => change({ pairs, mode, fixed: e.target.checked })}
            />
            {t('Maßstab 1:1 festhalten', 'Lock scale at 1:1')}
          </label>
        </div>
        <div className="reg-status" role="status">
          {fit ? (
            <>
              <b>
                {count} {t('Passpunkte', 'control points')}
              </b>{' '}
              · {t('Maßstab', 'Scale')} {fit.scale.toFixed(7)} ·{' '}
              {mode !== 'spatial' && (
                <>
                  {t('Drehung', 'Rotation')} {fit.rotationDegrees.toFixed(4)}°
                  ·{' '}
                </>
              )}{' '}
              RMS XY {fit.rms.toFixed(3)} m
              {withZ && <> · RMS Z {fit.heightRms?.toFixed(3)} m</>}
              {mode === 'offset' && (
                <>
                  {' '}
                  · {t('Höhenversatz', 'Height offset')}{' '}
                  {(fit.targetHeight - fit.sourceHeight).toFixed(3)} m
                </>
              )}
              {Math.abs(fit.scale - 1) > 0.01 && (
                <p>
                  {t(
                    'Maßstab weicht um mehr als 1 % ab. Zuordnung und Einheiten prüfen.',
                    'Scale differs by more than 1%. Verify pairs and units.',
                  )}
                </p>
              )}
              {count === pairs.length && (
                <p>
                  {t(
                    'Für eine unabhängige Prüfung ein weiteres Paar als Kontrollpunkt markieren.',
                    'Reserve another pair for an independent check.',
                  )}
                </p>
              )}
            </>
          ) : withZ && missing ? (
            t(
              'Fehlende Höhen über den Stift ergänzen.',
              'Edit pairs to fill missing heights.',
            )
          ) : count < minimum ? (
            t(
              'Noch mindestens ' +
                (minimum - count) +
                ' Passpunktpaar(e) erforderlich.',
              'At least ' +
                (minimum - count) +
                ' more control pair(s) required.',
            )
          ) : (
            t(
              'Doppelte oder ungeeignete Punkte. Zuordnung prüfen.',
              'Duplicate or degenerate points. Check correspondence.',
            )
          )}
        </div>
        <small>
          {t(
            'Kartenklicks sind Näherungen. Für genaue Ergebnisse vermessene Zielkoordinaten verwenden. Aktive Kartendienste erhalten IP und Kartenausschnitt.',
            'Map clicks are approximate. Use surveyed targets for precision. Active map providers receive your IP and visible extent.',
          )}
        </small>
      </fieldset>
    </section>
  );
}
