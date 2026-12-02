---
name: 619 Fitness Studio Admin
description: A sunlit, colour-coded daily brief for running the studio.
colors:
  primary: "#5e5ce6"
  primary-deep: "#4b48c9"
  signal-coral: "#e01e5a"
  signal-fuchsia: "#8b2fd6"
  signal-amber: "#ff9f0a"
  signal-pink: "#ff375f"
  signal-sky: "#0a84ff"
  positive: "#0a7d32"
  warning: "#b25e00"
  ink: "#1d1d1f"
  ink-muted: "#6e6e73"
  ground: "#f5f5f7"
  surface: "#ffffff"
  hairline: "#ececf0"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  metric:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: "0.12em"
rounded:
  sm: "10px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
    height: "32px"
  button-hero:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
    height: "28px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
    height: "32px"
  nav-item-active:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "10px"
    padding: "0 8px"
  hero-band:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "32px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "32px"
  metric-tile:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "20px"
  range-control:
    backgroundColor: "#f2f2f3"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.pill}"
    padding: "4px"
---

# Design System: 619 Fitness Studio Admin

## Overview

**Creative North Star: "The Daylight Studio"**

The admin is the front desk's morning brief as one sunlit surface. The owner opens it before the floor does and should read the day in two passes: what needs me now, then how did we do. The interface is bright, physical, and quiet except for one place — the "Today" band, where the studio's colour lives.

The system borrows Apple's light-surface grammar rather than its marketing pages: warm silver ground, translucent white chrome, hairline separators, generous 24–32px radii, and a single system sans. Colour is functional first. Indigo is revenue and primary action, coral is attention and check-ins, amber is pending, green is collected, sky is members. Outside the hero band those colours appear only as small chips, dots, and chart strokes.

Density is that of a working admin, not a dashboard demo: one four-column rail instead of four separate KPI cards, charts that start at the fold, and lists that stay legible at front-desk speed. Nothing moves except state feedback. The one signature device is the saturated gradient band; it is how the product says "today".

**Key Characteristics:**
- Warm silver ground with a single saturated gradient band.
- Translucent white chrome, opaque white content panels.
- Hairline structure: 1px separators and rings, not nested boxes.
- Semantic colour roles carried by dots, chips, and chart strokes.
- Tabular numerals for every count and amount.
- Pills for actions, filters, and status.

## Colors

A calm neutral field with one saturated sunrise and five functional signals.

### Primary
- **Studio Indigo** (`{colors.primary}`): the hero gradient's opening colour, revenue line and area, primary nav active state, avatar gradient start, focus ring.
- **Deep Indigo** (`{colors.primary-deep}`): active nav text and the hero's shaded edge; the readable ink version of the primary.
- **Signal Fuchsia** (`{colors.signal-fuchsia}`): the hero gradient's midpoint; never used as a standalone accent.

### Secondary
- **Attention Coral** (`{colors.signal-coral}`): the hero gradient's closing colour and the avatar gradient end; marks the urgent half of the day.
- **Check-in Pink** (`{colors.signal-pink}`): check-in chart stroke, attention badge text, and the fifth hero pill.
- **Pending Amber** (`{colors.signal-amber}`): expiring memberships, pending money, and the warm stop in the check-in chart.
- **Member Sky** (`{colors.signal-sky}`): unanswered enquiries and member-related counts.

### Tertiary
- **Collected Green** (`{colors.positive}`): collected money chips and the payments list dot. The only colour that means "done".
- **Warning Amber Ink** (`{colors.warning}`): pending-money text on its pale amber chip; the AA-safe text pair for amber.

### Neutral
- **Studio Ink** (`{colors.ink}`): headings, values, primary button fill, body text on white.
- **Muted Ink** (`{colors.ink-muted}`): notes, labels, chart ticks, secondary body. Holds ≥4.5:1 on white at 12–14px.
- **Silver Ground** (`{colors.ground}`): the app background, with two barely-there brand-tinted radial washes.
- **Panel White** (`{colors.surface}`): every content panel, rail, and chart surface.
- **Hairline** (`{colors.hairline}`): chart grids, dividers, and the 1px ring that replaces borders.

### Named Rules
**The One Sun Rule.** Exactly one saturated gradient band per screen. It marks "today"; a second gradient panel turns the page into a theme, not a tool.

**The Calm Field Rule.** Outside the hero, colour covers less than a tenth of any panel. It arrives as a 36px icon chip, a 6px dot, a 2.5px chart stroke, or a pill — never as a filled content block.

## Typography

**Display Font:** system UI sans (SF on Apple hardware, Segoe UI on Windows, platform sans on Linux)
**Body Font:** same family
**Label/Mono Font:** same family, uppercase for labels; tabular numerals for data

**Character:** One family, tuned by weight and tracking. It stays invisible in the task and only raises its voice in the hero headline and the metric values.

### Hierarchy
- **Display** (600, clamp(2rem, 7vw, 4.5rem), 1, -0.04em, uppercase): the hero wordmark only; one line at every width.
- **Headline** (600, 1.125rem, 1.3): section titles — "Performance", "Needs attention".
- **Metric** (600, 1.5rem, 1.2, -0.03em, tabular): the four rail values.
- **Body** (400, 0.875rem, 1.5): summaries, list rows, chart captions. Secondary text drops to 0.75rem.
- **Label** (500–600, 0.6875rem, 0.12em, uppercase): metric labels, nav group headers, table heads.

### Named Rules
**The Tabular Rule.** Every count, amount, date, and percentage uses tabular numerals. Columns must line up when scanned, not when centred.

## Layout

A fixed 256px ink rail from 768px up; below that, a 56px translucent light top bar with a dark slide-in sheet. Content is capped at 1152px (`max-w-6xl`) and padded 32px on desktop, 16px on mobile. The rhythm is a 4px base with 16px between panels and 24–32px inside them.

The dashboard order is fixed: hero band → performance rail → charts (3/2 split at 1024px) → attention lists → front-desk lists. On mobile everything stacks and the rail becomes two columns. Lists collapse from three columns to one at 1280px.

## Elevation & Depth

A hybrid: flat rows inside softly lifted panels. Depth is ambient and offset, never a hard drop shadow. The hero carries the deepest shadow because it is the one floating moment; content panels get a 1px top highlight and a wide, low-opacity shadow. Sidebar and top bar use translucency and blur instead of shadow.

### Shadow Vocabulary
- **Panel lift** (`0 1px 2px rgb(16 24 40 / 0.04), 0 18px 50px -30px rgb(16 24 40 / 0.28)`): every white content panel and chart card.
- **Hero lift** (inset white highlights plus `0 30px 70px -45px rgba(75, 72, 201, 0.9)` and `0 18px 40px -30px rgba(224, 30, 90, 0.55)`): the Today band only.
- **Control lift** (`0 1px 2px rgb(0 0 0 / 0.05)`): the active thumb in the range control.

### Named Rules
**The Hairline Rule.** Structure comes from 1px hairlines and radius, not from borders on every box. If a divider can be a hairline, it must not become a card.

## Shapes

Outer panels are 32px rounded rectangles; inner tiles, chips, and alerts are 16px; nav items and small controls are 10–12px; actions, filters, status badges, and count pills are fully round. Rings are 1px black at 5% opacity; insets use white at 10–15% on dark chrome. The silhouette is soft and continuous — no sharp corners anywhere except chart axes and table rules.

## Components

### Buttons
- **Shape:** 10px radius by default; pills in list rows or when they act as filters.
- **Primary:** Studio Ink fill, white text, 32px tall, 10px horizontal padding.
- **Hover / Focus:** background lightens on hover; focus is a 3px indigo ring at 50% opacity. Active state nudges down 1px.
- **Secondary / Ghost:** outline with hairline border in list rows; ghost for icon-only controls.

### Chips
- **Style:** pale tinted fill with a matching darker ink (green on mint, amber on cream, pink on blush, sky on ice), fully round, 12px text.
- **State:** static status only; interactive filters use the range control instead.

### Cards / Containers
- **Corner Style:** 32px outer, 16px inner.
- **Background:** white; chrome is white at 70% with 24px backdrop blur.
- **Shadow Strategy:** panel lift, see Elevation.
- **Border:** 1px black/5 ring; internal dividers 1px black/5.
- **Internal Padding:** 24px mobile, 32px desktop.

### Inputs / Fields
- **Style:** 32px tall, 10px radius, hairline border, transparent fill on white.
- **Focus:** border shifts to indigo plus a 3px indigo ring at 50%; caret is Studio Indigo.
- **Error / Disabled:** destructive ring at 20%; disabled drops to 50% opacity.

### Navigation
- **Rail:** 256px full-height ink rail (`#1c1b2e` → `#101014`) with a soft indigo/coral wash at the top. It is the only dark chrome in the product and the frame for the light dashboard.
- **Sections:** four 10px uppercase labels at white/55 with a 4px colour dot (indigo, sky, amber, gray); 30px rows at 13px with 22px icon tiles at white/7.
- **States:** hover is white/6; the active group is white/10 with white text; the active page is an indigo→fuchsia pill with white text and a soft shadow. Chevrons appear only on multi-item groups. Sub-items are 28px at white/60 under a white/10 hairline.
- **Focus:** 2px white/70 ring on the rail; the global indigo ring stays on light surfaces.
- **Mobile:** 288px dark sheet, same grammar; the light top bar is unchanged and the close control stays white on dark. The active group opens automatically.

### Today Band (signature)
The only saturated surface in the product: a compact iridescent mesh — indigo → violet → fuchsia → coral with violet, coral, pink, and a whisper of cyan blooming from the corners — plus a hairline white edge, a top sheen, and a fine soft-light grain. 32px radius, 40–48px vertical padding. The centered uppercase 619 FITNESS STUDIO wordmark uses a pearl-white gradient and a soft drop shadow. It carries one thing only: the page's h1, a branding band, not a content surface.

### Performance Rail
One white panel split into four hairline-divided columns, not four cards. Each column: a 36px pastel icon chip, an 11px uppercase label, a 24px tabular value, and a 12px note. The range control lives in the section header, not inside the rail.

## Do's and Don'ts

### Do:
- **Do** keep exactly one saturated gradient band per screen and let it mark "today".
- **Do** use tabular numerals for counts, money, and dates.
- **Do** keep non-hero surfaces white or silver, except the ink navigation rail; add colour as chips, dots, and strokes.
- **Do** keep the ink rail as the only dark chrome; its gradient appears only on the active nav pill.
- **Do** use 32px radii for panels and 999px for actions, filters, and status.
- **Do** preserve the 3px indigo focus ring on light surfaces and the 2px white/70 ring on the rail.
- **Do** keep chart ticks at Muted Ink (`#6e6e73`) or darker on white.

### Don't:
- **Don't** add a second gradient panel, a card grid, or a hard-edged chrome band.
- **Don't** put display type in labels, table heads, or nav groups.
- **Don't** use colour as the only carrier of meaning; pair it with a label or icon.
- **Don't** box every row — use hairlines and spacing first.
- **Don't** animate beyond 150–200ms state feedback in this Operate surface.
