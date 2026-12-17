# Design reference analysis — WellBridge (Musemind)

Source: https://dribbble.com/shots/27913314-Employee-Benefits-Website-UI-UX-Healthcare-benefits-platform
Captured: 2026-12-11. Assets saved in `docs/design-reference/`.

## What the reference actually is

A healthcare-benefits marketing site: a lavender hero with four colour-coded "care type"
pills, a bright orange section with six white benefit cards, and a card grid with 3D icons.
It is a **light, warm, rounded, high-contrast** system — not a dark operations dashboard.

## Measured values

Colours sampled directly from the PNGs (median of a 7×7 patch):

| Role | Value | Where measured |
|---|---|---|
| Hero lavender | `#D7C2FA` | hero background |
| Deep plum (headline/ink) | `#35012B` | headline glyphs |
| Secondary ink | `#47194A` | body copy |
| Muted ink | `#583A50` | nav links |
| Orange section | `#E24B2F` | "Why WellBridge" background |
| Orange tint | `#E56148` | pill inside orange |
| Card surface | `#FFFFFF` | benefit cards |
| Tile surface | `#F5F5F5` | icon tiles |
| Pill red | `#EF482F` | Medical pill |
| Pill blue | `#3DA8CF` | Dental pill |
| Pill orange | `#FD7025` | Vision pill |
| Pill teal | `#173637` | Family Care pill |
| Mint accent | `#A5E6C1` | Family Care label |

Dribbble's own palette strip for the shot: `#AE89F2 #0D070F #46264C #F8E9FA #68409E #A167D5 #B46547`.

## Typography

Identified by overlaying candidates against the reference crop (`crop-headline.png`):
**Parkinsans** — single-storey `ɑ`, slant-cut `t`, hooked `y` tail, geometric round bowls.
Weight 600 for headlines with tight tracking (−0.03em); 400 for body.

Scale used in this product:

| Token | Size / line-height | Use |
|---|---|---|
| display | 64/1.02, −0.035em | landing hero |
| h1 | 44/1.05, −0.03em | page titles |
| h2 | 32/1.1, −0.025em | section headings |
| h3 | 22/1.2, −0.02em | card titles |
| body | 15/1.55 | prose |
| label | 12/1.2, +0.06em, uppercase | field labels, eyebrows |
| metric | 40/1, −0.03em, tabular | KPI numbers |

## Geometry & surface

- Radii: cards 24px, inner tiles 16px, pills/buttons fully rounded, inputs 14px.
- Cards: white, 1px `rgba(53,1,43,0.08)` border, soft shadow `0 1px 2px rgba(53,1,43,.04), 0 12px 32px -12px rgba(53,1,43,.18)`.
- Section rhythm: 96px vertical padding on desktop, 56px on mobile; 24px gutters.
- Buttons: primary = plum fill, white text, pill; secondary = white fill, plum text, plum hairline border.
- Navigation: white pill bar floating over the hero, plum wordmark, pill CTA on the right.

## How it maps onto Hospito

The reference is a *consumer healthcare* system, so it is adapted rather than copied:

- **Lavender** becomes the calm surface for the public site and the app chrome.
- **Plum ink** carries all primary text and the primary button.
- **Orange** is reserved for urgency — it is the emergency accent (active incidents, critical
  alerts), which is a natural extension of the reference's own orange section.
- **Pill colours** become the six emergency categories, each with a fixed hue so a cardiac
  case always reads the same everywhere.
- Readiness states get their own semantic set (ready = green, limited = amber,
  unavailable = red, unknown = grey, stale = hatched grey) — these are status colours,
  not brand colours, and always appear with a text label, never colour alone.

## Non-negotiables carried through

1. One typeface family, one radius language, one shadow, everywhere.
2. No dark cyber dashboard. The command centre is light and calm so the orange means something.
3. No gradients except the hero's soft lavender wash.
4. Every status is text + colour, never colour alone (accessibility).
5. Numbers are tabular so columns align.
