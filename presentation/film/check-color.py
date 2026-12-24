"""Check H.264 range continuity and background at the old insert boundaries."""
import json
import os
from pathlib import Path
import subprocess

PREVIEW = Path(__file__).resolve().parents[1] / 'preview'


def check(path, offset, length):
    fields = ('pix_fmt', 'color_range', 'color_primaries', 'color_transfer')
    frames = json.loads(subprocess.check_output([
        os.environ.get('FFPROBE', 'ffprobe'), '-v', 'error', '-skip_frame', 'nokey',
        '-select_streams', 'v:0', '-show_entries', 'frame=pts_time,' + ','.join(fields),
        '-of', 'json', str(path)]))['frames']
    assert frames and float(frames[-1]['pts_time']) > length - 5
    for frame in frames:
        assert (frame['pix_fmt'], frame['color_range']) == ('yuv420p', 'tv'), frame
        assert all(frame.get(k) == frames[0].get(k) for k in fields), frame

    # Same unmarked paper corner on both sides, outside the workbench window.
    for seam in (62.5, 84 + 50 / 60):
        colors = []
        for delta in (-.05, .05):
            rgb = subprocess.check_output([
                os.environ.get('FFMPEG', 'ffmpeg'), '-v', 'error', '-ss', str(seam-offset+delta),
                '-i', str(path), '-frames:v', '1', '-vf', 'crop=32:32:8:8',
                '-pix_fmt', 'rgb24', '-c:v', 'rawvideo', '-threads', '1', '-f', 'image2pipe', '-'])
            assert len(rgb) == 32 * 32 * 3
            colors.append(tuple(round(sum(rgb[c::3]) / 1024) for c in range(3)))
        assert max(abs(x-y) for x,y in zip(*colors)) <= 2, (seam, colors)
        print(path.name, round(seam-offset, 3), colors)


if __name__ == '__main__':
    check(PREVIEW / 'Presentation.mp4', 0, 131)
    check(PREVIEW / 'Demo.mp4', 24, 107)
