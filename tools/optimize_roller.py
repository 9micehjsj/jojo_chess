#!/usr/bin/env python3
"""Crop and optimize a transparent Road Roller image into compact WebP.

Usage:
  python tools/optimize_roller.py input_file_0.png
  python tools/optimize_roller.py input_file_0.png --width 280 --quality 76 --print-data-uri

Requires: opencv-python and numpy.
"""
from __future__ import annotations

import argparse
import base64
import sys
from pathlib import Path

import cv2
import numpy as np


def optimize(
    source: Path,
    output: Path,
    width: int = 280,
    quality: int = 76,
    alpha_threshold: int = 10,
    alpha_step: int = 16,
) -> tuple[int, int, int]:
    image = cv2.imread(str(source), cv2.IMREAD_UNCHANGED)
    if image is None:
        raise ValueError(f"Cannot read image: {source}")

    if image.ndim == 2:
        image = cv2.cvtColor(image, cv2.COLOR_GRAY2BGRA)
    elif image.shape[2] == 3:
        image = cv2.cvtColor(image, cv2.COLOR_BGR2BGRA)
    elif image.shape[2] != 4:
        raise ValueError("Expected a grayscale, BGR, or BGRA image")

    alpha = image[:, :, 3]
    ys, xs = np.where(alpha > alpha_threshold)
    if xs.size == 0 or ys.size == 0:
        raise ValueError("Image has no visible pixels above the alpha threshold")

    cropped = image[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    height = max(1, int(round(cropped.shape[0] * width / cropped.shape[1])))
    resized = cv2.resize(cropped, (width, height), interpolation=cv2.INTER_AREA)

    # Clear hidden RGB below almost-transparent pixels to avoid edge halos.
    resized[resized[:, :, 3] < alpha_step] = [0, 0, 0, 0]

    # Quantize alpha while retaining antialiased semi-transparent edges.
    if alpha_step > 1:
        alpha16 = resized[:, :, 3].astype(np.uint16)
        alpha16 = (alpha16 // alpha_step) * alpha_step
        alpha16[alpha16 >= 240] = 255
        resized[:, :, 3] = alpha16.astype(np.uint8)

    ok, encoded = cv2.imencode(
        ".webp", resized, [cv2.IMWRITE_WEBP_QUALITY, quality]
    )
    if not ok:
        raise RuntimeError("OpenCV failed to encode WebP")

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(encoded.tobytes())

    # Decode the output once to catch invalid/corrupt WebP data.
    check = cv2.imdecode(np.frombuffer(encoded, dtype=np.uint8), cv2.IMREAD_UNCHANGED)
    if check is None or check.shape != resized.shape or check.shape[2] != 4:
        raise RuntimeError("Encoded WebP failed verification")

    return width, height, len(encoded)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Source image (PNG with transparency recommended)")
    parser.add_argument("-o", "--output", type=Path, default=Path("road-roller.webp"))
    parser.add_argument("--width", type=int, default=280)
    parser.add_argument("--quality", type=int, default=76)
    parser.add_argument("--alpha-threshold", type=int, default=10)
    parser.add_argument("--alpha-step", type=int, default=16)
    parser.add_argument("--print-data-uri", action="store_true")
    args = parser.parse_args()

    if not 1 <= args.width <= 8192:
        parser.error("--width must be between 1 and 8192")
    if not 0 <= args.quality <= 100:
        parser.error("--quality must be between 0 and 100")
    if not 0 <= args.alpha_threshold <= 255:
        parser.error("--alpha-threshold must be between 0 and 255")
    if not 1 <= args.alpha_step <= 255:
        parser.error("--alpha-step must be between 1 and 255")

    try:
        width, height, byte_count = optimize(
            args.input, args.output, args.width, args.quality,
            args.alpha_threshold, args.alpha_step
        )
        encoded = base64.b64encode(args.output.read_bytes()).decode("ascii")
        print(f"Output: {args.output}")
        print(f"Size: {width}x{height}")
        print(f"WebP bytes: {byte_count}")
        print(f"Base64 chars: {len(encoded)}")
        if args.print_data_uri:
            print("data:image/webp;base64," + encoded)
        return 0
    except (OSError, ValueError, RuntimeError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
