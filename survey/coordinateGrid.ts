import type L from 'leaflet';
import proj4 from 'proj4';

export function gridStep(minimum: number) {
  const unit = 10 ** Math.floor(Math.log10(minimum));
  return unit * ([1, 2, 2.5, 5, 10].find((n) => n * unit >= minimum) ?? 10);
}

// Sample the screen in the active CRS. Contours follow meridian convergence
// and projection curvature. A simple CAD view only needs its local origin.
export function coordinateGrid(
  map: L.Map,
  crs: string,
  origin?: number[],
  definition = crs,
) {
  const host = map.getContainer();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('coordinate-grid');
  svg.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:480;overflow:hidden';
  svg.setAttribute('aria-hidden', 'true');
  host.appendChild(svg);
  const projection = origin ? null : proj4('EPSG:4326', definition);
  const degrees = ['EPSG:4326', 'EPSG:4258', 'EPSG:5681'].includes(crs);
  function element(
    tag: string,
    attrs: Record<string, string | number>,
    content?: string,
  ) {
    const node = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, val] of Object.entries(attrs))
      node.setAttribute(key, String(val));
    if (content) node.textContent = content;
    svg.appendChild(node);
  }
  function draw() {
    svg.replaceChildren();
    const size = map.getSize(),
      left = 10,
      top = 11,
      right = size.x - 10,
      bottom = size.y - 29;
    if (right < 130 || bottom < 90) return;
    const nx = 16,
      ny = 12,
      dx = (right - left) / nx,
      dy = (bottom - top) / ny;
    const samples = Array.from({ length: ny + 1 }, (_, j) =>
      Array.from({ length: nx + 1 }, (_, i) => {
        const p = map.containerPointToLatLng([left + i * dx, top + j * dy]);
        if (!projection) return [p.lng + origin![0], p.lat + origin![1]];
        try {
          return projection.forward([p.lng, p.lat]) ?? [NaN, NaN];
        } catch {
          return [NaN, NaN];
        }
      }),
    );
    const c = samples[ny / 2][nx / 2];
    const scale = Math.max(
      Math.abs(samples[ny / 2][nx / 2 + 1][0] - c[0]) / dx,
      Math.abs(samples[ny / 2 + 1][nx / 2][1] - c[1]) / dy,
    );
    if (!Number.isFinite(scale) || scale <= 0) return;
    const step = gridStep(scale * (right < 480 ? 86 : 110));
    const digits = Math.max(
      0,
      Math.min(
        10,
        Number(step.toPrecision(3)).toFixed(10).replace(/0+$/, '').split('.')[1]
          ?.length ?? 0,
      ),
    );
    const fmt = (n: number) => n.toFixed(digits) + (degrees ? '°' : '');
    const label = (x: number, y: number, text: string, anchor = 'middle') =>
      element(
        'text',
        {
          x,
          y,
          'text-anchor': anchor,
          fill: '#20364c',
          stroke: '#fffffff2',
          'stroke-width': 3.5,
          'paint-order': 'stroke',
          'stroke-linejoin': 'round',
          'font-size': 11,
          'font-weight': 600,
          'font-family': 'ui-monospace,monospace',
        },
        text,
      );
    const labels: Array<() => void> = [];
    for (const axis of [0, 1]) {
      const values = samples
        .flat()
        .map((p) => p[axis])
        .filter(Number.isFinite);
      const first = Math.ceil(Math.min(...values) / step),
        last = Math.floor(Math.max(...values) / step);
      if (last - first > 100) continue;
      for (let k = first; k <= last; k++) {
        const value = k * step;
        let path = '';
        // Interpolate the exact crossing of each sampled screen row or column.
        for (let j = 0; j <= (axis ? nx : ny); j++) {
          let hit = false;
          for (let i = 0; i < (axis ? ny : nx); i++) {
            const a = (axis ? samples[i][j] : samples[j][i])[axis];
            const b = (axis ? samples[i + 1][j] : samples[j][i + 1])[axis];
            const f = (value - a) / (b - a);
            if (!(f >= 0 && f <= 1)) continue;
            const x = left + (axis ? j : i + f) * dx,
              y = top + (axis ? i + f : j) * dy;
            path += (path ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
            if (!axis && j === 0 && x > 88 && x < right - 72)
              labels.push(() => label(x, top + 14, fmt(value)));
            if (axis && j === nx && y > top + 48 && y < bottom - 12)
              labels.push(() => label(right - 6, y + 4, fmt(value), 'end'));
            hit = true;
            break;
          }
          if (!hit && path) break;
        }
        if (path) {
          element('path', {
            d: path,
            fill: 'none',
            stroke: '#ffffff80',
            'stroke-width': 2,
          });
          element('path', {
            d: path,
            fill: 'none',
            stroke: '#29496588',
            'stroke-width': 0.85,
            'stroke-dasharray': '4 4',
          });
        }
      }
    }
    for (const [stroke, width] of [
      ['#ffffffcc', 3],
      ['#37536bcc', 1],
    ] as const)
      element('rect', {
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
        fill: 'none',
        stroke,
        'stroke-width': width,
      });
    labels.forEach((fn) => fn());
    label(
      left + 6,
      bottom - 7,
      crs + ' · ' + Number(step.toPrecision(2)) + (degrees ? '°' : ' m'),
      'start',
    );
  }
  let frame = 0;
  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  }
  function hide() {
    svg.style.visibility = 'hidden';
  }
  function show() {
    svg.style.visibility = 'visible';
    schedule();
  }
  map.on('move resize', schedule).on('zoomstart', hide).on('zoomend', show);
  schedule();
  return () => {
    cancelAnimationFrame(frame);
    map
      .off('move resize', schedule)
      .off('zoomstart', hide)
      .off('zoomend', show);
    svg.remove();
  };
}
