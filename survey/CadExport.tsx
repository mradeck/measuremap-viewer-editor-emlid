import React, { useEffect, useRef, useState } from 'react';
import { systems, systemFor, crsLabel } from './crs';
import type { DrawingDocument } from './dxf';

type Inventory = {
  entries: {
    id: string;
    duplicateKind?: string;
    cluster: string | null;
    type: string;
  }[];
  clusters: { id: string; suggestedOmit: boolean; count: number }[];
  duplicates: { sameLayer: number; crossLayer: number };
};
type Report = {
  blockers: { message: string }[];
  outputEntities: number;
  omitted: unknown[];
  failedSources: number;
  targetCRS: string;
  audit: { errors: number; repairs: number };
};

export function CadExport({
  doc,
  de,
  save,
}: {
  doc: DrawingDocument;
  de: boolean;
  save: (blob: Blob, name: string) => void;
}) {
  const source = systemFor(doc.crs);
  const [target, setTarget] = useState(doc.crs),
    [busy, setBusy] = useState(false);
  const [inventory, setInventory] = useState<Inventory>(),
    [report, setReport] = useState<Report>();
  const [error, setError] = useState('');
  const [options, setOptions] = useState({
    same: true,
    cross: true,
    outliers: false,
    symbols: false,
    points: false,
  });
  const worker = useRef<Worker | null>(null);
  const exportBase = useRef('');
  useEffect(() => () => worker.current?.terminate(), []);
  const tr = (a: string, b: string) => (de ? a : b);
  if (!source || !doc.original) return null;
  const direction =
    (doc.registration ? 'local' : source.key) + '-' + systemFor(target)!.key;
  function reset() {
    worker.current?.terminate();
    worker.current = null;
    setInventory(undefined);
    setReport(undefined);
    setBusy(false);
  }
  async function inspect() {
    reset();
    setBusy(true);
    setError('');
    try {
      const w = new Worker('./worker.js');
      worker.current = w;
      w.onerror = (e) => {
        reset();
        setError(e.message);
      };
      w.onmessage = ({ data }) => {
        if (data.type === 'status') return;
        setBusy(false);
        if (data.type === 'error') {
          setError(data.message);
          return;
        }
        if (data.type === 'inventory') setInventory(data.inventory);
        if (data.type === 'result') setReport(data.report);
        if (data.type === 'export')
          save(new Blob([data.output]), exportBase.current + '.dxf');
      };
      const file = await doc.original!.arrayBuffer();
      if (worker.current === w)
        w.postMessage({ type: 'inspect', direction, file }, [file]);
    } catch (e) {
      reset();
      setError(String(e));
    }
  }
  const omit = new Set(
    inventory?.clusters.filter((c) => c.suggestedOmit).map((c) => c.id),
  );
  const selectedIds = inventory?.entries
    .filter(
      (e) =>
        !(options.same && e.duplicateKind === 'same-layer') &&
        !(options.cross && e.duplicateKind === 'cross-layer') &&
        !(options.outliers && e.cluster && omit.has(e.cluster)) &&
        !(options.points && e.type === 'POINT'),
    )
    .map((e) => e.id);
  function process() {
    // The target may have changed since the worker was created for inspection.
    const stem = doc.name.replace(/\.dxf$/i, '');
    exportBase.current = `${stem}_clean_${doc.registration ? 'LOCAL' : doc.crs.replace(':', '')}_to_${target.replace(':', '')}`;
    setBusy(true);
    setError('');
    setReport(undefined);
    worker.current?.postMessage({
      type: 'process',
      tolerance: 0.005,
      selection: {
        direction,
        registration: doc.registration && {
          ...doc.registration,
          targetCRS: target,
        },
        selectedIds,
        excludePoints: options.points,
        symbolsAsPoints: options.symbols,
      },
    });
  }
  const checkbox = (key: keyof typeof options, label: string) => (
    <label className="clean-option">
      <input
        type="checkbox"
        checked={options[key]}
        onChange={(e) => {
          setReport(undefined);
          setOptions({ ...options, [key]: e.target.checked });
        }}
      />
      {label}
    </label>
  );
  return (
    <details
      className="cad-export"
      onToggle={(e) => {
        if (!e.currentTarget.open) reset();
      }}
    >
      <summary>Clean · DXF-Export</summary>
      <fieldset disabled={busy}>
        <label>
          {tr('Zielsystem', 'Target CRS')}
          <select
            disabled={!!doc.registration}
            title={crsLabel(target)}
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              setReport(undefined);
            }}
          >
            {systems.map((s) => (
              <option key={s.key} value={s.id}>
                {crsLabel(s.id)}
              </option>
            ))}
          </select>
        </label>
        <small>
          {doc.registration
            ? tr(
                'Alle Layer mit Passpunkten exportieren. Ziel und Höhenmodus unter „Passpunkte bearbeiten“ ändern.',
                'Export all layers using control points. Edit control points to change the target or height mode.',
              )
            : tr(
                'Neue Modellraum-DXF · alle Layer · Z unverändert. Blöcke werden aufgelöst. CAD-Laufzeit wird von jsDelivr geladen.',
                'New model-space DXF · all layers · Z unchanged. Blocks are expanded. CAD runtime loads from jsDelivr.',
              )}
        </small>
        {!inventory ? (
          <button onClick={inspect}>
            {tr('Datei prüfen', 'Inspect file')}
          </button>
        ) : (
          <>
            <strong>{tr('Entfernen', 'Remove')}</strong>
            {checkbox(
              'same',
              tr('Dubletten im Layer', 'Within-layer duplicates') +
                ' (' +
                inventory.duplicates.sameLayer +
                ')',
            )}
            {checkbox(
              'cross',
              tr('Layerübergreifende Dubletten', 'Cross-layer duplicates') +
                ' (' +
                inventory.duplicates.crossLayer +
                ')',
            )}
            {!!omit.size &&
              checkbox(
                'outliers',
                tr('Entfernte Gruppen', 'Distant groups') +
                  ' (' +
                  omit.size +
                  ')',
              )}
            {checkbox('points', tr('Alle Punkte', 'All points'))}
            {checkbox(
              'symbols',
              tr(
                'QGIS-Symbole als Punkte behalten',
                'Keep QGIS symbols as points',
              ),
            )}
            <button disabled={!selectedIds?.length} onClick={process}>
              {tr('Bereinigen', 'Clean')} · {selectedIds?.length} /{' '}
              {inventory.entries.length}
            </button>
          </>
        )}
        {report && (
          <>
            <small>
              {report.outputEntities} {tr('Ergebnisse', 'output entities')} ·{' '}
              {report.omitted.length} {tr('ausgelassen', 'omitted')} ·{' '}
              {report.failedSources} {tr('Fehler', 'failed')} ·{' '}
              {report.audit.repairs} {tr('Reparaturen', 'repairs')}
            </small>
            {report.blockers.map((b, i) => (
              <small key={i}>{b.message}</small>
            ))}
            <button
              onClick={() =>
                save(
                  new Blob([JSON.stringify(report, null, 2)]),
                  exportBase.current + '.json',
                )
              }
            >
              {tr('Prüfbericht', 'Report')} · JSON
            </button>
            {!report.blockers.length && (
              <button
                onClick={() => {
                  setBusy(true);
                  worker.current?.postMessage({ type: 'export' });
                }}
              >
                DXF ↓
              </button>
            )}
          </>
        )}
      </fieldset>
      {busy && (
        <button onClick={reset}>
          {tr('In Arbeit … Abbrechen', 'Working … Cancel')}
        </button>
      )}
      {error && <small role="alert">{error}</small>}
    </details>
  );
}
