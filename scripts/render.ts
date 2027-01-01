import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas'
import { faces } from '../src/patterns'

export type Layout = [x: number, y: number, angle: number, sideA: number, sideB: number][]
export const example: Layout = [
  [270, 290, -23, 6, 3],
  [617, 298, 77, 8, 4],
  [946, 309, 24, 5, 2],
  [342, 635, 17, 9, 1],
  [822, 643, -17, 10, 7],
]
export const palette = [
  '',
  '#2088bc',
  '#087455',
  '#bc2546',
  '#333d57',
  '#ca331f',
  '#ffb000',
  '#253d98',
  '#128678',
  '#58278d',
  '#ec6916',
  '#842549',
  '#535968',
]

export function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

// Render a repeatable camera target with a known score. All drawing is in
// tile widths to allow the same geometry to be tested at different distances.
function domino(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  size: number,
  angle: number,
  a: number,
  b: number,
  colors: string[],
  detail: boolean,
) {
  ctx.save()
  const rad = (angle * Math.PI) / 180
  ctx.translate(x, y)
  ctx.rotate(rad)
  ctx.scale(size, size)
  function rect(w: number, h: number, r: number, x = 0, y = 0) {
    ctx.beginPath()
    ctx.roundRect(x - w / 2, y - h / 2, w, h, r)
    ctx.fill()
  }
  const dx = 0.044 * Math.cos(rad) + 0.082 * Math.sin(rad),
    dy = -0.044 * Math.sin(rad) + 0.082 * Math.cos(rad)
  const gradient = (x1: number, y1: number, x2: number, y2: number, ...colors: string[]) => {
    const g = ctx.createLinearGradient(x1, y1, x2, y2)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    return g
  }
  if (detail) {
    for (const d of [0.23, 0.09, 0.035]) {
      ctx.shadowOffsetX = size * d * 0.56
      ctx.shadowOffsetY = size * d * 0.91
      ctx.shadowBlur = size * d
      ctx.shadowColor = 'rgba(0,10,6,.66)'
      ctx.fillStyle = '#171d1b'
      rect(2, 0.995, 0.146, dx, dy)
    }
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = gradient(-1, -0.5, 1, 0.5, '#e3dfd0', '#adab9f', '#8f908a', '#c2bfb3', '#8e8c83')
    for (let i = 10; i >= 1; i--) rect(2, 1, 0.145, (dx * i) / 10, (dy * i) / 10)
    ctx.fillStyle = gradient(-dx * 6, -dy * 6, dx * 6, dy * 6, '#fffffc', '#edeadd', '#b3b1a8')
    rect(2, 1, 0.15)
  }
  ctx.fillStyle = gradient(-dx * 10, -dy * 10, dx * 10, dy * 10, '#ffffff', '#f7f6f0', '#e8e5da')
  rect(1.979, 0.981, 0.139)
  if (detail) {
    ctx.strokeStyle = '#ffffffa0'
    ctx.lineWidth = 0.008
    ctx.stroke()
    ctx.fillStyle = gradient(-0.05, 0, 0.05, 0, '#777770', '#1a2129', '#252a2e', '#151b20')
  } else ctx.fillStyle = '#161d2a'
  rect(0.078, 0.82, 0.01)
  for (const [side, n] of [a, b].entries()) {
    const radius = n > 9 ? 0.089 : 0.112
    for (const [u, v] of faces[n]) {
      ctx.save()
      ctx.translate(side - 0.5 + u, v)
      ctx.rotate(-rad)
      ctx.scale(radius, radius)
      const disc = (x: number, y: number, r: number) => {
        ctx.beginPath()
        ctx.arc(x, y, r, 0, 2 * Math.PI)
        ctx.fill()
      }
      if (detail) {
        ctx.fillStyle = '#ffffffe0'
        disc(0.02, 0.065, 1.035)
        ctx.fillStyle = '#938f81'
        disc(0, -0.012, 1.012)
      }
      ctx.fillStyle = colors[n]
      disc(0, 0, 1)
      if (detail) {
        const g = ctx.createRadialGradient(0.17, 0.4, 0.09, 0.02, 0.12, 1.12)
        g.addColorStop(0, '#ffffff19')
        g.addColorStop(0.6, '#2905000a')
        g.addColorStop(0.83, '#240a0022')
        g.addColorStop(1, '#120900a5')
        ctx.fillStyle = g
        disc(0, 0, 1)
        ctx.fillStyle = '#fff9e627'
        disc(0.11, 0.48, 0.24)
        ctx.fillStyle = '#fffbf683'
        disc(0.22, 0.5, 0.11)
        ctx.fillStyle = '#ffffff38'
        disc(-0.22, 0.48, 0.068)
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

export function scene(
  layout: Layout,
  width = 1200,
  height = 900,
  size = 168,
  colors = palette,
  detail = false,
  bg = '#155240',
) {
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  const rng = random(51)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)
  if (detail) {
    const light = ctx.createRadialGradient(
      width * 0.37,
      height * 0.37,
      0,
      width * 0.42,
      height * 0.35,
      width * 0.74,
    )
    light.addColorStop(0, '#297961')
    light.addColorStop(0.64, '#145744')
    light.addColorStop(1, '#0a3c30')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, width, height)
    for (let i = 0; i < width * height * 0.29; i++) {
      const x = rng() * width,
        y = rng() * height
      ctx.strokeStyle = rng() > 0.55 ? '#e4fff51d' : '#0016072c'
      ctx.lineWidth = 0.6 + rng() * 1.4
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + rng() * 7 - 3, y + rng() * 7 - 4)
      ctx.stroke()
    }
  }
  for (const [x, y, angle, a, b] of layout) domino(ctx, x, y, size, angle, a, b, colors, detail)
  const frame = ctx.getImageData(0, 0, width, height)
  if (detail) {
    const pix = frame.data
    for (let i = 0; i < pix.length; i += 4) {
      const noise = (rng() + rng() + rng() - 1.5) * (pix[i] < 115 ? 29 : 5)
      for (let j = 0; j < 3; j++) pix[i + j] += noise
    }
  }
  return frame
}
