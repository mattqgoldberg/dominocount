import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import sharp from 'sharp'

const server = process.env.PORTABLE ? null : await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server?.listen()
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
  p.setDefaultTimeout(6500)
  const errors = []
  p.on('pageerror', (err) => errors.push(err.message))
  const camera = process.env.REFERENCE
    ? await sharp(process.env.REFERENCE)
        .extract({ left: 94, top: 636, width: 455, height: 480 })
        .png()
        .toBuffer()
    : await sharp('assets/sample.webp').resize(960).png().toBuffer()
  const expected = process.env.REFERENCE ? 31 : 55
  await p.addInitScript(
    (src) => {
      navigator.mediaDevices.getUserMedia = async () => {
        if (window.denied) throw new DOMException('Denied', 'NotAllowedError')
        const img = new Image()
        img.src = src
        await img.decode()
        const c = document.createElement('canvas')
        c.width = img.width
        c.height = img.height
        const ctx = c.getContext('2d')
        const stream = c.captureStream(20)
        window.track = stream.getVideoTracks()[0]
        const id = setInterval(() => {
          if (window.track.readyState === 'ended') clearInterval(id)
          else ctx.drawImage(img, 0, 0)
        }, 60)
        return stream
      }
    },
    'data:image/png;base64,' + camera.toString('base64'),
  )
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const score = async (value) => {
    await p.waitForFunction((v) => document.querySelector('.score strong')?.textContent === String(v), value)
  }
  const finished = () => p.locator('.busy').waitFor({ state: 'hidden' })
  await p.goto(server ? server.resolvedUrls.local[0] : new URL('../dist/index.html', import.meta.url).href)
  await score(55)
  assert.equal(await p.locator('.mark').count(), 5)
  await p.getByTitle('Hide detections').click()
  assert.equal(await p.locator('.mark').count(), 0)
  await p.getByTitle('Show detections').click()
  await p.locator('.tile-row').first().click()
  await click('Increase side 1')
  await click('Apply changes')
  await score(56)
  await click('Add tile')
  await click('Increase side 2')
  await p.locator('dialog').getByText('Add tile', { exact: true }).click()
  await score(57)
  await p.locator('.tile-row').last().click()
  await click('Remove')
  await score(56)
  await click('Save scan')
  await p.reload()
  await score(55)
  await click('History')
  await p.getByText('56 pips', { exact: true }).waitFor()
  await click('Delete scan with 56 pips')
  await click('Close')
  await click('Open camera')
  await p.getByText('Steady', { exact: true }).waitFor()
  await score(expected)
  await click('Capture scan')
  await p.getByText('Captured', { exact: true }).waitFor()
  await score(expected)
  assert.equal(await p.evaluate(() => window.track.readyState), 'ended')
  await p.evaluate(() => {
    window.denied = true
  })
  await click('Scan again')
  await p.getByText(/Camera permission is off/).waitFor()
  await click('Dismiss')
  await p.setViewportSize({ width: 1280, height: 800 })
  await p.locator('input').setInputFiles(process.env.REFERENCE || 'assets/sample.webp')
  await p.locator('.mode').getByText('Photo', { exact: true }).waitFor()
  await finished()
  if (process.env.REFERENCE) {
    await p.getByText(/Check the count/).waitFor()
    await p.getByTitle('Crop scan area').click()
    const b = await p.locator('.cropper').boundingBox()
    await p.mouse.move(b.x + (b.width * 94) / 1500, b.y + (b.height * 636) / 2000)
    await p.mouse.down()
    await p.mouse.move(b.x + (b.width * 549) / 1500, b.y + (b.height * 1116) / 2000, { steps: 8 })
    await p.mouse.up()
    await click('Scan area')
    await finished()
    await score(31)
    assert.equal(await p.locator('.tile-row').count(), 4)
  }
  await p.getByTitle('Enlarge scan').click()
  await p.locator('.zoom .tag').first().click()
  await p.getByText('Edit tile', { exact: true }).waitFor()
  await click('Close')
  assert.deepEqual(errors, [])
  console.log(
    'Passed UI, mock video, permission denial, upload, edit, storage and review. Camera target:',
    expected,
  )
} finally {
  await browser.close()
  await server?.close()
}
