import proj4 from 'proj4';
import catalog from '../catalog.json';

export const systems = Object.entries(catalog).map(([key, s]) => ({
  ...s,
  key,
  id: 'EPSG:' + s.code,
}));
const priority = [
  'utm',
  '25833',
  'gk4',
  '31467',
  '31466',
  '31469',
  '5682',
  '5683',
  '5684',
  '5685',
  '4647',
  '5650',
];
systems.sort(
  (a, b) =>
    (priority.indexOf(a.key) + 1 || 100) - (priority.indexOf(b.key) + 1 || 100),
);
export const systemFor = (id: string) => systems.find((s) => s.id === id);
export const CRS_OPTIONS = [
  ...systems.map((s) => s.id),
  'EPSG:4326',
  'EPSG:4258',
  'EPSG:5681',
];
export const crsLabel = (id: string) =>
  id +
  ' · ' +
  (systemFor(id)?.name ??
    (id === 'EPSG:4326' ? 'WGS84' : id === 'EPSG:4258' ? 'ETRS89' : 'DB_REF'));
proj4.defs('EPSG:4258', '+proj=longlat +ellps=GRS80');
proj4.defs(
  'EPSG:5681',
  '+proj=longlat +ellps=bessel +towgs84=' + catalog[5684].shift,
);
function register(grid: boolean) {
  for (const s of systems) {
    if (s.code === 3857 || (s.shift === 'grid') !== grid) continue;
    const datum = grid
      ? ' +nadgrids=BETA2007'
      : s.shift
        ? ' +towgs84=' + s.shift
        : '';
    proj4.defs(s.id, s.proj + datum + ' +units=m +no_defs');
  }
}
register(false);
export function installGrid(data: ArrayBuffer) {
  if (data.byteLength !== 83712) throw new Error('BeTA2007');
  proj4.nadgrid('BETA2007', data);
  register(true);
}
let loading: Promise<void> | undefined;
export async function prepareCrs(id: string, gridUrl = './grids/BETA2007.gsb') {
  if (systemFor(id)?.shift === 'grid' && !proj4.defs(id)) {
    loading ??= fetch(gridUrl)
      .then((r) => r.arrayBuffer())
      .then(installGrid)
      .catch((e) => {
        loading = undefined;
        throw e;
      });
    await loading;
  }
}

export function filenameCrs(name: string) {
  let epsg = name
    .match(/epsg[ _:-]?(\d{4,5})(?!\d)/gi)
    ?.pop()
    ?.replace(/\D/g, '');
  // Compound DB_REF2003/2016 codes: use their horizontal component only.
  if (Number(epsg) >= 9928 && Number(epsg) <= 9935)
    epsg = String(5682 + ((Number(epsg) - 9928) % 4));
  if (epsg) return 'EPSG:' + epsg;
  if (/(?:^|[_ -])(?:lok[_ -]?ks|lokal|local)(?:[_. -]|$)/i.test(name)) return 'LOCAL';
  const zone = name.match(/utm[ _-]?(3[123])(?!\d)/i)?.[1];
  if (zone) return 'EPSG:258' + zone;
  const gk = name.match(/gk[ _-]?([2-5])(?!\d)/i)?.[1];
  if (gk)
    return (
      'EPSG:' +
      (/db[_ -]?ref/i.test(name) ? 5680 + Number(gk) : 31464 + Number(gk))
    );
}

// Model space only. Header extents are often unset, block definitions use local axes.
export function inferDrawingCrs(text: string, name: string) {
  const lines = text.split(/\r?\n/),
    votes = new Map<string, number>();
  let hasModelPoint = false,
    model = false,
    paper = false,
    x = NaN,
    y = NaN;
  function vote() {
    if (!model || paper || !Number.isFinite(x + y)) return;
    hasModelPoint = true;
    let id = '';
    if (y >= 5000000 && y <= 6250000) {
      const prefix = Math.floor(x / 1e6);
      if (prefix === 1) id = 'EPSG:5520';
      if (prefix >= 2 && prefix <= 5) id = 'EPSG:' + (31464 + prefix);
      if (prefix >= 31 && prefix <= 33)
        id = 'EPSG:' + [5649, 4647, 5650][prefix - 31];
      if (x >= 100000 && x < 1000000) id = 'utm';
    } else if (x >= 5 && x <= 16 && y >= 47 && y <= 56) id = 'EPSG:4326';
    if (id) votes.set(id, (votes.get(id) || 0) + 1);
  }
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i]),
      v = lines[i + 1].trim();
    if (code === 0) {
      vote();
      x = y = NaN;
      paper = false;
      if (v === 'ENDSEC') model = false;
    }
    if (code === 2 && v === 'ENTITIES') model = true;
    if (code === 67) paper = v === '1';
    if (code === 10) x = Number(v);
    if (code === 20) y = Number(v);
  }
  const hint = filenameCrs(name),
    best = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (hint === 'LOCAL') return hint;
  if (hint && !CRS_OPTIONS.includes(hint))
    throw new Error('Unbekanntes CRS / Unknown CRS ' + hint);
  if (best === 'utm') return hint || 'EPSG:25832';
  if (best && best !== 'utm' && hint?.startsWith('EPSG:2583')) return best;
  if (hint || best) return hint || best!;
  // Keep unknown model coordinates off the map until the user supplies a CRS or control points.
  if (hasModelPoint) return 'LOCAL';
  throw new Error(
    'Quell-CRS vor dem Import wählen / Select source CRS before import',
  );
}
