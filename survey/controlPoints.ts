import { Matrix, SingularValueDecomposition, determinant } from 'ml-matrix';
export type XY = [number, number];
export type Mode = 'plan' | 'offset' | 'spatial';
export type Pair = {
  name: string;
  source: XY;
  target: XY;
  sourceZ?: number;
  targetZ?: number;
  check: boolean;
};
export type Registration = { pairs: Pair[]; fixed: boolean; mode?: Mode };
export type Fit = Registration & {
  a: number;
  b: number;
  sourceCenter: XY;
  targetCenter: XY;
  sourceHeight: number;
  targetHeight: number;
  matrix: number[][];
  scale: number;
  rotationDegrees: number;
  rms: number;
  residuals: number[];
  heightRms?: number;
  heightResiduals?: number[];
};
type Transform = Pick<
  Fit,
  'sourceCenter' | 'targetCenter' | 'sourceHeight' | 'targetHeight' | 'matrix'
>;

export function transformPoint(f: Transform, [x, y]: XY, z: number) {
  const dx = x - f.sourceCenter[0],
    dy = y - f.sourceCenter[1],
    dz = z - f.sourceHeight;
  const [u, v, w] = f.matrix.map(([a, b, c]) => a * dx + b * dy + c * dz);
  return [f.targetCenter[0] + u, f.targetCenter[1] + v, f.targetHeight + w];
}
export function applyFit(f: Transform, p: XY, z = f.sourceHeight): XY {
  const [x, y] = transformPoint(f, p, z);
  return [x, y];
}

// Kabsch fit on centered XYZ. Reject collinear points and forbid reflections.
function spatialFit(source: Matrix, target: Matrix, fixed: boolean) {
  const svd = new SingularValueDecomposition(source.transpose().mmul(target));
  const u = svd.leftSingularVectors,
    v = svd.rightSingularVectors;
  const [s0, s1, s2] = svd.diagonal;
  if (s0 < 1e-12 || s1 <= 1e-10 * s0) return null;
  const sign = determinant(v.mmul(u.transpose())) < 0 ? -1 : 1;
  const scale = fixed ? 1 : (s0 + s1 + sign * s2) / source.norm() ** 2;
  const rotation = v.mmul(Matrix.diag([1, 1, sign])).mmul(u.transpose());
  return { scale, matrix: rotation.mul(scale).to2DArray() };
}

export function solve(input: Registration): Fit | null {
  const { pairs, mode = 'plan', fixed } = input;
  const controls = pairs.filter((p) => !p.check),
    n = controls.length;
  if (n < (mode === 'spatial' ? 3 : 2)) return null;
  function coords(p: Pair, side: 'source' | 'target') {
    return [
      ...p[side],
      mode === 'plan'
        ? 0
        : (p[side === 'source' ? 'sourceZ' : 'targetZ'] ?? NaN),
    ];
  }
  function centered(side: 'source' | 'target') {
    const rows = controls.map((p) => coords(p, side));
    if (
      new Set(rows.map((r) => r.slice(0, mode === 'spatial' ? 3 : 2).join(',')))
        .size !== n ||
      pairs.some((p) => !coords(p, side).every(Number.isFinite))
    )
      return null;
    const matrix = new Matrix(rows),
      center = matrix.mean('column');
    return { center, points: matrix.subRowVector(center) };
  }
  const src = centered('source'),
    dst = centered('target');
  if (!src || !dst) return null;
  let matrix: number[][], scale: number;
  if (mode === 'spatial') {
    const fit = spatialFit(src.points, dst.points, fixed);
    if (!fit) return null;
    ({ matrix, scale } = fit);
  } else {
    let dot = 0,
      cross = 0,
      den = 0;
    for (let i = 0; i < n; i++) {
      const [x, y] = src.points.getRow(i),
        [u, v] = dst.points.getRow(i);
      dot += x * u + y * v;
      cross += x * v - y * u;
      den += x * x + y * y;
    }
    if (den < 1e-12) return null;
    const divisor = fixed ? Math.hypot(dot, cross) : den;
    const a = dot / divisor,
      b = cross / divisor;
    scale = Math.hypot(a, b);
    matrix = [
      [a, -b, 0],
      [b, a, 0],
      [0, 0, 1],
    ];
  }
  if (!Number.isFinite(scale) || scale < 1e-10) return null;
  const transform: Transform = {
    matrix,
    sourceCenter: [src.center[0], src.center[1]],
    targetCenter: [dst.center[0], dst.center[1]],
    sourceHeight: src.center[2],
    targetHeight: dst.center[2],
  };
  const a = matrix[0][0],
    b = matrix[1][0];
  const residuals: number[] = [],
    heightResiduals: number[] = [];
  let horizontal = 0,
    vertical = 0;
  for (const p of pairs) {
    const [x, y, z] = transformPoint(transform, p.source, p.sourceZ ?? 0);
    const d = Math.hypot(x - p.target[0], y - p.target[1]),
      dz = z - (p.targetZ ?? 0);
    residuals.push(d);
    heightResiduals.push(dz);
    if (!p.check) {
      horizontal += d * d;
      vertical += dz * dz;
    }
  }
  return {
    pairs,
    fixed,
    ...transform,
    mode,
    a,
    b,
    scale,
    rotationDegrees: (Math.atan2(b, a) * 180) / Math.PI,
    rms: Math.sqrt(horizontal / n),
    residuals,
    ...(mode === 'plan'
      ? {}
      : { heightResiduals, heightRms: Math.sqrt(vertical / n) }),
  };
}
