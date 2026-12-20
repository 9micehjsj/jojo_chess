# JoJo Chess — Road Roller build

The repository now includes a self-contained browser build of the game.

## Run the game

Open `index.html` in a modern browser. The Road Roller image is embedded directly in the page, so it works without a separate image upload or network request. You can still click the image panel to replace it with your own image.

The embedded image is the supplied transparent WebP, optimized to **280 × 199 px**. Automatic background removal is off by default because the image already contains transparency; it remains available as an optional setting for replacement images.

## Rebuild/optimize a Road Roller image

Install dependencies:

```bash
python -m pip install opencv-python numpy
```

Run the unified optimizer:

```bash
python tools/optimize_roller.py input_file_0.png --width 280 --quality 76 --print-data-uri
```

The script:
1. Reads grayscale, BGR, or RGBA/BGRA images.
2. Crops to visible pixels using the alpha threshold.
3. Resizes while preserving aspect ratio.
4. Clears hidden RGB under near-transparent pixels to reduce edge halos.
5. Quantizes alpha while retaining antialiased edges.
6. Encodes WebP, verifies that it can be decoded, and optionally prints a Base64 data URI.

Default settings match the final optimization pass used for the embedded image: width 280, WebP quality 76, alpha threshold 10, alpha step 16.

## Validation

The embedded page's inline JavaScript passes `node --check`. The optimizer was run against a transparent test image and its WebP output was decoded and checked for RGBA dimensions and alpha.

A full browser interaction test has not yet been run.
