import React, { useEffect, useMemo, useRef, useState } from 'react';
import { crsLabel, prepareCrs, systems, systemFor } from './crs';
import { RegistrationEditor } from './RegistrationEditor';
import { registeredFeatures, type Preview } from './registeredDrawing';
import { solve, type Registration } from './controlPoints';
import type { DrawingDocument } from './dxf';
import './registration.css';

type Props = {
  doc: DrawingDocument;
  de: boolean;
  osm: boolean;
  close: () => void;
  apply: (d: DrawingDocument) => void;
};

export default function RegistrationDialog({
  doc,
  de,
  osm,
  close,
  apply,
}: Props) {
  const t = (a: string, b: string) => (de ? a : b);
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Preview>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [showOsm, setOsm] = useState(osm);
  const [target, setTarget] = useState(systemFor(doc.crs)?.id ?? 'EPSG:25832');
  const [value, setValue] = useState<Registration>(
    doc.registration ?? { pairs: [], fixed: false },
  );
  const [pending, setPending] = useState(false);
  const [changed, setChanged] = useState(false);
  function cancel() {
    if (
      !busy &&
      ((!pending && !changed) ||
        window.confirm(
          t(
            'Änderungen an den Passpunkten verwerfen?',
            'Discard control point changes?',
          ),
        ))
    )
      close();
  }
  const fit = useMemo(() => solve(value), [value]);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const w = new Worker('./worker.js');
    let active = true;
    w.onmessage = ({ data }) => {
      if (data.type === 'status') return;
      if (data.type === 'preview' && data.preview.preview.length)
        setData(data.preview);
      else
        setError(
          data.message ||
            t('Keine darstellbare Geometrie.', 'No visible geometry.'),
        );
      w.terminate();
    };
    w.onerror = (e) => {
      setError(e.message);
      w.terminate();
    };
    doc
      .original!.arrayBuffer()
      .then((file) => {
        if (active)
          w.postMessage(
            {
              type: 'inspect',
              direction: 'local-utm',
              previewOnly: true,
              file,
            },
            [file],
          );
      })
      .catch((e) => {
        if (active) setError(String(e));
      });
    return () => {
      active = false;
      w.terminate();
      el.close();
    };
  }, [doc.original]);
  async function accept() {
    if (!fit || !data || pending) return;
    setBusy(true);
    try {
      await prepareCrs(target);
      const features = registeredFeatures(data, fit, target, doc.name);
      if (dialog.current?.open)
        apply({
          ...doc,
          registration: fit,
          registrationRevision: (doc.registrationRevision ?? 0) + 1,
          crs: target,
          features,
          suggested: false,
          visible: true,
          unsupported: [],
        });
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="reg-dialog"
      aria-label={t('Passpunkte', 'Control points')}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div className="reg-bar">
        <strong>{doc.name}</strong>
        <label>
          {t('Zielsystem', 'Target CRS')}{' '}
          <select
            value={target}
            disabled={busy}
            onChange={(e) => {
              if (
                (pending || value.pairs.length) &&
                !window.confirm(
                  t(
                    'Zielsystem wechseln und diese Zuordnung zurücksetzen?',
                    'Change target and reset these pairs?',
                  ),
                )
              )
                return;
              setChanged(true);
              setTarget(e.target.value);
              setValue({ pairs: [], fixed: false });
              setPending(false);
              setError('');
            }}
          >
            {systems.map((s) => (
              <option key={s.id} value={s.id}>
                {crsLabel(s.id)}
              </option>
            ))}
          </select>
        </label>
        <button className="secondary" disabled={busy} onClick={cancel}>
          {t('Schließen', 'Close')}
        </button>
        <button
          className="primary"
          disabled={!fit || pending || busy}
          onClick={accept}
        >
          {t('Auf Karte übernehmen', 'Apply to map')}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && (
        <p role="status">
          {t(
            'DXF wird lokal gelesen. CAD-Laufzeit wird von jsDelivr geladen …',
            'Reading DXF locally. Loading CAD runtime from jsDelivr …',
          )}
        </p>
      )}
      {data && (
        <>
          {(data.previewLimited || data.skipped > 0) && (
            <p>
              {t(
                'Begrenzte Vorschau. Beim Export den Prüfbericht beachten.',
                'Partial preview. Review the export report.',
              )}
            </p>
          )}
          <RegistrationEditor
            key={target}
            crs={target}
            data={data}
            busy={busy}
            settings={{ osm: showOsm, setOsm }}
            de={de}
            value={value}
            fit={fit}
            change={(r) => {
              setChanged(true);
              setValue(r);
              setError('');
            }}
            pending={setPending}
          />
        </>
      )}
    </dialog>
  );
}
