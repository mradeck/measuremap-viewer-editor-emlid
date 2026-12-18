import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import "./dxfMerge.css";

export type MergeItem = {
  id: string;
  name: string;
  file: File;
  source: string;
  crs: string;
  registeredTarget?: string;
  options?: object;
  tolerance?: number;
  grid?: File | null;
  problem?: string;
};
type Summary = {
  target: string;
  count: number;
  files: {
    name: string;
    prefix: string;
    count: number;
    stages: {
      failedSources: number;
      warnings: { dataflorPoints?: number };
      selectedOmissions: number;
      audit: { errors: number; repairs: number };
    }[];
  }[];
};
export function DrawingEye({
  visible,
  name,
  de,
  toggle,
}: {
  visible: boolean;
  name: string;
  de: boolean;
  toggle: () => void;
}) {
  const title =
    (de ? (visible ? "Ausblenden" : "Einblenden") : visible ? "Hide" : "Show") +
    " · " +
    name;
  return (
    <button
      className="drawing-eye"
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={visible}
      onClick={toggle}
    >
      {visible ? <Eye size={16} /> : <EyeOff size={16} />}
    </button>
  );
}

function download(data: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function DxfMerge({
  items,
  targets,
  de,
  revision,
  disabled = false,
  selection = false,
}: {
  items: MergeItem[];
  revision: string | number;
  targets: { key: string; label: string }[];
  de: boolean;
  disabled?: boolean;
  selection?: boolean;
}) {
  const t = (a: string, b: string) => (de ? a : b);
  const worker = useRef<Worker | null>(null);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [target, setTarget] = useState(
    () =>
      items.find((i) => i.registeredTarget)?.registeredTarget ||
      items.find((i) => targets.some((o) => o.key === i.source))?.source ||
      "utm",
  );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [result, setResult] = useState<{ output: string; report: Summary }>();
  const chosen = items.filter((i) => !excluded.includes(i.id) && !i.problem);
  function reset() {
    worker.current?.terminate();
    worker.current = null;
    setBusy(false);
    setMessage("");
    setResult(undefined);
  }
  useEffect(() => {
    reset();
    return () => worker.current?.terminate();
  }, [revision]);
  function run() {
    reset();
    setBusy(true);
    setMessage(t("CAD-Laufzeit wird geladen …", "Loading CAD runtime …"));
    try {
      const w = new Worker("./worker.js");
      worker.current = w;
      w.onmessage = ({ data }) => {
        if (worker.current !== w || data.type === "status") return;
        if (data.type === "progress") {
          setMessage(data.name);
          return;
        }
        reset();
        if (data.type === "merged") setResult(data);
        else setMessage(data.message);
      };
      w.onerror = (e) => {
        reset();
        setMessage(e.message);
      };
      w.postMessage({ type: "merge", items: chosen, target });
    } catch (e) {
      reset();
      setMessage(String(e));
    }
  }
  const base = "Sammelexport_" + result?.report.target.replace(":", "");
  return (
    <details className="dxf-merge">
      <summary>
        {t("Sammelexport", "Merge DXFs")} · {chosen.length}/{items.length}
      </summary>
      <p>
        {t(
          "Das Auge steuert nur die Ansicht. Häkchen bestimmen den Export.",
          "Eyes control visibility only. Tick files to export.",
        )}
      </p>
      <fieldset disabled={busy || disabled}>
        {items.map((i, n) => (
          <label className="merge-entry" key={i.id}>
            <input
              type="checkbox"
              checked={!i.problem && !excluded.includes(i.id)}
              disabled={!!i.problem}
              onChange={(e) => {
                reset();
                setExcluded(
                  e.target.checked
                    ? excluded.filter((x) => x !== i.id)
                    : [...excluded, i.id],
                );
              }}
            />
            <span>
              {n + 1} · {i.name}
              <small>{i.problem || i.crs}</small>
            </span>
          </label>
        ))}
        <label>
          {t("Gemeinsames Zielsystem", "Common target CRS")}
          <select
            title={targets.find((t) => t.key === target)?.label}
            value={target}
            onChange={(e) => {
              reset();
              setTarget(e.target.value);
            }}
          >
            {targets.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <p>
          {selection
            ? t("Objektauswahl je Datei.", "Per-file object selections.")
            : t(
                "Alle Layer der gewählten Dateien, ohne Dublettenfilter.",
                "All layers of selected originals, no deduplication.",
              )}{" "}
          {t(
            "Getrennte Layer je Datei · R2018 · lokal im Browser.",
            "Separate layers per file · R2018 · processed locally.",
          )}
        </p>
        <button disabled={chosen.length < 2} onClick={run}>
          {t("DXFs zusammenführen", "Merge drawings")} ({chosen.length})
        </button>
      </fieldset>
      {busy && <button onClick={reset}>{t("Abbrechen", "Cancel")}</button>}
      {message && <p role={busy ? "status" : "alert"}>{message}</p>}
      {result && (
        <div className="merge-result">
          <strong>
            {result.report.count} {t("Elemente", "entities")} ·{" "}
            {result.report.target}
          </strong>
          {result.report.files.map((f) => {
            const converted = f.stages[0]?.warnings?.dataflorPoints ?? 0;
            const failed = f.stages.reduce((s, r) => s + r.failedSources, 0);
            const skipped = f.stages.reduce(
              (s, r) => s + r.selectedOmissions,
              0,
            );
            const repaired = f.stages.some(
              (r) => r.audit.errors || r.audit.repairs,
            );
            return (
              <small key={f.prefix}>
                {f.prefix} · {f.name} · {f.count}
                {converted > 0 &&
                  " · DATAflor → 3D-POINT × " + converted}
                {skipped > 0 &&
                  " · " + skipped + t(" abgewählt", " deselected")}
                {(failed > 0 || repaired) && (
                  <b role="alert">
                    {" "}
                    {failed}{" "}
                    {t("Fehler · Bericht prüfen", "failed · check report")}
                  </b>
                )}
              </small>
            );
          })}
          <button
            onClick={() =>
              download(result.output, base + ".dxf", "application/dxf")
            }
          >
            DXF ↓
          </button>
          <button
            onClick={() =>
              download(
                JSON.stringify(result.report, null, 2),
                base + ".json",
                "application/json",
              )
            }
          >
            {t("Prüfbericht", "Report")} · JSON ↓
          </button>
        </div>
      )}
    </details>
  );
}
