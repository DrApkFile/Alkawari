# Alkawari screen demo

The new 140-second update is in [update/](update/README.md). It adds fresh live
goals footage and preserves these original 130-second deliverables. Its new real
narration is pending the two takes in [update/RECORDING.txt](update/RECORDING.txt).

130 seconds · 1920 × 1080 · 30 fps · 3,900 frames. Real footage from https://alkawari.vercel.app, with real testnet transactions. No voiceover; supplied music and synthesized interaction sounds.

The deliverables are `out/alkawari-screen-2m10.mp4` and `out/alkawari-screen-2m10-timestamps.mp4`. Rendered MP4s are local artifacts; editable source and evidence are committed.

The finished narrated version is `out/alkawari-demo-final.mp4`: Kene's real voice
and face-cam from `assets/mine.mp4`, with word-timed subtitles and ducked music.
It keeps the same 130-second screen timing. See [narration rebuild instructions](narration/README.md)
and the [measured narration report](../evidence/narration/REPORT.md). Retired
synthetic narration is archived under `discarded/kokoro/` and is not used.

## Source footage and receipts

All captured sessions, including failed attempts, remain in [../evidence/demo-video](../evidence/demo-video). `clips/shot-01.mp4` through `shot-11.mp4` are the full per-shot source clips. `shots.json` contains the real click and keystroke timestamps and positions, source ranges, retiming, and final-timeline positions. Events outside the kept source ranges retain their source timestamp and have no final-timeline position.

The source recordings are native Playwright 25 fps footage at 1920 × 1080. Delivery conforms them to 30 fps. Waiting is retimed; original capture frames are retained. Added cursors follow measured positions. Product screens are always video, never reconstructed HTML or stills standing in for interaction.

The recording created Unichain rule 2 and Base watch rules 4 and 5 on deployment 3. The daily schedule and change preview were not signed. Telegram images are unedited screenshots from the earlier live proof run, explicitly labelled on screen. The recorder wallet was not linked to that Telegram chat.

See [transaction evidence](../evidence/demo-video/TRANSACTIONS.md), [the edit plan](edit-plan.json), [the storyboard](STORYBOARD.md), [the specification](SPEC.md), and [asset provenance](SOURCES.md).

## Rebuild from the saved footage

From the repository root, run these steps serially:

```bash
python3 scripts/demo-video/edit.py
python3 scripts/demo-video/audio.py
python3 scripts/demo-video/compose.py
```

HyperFrames 0.10.15 is the pinned CLI release. Use the loaded skill's launcher, as required by its installation instructions, from `video/`:

```bash
node ~/.agents/skills/hyperframes/scripts/plugin-cli.mjs --cli-version 0.10.15 check --json
node ~/.agents/skills/hyperframes/scripts/plugin-cli.mjs --cli-version 0.10.15 preview --background
node ~/.agents/skills/hyperframes/scripts/plugin-cli.mjs --cli-version 0.10.15 render --fps 30 --quality delivery --workers 1 --low-memory-mode --frames-cache-dir .hyperframes/frames-cache --video-frame-format png -o out/alkawari-screen-2m10.mp4
```

The timestamp copy is generated from the verified delivery MP4, preserving its audio. `scripts/demo-video/verify-output.py` checks both files with ffprobe. Keep browser capture, HyperFrames checks/snapshots, renders and the application gate serial on this machine.

The recording scripts under `scripts/demo-video/record-*.ts` perform real testnet writes. Rebuilding the video does not require running them. They require the externally stored recorder key and appropriate funded-wallet/NFT state; the payer transaction is run by the user with the password-protected keystore. No private key, password, `.env` file or browser wallet state is part of this project.
