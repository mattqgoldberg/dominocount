import sharp from 'sharp'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { detect } from '../src/detect'

// Optional COCO benchmark. Face categories in the Virginia Tech export
// are lexicographically ordered, even though their names are numeric.
const labels = [0, 1, 10, 11, 12, 13, 14, 15, 2, 3, 4, 5, 6, 7, 8, 9]
for (const root of process.argv.slice(2)) {
  const source = JSON.parse(readFileSync(join(root, '_annotations.coco.json'), 'utf8'))
  let correct = 0,
    clean = 0,
    cleanCorrect = 0,
    sameFaces = 0,
    frames = 0
  for (const [i, image] of source.images.entries()) {
    const target: number[] = source.annotations
      .filter((b: { image_id: number }) => b.image_id === image.id)
      .map((b: { category_id: number }) => labels[b.category_id])
    if (!target.length) continue
    const {
      data,
      info: { width, height },
    } = await sharp(join(root, image.file_name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const result = detect({ width, height, data })
    const found = result.tiles.flatMap((t) => t.sides.map((s) => s.length))
    const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
    const delta = sum(found) - sum(target)
    correct += +(delta === 0)
    sameFaces += +(found.sort().join() === target.sort().join())
    clean += +!result.warning
    cleanCorrect += +(!result.warning && delta === 0)
    frames++
    if (delta)
      console.log(
        i,
        image.file_name.slice(0, 8),
        sum(found),
        'expected',
        sum(target),
        result.warning ? 'review' : 'miss',
      )
  }
  console.log(root, { frames, correct, sameFaces, clean, cleanCorrect })
}
