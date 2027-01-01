import sharp from 'sharp'
import { example, scene, type Layout, palette } from './render'
const layout: Layout = example.map(([x, y, t, a, b]) => [x * 1.5, y * 1.5, t, a, b])
const { data, width, height } = scene(layout, 1800, 1350, 252, palette, true)
await sharp(data, { raw: { width, height, channels: 4 } })
  .blur(0.52)
  .webp({ quality: 88 })
  .toFile('assets/sample.webp')
