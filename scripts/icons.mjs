// Run node scripts/icons.mjs after changing the domino in the app header.
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const mark = await readFile('assets/icon.svg', 'base64')
async function icon(file, size, width) {
  const margin = (100 - width) / 2
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
      width="1024" height="1024" viewBox="0 0 100 100">
    <defs>
      <linearGradient id="mint" x2="35%" y2="100%">
        <stop stop-color="#edffec"/>
        <stop offset="1" stop-color="#91e4bd"/>
      </linearGradient>
      <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="3"/>
      </filter>
      <image id="logo" xlink:href="data:image/svg+xml;base64,${mark}"
        x="${margin}" y="${margin - 1}" width="${width}" height="${width}"/>
    </defs>
    <rect width="100" height="100" fill="url(#mint)"/>
    <use xlink:href="#logo" y="4" opacity="0.33" filter="url(#shadow)"/>
    <use xlink:href="#logo"/>
  </svg>`
  await sharp(Buffer.from(svg)).resize(size).removeAlpha().png().toFile('public/' + file)
}

await icon('apple-touch-icon.png', 180, 82)
await icon('pipcount-192.png', 192, 82)
await icon('pipcount-512.png', 512, 82)
// Keep the full tile within the central safe circle on masked launchers.
await icon('pipcount-maskable.png', 512, 74)
