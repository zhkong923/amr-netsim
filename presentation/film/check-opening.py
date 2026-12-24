"""Check the 1080p opening in both published cuts using FFmpeg and Python 3."""
from itertools import groupby
import os
from pathlib import Path
import subprocess

PREVIEW = Path(__file__).resolve().parents[1] / 'preview'


def gray(path, seconds, filters):
    return subprocess.check_output([
        os.environ.get('FFMPEG', 'ffmpeg'), '-v', 'error', '-ss', str(seconds),
        '-i', str(path), '-frames:v', '1', '-vf', filters, '-pix_fmt', 'gray',
        '-c:v', 'rawvideo', '-threads', '1', '-f', 'image2pipe', '-',
    ])


def check(path):
    # Verify the hold, emerging outlines and exposure of the live plate.
    assert max(gray(path, 0.55, 'scale=480:270')) <= 4
    outline = gray(path, 0.98, 'scale=480:270')
    assert max(outline) > 35 and sum(outline) < 12 * len(outline)
    live = gray(path, 2.5, 'scale=480:270')
    assert sum(live) > 95 * len(live)

    # Full plan view. The roof centres are at (120,304) and (840,304)
    # in the 960x540 SVG. Exclude the black sensor above the numerals.
    for t in (12.8, 16):
        for x in (240, 1680):
            # Locate the longest unbroken grey strip below the text. A
            # perspective offset can displace the roof but leave text fixed.
            strip = gray(path, t, f'crop=160:2:{x-80}:636')
            spans = [list(run) for inside, run in
                     groupby(range(160), key=lambda i: 190 < strip[i] < 219)
                     if inside]
            roof = max(spans, key=len)
            assert len(roof) > 80
            roof_center = (roof[0] + roof[-1] + 1) / 2
            assert abs(roof_center - 80) <= 2, (path, t, x, roof_center)
            pixels = gray(path, t, f'crop=80:40:{x-40}:588')
            assert len(pixels) == 80 * 40
            ink = [i for i, value in enumerate(pixels) if value < 90]
            assert len(ink) > 100
            for coords, target in (([i % 80 for i in ink], roof_center - 40),
                                   ([i // 80 for i in ink], 20)):
                center = (min(coords) + max(coords) + 1) / 2
                assert abs(center - target) <= 2, (path, t, x, center, target)
    print(path.name, 'PASS')


if __name__ == '__main__':
    for name in ('Outline.mp4', 'Presentation.mp4'):
        check(PREVIEW / name)
