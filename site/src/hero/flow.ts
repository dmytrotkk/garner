export const N = 1024
export const rows = 6
const pad = 360

type Point = readonly [number, number]
type Curve = readonly [Point, Point, Point, Point]
type Edge = { near: Curve; slope: number }
type Band = { lane: number; top: Edge; bottom: Edge }

const outer: Edge = {
  near: [
    [8, -29.2],
    [22, -30.4],
    [36, -39],
    [51, -48],
  ],
  slope: -0.6,
}
const inner: Edge = {
  near: [
    [8, -10.1],
    [24, -10.6],
    [37, -15.5],
    [51, -22.6],
  ],
  slope: -0.508,
}
const level: Edge = {
  near: [
    [20, -10.6],
    [31, -10.7],
    [41, -10.8],
    [51, -11],
  ],
  slope: -0.017,
}

const each = ([a, b, c, d]: Curve, move: (p: Point) => Point): Curve => [
  move(a),
  move(b),
  move(c),
  move(d),
]
const flip = ({ near, slope }: Edge): Edge => ({
  near: each(near, ([x, y]) => [x, -y]),
  slope: -slope,
})
const bands: Band[] = [
  { lane: -1, top: outer, bottom: inner },
  { lane: 0, top: level, bottom: flip(level) },
  { lane: 1, top: flip(inner), bottom: flip(outer) },
]

const cubic = (p: Curve, t: number): Point => {
  const u = 1 - t
  const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
  return [
    a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0],
    a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1],
  ]
}
const rise = (curve: Curve, x: number) => {
  let low = 0
  let high = 1
  for (let i = 0; i < 24; i++) {
    const t = (low + high) / 2
    if (cubic(curve, t)[0] < x) low = t
    else high = t
  }
  return cubic(curve, high)[1]
}

const line = (edge: Edge, scale: number, half: number, end: number) => {
  const near = each(edge.near, ([x, y]) => [x * scale, y * scale])
  const [x, y] = near[3]
  const run = half - x
  const far: Curve = [
    [x, y],
    [x + run * 0.36, y + run * 0.36 * edge.slope],
    [x + run * 0.5, end],
    [half, end],
  ]
  return (at: number) => rise(at < x ? near : far, at)
}

export type Shape = { spread: number; thick: number }

export function bake(width: number, height: number, icon: number, shape: Shape) {
  const scale = icon / 128
  const half = width / 2 + 24
  const run = half - 51 * scale
  const spread = Math.min(height * shape.spread, 36 * scale + run * 0.44)
  const thick = Math.min(height * shape.thick, 25.4 * scale * (1 + run / 240))
  const reach = half + pad
  const step = (reach * 2) / (N - 1)
  const data = new Float32Array(rows * N * 4)
  const mirror = (row: number, i: number, right: number[], left: number[]) => {
    data.set(right, (row * N + N / 2 + i) * 4)
    data.set(left, (row * N + N / 2 - 1 - i) * 4)
  }
  const areas = bands.map(({ lane, top, bottom }, b) => {
    const above = line(top, scale, half, lane * spread - thick / 2)
    const below = line(bottom, scale, half, lane * spread + thick / 2)
    let area = 0
    let last = 0
    const samples = Array.from({ length: N / 2 }, (_, i) => {
      const x = (i + 0.5) * step
      const [a, z] = [above(x), below(x)]
      area += i ? ((z - a + last) / 2) * step : ((z - a) / 2) * step
      last = z - a
      return { x, a, z, area }
    })
    samples.forEach((s, i) => {
      const share = s.area / area / 2
      mirror(b * 2, i, [s.a, s.z, 0.5 + share], [s.a, s.z, 0.5 - share])
    })
    let i = 0
    let from = { x: 0, area: 0 }
    for (const to of samples) {
      for (; i < N / 2; i++) {
        const target = ((2 * i + 1) / (N - 1)) * area
        if (target > to.area) break
        const x = from.x + ((to.x - from.x) * (target - from.area)) / (to.area - from.area)
        mirror(b * 2 + 1, i, [x], [-x])
      }
      from = to
    }
    return area * 2
  })
  return { data, reach, areas, thick, scale }
}
