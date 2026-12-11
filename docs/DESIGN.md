# Design system — "neutral institutional"

Pintell sells to consulting firms and contractors who bid on development-bank money. The
interface has to read like an institution they already trust and work like a modern product
(fast, dense, precise). Every screen answers one question: **is this tender for us, and what
do we still need?** Decoration that does not help answer it does not ship.

Direction (owner, 2026-09-25): neutral black and white in the shadcn/ui and Vercel manner —
no brand hue at all. Colour appears only where it carries a status (open, closing, failed,
eligible). From established tender portals (measured the same day) we keep the information
architecture and trust cues: dense tender rows with Details and Stage columns, sources named
plainly, deadlines prominent.

Public-site style (owner, 2026-11-29): the visual language of unitedcarriers.com, the site
the hero globe came from — its style, never its brand, copy or photographs. Black stages and
white pages joined by a black-to-electric-blue glow; wide uppercase headlines, often
two-tone (a grey first line); uppercase mono labels, navigation and fully rounded pill
buttons; ruled cells with corner ticks; a news ticker of the newest notices; concentric
rings in the black footer. Long tender titles stay in sentence case: wide capitals are for
short headings only. The member workspace and the console keep the quieter product style.

## Principles

1. **Data is the hero.** Real tenders, counts and deadlines appear on every page, including
   the landing page. No stock photos, no illustrations of people at laptops, no fake metrics.
2. **One primary action per view.** Near-black filled button; everything else is white,
   outline, ghost or a link. Green is never a generic button colour: it means
   _open / eligible / done_.
3. **Density with air.** Lists are compact (row-cards with aligned columns); page chrome is
   generous. Numbers use tabular figures and align right in tables.
4. **Quiet surfaces, crisp edges.** White cards, 1px hairline borders, soft shadows only on
   raised panels and overlays. The only gradients are the public site's glow between a black
   and a white section and the blue fade on the last line of the hero headline; no other
   gradients, no neon, no emoji. Icons are monochrome line icons.
5. **Every state is designed.** Loading (skeletons shaped like the content), empty (what to do
   next), error (what failed, how to retry, request id), partial (e.g. "read without a model").
6. **Accessible by construction.** WCAG 2.2 AA contrast for all text (checked, see tokens),
   visible focus rings, 44px touch targets on mobile, reduced motion respected, no
   information by colour alone (badges carry text or icons).

## Tokens (packages/ui/src/styles/tokens.css)

Colours are semantic custom properties (shadcn names + ReUI status pairs); pages never use raw
hex or Tailwind palette colours for meaning. Ratios below are WCAG 2.2 contrast against the
surface named, computed from the token values.

| Role                           | Light                 | Dark                  | Contrast (light / dark)  |
| ------------------------------ | --------------------- | --------------------- | ------------------------ |
| background / card              | `#FFFFFF` / `#FFFFFF` | `#0A0A0A` / `#0F0F0F` |                          |
| subtle, canvas (alt. sections) | `#FAFAFA`             | `#111111` / `#000000` |                          |
| foreground, heading            | `#0A0A0A`             | `#EDEDED` / `#FAFAFA` | 19.8 / 16.9              |
| muted-foreground               | `#666666`             | `#A1A1A1`             | 5.7 (5.3 on muted) / 7.7 |
| primary (action) + foreground  | `#171717` + `#FAFAFA` | `#EDEDED` + `#0A0A0A` | 17.2 / 16.9              |
| invert band + foreground       | `#0A0A0A` + `#FAFAFA` | `#EDEDED` + `#0A0A0A` | 19.0 / 16.9              |
| border / border-strong, input  | `#E5E5E5` / `#D4D4D4` | `#262626` / `#333333` | decorative hairlines     |
| control (checkbox, radio)      | `#8F8F8F`             | `#737373`             | 3.2 / 4.2 (≥3:1, 1.4.11) |
| ring (focus)                   | `#737373`             | `#A1A1A1`             | 4.7 / 7.7                |
| success text                   | `#15803D`             | `#4ADE80`             | 5.0 / 11.4               |
| warning text                   | `#B45309`             | `#FBBF24`             | 5.0 / 11.9               |
| destructive text               | `#B91C1C`             | `#F87171`             | 6.5 / 7.2                |
| info text (a grey, not a blue) | `#404040`             | `#D4D4D4`             | 10.4 / 13.4              |
| electric (glow, highlight)     | `#0016CB`             | `#3A5BFF` / `#8EA4FF` | 10.6 / 7.5 (text shade)  |
| signal (< 48 h, large figures) | `#F05A0A`             | `#FF6B1A`             | 3.4 (large only) / 7.4   |
| signal text                    | `#B93D05`             | `#FF9A5C`             | 5.6 / 9.4                |

`--navy`, `--sky`, `--lime` and `link` are deprecated aliases that resolve to neutrals; new
code uses `foreground`, `muted`, `invert` and `border`. Links are foreground text: standalone
links underline on hover, links inside running text are always underlined (colour alone
never marks a link). The web app's near-black band (`surface-inverse`, apps/web
`globals.css`) is `foreground` on `background` in the light theme and a raised `card` in the
dark theme, so it never becomes a white slab at night.

Radius: `--radius: 0.5rem` → `sm 6px`, `md 8px` (inputs, buttons), `lg 10px` (cards), `xl 14px`
(marketing panels, dialogs). Shadows: `xs` resting controls, `card` raised panels, `overlay`
popovers, menus and dialogs — all low-opacity black.

## Typography

- **Inter** for text, controls, data and ordinary headings (`--font-sans`; `--font-display`
  points at it): tight tracking on headings, tabular figures (`tabular-nums`) in tables,
  stats, money and countdowns.
- **Unbounded** (`--font-wide`, the web app only) for public-site headlines and large figures
  through `text-display`: 700, uppercase, 1.02 leading. **Martian Mono**, widened
  (`--font-mono`), for `label-mono`: 11.5px uppercase labels, the navigation and pill buttons.
  Both stand in for the reference site's commercial faces. All three carry Latin, Cyrillic
  and the Uzbek `ʻ ʼ` (U+02BB/U+02BC), checked in the browser.
- Scale: display 36–68 (hero), section headings 32–52, figures 44–88, all `text-display`;
  product h1 36–40/1.1, h3 20/28; body 15–17 on the public site, 14/21 in the product.

## Layout

- Container 1792px (`--container-page`), gutters 16 / 24 / 40 / 64px: the public-site style runs
  close to the window edges. Text blocks keep their own measure (`max-w-xl` and the like).
- Breakpoints: `sm 640`, `md 768`, `lg 1024`, `xl 1280`. Full primary navigation from `xl`;
  below it, the menu sheet. No horizontal page scroll at any width (checked at 360px).
- Section rhythm on marketing pages: 96px / 64px (mobile) vertical padding; alternate
  `background` and `subtle`, separated by hairlines; one near-black band per page at most
  (the CTA). The header is sticky (4rem); sticky asides and in-page anchors sit below it
  (`top-20`, `scroll-padding-top: 5rem`).

## Components

Primitives are shadcn/ui on Radix (`packages/ui/src/ui`). ReUI (reui.io) components are
vendored into `packages/ui/src/reui` — badge, alert, frame, icon-tile, stepper, timeline,
scrollspy, date-selector — adapted only in imports and file splits (300-line rule), never
restyled away from ReUI. ReUI's data-grid and filters are ~9k lines each with `any`/`unknown`
throughout, so they are not vendored; our `data-table` and `facet-filter` composites follow
their visual language (header, row, pagination, chip) instead.

| Need                          | Use                                                                 |
| ----------------------------- | ------------------------------------------------------------------- |
| Status (open, closing, award) | ReUI `Badge` `variant` (`success-light`, `warning-light`, …) + text |
| Feature / step icon           | ReUI `IconTile`                                                     |
| Grouped content panel         | ReUI `Frame` (product) or `Card` (marketing)                        |
| Onboarding, review flow       | ReUI `Stepper`                                                      |
| Tender lifecycle, audit log   | ReUI `Timeline`                                                     |
| Long detail page sections     | ReUI `Scrollspy` side navigation                                    |
| Date range filters            | ReUI `DateSelector`                                                 |
| Tables (console, awards)      | `DataTable` composite (TanStack), ReUI data-grid look               |
| KPI                           | `StatTile` (label, tabular value, delta or hint)                    |

## Page patterns

- **Landing**: sticky header with mono navigation; a black hero — news ticker of the newest
  notices, sync time, eyebrow, wide uppercase headline whose last line fades to electric
  blue, the promise, a glass pill search and mono scope chips; the globe on the right. The
  glow turns it white for the manifesto (two-tone headline, two sentences, live figures as
  large numbers) → latest notices (two ruled columns) → how it works (four ticked cells) →
  capabilities on the dark #111 band → the blue stage showing what a tender page answers first
  (an example card, labelled as one, in the product's three verdicts: met, not met, not
  established) → focus countries and sources (ticked cells) → the glow
  back to black → centred call to action → black footer with rings.
- **Lists** (tenders, awards, companies, experts): page header with live stats; toolbar
  (search, sort, view); facet sidebar ≥lg, sheet below; row-cards with aligned columns
  (identity | key facts | stage and deadline); applied-filter chips; pagination.
- **Details** (tender, company, expert, project): breadcrumb, title block with source badge
  and stage, key facts grid, primary action; two columns — content sections with scrollspy
  navigation, and a sticky aside (deadline countdown, contacts, actions).
- **Workspace** (compliance, chat, profile, organization, alerts): app layout inside the site
  chrome; frames, readiness meter, source pane split.
- **Auth**: split screen — near-black brand panel with the three promises and one live
  figure, Clerk form on white; onboarding and review show account → organization → review
  on ReUI's Stepper (as a labelled list: it shows progress, it does not navigate).
- **Console**: neutral sidebar, white top bar, canvas content; dense tables, stat tiles,
  filters bar; destructive actions confirm.

## Motion

150ms `ease-out` for colour/shadow/transform; 200ms for overlays. Hover lift at most 1px.
Skeleton shimmer only. No scroll-jacking, no parallax, no auto-playing carousels.
`prefers-reduced-motion: reduce` turns transitions off.

## Anti-patterns (rejected in review)

Any brand hue (blue, navy, purple) or colour gradient, gradient text, glass panels, blob
illustrations, emoji in UI (flags included: countries show their ISO code), three
identical centred feature cards with vague copy ("Seamless", "Powerful"), fake testimonials
or logos, dark patterns, walls of badges, icons without labels in navigation, colour-only
status, placeholder lorem ipsum, centred body text longer than two lines.
