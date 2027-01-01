import sharp from 'sharp'
import { detect } from '../src/detect'
import fs from 'node:fs'
import path from 'node:path'

const counts = fs
  .readFileSync(new URL('totals.txt', import.meta.url), 'utf8')
  .trim()
  .split(/\s+/)
  .map(Number)
let exact = 0,
  tiles = 0,
  accepted = 0,
  correctAccepted = 0
const failed: number[] = []
for (const [i, n] of counts.entries()) {
  const {
    data,
    info: { width, height },
  } = await sharp(path.join(process.argv[2], i + '.jpg'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const r = detect({ width, height, data })
  const found = r.tiles.flatMap((t) => t.sides.map((s) => s.length))
  const ok = found.reduce((a, b) => a + b, 0) === n
  exact += +ok
  tiles += +(ok && found.length === 2)
  const clean = !r.warning && found.length > 0
  accepted += +clean
  correctAccepted += +(clean && ok)
  if (!ok || found.length !== 2) {
    console.log(i, n, found.join('|'), clean ? 'silent' : 'review')
    failed.push(i)
  }
}
console.log({ photos: counts.length, exact, tiles, accepted, correctAccepted })
console.log(failed.join(' '))
