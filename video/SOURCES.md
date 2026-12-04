# Sources

- Product footage: https://alkawari.vercel.app, recorded live with Playwright using the recorder's real testnet wallet. The key stays at ~/.config/alkawari/recorder-wallet.json and is never included in a browser, source file or evidence artifact.
- The per-shot source clips, capture sessions, event timestamps and positions, live API answers, transaction receipts and engine events are in ../evidence/demo-video/.
- Logo: ../app/public/logo.svg. Fonts: Fraunces and Instrument Sans files from the app's existing Next.js build. Render assets are local.
- Music: the user-supplied ../assets/music.mp3, copied into assets/music-source.mp3. The generated bed repeats the beginning with a 6-second crossfade to reach 130 seconds. HyperFrames applies the requested gain and edge fades.
- Interaction sounds: synthesized by FFmpeg in ../scripts/demo-video/audio.py. No third-party sound files.
- Telegram: unedited files from ../evidence/telegram/. Copied assets have identical SHA-256 hashes. The image content is not altered; the surrounding phone frame and proof-run label are added graphics.
- Cursor: pointer geometry and click-ring treatment adapted from the HyperFrames [agent-cursor component](https://github.com/heygen-com/hyperframes/tree/main/registry/components/agent-cursor). The catalog command timed out; its documented raw-manifest fallback was used to inspect this component. Movement uses this recording's actual input positions, without the component's synthetic status labels or target list.
- Animation runtime: GSAP 3.15.0, the exact version selected by the HyperFrames 0.10.15 scaffold. Its upstream license notice is retained with the vendored runtime.
- Numbers: only PROVEN C22, C11 and C29 in ../CLAIMS.md. Each displayed number retains its benchmark, sample or deployment scope.
