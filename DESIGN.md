---
name: 619 Fitness Studio Admin
description: Frosted glass over a pastel aurora — a light-first operations workspace.
colors:
  primary: "#5b4df0"
  primary-dark: "#8b7bff"
  primary-gradient: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #9333ea 100%)"
  ink: "#17162a"
  ink-dark: "#f3f2ff"
  ink-muted: "#626077"
  ink-muted-dark: "#a9a6c4"
  ground: "#eef0fb"
  ground-dark: "#08070f"
  glass-fill: "rgb(255 255 255 / 0.56)"
  glass-fill-dark: "rgb(27 25 50 / 0.56)"
  glass-strong: "rgb(255 255 255 / 0.88)"
  glass-strong-dark: "rgb(24 22 44 / 0.94)"
  glass-border: "rgb(255 255 255 / 0.62)"
  glass-border-dark: "rgb(255 255 255 / 0.12)"
  aurora-violet: "rgb(129 110 255 / 0.42)"
  aurora-sky: "rgb(56 189 248 / 0.30)"
  aurora-peach: "rgb(251 113 133 / 0.24)"
  aurora-mint: "rgb(45 212 191 / 0.22)"
  collected: "#14b8a6"
  pending: "#f59e0b"
  attention: "#f43f5e"
  info: "#0ea5e9"
typography:
  family: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
  display:
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.03em"
  mobile-display:
    fontSize: "34px"
    fontWeight: 700
    lineHeight: "41px"
    letterSpacing: "-0.035em"
  headline:
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  metric:
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.03em"
    fontVariantNumeric: "tabular-nums"
  body:
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontSize: "0.6875rem"
    fontWeight: 600
    letterSpacing: "0.12em"
    textTransform: "uppercase"
rounded:
  control: "12px"
  group: "20px"
  panel: "24px"
  shell: "28px"
  hero: "28px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  glass-panel:
    backgroundColor: "{colors.glass-fill}"
    border: "1px solid {colors.glass-border}"
    rounded: "{rounded.panel}"
    blur: "22px saturate(175%)"
  glass-strong:
    backgroundColor: "{colors.glass-strong}"
    border: "1px solid {colors.glass-border}"
    rounded: "{rounded.panel}"
    blur: "28px saturate(175%)"
  glass-inset:
    backgroundColor: "rgb(255 255 255 / 0.52)"
    border: "1px solid {colors.glass-border}"
    rounded: "{rounded.control}"
    blur: "14px saturate(150%)"
  button-primary:
    backgroundImage: "{colors.primary-gradient}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    height: "32px"
  button-outline:
    backgroundColor: "rgb(255 255 255 / 0.35)"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    backdropBlur: "24px"
  sidebar-rail:
    backgroundColor: "rgb(16 14 36 / 0.78)"
    textColor: "#f7f6ff"
    rounded: "{rounded.shell}"
  tabbar:
    backgroundColor: "{colors.glass-strong}"
    border: "1px solid {colors.glass-border}"
    rounded: "24px"
    blur: "26px saturate(180%)"
---

# Design System: 619 Fitness Studio Admin

## Overview

**Creative North Star: "Liquid Daylight"**

The admin is still the front desk's morning brief, but drawn on a lit, living surface. A fixed pastel aurora — lavender, sky, peach, mint — sits behind the whole product. Every panel is a pane of frosted glass over that field: translucent white in light mode, ink-tinted in dark, with a hairline white edge and one soft top highlight. The result should feel like Glin UI / 21st.dev glass: soft, dimensional, calm, never neon.

This is a reskin, not a re-architecture. Routes, permissions, money flows, receipt printing and the information hierarchy stay exactly as they are. The visual layer is token-driven on top of the existing Tailwind 4 + shadcn/Radix components; no second component library is installed.

**Key Characteristics:**
- Light-first frosted glass over a pastel aurora field.
- Deep ink navigation rail as the one dark chrome, floating 12px off the viewport edge.
- Large soft radii: 24px panels, 28px shell/hero, 12px controls, pills for filters and status.
- Violet primary action gradient with white text that holds AA contrast.
- Functional colour arrives as chips, dots, icon tiles and chart strokes — not filled blocks.
- Tabular numerals for every count, amount and date.
- Glass degrades to opaque surfaces under reduced transparency and in print.

## Colors

### Primary
- **Studio Violet** (`{colors.primary}`): links, focus ring, active nav tile, brand gradient start; `{colors.primary-dark}` in dark mode.
- **Action Gradient** (`{colors.primary-gradient}`): the only filled primary button style. It ends on purple deep enough for AA white text.
- **Violet Glow** (`0 10px 24px -12px rgb(79 70 229 / 0.85)`): primary button and active nav lift.

### Signals
- **Collected Teal** (`{colors.collected}`): collected money.
- **Pending Amber** (`{colors.pending}`): outstanding balance, expiring memberships.
- **Attention Rose** (`{colors.attention}`): check-ins, overdue items, destructive emphasis.
- **Info Sky** (`{colors.info}`): active members, member-related counts.

Signals are always paired with a label or icon so colour is never the only carrier of meaning.

### Neutrals
- **Ink** (`{colors.ink}` / `{colors.ink-dark}`): headings and body.
- **Muted Ink** (`{colors.ink-muted}` / `{colors.ink-muted-dark}`): notes, table heads, chart ticks. Kept at ≥4.5:1 on glass.
- **Daylight Ground** (`{colors.ground}`): app background; `{colors.ground-dark}` for the ink ground.
- **Glass Border** (`{colors.glass-border}`): the 1px pane edge and table hairlines. Mapped to `border-glass-border` in Tailwind.

### Aurora Field
Four fixed radial washes on the body: violet top-left, sky top-right, peach bottom-right, mint bottom-left. They are the only large colour fields, and everything else floats above them.

**The Pane Rule.** Any content container is glass — `glass-panel`, `glass-strong` or `glass-inset`. Never stack an opaque card on glass.

**The One Gradient Rule.** Filled violet gradients belong to primary actions and the active nav item. Charts, badges and icons use the flat signal colours.

## Typography

**Font:** system UI sans (SF on Apple, Segoe UI on Windows, platform sans elsewhere). One family only.

### Hierarchy
- **Display** (600, 2rem, -0.03em): page titles; mobile uses 34px/41px bold with tighter tracking.
- **Headline** (600, 1.125rem): section titles.
- **Metric** (600, 1.75rem, tabular): KPI values.
- **Body** (400, 0.875rem, 1.5): rows and descriptions; secondary copy at 0.75rem.
- **Label** (600, 0.6875rem, 0.12em, uppercase): KPI labels, table heads, nav sections.

**The Tabular Rule.** Every count, amount, date and percentage uses tabular numerals.

## Layout

- **Desktop:** a floating 256px rail at `inset: 12px`, 28px radius; content offset `17.5rem`, capped at `max-w-6xl`, padded 32px.
- **Mobile:** full-width glass titlebar, content padded 16px, a floating pill tab bar 12px above the safe area. Main content reserves bottom space for it.
- **Dashboard order:** brand hero → 4-up KPI bento (2-up on mobile) → revenue/check-in charts (3/2) → today/attention card → recent lists.
- **Grouping:** grouped rows/sections use `.ios-group` (now glass); individual content uses `.glass-panel`.
- **Print:** chrome, rail and tab bar are hidden; all glass becomes white with grey borders.

## Elevation & Depth

Depth is physical glass, not drop-shadow cards:

1. **Pane edge:** 1px `--glass-border`.
2. **Top highlight:** `inset 0 1px 0 var(--glass-highlight)` simulates a lit bevel.
3. **Ambient lift:** `0 24px 60px -34px rgb(37 33 84 / 0.35)` light, deeper in dark.
4. **Blur:** 22px for panels, 28px for popovers/dialogs, 14px for inset fields, saturated 150–180%.

The rail and hero carry the deepest shadows because they float furthest above the aurora.

### Named Rules
**The Frosted Rule.** Blur always sits over something visible. If a surface cannot show the aurora through it, use a solid signal tint instead.

## Shapes

Panels 24px, shell and hero 28px, grouped containers 20px, controls 12px, avatars and status pills fully round. No sharp corners except chart axes and table rules.

## Components

### Buttons
- **Primary:** violet gradient, white text, 12px radius, inner top highlight, soft violet shadow. Hover brightens; active nudges 1px down.
- **Outline / Secondary:** translucent white glass with `backdrop-blur-xl`; dark mode drops to white/5–8.
- **Ghost:** transparent until hover, then white/45 in light and white/8 in dark.
- **Destructive:** rose tint at 10% with rose ink, never a solid red fill.
- **Focus:** 3px ring at 40% `--ring`.

### Inputs / Fields
- `glass-inset` fill, 12px radius, 36px tall, hairline glass border.
- Focus adds the ring; invalid uses the destructive border/ring.
- Selects and dropdowns share the trigger styling; their content is `glass-strong` with 16px radius.

### Cards / Panels
- `Card` is a 24px `glass-panel` with a glass footer.
- Reports and other linked cards lift 2px and brighten their fill on hover.
- Tables have no outer box of their own: uppercase 11px muted heads, hairline row rules, 12px cell padding.

### Dialogs / Sheets
- Overlay: ink at 35–45% with `backdrop-blur-md`.
- Content: `glass-strong`, 24px radius, 20px padding; sheets use the same pane with a 24px top radius on mobile.

### Navigation Rail
- Floating ink glass panel, 28px radius, violet bloom top-left and a faint rose bloom top-right.
- Section labels: 10px uppercase white/55 with a signal dot.
- Active page: violet gradient tile with white text and a violet glow; the active group opens automatically and scrolls into view.
- Mobile: the floating glass pill tab bar; active icon gets a soft violet pill behind it.

### Signature Surfaces
- **Brand hero:** the one saturated band — violet/fuchsia/mint mesh, white `619 FITNESS STUDIO` wordmark, hairline edge and top sheen.
- **KPI bento:** four separate glass tiles (not one divided strip); each has a pastel glass icon chip, uppercase label, tabular value and note.
- **Login:** deep ink glass story panel on the left, a frosted `Welcome back` card over an aurora bloom on the right.

## Do's and Don'ts

### Do
- **Do** render content on glass over the aurora, using the three glass utilities.
- **Do** keep the ink rail as the only dark chrome.
- **Do** use tabular numerals for money, counts and dates.
- **Do** pair every signal colour with a label or icon.
- **Do** keep panels at 24px and actions/status at pill radius.
- **Do** use semantic tokens (`--chart-*`, `--glass-*`, `muted-foreground`) rather than hex values in components.
- **Do** respect reduced transparency, reduced motion and print fallbacks.

### Don't
- **Don't** add a second component library or duplicate UI primitives.
- **Don't** put opaque white behind a glass panel.
- **Don't** use the violet gradient on large surfaces or multiple times per screen.
- **Don't** lower text below 12px on glass, or place muted ink over a strong signal tint.
- **Don't** change money flows, permissions, routes or receipt output in the name of design.
