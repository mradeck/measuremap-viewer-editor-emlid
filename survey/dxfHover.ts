import L from "leaflet";
import "./dxfHover.css";

export type DxfInfo = {
  layer: string;
  type?: string;
  handle?: string;
  file?: string;
  length?: number;
  area?: number;
  approximate?: boolean;
  height?: number;
};
type Item = DxfInfo & { coords: L.LatLngTuple[] };
type Segment = { a: L.Point; b: L.Point; item: Item };
const radius = 7,
  cell = 48;

function describe(box: HTMLElement, f: Item, de: boolean) {
  const fmt = new Intl.NumberFormat(de ? "de-DE" : "en-US", {
    maximumFractionDigits: 3,
    minimumFractionDigits: 2,
  });
  box.replaceChildren();
  function row(text: string, tag = "div") {
    const el = document.createElement(tag);
    el.textContent = text;
    box.append(el);
  }
  row("Layer · " + f.layer, "strong");
  row(
    [f.type, f.handle && "#" + f.handle].filter(Boolean).join(" · "),
    "small",
  );
  const approx = f.approximate ? "≈ " : "";
  if (f.length != null)
    row(
      (f.area != null
        ? de
          ? "Umfang"
          : "Perimeter"
        : de
          ? "Länge"
          : "Length") +
        " · " +
        approx +
        fmt.format(f.length) +
        " m",
    );
  if (f.area != null)
    row((de ? "Fläche" : "Area") + " · " + approx + fmt.format(f.area) + " m²");
  if (f.height != null) row("Z · " + fmt.format(f.height) + " m");
  if (f.file) row(f.file, "small");
}

// Index only on-screen segments, in CSS pixels. Leave all map clicks and drags untouched.
export function dxfHover(map: L.Map, items: Item[], de: boolean) {
  const host = map.getContainer(),
    box = document.createElement("div");
  box.className = "dxf-hover";
  box.hidden = true;
  box.setAttribute("role", "tooltip");
  host.append(box);
  let active: Item | undefined,
    index: Map<number, Segment[]> | undefined,
    columns = 0;
  const long: Segment[] = [];
  function build() {
    const size = map.getSize();
    columns = Math.ceil(size.x / cell) + 1;
    const cells = new Map<number, Segment[]>();
    long.length = 0;
    for (const item of items) {
      let prev: L.Point | undefined;
      for (const coord of item.coords) {
        const b = map.latLngToContainerPoint(coord),
          a = prev ?? b;
        prev = b;
        if (a === b && item.coords.length > 1) continue;
        const left = Math.max(
          0,
          Math.floor((Math.min(a.x, b.x) - radius) / cell),
        );
        const right = Math.min(
          columns - 1,
          Math.floor((Math.max(a.x, b.x) + radius) / cell),
        );
        const top = Math.max(
          0,
          Math.floor((Math.min(a.y, b.y) - radius) / cell),
        );
        const bottom = Math.min(
          Math.floor(size.y / cell),
          Math.floor((Math.max(a.y, b.y) + radius) / cell),
        );
        if (left > right || top > bottom) continue;
        const seg = { a, b, item };
        if ((right - left + 1) * (bottom - top + 1) > 64) {
          long.push(seg);
          continue;
        }
        for (let y = top; y <= bottom; y++)
          for (let x = left; x <= right; x++) {
            const key = y * columns + x,
              bin = cells.get(key);
            if (bin) bin.push(seg);
            else cells.set(key, [seg]);
          }
      }
    }
    return cells;
  }
  function hide() {
    active = undefined;
    box.hidden = true;
  }
  function invalidate() {
    hide();
    index = undefined;
    long.length = 0;
  }
  function move(e: MouseEvent) {
    if (
      e.buttons ||
      (e.target as Element).closest(".leaflet-control,.leaflet-popup")
    )
      return hide();
    const p = map.mouseEventToContainerPoint(e);
    index ??= build();
    const bin = index.get(
      Math.floor(p.y / cell) * columns + Math.floor(p.x / cell),
    );
    let nearest: Item | undefined,
      best = radius;
    for (const segments of [long, bin ?? []])
      for (const { a, b, item } of segments) {
        const d = L.LineUtil.pointToSegmentDistance(p, a, b);
        if (d <= best) {
          nearest = item;
          best = d;
        }
      }
    if (!nearest) return hide();
    if (nearest !== active) {
      describe(box, nearest, de);
      box.hidden = false;
      active = nearest;
    }
    const pos = (n: number, extent: number, total: number) =>
      Math.max(4, n + extent + 22 <= total ? n + 15 : n - extent - 15);
    box.style.left = pos(p.x, box.offsetWidth, host.clientWidth) + "px";
    box.style.top = pos(p.y, box.offsetHeight, host.clientHeight) + "px";
  }
  host.addEventListener("mousemove", move);
  host.addEventListener("mouseleave", hide);
  host.addEventListener("pointerdown", hide);
  map.on("move zoom resize", invalidate);
  return () => {
    map.off("move zoom resize", invalidate);
    host.removeEventListener("mousemove", move);
    host.removeEventListener("mouseleave", hide);
    host.removeEventListener("pointerdown", hide);
    box.remove();
  };
}
