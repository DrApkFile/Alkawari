# Kene's recorded narration

The finished film is `video/out/alkawari-demo-final.mp4`. Its sole narration source
is `assets/mine.mp4`; no generated voice is used. Retired synthetic narration is
archived in `video/discarded/kokoro/` and never enters this pipeline.

The source screen film remains unchanged. Finishing preserves all 3900 frame
timestamps and its exact 130-second duration. The full screen picture fits into
1600×900 at (320,0), leaving space for a rounded 264×264 real face-cam at (28,780)
and captions below the picture. This protects zooms, Telegram and the testnet tag.

Whisper medium.en runs locally through faster-whisper 1.2.1 with CPU int8 and word
timestamps. A previous small.en pass supplies three repaired word boundaries at
the medium model's 30-second chunk edge. Raw ASR, matching diagnostics, original
failures, corrections, source hashes and final checks live in `evidence/narration/`.
The user confirmed the opening name spelling as Kene. The script guides matching
and domain spelling; subtitles preserve the actual spoken words and asides.

No section is sped up. First words begin 0.3 seconds after their slots except the
closing, which starts at 2:01.890, 0.410 seconds earlier to fit. Room tone is kept
up to 0.15 seconds at cuts, limited by original short pauses; fades are 30 ms.
Voice receives an 80 Hz single-pole high-pass and normalization near −16 LUFS.
There is no noise reduction. Original music ducks from −20 to −28 dB during
speech with a 0.4-second release; the original interaction sounds are retained.

The editable caption source is `subtitles.ass`, backed by `subtitles.json` and
placed word timings in `sections.json`. Instrument Sans Medium is bundled from
the project's brand font; `fonts.conf` selects the correct medium instance.

Rebuild from the repository root using the existing isolated Python environment
at `~/.cache/alkawari/whisper-venv/bin/python`. Run the following scripts under
`scripts/demo-video/` in order, one at a time:

1. `real-correct.py`, `real-match.py`, `real-place.py`, `real-captions.py`.
2. `real-audio.py`, then `real-pip.py`.
3. `real-render.py preview`, inspect `evidence/narration/preview.png`.
4. `real-render.py render`, `real-verify.py`, `real-review.py`, `real-report.py`.

The original `assets/mine.mp4`, reference teleprompter, locked screen movie,
`video/assets/music-bed.wav` and `video/assets/interaction-sfx.wav` must be present.
Generated mix intermediates are ignored; cut FLACs, normalized voice and the real
face-cam cuts are retained. Model weights remain outside Git in the local cache.
To repeat transcription, use `real-transcribe.py medium.en` after the model download;
the raw small-pass evidence must remain available for boundary repair.
