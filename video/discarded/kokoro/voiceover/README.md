# Kokoro voiceover finish

This pass uses the finished 130-second screen film as its picture source. It adds local Kokoro narration, a new music/SFX mix, and burned-in Instrument Sans subtitles. The deliverable is `../out/alkawari-demo-final.mp4`.

The existing installation is `kokoro-onnx` 0.4.7 in `~/.venv`, using the previously cached Kokoro v1.0 model and voice set under `~/.cache/hyperframes/tts/`. No TTS engine was installed. Opening samples for `af_heart`, `af_nova`, and `am_michael` remain in `auditions/`; `af_heart` is the selected voice.

`script.txt` preserves the supplied teleprompter file. Spoken text excludes its title, time cues and `(pause)` marks. `sections.json` records the unchanged section text, selected takes, exact starts, durations, speeds and phonemes. Brand names and USDC use explicit phoneme input. Raw takes and all generated speed attempts remain in `takes/`.

Kokoro's installed ONNX API provides no word timestamps. `subtitles.json` records phrase grouping and character-count timing, with at most two 42-character lines and at least one second per cue. `subtitles.ass` is the editable subtitle source; the final video burns it into the picture. Its rounded pill uses rgba(20,30,50,0.55), white text, and Instrument Sans at weight 500.

The full original picture is shown at 1696 × 954, centred horizontally in the 1920 × 1080 canvas. The lower band is reserved for subtitles. No recorded pixels are cropped; the complete zooms, historical Telegram cutaways, existing captions and testnet corner tag remain above the subtitle band. The original film's frame timing is retained.

The mix uses the original source music and saved interaction stem. Voice normalization uses two-pass EBU R128 at −16 LUFS. Music gain is −20 dB in gaps and −28 dB during detected speech, with an 80 ms anticipatory attack and 400 ms release. The original music fades are retained; SFX use 0.75 gain. Derived mixing intermediates are local artifacts and can be regenerated.

From the repository root, run these steps serially with the existing Python environment:

```bash
~/.venv/bin/python scripts/demo-video/voice-generate.py audition
~/.venv/bin/python scripts/demo-video/voice-generate.py sections af_heart
python3 scripts/demo-video/voice-schedule.py
python3 scripts/demo-video/voice-captions.py
~/.venv/bin/python scripts/demo-video/voice-mix.py
python3 scripts/demo-video/voice-render.py preview
python3 scripts/demo-video/voice-render.py final
python3 scripts/demo-video/voice-verify.py
```

FFmpeg, ImageMagick and the existing WOFF2 decoder are used locally. The copied script and source music are used when the original untracked input files are absent.

Generated reports, audio measurements and full frames at every slot start and narration start are in `../../evidence/voiceover/`. The verification report checks the final format and compares every output frame timestamp with the input film.

The finished file passes ffprobe at exactly 130.000000 seconds, 1920 × 1080, 30 fps and 3,900 frames, with H.264 picture and AAC audio. Every picture timestamp matches the input. The encoded mix measures −16.06 LUFS and −1.88 dBTP. The first nine sections use speed 1.0; the closing section uses speed 1.1 and starts at 2:01.659, ending at 2:10. Full timings are in [the generated report](../../evidence/voiceover/REPORT.md).

The full repository gate passed for source commit `405d563e829fc6a599068bae9c2482d648f4c70c` from the clean clone. Its working tree was clean before and after the run. The generated result and complete log are saved as `../../evidence/voiceover/gate.json` and `gate.log`.

This session has no audio-listening tool. The requested brand pronunciation is encoded directly as `ælkəwˈɑːɹi` (al-ka-WAH-ree), and the opening samples remain available for an auditory review. A listening review is not claimed.
