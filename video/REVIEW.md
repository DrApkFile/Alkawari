# Review

The edit follows the user's locked 130-second sequence. Every product screen is live-site footage. Zooms preserve the recorded pixels, cursor movement comes from the event log, and the Telegram screenshots remain byte-identical to the provided proof-run images. The end card uses the real logo and scoped PROVEN C22, C11 and C29 figures.

## What was checked

- Every source shot was checked with ffprobe against its assigned duration, resolution and frame count. The first timing check failed on shots 5 and 9; that record is retained. The corrected check passes all eleven shots.
- TypeScript and lint pass for the recorder tools. HyperFrames reports no lint, runtime, layout, contrast or audio warnings/errors. Its 22 sampled text-contrast checks pass.
- The 101 saved HyperFrames review frames cover 31 story/overlay beats and five frames around each of fourteen cut boundaries. The automatic contact-sheet step exited with 143 after saving the frames; FFmpeg assembled the three review sheets from those saved images.
- A separate reviewer inspected the storyboard and three sheets. Its note about the watch Telegram image overlapping the unsigned schedule was fixed by ending that cutaway at 86 seconds. The proof camera was adjusted to keep the deployment-3 table prominent. The source table stays dense at phone size; the deliverable retains the requested full-HD format and roughly 1.6× zoom.
- Nine final HyperFrames snapshots were inspected, including the 60 USDC budget, matching receipt, both DAILY_CAP cells, carry-over warning, without-the-verifier column and end card. They are saved under ../evidence/demo-video/review/final/.

The optional face-over-text classifier could not download its model. This is screen footage; that audit was not used to claim anything about the video. Sound timing and gain are measured; no listening review was performed.

## Editorial limits

The alert section is the fastest passage because the fixed brief places two signed watch rules, two real alerts and the unsigned schedule in 26 seconds. The full unedited clips remain available. The proof table is intended for full-HD playback; individual transaction hashes are also supplied as text evidence.

Telegram cutaways show the earlier live proof run. The recorder wallet was not linked to that chat. The daily schedule and rule-change previews were not signed. All requested product flows were captured live.

Both delivery MP4s pass ffprobe: exactly 130.000 seconds, 1920 × 1080, 30 fps and 3,900 video frames, with stereo 48 kHz AAC audio. File hashes and full probe output are in ../evidence/demo-video/output-verification.json.

Thirteen frames decoded from the finished main MP4 were inspected, covering every scene and the final hold. The timestamped copy was checked at 61 seconds; its corner reads 00:01:01.000 and leaves the Telegram cutaway unobscured. These decoded frames are saved under ../evidence/demo-video/review/decoded/.

The final local render completed successfully in 31 minutes 44 seconds using one worker, screenshot capture and software GPU. HyperFrames warned that BeginFrame did not run; the final picture matches the reviewed composition frames. Sparse-keyframe warnings concern preview seeking and did not prevent delivery rendering. Generated logs retain these diagnostics.

The complete repository gate passed from a clean clone of commit 146372b3414cbaf7bb13310d7dcd286293885e96. Its working tree was clean both before and after the run. Results include 912 passing unit tests with one skipped, 162 passing Foundry tests with two skipped, successful app/bot builds and bundle checks, and 20 passing browser tests. The generated gate report and full log are saved in ../evidence/demo-video/.
