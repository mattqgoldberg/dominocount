import sharp from 'sharp'
import { random } from './render'
import { detect } from '../src/detect'
import fs from 'node:fs'
import path from 'node:path'

// Combine four unrelated exposures to test whether the brightest tile
// changes what the detector sees on another. These aren't new photos.
const counts = fs
  .readFileSync(new URL('totals.txt', import.meta.url), 'utf8')
  .trim()
  .split(/\s+/)
  .map(Number)
const rng = random(Number(process.argv[3] || 80))
const ids = counts.map((_, i) => i)
for (let i = ids.length - 1; i > 0; i--) {
  const j = Math.floor(rng() * (i + 1))
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
}
let correct = 0,
  all = 0,
  review = 0,
  unflaggedErrors = 0
const edge = 320
for (let i = 0; i < ids.length - 3; i += 4) {
  const indices = ids.slice(i, i + 4)
  const inputs = await Promise.all(
    indices.map(async (id, k) => ({
      input: await sharp(path.join(process.argv[2], id + '.jpg'))
        .resize(edge)
        .toBuffer(),
      left: (k % 2) * edge,
      top: (k >> 1) * edge,
    })),
  )
  const width = edge * 2,
    height = edge * 2
  const data = await sharp({ create: { width, height, channels: 4, background: '#eee' } })
    .composite(inputs)
    .raw()
    .toBuffer()
  const result = detect({ data, width, height })
  const measured = result.tiles.map((t) => t.sides[0].length + t.sides[1].length)
  const expected = indices.map((i) => counts[i])
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
  correct += +(sum(measured) === sum(expected))
  all++
  if (result.warning) review++
  if (sum(measured) !== sum(expected)) {
    if (!result.warning) unflaggedErrors++
    console.log(indices, expected, 'got', measured, result.warning ? 'review' : 'miss')
  }
}
console.log({ correct, all, review, unflaggedErrors })
