import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { detect, type Frame } from '../src/detect'
import { palette, scene, type Layout } from '../scripts/render'

function verify(frame: Frame, expected: number[][]) {
  const scan = detect(frame)
  const key = (s: number[]) =>
    s
      .slice()
      .sort((a, b) => a - b)
      .join('|')
  const pairs = scan.tiles.map((t) => key(t.sides.map((s) => s.length)))
  assert.deepEqual(pairs.sort(), expected.map(key).sort())
}

test('all 91 double-twelve pairs in varied orientations including blanks', () => {
  for (let a = 0; a <= 12; a++) {
    const group: Layout = []
    for (let b = a; b <= 12; b++) {
      const i = b - a
      group.push([96 + (i % 5) * 192, 96 + Math.floor(i / 5) * 192, (a * 33 + b * 53) % 360, a, b])
    }
    verify(
      scene(group, Math.min(5, group.length) * 192, 192 * Math.ceil(group.length / 5), 80),
      group.map((d) => d.slice(3)),
    )
  }
})
test('touching tiles do not share pips', () => {
  const layout: Layout = [
    [144, 90, 0, 6, 7],
    [144, 190, 180, 3, 4],
    [144, 290, 0, 12, 12],
    [294, 140, 90, 10, 8],
  ]
  verify(scene(layout, 400, 400, 100), [
    [6, 7],
    [3, 4],
    [12, 12],
    [10, 8],
  ])
})
test('yellow, gray and arbitrary colors do not determine the value', () => {
  const colors = palette
    .slice()
    .reverse()
    .map((c) => c || '#f5d614')
  verify(
    scene(
      [
        [130, 110, -17, 12, 3],
        [366, 119, 110, 8, 5],
      ],
      500,
      250,
      92,
      colors,
    ),
    [
      [12, 3],
      [8, 5],
    ],
  )
})
test('empty image', () => verify(scene([], 500, 300), []))
test('sample image is counted from pixels', async () => {
  const {
    data,
    info: { width, height },
  } = await sharp('assets/sample.webp').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  verify({ data, width, height }, [
    [6, 3],
    [8, 4],
    [5, 2],
    [9, 1],
    [10, 7],
  ])
})
test('the four loose tiles in the reference photo', { skip: !process.env.REFERENCE }, async () => {
  const input = sharp(process.env.REFERENCE!).extract({ left: 94, top: 636, width: 455, height: 480 })
  for (const angle of [0, 90, 180, 270]) {
    const {
      data,
      info: { width, height },
    } = await input.clone().rotate(angle).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    verify({ data, width, height }, [
      [2, 6],
      [7, 0],
      [7, 3],
      [0, 6],
    ])
  }
  const {
    data,
    info: { width, height },
  } = await sharp(process.env.REFERENCE!).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  assert.equal(detect({ data, width, height }).warning, true)
})
