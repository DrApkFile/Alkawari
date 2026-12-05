# Kokoro narration report

Generated from selected Kokoro takes, the subtitle manifest, ffprobe and encoded-audio measurements.

Output: ../../video/out/alkawari-demo-final.mp4

Voice: af_heart. Opening audition durations: af_heart 6.080 s, af_nova 5.952 s, am_michael 6.763 s.

| Section | Slot cue | Actual narration start | Length | Kokoro speed | Earlier than nominal |
|---|---|---|---|---|---|
| 1 | 0:00.000 | 0:00.300 | 6.080 s | 1.00 | 0.000 s |
| 2 | 0:08.000 | 0:08.300 | 8.256 s | 1.00 | 0.000 s |
| 3 | 0:18.000 | 0:18.300 | 15.253 s | 1.00 | 0.000 s |
| 4 | 0:36.000 | 0:36.300 | 7.125 s | 1.00 | 0.000 s |
| 5 | 0:48.000 | 0:48.300 | 10.560 s | 1.00 | 0.000 s |
| 6 | 1:04.000 | 1:04.300 | 21.205 s | 1.00 | 0.000 s |
| 7 | 1:30.000 | 1:30.300 | 7.147 s | 1.00 | 0.000 s |
| 8 | 1:40.000 | 1:40.300 | 7.083 s | 1.00 | 0.000 s |
| 9 | 1:50.000 | 1:50.300 | 6.251 s | 1.00 | 0.000 s |
| 10 | 2:02.000 | 2:01.659 | 8.341 s | 1.10 | 0.641 s |

The last section uses the complete 1.10-speed take and starts 0.641 seconds before its nominal 2:02.300 start. The preceding section ends at 1:56.551, so no voice overlaps. Selected speeds and starts are listed above.

Subtitles use the unchanged script text, grouped by phrase and timed by character count because the installed Kokoro ONNX API provides no native word timestamps. There are 26 cues, each at most two lines of 42 characters and each displayed for at least one second.

The complete recorded picture is shown at 1696 × 954 with a reserved lower subtitle band. This prevents subtitles from covering zooms, the Telegram phone, the existing captions or the testnet tag.

ffprobe confirms 130.000000 seconds, H.264, 1920 × 1080, 30 fps and 3,900 frames with AAC audio. Every picture timestamp matches the source; maximum difference is 0.000000 seconds. The encode reports zero duplicate or dropped frames.

Encoded mix: -16.06 LUFS integrated and -1.88 dBTP. Voice stem: -16.00 LUFS. Music gain: -20 dB in gaps / -28 dB during speech, with 400 ms release. SFX gain: 0.75.

The first brand name uses direct phoneme input ælkəwˈɑːɹi (al-ka-WAH-ree). This session does not support audio listening; no auditory pronunciation review is claimed. The opening sample is saved at ../../video/voiceover/auditions/selected-opening.mp3.

Frame checks and original full frames are recorded in verification.json and frames/. The reviewed subtitle strips are review-slot-starts.png and review-voice-starts.png.

Final MP4 SHA-256: 9df89acffccec729826f36d7d135dbe8de7f7157f23524835a85c1cebbfb68f3
