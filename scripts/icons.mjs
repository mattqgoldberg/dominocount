// Run node scripts/icons.mjs after changing the domino in the app header.
import sharp from 'sharp'

async function icon(file, size, width) {
  const margin = Math.round((size * (100 - width)) / 200)
  const background = '#ffffff'
  await sharp('assets/icon.svg', { density: 1536 })
    .resize(size - 2 * margin)
    .flatten({ background })
    .extend({ top: margin, bottom: margin, left: margin, right: margin, background })
    .png()
    .toFile('public/' + file)
}

await icon('apple-touch-icon.png', 180, 82)
await icon('pipcount-192.png', 192, 82)
await icon('pipcount-512.png', 512, 82)
// Keep the full tile within the central safe circle on masked launchers.
await icon('pipcount-maskable.png', 512, 74)
