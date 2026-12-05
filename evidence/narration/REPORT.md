# Real recorded narration

Output: `video/out/alkawari-demo-final.mp4`. Exactly 130.000000 seconds, 3900 frames, H.264 1920×1080 at 30 fps with AAC stereo audio.

Narration and face-cam source: `assets/mine.mp4`. SHA-256 `46ef8886cb4fc9442e76f21c6c09811134ba32c606e63f4c7be43fa57dd30741`. No synthetic narration is used. Retired Kokoro material is in `video/discarded/kokoro/`.

All ten sections matched in order; none were omitted or reused. The greeting and spoken asides are retained. The table distinguishes the first spoken word from the earlier room-tone pre-roll.

| Section | First word | Clip starts | Clip ends | Clip length | Speed | Earlier |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0:00.300 | 0:00.300 | 0:06.700 | 6.400s | 1.00× | 0.000s |
| 2 | 0:08.300 | 0:08.260 | 0:14.690 | 6.430s | 1.00× | 0.000s |
| 3 | 0:18.300 | 0:18.229 | 0:29.630 | 11.401s | 1.00× | 0.000s |
| 4 | 0:36.300 | 0:36.150 | 0:42.370 | 6.220s | 1.00× | 0.000s |
| 5 | 0:48.300 | 0:48.150 | 0:56.590 | 8.440s | 1.00× | 0.000s |
| 6 | 1:04.300 | 1:04.227 | 1:22.583 | 18.356s | 1.00× | 0.000s |
| 7 | 1:30.300 | 1:30.150 | 1:37.310 | 7.160s | 1.00× | 0.000s |
| 8 | 1:40.300 | 1:40.150 | 1:46.170 | 6.020s | 1.00× | 0.000s |
| 9 | 1:50.300 | 1:50.150 | 1:56.610 | 6.460s | 1.00× | 0.000s |
| 10 | 2:01.890 | 2:01.775 | 2:10.000 | 8.225s | 1.00× | 0.410s |

No section was sped up. Only the closing moves earlier, by 0.410 seconds, to preserve its complete ending. Cuts preserve up to 0.15 seconds of original room tone on each side, capped at the midpoint of short original pauses to avoid duplicated audio. Fades last 30 ms. The source begins at its first word, so no preceding room tone exists there.

Voice treatment: 80 Hz single-pole high-pass; no noise reduction; two-pass normalization measured -16.07 LUFS. Encoded full mix: -16.20 LUFS, -1.72 dBTP. Music gain is −20 dB in gaps and −28 dB under speech, with a 0.4-second release. Original clicks and keystrokes are retained at 0.75 gain.

Subtitles: 37 phrase groups, actual corrected Whisper word timings shifted with each section. Minimum display 1.260s; maximum 42 characters per line; at most two lines. Instrument Sans Medium, white, rounded translucent dark background. A reserved bottom caption area and left face-cam area prevent coverage of the source picture, including zooms, Telegram and the corner tag.

Face-cam is used: real source video, cropped to a rounded 264×264 picture at (28,780), faded in/out with each recorded section. The original screen picture is proportionally fitted to 1600×900 at (320,0), preserving its full contents and original timing.

## Transcript corrections

Opening name: Kenny → Kene, explicitly confirmed by the user. Proper-name capitalization is normalized for Base, USDC and Telegram. Other display-word corrections:

- build -out done → buildathon: Buildathon term split phonetically by Whisper; supplied script reference.
- ride → write: Homophone correction from the rule-writing context and script.
- chain. → Unichain.: Destination chain name in the money-rule sentence.
- Marks to AD. → Max two a day.: Clear phonetic mishearing of the cap phrase in the script.
- assigned, → I sign,: Joined ASR homophone; preserve the shorter spoken phrase without inserting actually.
- erase → it reads: Joined ASR homophone in the chain read-back phrase.
- want. → signed.: The small.en pass recognizes signed with a nonzero interval; medium truncates the word at its 30-second chunk boundary.
- bills. → Base.: Origin chain name from the supplied script.
- chain. → Unichain.: Payout destination chain name from the supplied script.
- switches → reaches: Phonetic mishearing of the matching alert phrase.
- Both → But: Phonetic mishearing of the matching transition.
- ones → warns: Phonetic mishearing of the matching warning phrase.
- meet → me: Phonetic mishearing of the matching warning phrase.
- Aquari, → Alkawari,: Product-name spelling from the supplied script.

Three word boundaries around the medium model's 30-second chunk edge use independent small.en word timestamps. The original raw outputs, corrections and repair provenance are retained. Spoken wording such as ‘That's basically it,’ ‘Alerts me,’ ‘The rules,’ and ‘not even moved’ is kept rather than replaced with the reference script.

## Validation

FFprobe confirms 130 seconds, 3900 picture frames, and zero timestamp difference from the source movie. The corrected export has zero duplicated or dropped frames. The first export was rejected because inconsistent face-cam color metadata triggered filter reinitialization; its logs and rejection record remain under first-pass-color-sync/. Extracted frames at every slot start and each section's spoken onset are in `evidence/narration/frames/`; subtitle-word containment and disjoint overlay areas are checked by `real-verify.py`. Contact sheets are in `evidence/narration/review/`. This checks the generated picture and ASR alignment; no claim of human listening is made.

Final SHA-256: `a7b796d5ccfce5e8c66772d3d0b783343b112063c100ace2bf2a236d65e8ce72`.
