import sharp from 'sharp'
import { scene, palette, random, type Layout } from './render'
import { detect } from '../src/detect'
import { mkdirSync } from 'node:fs'

const count = Number(process.argv[2] || 100)
const start = Number(process.argv[3] || 1)
let exact = 0,
  faces = 0,
  clean = 0,
  correctClean = 0
for (let seed = start; seed < start + count; seed++) {
  const rng = random(seed * 19997)
  const cols = 2 + Math.floor(rng() * 3),
    rows = 1 + Math.floor(rng() * 3)
  const size = 56 + Math.floor(rng() * 54)
  const step = 2.48 * size
  const width = Math.round(step * cols),
    height = Math.round(step * rows)
  const layout: Layout = []
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      if (layout.length && rng() < 0.12) continue
      const angle = rng() * 360
      const a = Math.floor(rng() * 13),
        b = Math.floor(rng() * 13)
      layout.push([(j + 0.43 + rng() * 0.14) * step, (i + 0.43 + rng() * 0.14) * step, angle, a, b])
    }
  const bg = ['#202323', '#eedebb', '#775445', '#357566', '#b6bcc0', '#f0f0f0'][seed % 6]
  const colors = palette.map((_, i) => (i === 0 ? '' : palette[1 + Math.floor(rng() * 12)]))
  const image = scene(layout, width, height, size, colors, false, bg)
  const exposure = 0.55 + rng() * 0.5
  const gains = [0.81 + rng() * 0.25, 1, 0.8 + rng() * 0.26]
  const slope = rng() * 0.4
  const noise = 2 + 16 * rng()
  for (let pixel = 0; pixel < width * height; pixel++) {
    const light = exposure * (1 - (slope * pixel) / (width * height))
    for (let c = 0; c < 3; c++)
      image.data[4 * pixel + c] = image.data[4 * pixel + c] * light * gains[c] + (rng() - 0.5) * noise
  }
  const buffer = await sharp(image.data, { raw: { width, height, channels: 4 } })
    .resize(width, Math.round(height * (0.75 + 0.25 * rng())), { fit: 'fill' })
    .blur(0.45 + rng() * 0.85)
    .jpeg({ quality: 64 + Math.floor(rng() * 30) })
    .toBuffer()
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const result = detect({ width: info.width, height: info.height, data })
  const expected = layout.flatMap((d) => d.slice(3))
  const found = result.tiles.flatMap((t) => t.sides.map((s) => s.length))
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
  const ok = sum(expected) === sum(found)
  faces += +(expected.sort().join() === found.sort().join())
  exact += +ok
  clean += +!result.warning
  correctClean += +(!result.warning && ok)
  if (!ok && process.env.LOG_MISSES) {
    console.log(
      seed,
      size,
      sum(expected),
      sum(found),
      result.warning ? 'review' : 'miss',
      layout.map((d) => d.slice(3).join('|')).join(' '),
      '/',
      result.tiles.map((t) => t.sides.map((s) => s.length).join('|')).join(' '),
    )
    mkdirSync('.local/misses', { recursive: true })
    await sharp(buffer).toFile('.local/misses/' + seed + '.png')
  }
}
console.log({ start, count, exact, faces, clean, correctClean })
