# Updated Alkawari demo

Exactly 140 seconds, 1920 × 1080, 30 fps. This update preserves the original
recorded money and watch flows. It replaces the older proof/change segment
with thirty seconds of fresh live-site goals footage. The original 130-second
screen movie and narrated movie remain untouched.

| Time | Content |
|---|---|
| 0:00–1:30 | Original live money, watches and unsigned schedule footage |
| 1:30–1:36 | New checked goals summary, unsigned |
| 1:36–1:45 | Live chain read-back of the completed bill and savings target |
| 1:45–1:50 | C30 origin, reaction and callback receipt table |
| 1:50–1:55 | Shared daily cap refusal |
| 1:55–2:00 | Protected balance refusal |
| 2:00–2:12 | Original planner attack interaction |
| 2:12–2:20 | Original scoped evidence end card; replacement closing narration |

The goals shots are real browser video, not reconstructed UI or screenshots.
The progress and refusal shots inspect the earlier controlled C30 proof.
Their labels identify that distinction; cancelled plans and zero approvals
remain visible. Recording this update made no transactions. The new unsigned
review uses the current policy, while the receipts describe historical policies.
No footage claims that a newly submitted draft caused those earlier results.

## Recording needed

Read the two paragraphs in [RECORDING.txt](RECORDING.txt), leaving silence
between takes. Save the real recording as `assets/mine-update.mp4` at repository
root. New narration and subtitles must come from that recording, never TTS.
The original Kene voice and face-cam can supply the unchanged sections.
Remove the old unsupported competitor comparison and its captions at the
opening. Replace the old spoken “every contract verified” closing; C29 on the
visual end card is explicitly limited to deployment 3.

## Rebuild

Run `python scripts/demo-video/update-build.py` from the repository root to cut
the saved real footage and generate this HyperFrames project. The exact capture
and source intervals are recorded in `edit-plan.json`. The build script does
not connect to wallets, submit transactions or call the planner.

Use the loaded HyperFrames skill launcher, version 0.10.15, in this directory
to check the project, open a background preview, and render the `render/` project
to `../out/alkawari-goals-30s.mp4`. Use one render worker and low-memory mode.
Then run `python scripts/demo-video/update-assemble.py` from repository root.
It produces `video/out/alkawari-screen-2m20.mp4` with music and original
interaction sounds, checking the duration and frame count with ffprobe.

The narrated final is pending the new recording. Its intended path is
`video/out/alkawari-demo-2m20-final.mp4`. Reuse the existing Whisper environment
and local word-timed subtitle pipeline. Preserve voice pace, room tone and
the safe caption/face-cam layout; shift the old attack narration to 2:00.
Normalize the combined real voice near −16 LUFS and duck the music during speech.
Do not publish the music-only cut as a finished narrated submission.
