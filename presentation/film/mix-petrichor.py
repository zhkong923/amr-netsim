"""Mix the owner's local Petrichor MP3 with the approved silent film.
Usage: python3 mix-petrichor.py /path/to/Petrichor.mp3
Requires NumPy and FFmpeg. The input recording is not tracked.
"""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import wave

import numpy as np

PREVIEW = Path(__file__).resolve().parents[1] / "preview"
FFMPEG = os.environ.get("FFMPEG", "ffmpeg")
RATE = 44100
DURATION = 117


def run(*args):
    subprocess.run([FFMPEG, "-v", "error", "-xerror", "-y", *args], check=True)


def smooth(t):
    u = np.clip(t, 0, 1)
    return u * u * (3 - 2 * u)


def mix(source, folder):
    decoded, edited = folder / "decoded.wav", folder / "edited.wav"
    run("-i", source, "-map", "0:a:0", "-ar", str(RATE), "-ac", "2",
        "-c:a", "pcm_s16le", decoded)
    with wave.open(str(decoded)) as track, wave.open(str(edited), "wb") as out:
        # Skip the near-silent lead-in. Preserve stereo and the original tempo.
        track.setpos(round(2.25 * RATE))
        out.setparams(track.getparams())
        for sec in range(DURATION):
            audio = np.frombuffer(track.readframes(RATE), dtype="<i2").reshape(-1, 2)
            if len(audio) != RATE:
                raise ValueError("Recording too short for the full cut")
            t = sec + np.arange(RATE) / RATE
            gain = 10 ** (4 / 20) * smooth((t - .6) / 3.6) * smooth((116.8 - t) / 6.8)
            scaled = np.rint(audio * gain[:, None])
            if np.max(np.abs(scaled)) > 32767:
                raise ValueError("Clipping detected")
            out.writeframes(scaled.astype("<i2").tobytes())
    run("-i", PREVIEW / "Presentation.mp4", "-i", edited, "-map", "0:v:0",
        "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
        "-metadata", "title=AMRNetSim | Petrichor",
        "-metadata", "comment=Petrichor by Scott Buckley | https://www.scottbuckley.com.au/library/petrichor/ | https://creativecommons.org/licenses/by/4.0/ | Excerpt, gain and fades",
        "-movflags", "+faststart", PREVIEW / "Petrichor.mp4")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        mix(Path(sys.argv[1]), Path(tmp))
