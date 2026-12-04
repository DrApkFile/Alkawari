# Screen demo specification

GOAL: Show a judge a real sentence-to-chain money rule and two real alert-only rules, with visible verification and refusal boundaries.

OUTPUT: HyperFrames, 1920 × 1080, 30 fps, 130 seconds, 3,900 frames. No voiceover. Recorded browser footage is 1920 × 1080 at its native 25 fps, conformed to 30 fps for delivery.

LOOK: Full-frame footage of the live Alkawari site. Its original colors and text stay unchanged. Added graphics use #1e325a ink, #eff0f2 ground and #b79851 accents. Fraunces 40 px captions, Instrument Sans 28 px labels. End-card title 76 px, numbers 52 px. No footage filters, reconstructed UI or synthetic interaction.

OBJECTS: Real source recordings; the app's actual logo; a 420 × 680 px phone frame containing byte-identical Telegram screenshots. Phone x=1420, y=230. The screenshot viewport preserves the entire supplied image. The proof-run label is always outside the screenshot.

MOTION: Camera scales 1.35–1.6 with 0.65-second power2.inOut transitions, around measured source coordinates in edit-plan.json. Cursor follows logged positions with linear interpolation; click rings expand for 0.45 seconds using power2.out. Phone enters over 0.6 seconds using power3.out. Caption entrances take 0.35 seconds; captions hold still while read.

SOUND: Supplied music at 0.12 gain, fading in over 1 second and out over 2 seconds. Its 105.038344-second source is extended using a 6-second crossfade into its beginning. Clicks and key ticks are synthesized with FFmpeg, seeded where noise is used, and placed at the mapped input-event timestamps.

SHOTS: 0–240 landing; 240–540 connect/contact; 540–1080 money sentence/summary; 1080–1440 pre-flight/sign/receipt; 1440–1920 live execution; 1920–2250 NFT watch; 2250–2580 approval watch; 2580–2700 unsigned daily schedule; 2700–3000 DAILY_CAP proof; 3000–3300 unsigned change warning; 3300–3660 live attack; 3660–3900 end card. Telegram enters at frames 1740, 2400, 2850.

BANNED: Synthetic product screens, screenshots substituting for interactions, edited Telegram content, fabricated metrics or hashes, omitted result-appearance frames, unsigned previews presented as created rules, decorative particle/glow effects, voiceover generation, parallel browser/render jobs.

QA: Check summary at 31 s; receipt at 46 s; execution at 57 s and Telegram at 61 s; NFT summary at 69 s and result at 74 s; approval summary at 80 s and result at 85 s; schedule at 89 s; both DAILY_CAP cells at 97 s; carry-over at 108 s; verifier columns at 117/120 s; end-card claims at 127 s. Inspect every cut and decode final MP4 frames. Use ffprobe to verify 130 seconds, 1920 × 1080, 30 fps, 3,900 frames and an audio stream.

The persistent corner tag is an explicit user-requested exception to the usual title-safe text inset. Added caption text is inside the title-safe box. Source-site text retains its recorded layout.
