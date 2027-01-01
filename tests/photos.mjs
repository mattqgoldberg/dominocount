import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Run the packaged app, including browser JPEG decoding and both scan scales.
// Provide a folder of photos and a JSON object mapping file names to pip totals.
const [dir, manifest] = process.argv.slice(2)
const entries = Object.entries(JSON.parse(readFileSync(manifest, 'utf8')))
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '#scanner')
  await page.waitForSelector('.mark')
  let correct = 0,
    review = 0,
    missed = 0
  for (const [file, expected] of entries) {
    if (!Number.isInteger(expected) || expected < 0) throw new Error('Expected a whole number for ' + file)
    await page.locator('input[type=file]').setInputFiles(join(dir, file))
    await page.locator('.busy').waitFor({ state: 'hidden' })
    const score = Number(await page.locator('.score strong').textContent())
    const flagged = (await page.locator('.notice,.empty').count()) > 0
    if (flagged) review++
    if (score === expected) correct++
    else {
      if (!flagged) missed++
      console.log(file, { score, expected, flagged })
    }
  }
  console.log({ frames: entries.length, correct, review, unflaggedErrors: missed })
} finally {
  await browser.close()
}
