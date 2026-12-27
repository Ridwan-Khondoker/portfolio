#!/usr/bin/env python3
"""Builds the site's dot lettering: Chakra Petch (the display font) redrawn as a grid of round dots.

Every glyph sits on the same grid and its width is a whole number of dots, so the dots line up
across a word and the hero animation (src/scripts/lettering.ts) can lift them out one by one.
Only needed again if the display font or the dot grid changes:

  pip install fonttools brotli numpy pillow
  python3 scripts/dot-font.py            # writes src/assets/fonts/rk-dots.woff2

Chakra Petch is under the SIL Open Font License, which asks a modified version to carry another
name and the same licence: see src/assets/fonts/OFL.txt.
"""
import io
import math
import sys
from pathlib import Path

import numpy as np
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2'
ROWS = int(sys.argv[1]) if len(sys.argv) > 1 else 10      # dots in the height of a capital
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'src/assets/fonts/rk-dots.woff2'
CHARS = [chr(c) for c in range(0x20, 0x7F)] + list('\u00a0·–—‘’“”…&')
SIZES = 5                                                  # dot sizes: edges get smaller dots
SS = 20                                                    # pixels per dot while measuring

# Letters tidied by hand (# full dot, o small dot), top row first, standing on the baseline.
BY_HAND = {
    'K': '##....##/##...##./##..##../##.##.../####..../####..../##.##.../##..##../##...##./##....##',
    'R': '#######./##oooo##/##....##/##....##/##oooo##/#######./##.##.../##..##../##...##./##....##',
    'S': '.######./##oooo##/##....../##oooo../.######./..oooo##/......##/......##/##oooo##/.######.',
    'a': '.#####./.....##/.######/##ooo##/##...##/##ooo##/.######',
    'e': '.#####./##ooo##/##...##/#######/##...../##ooo../.#####.',
    'k': '##...../##...../##...../##...##/##..##./##.##../####.../##.##../##..##./##...##',
    's': '.#####./##ooo##/##...../.#####./.....##/##ooo##/.#####.',
    'u': '##...##/##...##/##...##/##...##/##...##/##ooo##/.######',
    'w': '##..##..##/##..##..##/##..##..##/##..##..##/##..##..##/##oo##oo##/.###..###.',
}

src = TTFont(SOURCE)
UPM = src['head'].unitsPerEm
CAP = src['OS/2'].sCapHeight
PITCH = CAP / ROWS
cmap = src.getBestCmap()
src.flavor = None
buf = io.BytesIO()
src.save(buf)
px = UPM / PITCH * SS                                      # font size where one dot is SS pixels
face = ImageFont.truetype(io.BytesIO(buf.getvalue()), round(px))
UP, DOWN = ROWS + 4, 5                                     # rows kept above and below the baseline


def coverage(ch, phase):
    """Ink per grid cell, with the glyph shifted right by `phase` pixels."""
    adv = face.getlength(ch)
    cols = math.ceil((adv + phase) / SS) + 2
    img = Image.new('L', (cols * SS, (UP + DOWN) * SS))
    ImageDraw.Draw(img).text((SS + phase, UP * SS), ch, font=face, fill=255, anchor='ls')
    a = np.asarray(img, dtype=float) / 255
    return a.reshape(UP + DOWN, SS, cols, SS).mean(axis=(1, 3))


def dots(ch):
    """The clearest reading of the glyph on the grid: the shift with the fewest half-covered cells."""
    if ROWS == 10 and ch in BY_HAND:
        rows = BY_HAND[ch].split('/')
        return [(x, len(rows) - 1 - y, SIZES if c == '#' else 2)
                for y, row in enumerate(rows) for x, c in enumerate(row) if c != '.'], len(rows[0]) + 1
    best = min((coverage(ch, p) for p in range(0, SS, 2)), key=lambda c: float((c * (1 - c)).sum()))
    out = []
    for r, c in zip(*np.where(best > .3)):
        size = min(SIZES, max(1, math.ceil((best[r, c] - .3) / .5 * SIZES)))
        out.append((int(c) - 1, UP - 1 - int(r), size))
    adv = max(2, round(face.getlength(ch) / SS))
    if out:
        # even side bearings, in whole dots
        left, right = min(d[0] for d in out), max(d[0] for d in out)
        out = [(x - left, y, s) for x, y, s in out]
        adv = right - left + 2
    return out, adv


def circle(radius):
    pen = TTGlyphPen(None)
    c, k = PITCH / 2, radius * math.tan(math.pi / 8)
    r = radius
    pen.moveTo((round(c + r), round(c)))
    ring = [((r, -k), (k, -r)), ((-k, -r), (-r, -k)), ((-r, k), (-k, r)), ((k, r), (r, k))]
    ends = [(0, -r), (-r, 0), (0, r), (r, 0)]
    for (a, b), e in zip(ring, ends):
        pen.qCurveTo(*[(round(c + x), round(c + y)) for x, y in (a, b, e)])
    pen.closePath()
    return pen.glyph()


glyphs = {'.notdef': TTGlyphPen(None).glyph()}
metrics = {'.notdef': (round(PITCH * 8), 0)}
for s in range(1, SIZES + 1):
    glyphs[f'dot{s}'] = circle(PITCH * .46 * math.sqrt(.35 + .65 * s / SIZES))
    metrics[f'dot{s}'] = (round(PITCH), 0)
table = {}
for ch in CHARS:
    if ord(ch) not in cmap:
        continue
    name = f'uni{ord(ch):04X}'
    found, adv = dots(ch)
    pen = TTGlyphPen(glyphs)
    for x, y, s in found:
        pen.addComponent(f'dot{s}', (1, 0, 0, 1, round(x * PITCH), round(y * PITCH)))
    glyphs[name] = pen.glyph()
    metrics[name] = (round(adv * PITCH), 0)
    table[ord(ch)] = name

fb = FontBuilder(UPM, isTTF=True)
fb.setupGlyphOrder(list(glyphs))
fb.setupCharacterMap(table)
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({g: (w, glyphs[g].xMin if hasattr(glyphs[g], 'xMin') else 0) for g, (w, _) in metrics.items()})
fb.setupHorizontalHeader(ascent=src['hhea'].ascent, descent=src['hhea'].descent)
fb.setupNameTable({
    'familyName': 'RK Dots', 'styleName': 'Bold', 'fullName': 'RK Dots Bold', 'psName': 'RKDots-Bold',
    'copyright': 'Based on Chakra Petch, Copyright 2018 The Chakra Petch Project Authors',
    'licenseDescription': 'SIL Open Font License, Version 1.1', 'licenseInfoURL': 'http://scripts.sil.org/OFL',
})
fb.setupOS2(sTypoAscender=src['hhea'].ascent, sTypoDescender=src['hhea'].descent, usWinAscent=src['hhea'].ascent,
            usWinDescent=-src['hhea'].descent, sCapHeight=CAP, sxHeight=src['OS/2'].sxHeight, usWeightClass=700)
fb.setupPost()
fb.font.flavor = 'woff2'
fb.save(OUT)
print(f'{OUT.name}: {len(table)} characters, {ROWS} dots per capital, {OUT.stat().st_size / 1024:.1f} KB')
