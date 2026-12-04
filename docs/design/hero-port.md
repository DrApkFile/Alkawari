# Landing page: how `hero-spec.md` was ported

The landing page at `/` follows `docs/design/hero-spec.md`: the same structure, class
names, colours, radii, spacing, animations, corner masks and breakpoints. This file
lists every place it differs, and why.

## Where the files are
| Spec | Here |
|---|---|
| `src/index.css` | `app/src/app/(landing)/landing.css` |
| `src/App.tsx` | `app/src/app/(landing)/page.tsx` |
| `Hero`, `Navbar`, `HeroBadge`, `BottomLeftCard`, `BottomRightCorner` | `app/src/components/landing/` (plus `NavMenu`, `CornerMasks`, `HeroVideo`, `links.ts`, split to keep files short) |

The landing page has its own root layout (`(landing)/layout.tsx`); every other page is
under `(site)/layout.tsx`. Each layout has its own Tailwind entry: `landing.css` scans
only the landing files, `(site)/site.css` scans `components/`. Both import
`app/src/app/brand.css` (the `@theme` font stacks, `:root`, `body` and the heading and
code font rules); both root layouts put the `next/font` variables from
`app/src/app/fonts.ts` on `<html>`. Moving between the two layouts is a full
page load, which Next.js does for separate root layouts.

## Wording and links
Only the strings and targets changed: badge "Set It and Forget It"; h1 "Promises the
Chain Keeps"; the subtitle from the task; mobile logo "Alkawari"; nav How it works
(README), Proof (Live runs `/proof`, Benchmark `evidence/benchmark/`, Rigour
`evidence/rigour/`), Try to break it (`/break`), Status (Live status `/status`, Limits
`LIMITS.md`); "Make a promise" → `/app`; card value = median same-chain trigger →
result from `evidence/latency.json` at build time, labelled "PAYMENT → RESULT", `—` if
the file has no sample; "See the proof" → `/proof`; "Documentation" → `docs/`,
"GitHub" → the README.

## Differences from the spec
- **Buttons are links.** The spec's `motion.button`s go somewhere, so they are
  `motion.a` with the same classes. The corner's circle, title and "GitHub" line are
  links too (the spec's divs/spans, same classes).
- **Dropdowns exist.** The spec only draws a chevron for `hasDropdown`. Proof and
  Status open a small glass menu on hover and on keyboard focus (CSS only). Its
  styling (`bg-white/80 backdrop-blur-md border-white/20`, `rounded-[1.2rem]`) is
  borrowed from the badge and card; the spec has no menu to copy. An item with a menu
  keeps the spec's classes but adds `has-[[data-menu]]:opacity-100!`, and the dimming
  moves to its trigger link: otherwise the spec's `hover:opacity-70` on the `<li>`
  makes the open menu 70 % transparent and the badge shows through it.
- **Video fallback.** Same URL and attributes, plus `poster="/hero-poster.jpg"` (the
  video's first frame, extracted with ffmpeg) and a blue-grey gradient sampled from
  that frame behind it. With `prefers-reduced-motion: reduce` the video is hidden
  (CSS) and paused (JS) and the poster shows; motion animations follow the same
  setting through `MotionConfig reducedMotion="user"` (fades stay, movement goes).
- **Fonts (changed 2026-12-04).** The spec's `@font-face` hotlinked "Helvetica Regular"
  from db.onlinewebfonts.com. It is removed: a third party served a font file to every
  visitor (availability, privacy and integrity outside our control), and the licence
  of a Helvetica copy redistributed by that site could not be established. The site
  now uses three open-licence (SIL OFL) Google fonts through `next/font/google`, which
  downloads them at build time and serves them from our own domain
  (`/_next/static/media/`), all with `display: "swap"`:
  - headings h1–h3: Fraunces, variable, axes `SOFT` 100, `WONK` 1 and automatic
    `opsz`, normal and italic. One accent word per major heading is italic
    ("Promises the Chain *Keeps*", "What should your money *promise*?"); h1 has
    -0.02em tracking on top of the existing `tracking-tight`;
  - interface and body: Instrument Sans, variable;
  - code, addresses and hashes: Martian Mono 400 at 0.92em.
  Next 16.4.6 types reject weight ranges such as `"300 400"`, so the two variable fonts
  load their full `wght` axis (`briefing/knowledge/frameworks.md`); headings render at
  400 (the `font-normal` utilities already on them), within the asked 300–400.
  Re-measured with `app/e2e/tools/hero-contrast.ts`: subtitle darkest pixel 4.68:1 at
  390 px and 4.92:1 at 1440 px (unchanged, since the box keeps its line count). H1: one
  line at 1440 px (797 px wide in a 1024 px container), two balanced lines at 390 px,
  no sideways scroll. Screenshots: `docs/design/hero-readability/hero-390.png` and
  `hero-1440.png`.
- **`aria-hidden` on decorative icons, the video and the masks**, and `aria-label="Main"`
  on the nav. Not in the spec; invisible.
- **Kept as the spec has them, though they look unintended:** the chevrons'
  `group-hover:translate-x-0.5` responds to the section's `group`, so they nudge
  whenever the pointer is anywhere over the hero.
- **Readability over the video (2026-12-04).** The spec's grey h1 (`#5E6470`) had low
  contrast against the grey sky, and the subtitle was unreadable where it crossed the
  rocks, the chair and the golden table. Changed, design otherwise kept:
  - a haze behind the badge, h1 and subtitle (`.hero-haze` in `landing.css`): a radial
    white gradient, 55 % in the middle easing to 45 %, 20 % and then transparent, with
    `backdrop-blur-sm` on that area only. A radial `mask-image` fades the blur as well,
    so it has no edge and reads as haze, not a box. On phones it extends past the
    container sides (`-inset-x-16`) so both ends of each subtitle line stay inside the
    bright middle;
  - h1 `rgba(30,50,90,0.9)` and subtitle `rgba(30,50,90,0.85)`, the navy of the badge
    and buttons; the subtitle's `opacity-80` is gone;
  - `text-shadow: 0 1px 12px rgba(255,255,255,0.6)` on both (`.hero-text-glow`);
  - h1 `text-balance`, and `xl:whitespace-nowrap` so "Promises the Chain Keeps" is one
    line on desktop (the text container widened from `max-w-4xl` to `max-w-5xl`);
    subtitle `text-pretty`.

  Measured with Playwright at 390 × 844 and 1440 × 900, with the video paused at 1 s,
  5 s and 9 s and with the video blocked (poster): text made transparent, every pixel
  behind the element's box sampled, and the contrast of the rendered colour against
  each pixel computed (WCAG formula). Subtitle: median 6.1:1, 5th percentile 5.1:1 at
  390 px and 5.5:1 at 1440 px; the darkest single pixel in the box is 4.3:1 at 390 px
  and 4.9:1 at 1440 px (box corners, at the haze's edge). H1 (large text, AA needs
  3:1): 5th percentile ≥ 6.0:1, darkest pixel 3.9:1. Before the change the same
  frames had the subtitle crossing the rocks and the chair with no backdrop at all.
  Screenshots of every frame, before and after: `docs/design/hero-readability/`.
- **Wider haze at the subtitle's corners on phones (2026-12-04, second pass).** Below
  `md` only, the haze keeps its 55 % middle out to 50 % of the radius (was 45 %), 45 % at
  75 % (was 65 %) and 20 % at 92 % (was 85 %), and the blur mask stays solid to 78 % (was
  65 %). Desktop is unchanged. `app/e2e/tools/hero-contrast.ts` measures the subtitle as
  above (text and glow made transparent, every pixel in its box, rendered navy at 0.85
  over each pixel) and writes `docs/design/hero-readability/contrast.json`; it also
  re-measures the old phone haze in the same run. At 390 × 844, darkest pixel: before
  4.32–4.36:1, after 4.68–4.72:1 (≥ 4.5:1 on every frame and the poster); 5th
  percentile 5.07 → 5.85; median 6.12 → 6.21. At 1440 × 900: darkest 4.92–5.0:1.
- **Logo.** The text "Alkawari" in the navbar is the supplied logo
  (`app/public/logo.svg`, viewBox cropped to the drawing) from `md` up, and the
  two-ring mark alone (`logo-mark.svg`) on phones so the wallet pill stays on one
  line at 390 px. Both are one `<img alt="Alkawari">` inside a `<picture>`. The mark is
  also the favicon (`app/src/app/icon.svg`).
- **Mobile menu.** The spec hides the centre menu below `md` and offers no
  replacement. A "Menu" pill next to the mobile logo, styled like the badge
  (`bg-white/60 backdrop-blur-md border-white/20`, `rounded-full`), opens the same
  links in a glass panel (`bg-white/80 backdrop-blur-xl`, `rounded-[1.5rem]`);
  Escape closes it.
- **Old links.** `/` used to be the rule writer. Links to its sections (`/#rules-title`,
  `/#write-title` and the rest in `OLD_APP_ANCHORS`) are sent to the same section on
  `/app` in the browser; a fragment never reaches the server, so this cannot be a
  server redirect.

## The app pages (`/app`, `/rule/...`, `/proof`, `/break`, `/status`)
The old `globals.css` is gone; these pages use the same language with Tailwind.
- **Shell** (`components/site/SiteShell.tsx`): the spec's outer wrapper (`p-3 md:p-5
  bg-[#f0f0f0]`) and a large container with the hero's radii (`rounded-[1.5rem]
  md:rounded-[3rem]`). The container grows with the page instead of the hero's fixed
  `h-screen`, and its background is a soft grey gradient sampled from the hero poster
  (`.site-backdrop`) instead of the video, so long pages stay readable.
- **Navbar**: the landing `Navbar` with its mobile menu. Its right slot holds the
  wallet pill instead of "Make a promise" (that button shows from `xl` up, and the
  mobile menu gets a "Make a promise" link). On these pages the "Alkawari" logo is a
  link home, and sits in the spec's empty left spacer on desktop.
- **Headers** (`ui/PageHeader.tsx`): the hero's h1 and subtitle classes and
  animations, at a smaller top size (`md:text-6xl`, no `lg:text-[80px]`).
- **Panels** (`ui/Panel.tsx`): `BottomLeftCard`'s glass (`bg-white/30 backdrop-blur-xl`,
  `rounded-[1.5rem] md:rounded-[2.2rem]`) with a short fade-and-rise entrance; with
  reduced motion only the fade stays (`MotionConfig reducedMotion="user"`).
- **Buttons** (`ui/PillButton.tsx`): the spec's pills with the `ArrowUpRight` chip.
  Primary is the navy "Book Demo" pill, secondary the white "Join Discord" pill; a
  red pill is added for cancelling a rule, which the spec has no colour for.
- **Status colours stay meaningful**: green, amber and red as soft glass tints
  (`components/ui/styles.ts`). The summary sits on a brighter white card at a larger
  size; NEW ADDRESS warnings are a bold amber block with a thicker border; refusals
  are a red-tinted panel with a red edge; receipts keep the green edge. None of the
  safety text is faded, animated away or shrunk below body size.
- **Class names kept as markers** (`summary`, `ledger`, `ai-said`, `proof`, `raw`,
  `level`, `columns`, `column`, `recorded`, `gaps`, `address`) so existing tests
  and selectors still find them; they carry no CSS of their own.
- **Links in page text** are underlined through one `@layer base` rule in `site.css`,
  since Tailwind's Preflight removes underlines and a link inside a sentence must
  still look like one.

## `/app` workspace (`components/workspace/`)
`/app` is a chat-style workspace, not a page of panels. `SiteShell` drops the navbar on
`/app` only; the workspace fills the viewport inside the same `#f0f0f0` frame and
`.site-backdrop` gradient.
- **Sidebar** (`Sidebar.tsx`, rebuilt 2026-12-04 after it read as cluttered): flush to
  the frame's left edge, 260 px, `bg-white/40 backdrop-blur-xl` with a hairline right
  border, 13 px Instrument Sans, rows of about 36 px with `rounded-xl` hover, section
  labels in small caps at 60 % navy. A `PanelLeft` button collapses it to a 64 px icon
  rail on desktop (a width transition, off with reduced motion); below `md` it is a
  drawer opened by a menu button, and a link to an old sidebar anchor
  (`#rules-title` and the like) opens it. Top: logo and "Alkawari" in Fraunces, then a
  subtle "+ New promise" row. My promises: rows with the status dot (read from
  `getRule` and the chain's latest block time), the code-written summary saved at
  signing, a chain chip, and a receipt icon; "No promises yet"; the explanation sits
  in an Info tooltip. Contacts: header with a count and an inline +, which opens the
  add-contact glass modal (it also rejects a mixed-case address whose checksum does not
  match); rows with an initials avatar, the name and a short address in Martian Mono,
  the full address on hover, copy on click, remove on hover. The demo toggle is a
  switch with the DEMO chip and its warning in a tooltip; the safety notice stays
  visible as an amber "Using DEMO contacts" chip above the composer whenever demo
  contacts are on. Telegram alerts row with a status dot: "Linked" once the link flow
  on this page finishes, otherwise "Not linked here", because the bot can only be
  asked about a link code, not a wallet, so the page cannot know about a link made
  earlier. The panel stays mounted when closed so a flow in progress continues.
  Bottom: Proof, Try to break it, Status icon rows, then the account row: address
  avatar, short address, chain badge and the wallet menu (opens upwards, with
  Disconnect), or a compact "Connect wallet" row. The list of wallets found is in the
  connect modal only.
- **Not built:** listing the connected wallet's rules made in other browsers needs a
  `RuleCreated` log scan by owner (Base Sepolia allows 200-block log ranges), so the
  sidebar says so instead. Listed in `ROADMAP.md`.
- **Empty state:** "What should your money promise?" in the hero's navy, the composer
  (rounded `bg-white/70` glass, round navy send button with `ArrowUpRight`; Enter
  sends, Shift+Enter adds a line, IME composition is respected), the verified example
  chips (they fill the composer; nothing is planned until you send), the testnet note
  and the DEMO preview-wallet note.
- **Thread:** your sentence is a right-aligned navy bubble. Below it come cards, not
  bubbles: "Checked plan: summary written by code" (the summary in larger type, the
  approval budget, NEW ADDRESS lines as a bold amber block, "What the AI said (the
  model's words)" collapsed), the preview-wallet card when no wallet is connected,
  Pre-flight, Sign (with tx links and the read-back "✓ matches the chain" and receipt
  link, unchanged). A refusal is the red card with its code, the code-written list of
  what is missing (AMBIGUOUS) or the verified examples, each one click to plan. Only the
  newest turn is live; earlier turns, and every turn restored after a reload, show a
  compact copy of the code summary and "Plan it again", never a sign button, so a stale
  plan cannot be signed. The thread is kept in `localStorage` (`alkawari.thread.v1`,
  Zod-checked on read, every access in try/catch); "New promise" clears it. Once a
  thread exists the composer is pinned under it.
- **Motion:** cards keep the panel fade-and-rise and the bubble a short rise, under
  `MotionConfig reducedMotion="user"`.
- Screenshots (`app/e2e/tools/workspace-shots.ts`): `docs/design/workspace/` (empty,
  thread and refusal at 1440 px; sidebar collapsed and with a connected wallet; empty,
  thread and drawer at 390 px).

## Wallet (`components/wallet/`)
Not in the spec. Built in the same language: the connect button is the navbar pill;
the modal and the wallet menu use the dropdown glass (`bg-white/75`–`/85`,
`backdrop-blur-xl`). On phones the pill hides the chain name for a supported chain
(the menu and the pill's accessible name still give it) so the navbar fits 390 px;
"Wrong network" is always shown, in red.
