<img src="assets/icon.svg" width="56" height="56" alt="">

# PipCount

[Open PipCount on GitHub Pages](https://mattqgoldberg.github.io/dominocount/)

PipCount adds the pips on white, face-up dominoes with dark center lines. It supports multicolored double-twelve sets, including blank ends and 12 on both ends. It runs in a browser, with all image processing on the device.

## Use the app

Open the hosted app on your phone and allow camera access when prompted. You can also open the built `dist/index.html` in a browser or run `npm ci` and `npm run dev` and visit the printed localhost URL. Camera access and persistent history on a file URL depend on the browser. You can upload a photo if the camera is unavailable.

1. Spread the tiles on a plain surface with their faces completely visible. Use even light. Keep the tin, patterned objects and other game pieces outside the frame.
2. Choose **Open camera**. Aim straight down and fill the frame. **Steady** means three recent frames agreed on the face values. Capture the scan to review the total.
3. Check that every tile has one outlined badge. Crop a photo or capture by drawing a rectangle around the desired tiles. Tap a badge or row to correct or remove a reading. Use **Add tile** for a missed tile.
4. **Save scan** stores the date, total by tile and face values in this browser. Reopen **History** to review or delete a scan. Photos are never saved to history or sent to a server.

Cropping reruns detection on the selected area, replacing any edits. The sample scene is generated locally by `npm run sample` and processed by the same detector as a photo.

## How it works

A Web Worker searches for connected shapes at multiple brightness thresholds. It uses color channel minima to retain bright yellow pips. It checks each dark divider and fits the positions of the surrounding ellipses to the tile halves, accounting for rotation, perspective and neighboring tiles. A possible missing corner or twelfth pip requires evidence in the image. A captured or uploaded image gets a second pass at a different scale. Disagreements, stray dots and incomplete tiles can trigger a review warning.

The total is an estimate for visible tiles. Hidden values cannot be recovered from a pile. Unusual layouts, glare, strong perspective, motion blur, tiny pips and high-contrast patterns can cause errors. A missing warning does not guarantee the total.

## Build and test

Use a recent Node.js version. Development and testing used Node 26 and Chrome. The build bundles fonts, the detector, the sample and the app into a single HTML file.

```sh
npm ci
npm run build
npm test
npm run test:ui
npm run stress -- 500 15000
```

The UI test uses a simulated video stream and Chrome through Playwright. Set `PORTABLE=1` to exercise the built file. Set `REFERENCE` to the original 1500 × 2000 example JPEG to enable the four-tile checks. The image is excluded from the app and repository.

To evaluate new photos on the packaged app, create a JSON object mapping filenames to independently counted totals, such as `{"table.jpg":31,"tray.jpg":82}`. Run `node tests/photos.mjs path/to/photos path/to/totals.json`. It reports exact totals, reviews and unflagged errors. Include failures and frames needing review when measuring overall accuracy.

## Publish updates

The source lives on `main`. Run `npm run deploy` from a checkout with push access to build the standalone app and publish it to the `gh-pages` branch. GitHub Pages serves the root of that branch over HTTPS.

## Validation

These checks use exact whole-frame totals before manual corrections. Several inputs helped tune the detector. The results cannot establish a 99% success rate on a new phone or in a different environment.

| Inputs | Exact totals | Interpretation |
| --- | ---: | --- |
| Four loose tiles in the supplied photo | 31 pips | 2+6, 0+7, 7+3 and 6+0. The full photo contains partially hidden tiles and triggers review. |
| Single colored tiles | 762 of 763 | Hand-counted development photos. Chrome flagged 157 for review, including the error. |
| Four-photo composites | 186 of 190 | New shuffle of those same photos. All four errors were flagged. 103 frames triggered review, including correct frames. |
| Multi-tile grayscale test photos | 10 of 10 | Held-out test split. Three triggered review. |
| Multi-tile grayscale validation photos | 28 of 30 | One image cut off a tile and one label assigned 13 to a visible 3. Published labels were retained. |
| Augmented grayscale training frames | 191 of 222 | Stress cases include repeated photos, partial tiles, geometric distortion and inconsistent annotations. |
| Generated multi-tile scenes | 499 of 500 | Seed 15000. Varied rotations, colors, light gradients, blur, compression, noise and scale. The one error triggered review. |

The single-photo, composite and generated results measure the detector directly. The single-photo set and the grayscale test and validation splits were also run through Chrome with the built app. Generated inputs share geometry with the app. Composites and augmented images do not represent independent field trials.

## Optional benchmark data

Images from the following datasets are excluded from the build and repository.

- [adelavega/dominoes](https://huggingface.co/datasets/adelavega/dominoes) supplies the 763 single-tile photos. Download both training Parquet files into `.local/shards`. With Python and PyArrow installed, run `python scripts/extract.py .local/shards .local/real` and then `node --import tsx scripts/real.ts .local/real`. The manually counted totals in `scripts/totals.txt` are in shard and row order. Run `node --import tsx scripts/grid.ts .local/real 582` for the four-photo composites.
- [Virginia Tech, Dominos, September 2024](https://huggingface.co/datasets/aviola/DominoDataset3) supplies the grayscale COCO splits under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Extract each split into its own directory with `_annotations.coco.json`. Run `npm run benchmark -- .local/test3 .local/v3 .local/train3`. The script converts lexicographically ordered category IDs to face values.
