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
`app/src/app/brand.css` (the spec's `@font-face` with `font-display: swap`, the
`@theme` font stack, `:root` and `body`). Moving between the two layouts is a full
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
- **Font.** The `@font-face` is the spec's plus `font-display: swap` (the one change
  the user asked for), so text shows in the fallback until the font arrives. The
  theme stack adds "Helvetica Neue", Helvetica, Arial before the spec's
  `ui-sans-serif, system-ui, sans-serif`.
- **`aria-hidden` on decorative icons, the video and the masks**, and `aria-label="Main"`
  on the nav. Not in the spec; invisible.
- **Kept as the spec has them, though they look unintended:** `font-regular` on the
  mobile logo is not a Tailwind utility and does nothing; the chevrons'
  `group-hover:translate-x-0.5` responds to the section's `group`, so they nudge
  whenever the pointer is anywhere over the hero; the subtitle's `opacity-80` is
  overridden by motion's final inline `opacity: 1`.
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

## Wallet (`components/wallet/`)
Not in the spec. Built in the same language: the connect button is the navbar pill;
the modal and the wallet menu use the dropdown glass (`bg-white/75`–`/85`,
`backdrop-blur-xl`). On phones the pill hides the chain name for a supported chain
(the menu and the pill's accessible name still give it) so the navbar fits 390 px;
"Wrong network" is always shown, in red.
