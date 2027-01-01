import { faces, patterns } from './patterns'
export interface Point {
  x: number
  y: number
}
export interface Pip extends Point {
  radius: number
  color: string
}
export interface Tile extends Point {
  across: Point
  along: Point
  sides: [Pip[], Pip[]]
  uncertain: boolean
}
export interface Scan {
  tiles: Tile[]
  loose: Pip[]
  warning: boolean
}
export interface Frame {
  data: Uint8ClampedArray | Uint8Array
  width: number
  height: number
}

interface Blob extends Point {
  // Half-lengths along the principal axes. u is the major unit vector.
  a: number
  b: number
  ux: number
  uy: number
  surface: number
  contrast: number
  quality: number
  color: string
}
const { hypot, abs, max, min, round, sqrt } = Math
const distance = (a: Point, b: Point) => hypot(a.x - b.x, a.y - b.y)
function median(values: number[]) {
  values.sort((a, b) => a - b)
  return values[Math.floor(values.length / 2)]
}

// Find both the dividers and the pips at several exposures. The weakest RGB
// channel keeps bright yellow and orange depressions visible against white.
function features({ data, width: w, height: h }: Frame) {
  const n = w * h
  const ink = new Uint8Array(n),
    histogram = new Uint32Array(256)
  for (let i = 0; i < n; i++) {
    const j = i * 4
    const r = data[j],
      g = data[j + 1],
      b = data[j + 2]
    const value = (min(r, g, b) * 3 + (r + g + b) / 3) >> 2
    histogram[value]++
    ink[i] = value
  }
  let white = 255,
    high = 0
  while (white > 60 && (high += histogram[white]) < n * 0.025) white--
  const queue = new Int32Array(n)
  const seen = new Uint8Array(n)
  const pips: Blob[] = [],
    bars: Blob[] = []
  const at = (x: number, y: number) => ink[round(y) * w + round(x)] ?? 0
  const limit = max(w, h)
  const minArea = max(10, n * 0.000005)
  for (const level of [0.24, 0.36, 0.52, 0.68, 0.81, 0.9, 0.955]) {
    const cutoff = round(white * level)
    for (let i = 0; i < n; i++) seen[i] = +(ink[i] > cutoff)
    for (let i = 0; i < n; i++) {
      if (seen[i]) continue
      let size = 1,
        x0 = w,
        x1 = 0,
        y0 = h,
        y1 = 0
      queue[0] = i
      seen[i] = 1
      let sx = 0,
        sy = 0,
        sxx = 0,
        sxy = 0,
        syy = 0
      for (let j = 0; j < size; j++) {
        const k = queue[j],
          x = k % w,
          y = (k / w) | 0
        if (x < x0) x0 = x
        if (y < y0) y0 = y
        if (x > x1) x1 = x
        if (y > y1) y1 = y
        sx += x
        sy += y
        sxx += x * x
        sxy += x * y
        syy += y * y
        if (x && !seen[k - 1]) {
          queue[size++] = k - 1
          seen[k - 1] = 1
        }
        if (x + 1 < w && !seen[k + 1]) {
          queue[size++] = k + 1
          seen[k + 1] = 1
        }
        if (y && !seen[k - w]) {
          queue[size++] = k - w
          seen[k - w] = 1
        }
        if (y + 1 < h && !seen[k + w]) {
          queue[size++] = k + w
          seen[k + w] = 1
        }
      }
      if (size < minArea || x0 < 1 || y0 < 1 || x1 > w - 2 || y1 > h - 2 || size > n * 0.15) continue
      const x = sx / size,
        y = sy / size
      const xx = sxx / size - x * x + 1 / 12,
        xy = sxy / size - x * y,
        yy = syy / size - y * y + 1 / 12
      const spread = hypot(xx - yy, 2 * xy)
      const major = (xx + yy + spread) / 2,
        minor = (xx + yy - spread) / 2
      const angle = Math.atan2(2 * xy, xx - yy) / 2
      const ux = Math.cos(angle),
        uy = Math.sin(angle)
      const line = major > minor * 10
      const a = sqrt(major * (line ? 3 : 4)),
        b = sqrt(minor * (line ? 3 : 4))
      const fill = size / ((line ? 4 : Math.PI) * a * b)
      if (fill < (line ? 0.74 : 0.63) || a > limit * 0.49) continue
      const sample = (u: number, v: number) => at(x + u * ux - v * uy, y + u * uy + v * ux)
      if (line) {
        if (a < 9 || b < 0.85 || a / b > 36 || a / b < 3.8) continue
        let core = 0,
          outside = 0,
          clear = 0
        for (let j = -5; j <= 5; j++) {
          const u = j * a * 0.18,
            v = b * 1.5 + 1
          core += sample(u, 0)
          const t = sample(u, v),
            s = sample(u, -v)
          outside += t + s
          clear += +(t > cutoff) + +(s > cutoff)
        }
        const contrast = (outside - core * 2) / 22
        if (clear < 16 || contrast < white * 0.24 || contrast < (outside / 22) * 0.61) continue
        if (
          sample(-a * 1.08 - 1, 0) < (outside / 22) * 0.54 &&
          sample(a * 1.08 + 1, 0) < (outside / 22) * 0.54
        )
          continue
        bars.push({
          x,
          y,
          a,
          b,
          ux,
          uy,
          contrast,
          surface: outside / 22,
          quality: fill * contrast * (0.7 + clear / 65),
          color: '',
        })
      } else {
        if (a / b > 2.45 || a > limit * 0.16 || b < 1.55) continue
        let out = 0,
          inside = 0,
          bright = 0,
          r = 0,
          g = 0,
          blue = 0
        // Check a narrow ring outside the ellipse, avoiding neighboring pips.
        for (let j = 0; j < 16; j++) {
          const t = (j * Math.PI) / 8,
            u = Math.cos(t),
            v = Math.sin(t)
          const o = sample(u * (a * 1.18 + 0.65), v * (b * 1.18 + 0.65))
          out += o
          if (o > cutoff) bright++
          const k =
            round(x + 0.63 * (a * u * ux - b * v * uy)) + w * round(y + 0.63 * (a * u * uy + b * v * ux))
          inside += ink[k]
          r += data[k * 4]
          g += data[k * 4 + 1]
          blue += data[k * 4 + 2]
        }
        const contrast = (out - inside) / 16
        if (bright < 10 || out < 16 * white * 0.32 || contrast < max(13, white * 0.094)) continue
        const color =
          '#' +
          [r, g, blue]
            .map((c) =>
              round(c / 16)
                .toString(16)
                .padStart(2, '0'),
            )
            .join('')
        const quality = (contrast * (fill + 0.18) * (0.5 + bright / 32) * (1 + b / a)) / 2
        pips.push({ x, y, a, b, ux, uy, contrast, surface: out / 16, quality, color })
      }
    }
  }
  // The same physical feature normally survives more than one threshold.
  function unique(all: Blob[], line: boolean) {
    const keep: Blob[] = []
    all.sort((a, b) => b.quality - a.quality)
    for (const p of all) {
      const repeated = keep.some((q) => {
        const dx = p.x - q.x,
          dy = p.y - q.y
        if (abs(dx) > max(q.a, p.a) || abs(dy) > max(q.a, p.a)) return false
        if (line) return hypot(dx, dy) < (p.a + q.a) * 0.15
        // Highlights and shadows can split one pip at the darkest exposure.
        return (
          ((dx * q.ux + dy * q.uy) / q.a) ** 2 + ((dy * q.ux - dx * q.uy) / q.b) ** 2 < 1 ||
          hypot(dx, dy) < 0.47 * (p.a + q.a)
        )
      })
      if (!repeated) keep.push(p)
      if (keep.length >= (line ? 180 : 1800)) break
    }
    return keep
  }
  return { bars: unique(bars, true), pips: unique(pips, false), white }
}

function pip(p: Blob): Pip {
  return { x: p.x, y: p.y, radius: sqrt(p.a * p.b), color: p.color }
}

// Under a local affine projection, a circular pip becomes an ellipse.
// Resolve its covariance relative to the divider to estimate the amount of
// foreshortening and shear in the long direction of the tile.
function project(bar: Blob, p: Blob, unit: number) {
  const { ux, uy } = bar
  const dx = (p.x - bar.x) / unit,
    dy = (p.y - bar.y) / unit
  const c = p.ux * uy - p.uy * ux,
    s = p.ux * ux + p.uy * uy
  const scale = (p.a * p.a * c * c + p.b * p.b * s * s) / (p.a * p.b)
  const skew = ((p.a * p.a - p.b * p.b) * c * s) / (p.a * p.b)
  const radius = max(p.a * 0.7, sqrt((p.a * p.b) / scale)) / unit
  return { p, u: dx * uy - dy * ux, v: dx * ux + dy * uy, scale, skew, radius }
}
type Local = ReturnType<typeof project>

interface Axis {
  scale: number
  skew: number
}

function fitSide(near: Local[], sign: number, axis: Axis) {
  const side = near.filter((q) => q.u * sign > 0)
  const candidates: Axis[] = [axis, { scale: 1, skew: 0 }]
  const central = side.filter(
    (q) => abs(q.u / axis.scale) < 1.15 && abs(q.v - (q.u / axis.scale) * axis.skew) < 0.47,
  )
  if (central.length) {
    const scale = (2 * abs(central.reduce((s, q) => s + q.u, 0))) / central.length
    const skew = (2 * sign * central.reduce((s, q) => s + q.v, 0)) / central.length
    if (
      (abs(scale / axis.scale - 1) < 0.5 && abs(skew - axis.skew) < 0.48) ||
      (central.length === 1 && abs(scale - 1) < 0.34 && abs(skew) < 0.37)
    )
      candidates.push({ scale, skew })
  }
  // Far corners provide a stable baseline even when reflections distort
  // ellipse estimates. Consider both sparse and dense pip layouts.
  for (const q of side) {
    for (const edge of [0.82, 0.785, 0.5]) {
      const scale = abs(q.u) / edge
      if (scale < 0.41 || scale > 2.25 || abs(scale / axis.scale - 1) > 0.58) continue
      for (const y of [-0.285, 0, 0.285]) {
        const skew = ((q.v - y) * sign) / edge
        if (abs(skew - axis.skew) < 0.47 && abs(scale / axis.scale - 1) < 0.49)
          candidates.push({ scale, skew })
      }
    }
  }
  let best = -Infinity
  let result = { ...axis, points: [] as Local[], uncertain: false, valid: false }
  for (const { scale, skew } of candidates) {
    const points = side.filter((q) => {
      const u = q.u / scale
      return abs(u) < 0.962 && abs(u) > 0.085 && abs(q.v - u * skew) < 0.417
    })
    const n = points.length
    if (!n || n > 16) continue
    let mx = 0,
      my = 0,
      plausible = 0
    const coords = points.map((q) => {
      const u = q.u / scale,
        v = q.v - u * skew
      mx += abs(u) - 0.5
      my += v
      plausible += min(1, abs(q.scale / scale - 1) + abs(q.skew - skew))
      return { x: abs(u) - 0.5, y: v }
    })
    const offset = hypot(mx, my) / n
    let error = 0.14
    for (const pattern of patterns) {
      if (pattern.length !== n) continue
      let sum = 0
      for (const [x, y] of pattern) {
        let d = Infinity
        for (const p of coords) d = min(d, (x - p.x) ** 2 + (y - p.y) ** 2)
        sum += d
      }
      error = min(error, sqrt(sum / n))
    }
    const regular = error < 0.078 && offset < 0.065
    const score =
      (regular && n === 1 ? 2.5 : 0) +
      n * 0.75 -
      min(2, offset * 12) -
      (abs(scale / axis.scale - 1) + abs(skew - axis.skew)) * 4.5 -
      (plausible / n) * 1.5 +
      (regular ? 3.5 : 0) -
      error * 7
    if (score > best) {
      best = score
      result = { scale, skew, points, valid: regular || (offset < 0.092 && n > 3), uncertain: !regular }
    }
  }
  return result
}

// A hard shadow can divide a single pip into two components. Three corners
// define the fourth, but only count it if the actual pixels show a dark core
// and a brighter surrounding ring there.
function checkCorner(side: Local[], frame: Frame, unit: number) {
  if (side.length !== 3) return
  const sorted = side.slice().sort((a, b) => abs(a.u) - abs(b.u))
  const [a, b, c] = sorted
  const nearPair = abs(a.u - b.u) < abs(b.u - c.u)
  const pair = nearPair ? [a, b] : [b, c]
  const lone = nearPair ? c : a
  const span = abs(pair[0].v - pair[1].v)
  if (abs(pair[0].u - pair[1].u) > 0.07 || span < 0.43 || span > 0.69) return
  const nearest = abs(pair[0].v - lone.v) < abs(pair[1].v - lone.v) ? 0 : 1
  const start = pair[nearest],
    end = pair[1 - nearest]
  if (abs(lone.v - start.v) > 0.24 || abs(abs(a.u / c.u) - 0.27) > 0.16) return
  const x = lone.p.x + end.p.x - start.p.x,
    y = lone.p.y + end.p.y - start.p.y
  const radius = median(side.map((q) => sqrt(q.p.a * q.p.b)))
  if (radius < unit * 0.071 || !hasPigment(frame, x, y, radius)) return
  return { ...lone, v: lone.v + end.v - start.v, p: { ...lone.p, x, y } }
}

function hasPigment(frame: Frame, x: number, y: number, radius: number) {
  const { width, height, data } = frame
  if (min(x, y, width - x, height - y) < 2 * radius) return false
  let core = 0,
    ring = 0,
    edges = 0
  const sample = (x: number, y: number) => {
    const k = 4 * (round(y) * width + round(x))
    return min(data[k], data[k + 1], data[k + 2])
  }
  for (let j = 0; j < 16; j++) {
    const dx = radius * Math.cos((Math.PI * j) / 8),
      dy = radius * Math.sin((Math.PI * j) / 8)
    const inner = sample(x + dx * 0.57, y + dy * 0.57),
      outer = sample(x + dx * 1.31, y + dy * 1.31)
    core += inner
    ring += outer
    edges += +(outer - inner > 13)
  }
  return edges >= 10 && core <= ring * 0.79
}

// Eleven has a single central pip. Twelve has two off-center pips in
// that row. Recheck a possible missing twelfth only if the other eleven
// occupy distinct positions on the 4 by 3 grid.
function checkTwelve(side: Pip[], sign: number, origin: Point, along: Point, across: Point, frame: Frame) {
  const radius = median(side.map((p) => p.radius))
  const grid = faces[12].map(([u, v]) => ({
    x: origin.x + sign * (u + 0.5) * along.x + v * across.x,
    y: origin.y + sign * (u + 0.5) * along.y + v * across.y,
  }))
  for (const p of side) {
    const i = grid.findIndex((g) => distance(g, p) < radius * 0.85)
    if (i < 0) return false
    grid.splice(i, 1)
  }
  const missing = grid[0]
  if (!hasPigment(frame, missing.x, missing.y, radius)) return false
  side.push({ ...missing, radius, color: side[0].color })
  return true
}

function readTile(bar: Blob, all: Blob[], frame: Frame, white: number): Tile | null {
  // The divider spans about 82% of the width in the reference set.
  const unit = (2 * bar.a) / 0.82
  const near = all
    .filter((p) => abs(p.x - bar.x) < unit * 2.45 && abs(p.y - bar.y) < unit * 2.45)
    .map((p) => project(bar, p, unit))
    .filter(
      (q) =>
        q.p.surface > bar.surface * 0.55 &&
        ((q.p.surface < bar.surface * 1.4 && q.p.surface > bar.surface * 0.76) || q.p.b > unit * 0.059) &&
        q.p.quality > bar.surface * 0.15 &&
        sqrt(q.p.a * q.p.b) > unit * 0.044 &&
        q.radius > 0.043 &&
        q.radius < 0.196 &&
        abs(q.u) > 0.055,
    )

  const reliable = near.filter(
    (q) => q.p.contrast > bar.contrast * 0.5 && abs(q.u) < 1.35 && abs(q.v) < 0.67 && q.p.b > 0.05 * unit,
  )
  const others = reliable.length
    ? []
    : all
        .filter(
          (p) => p.contrast > white * 0.45 && p.a > unit * 0.075 && p.b > unit * 0.052 && p.b < unit * 0.15,
        )
        .map((p) => project(bar, p, unit))
  const ref = reliable.length ? reliable : others
  const ratio = bar.a / bar.b
  // A straight-on divider is roughly eight times longer than it is thick.
  const prior = max(0.55, min(1.75, 8 / ratio))
  const axis = { scale: median(ref.map((q) => q.scale)) || prior, skew: median(ref.map((q) => q.skew)) || 0 }
  if (ref.length < 8 || ref === reliable) axis.scale = axis.scale * 0.48 + prior * 0.52
  const halves = [-1, 1].map((sign) => {
    const half = fitSide(near, sign, axis)
    if (half.valid) return half
    const corner = checkCorner(half.points, frame, unit)
    if (corner) {
      const retry = fitSide([...near, corner], sign, axis)
      if (retry.valid && retry.points.length === 4) return { ...retry, uncertain: true }
    }
    return half
  })
  const strong = halves.filter((h) => h.valid)
  const { width: w, height: h, data } = frame
  if (!strong.length) {
    // A double blank has only the divider. Require an uninterrupted light face.
    if (bar.contrast < bar.surface * 0.71 || ratio < 4.2 || ratio > 18) return null
    axis.scale = min(1.32, prior)
    axis.skew = 0
    for (let i = -5; i <= 5; i++)
      for (let j = -2; j <= 2; j++) {
        if (abs(i) < 2) continue
        const x = round(bar.x + unit * (bar.uy * i * axis.scale + bar.ux * j) * 0.1)
        const y = round(bar.y + unit * (-bar.ux * i * axis.scale + bar.uy * j) * 0.1)
        const k = (x + y * w) * 4
        if (x < 0 || y < 0 || x >= w || y >= h || min(data[k], data[k + 1], data[k + 2]) < bar.surface * 0.66)
          return null
      }
  }
  const scale = strong.length ? strong.reduce((s, h) => s + h.scale, 0) / strong.length : axis.scale
  const skew = strong.length ? strong.reduce((s, h) => s + h.skew, 0) / strong.length : axis.skew
  const along = { x: (bar.uy * scale + bar.ux * skew) * unit, y: (-bar.ux * scale + bar.uy * skew) * unit }
  const across = { x: bar.ux * unit, y: bar.uy * unit }
  let uncertain = false
  const sides: [Pip[], Pip[]] = [[], []]
  halves.forEach((half, i) => {
    const sign = i * 2 - 1

    const points = !strong.length
      ? []
      : half.valid
        ? half.points
        : near.filter((q) => {
            const u = q.u / scale
            return sign * u < 0.97 && sign * u > 0.075 && abs(q.v - u * skew) < 0.427
          })
    if (points.length === 1 && !half.valid && abs(points[0].u / scale) > 0.79) return
    if (points.length && (half.uncertain || abs(scale - half.scale) > 0.16 || abs(skew - half.skew) > 0.15))
      uncertain = true
    sides[i] = points.map((q) => pip(q.p))
    if (sides[i].length === 11 && checkTwelve(sides[i], sign, bar, along, across, frame)) uncertain = true
  })
  for (const i of [-0.91, 0.91])
    for (const j of [-0.41, 0.41]) {
      const x = bar.x + i * along.x + j * across.x,
        y = bar.y + i * along.y + j * across.y
      if (x < 0 || y < 0 || x >= w || y >= h) uncertain = true
    }
  return { x: bar.x, y: bar.y, along, across, uncertain, sides }
}

function covers(tile: Tile, point: Point) {
  const { along: a, across: b } = tile
  const x = point.x - tile.x,
    y = point.y - tile.y,
    det = abs(a.x * b.y - a.y * b.x)
  return abs(x * b.y - y * b.x) < det && abs(y * a.x - x * a.y) < det * 0.52
}

export function detect(frame: Frame): Scan {
  const { bars, pips, white } = features(frame)
  const tiles: Tile[] = []
  const used = new Set<number>()
  // Process the clearest lines first so a seam or texture cannot reuse a pip.
  for (const b of bars) {
    if (tiles.some((t) => covers(t, b))) continue
    if (b.a < bars[0].a * 0.28) continue
    const black = b.contrast / b.surface
    const weak = b.quality < bars[0].quality * 0.82 && black < 0.835
    if (weak && b.a < bars[0].a * 0.38) continue
    if (b.quality < bars[0].quality * 0.58 && (black < 0.86 || b.a / b.b > 18 || b.a < bars[0].a * 0.4))
      continue
    const tile = readTile(
      b,
      pips.filter((p) => !used.has(p.x + p.y * frame.width)),
      frame,
      white,
    )
    if (!tile || tiles.some((t) => covers(tile, t))) continue
    if (weak && (tile.uncertain || tile.sides[0].length + tile.sides[1].length < 2)) continue
    tiles.push(tile)
    for (const p of tile.sides.flat()) used.add(p.x + p.y * frame.width)
  }
  const typical = median(tiles.flatMap((t) => t.sides.flat().map((p) => p.radius))) || 1
  const loose = pips
    .filter(
      (p) =>
        !used.has(p.x + p.y * frame.width) &&
        p.quality > white * 0.25 &&
        p.a / p.b < 1.8 &&
        p.a > typical * 0.55 &&
        p.b < typical * 1.6,
    )
    .map(pip)
  return { tiles, loose, warning: tiles.some((t) => t.uncertain) || loose.length > 0 }
}
