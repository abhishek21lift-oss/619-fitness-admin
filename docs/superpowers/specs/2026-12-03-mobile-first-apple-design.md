# Mobile-first Apple redesign

Date: 2026-12-03
Status: awaiting approval
Direction chosen: C — full native feel
Scope chosen: shell + six pages (dashboard, members, payments, attendance, store, reports)

## Intent

The admin works on a phone at the front desk. Today it is a desktop table UI squeezed into a
column: a hamburger sheet, a gradient hero, boxy cards and horizontal tables. Make it feel like a
native iOS app — large titles, bottom tabs, inset grouped lists, segmented controls, 44px targets —
without breaking desktop or any existing route, permission or action.

## Goals

- One-handed navigation: five bottom tabs, no hamburger on mobile.
- iOS visual language: `#f2f2f7` ground, white inset groups, hairlines, SF system font, tint
  `#5e5ce6`, 10/16/22 radii.
- Lists replace tables below `md`; tables stay above `md`.
- System dark mode for the shell, login and the six pages.
- Spring-like press feedback and a scroll-collapsing large title.
- WCAG 2.2 AA, no horizontal scroll at 320px, safe-area insets.

## Non-goals

- No route, permission, API or data changes.
- No new dependencies.
- Desktop sidebar layout is unchanged apart from surface tokens.
- Reports detail pages and the other 16 modules keep their current content; they inherit tokens
  and the new shell chrome only.
- No PWA/offline work.

## Shell

- **Mobile header:** per-page large title (34px/41 bold, -0.4px) with a trailing avatar that opens
  More. On scroll past the title, a 44px blurred bar with the compact 17px title fades in over a
  hairline. Scroll state via one small `IntersectionObserver` hook; reduced motion respected.
- **Bottom tab bar:** 49px + `env(safe-area-inset-bottom)`, blurred white/dark surface, top
  hairline. Tabs: Dashboard `/dashboard`, Members `/members`, Payments `/billing`, Check-ins
  `/attendance`, More `/more`. Active icon+label use the tint; inactive `#8e8e93`; each target
  ≥44px. `aria-current="page"`.
- **More:** new `/more` page. iOS grouped list of every permitted destination from
  `navigation`, grouped by the existing sections, plus branch switcher, user card, sign out.
  Includes a search field filtering labels. This replaces the mobile sheet and the header brand.
- **Desktop:** existing dark rail and `md:` layout unchanged. The mobile tab bar, compact header
  and `/more` are `md:hidden` only; `/more` still renders on desktop with the normal shell.

## Pages

All six get a shared `PageHeader` (large title + subtitle + trailing actions) and iOS surfaces.

- **Dashboard:** remove the gradient hero. Title with date and greeting. Attention summary becomes
  an inset card. KPIs become a 2×2 inset group with hairline dividers, 28px metrics and tinted
  icon squares. Range becomes a segmented control. Charts keep their data but sit in flat white
  cards, shorter on mobile. Recent lists become grouped rows.
- **Members:** search field, status menu, grouped member rows (initials tile, name,
  phone/plan, status pill, chevron), 44px. Pagination becomes prev/next buttons + "1 of 5".
  Desktop table untouched.
- **Payments (billing):** mobile rows with amount trailing, member, method/date, status dot; a
  two-cell summary strip. Existing dialogs unchanged. Desktop table untouched.
- **Attendance:** grouped check-in rows with time trailing; date and type filters as compact
  controls. Desktop table untouched.
- **Store:** grouped store rows with icon, product count, status, actions in an overflow menu.
  Desktop cards kept.
- **Reports:** grouped register/analysis rows with title, one-line description, chevron. Desktop
  grid kept.
- **Login:** mobile polish only — brand mark, "Welcome back", 52px fields (16px text to stop iOS
  zoom), full-width primary button. Desktop split screen kept.

## Design tokens

Add to `globals.css` (light/dark pairs):

- ground `#f2f2f7` / `#000000`; surface `#ffffff` / `#1c1c1e`; elevated `#ffffff` / `#2c2c2e`
- label `#1d1d1f` / `#f5f5f7`; secondary `#8e8e93` / `#98989d`; separator `rgba(60,60,67,.29)`
  / `rgba(84,84,88,.65)`; fill `#e9e9eb` / `#2c2c2e`
- tint `#5e5ce6`, positive `#34c759`, warning `#ff9f0a`, negative `#ff3b30`
- type scale: large title 34/41, title2 22/28, headline 17/22 semibold, body 17/22,
  footnote 13/18, caption 11/13
- radii 10 / 16 / 22, ease `cubic-bezier(.32,.72,0,1)`, 220ms

Utilities: `.ios-group`, `.ios-row`, `.ios-segmented`, `.ios-tabbar`, `.ios-large-title`,
`.ios-search`. Existing gradients stay only on the desktop rail.

Dark mode follows the system via `@media (prefers-color-scheme: dark)` mapping the existing
`.dark` tokens, so untouched modules stay readable. Toaster theme follows the system.

## Motion and accessibility

- Press: rows and buttons scale to 0.97 for 120ms; tab icon lifts 1px on activation; large title
  fade/slide 8px; all under `prefers-reduced-motion: reduce`.
- 44×44 minimum targets; visible focus rings on dark and light; segmented control exposed as a
  radio group; tab bar landmark labelled; safe-area padding on header and tab bar.
- Text contrast ≥4.5:1; secondary text checked on both grounds.

## Verification

- `npm run build` in `frontend`.
- Playwright at 390×844: screenshot dashboard, members, payments, attendance, store, reports,
  more, login; complete login; check no horizontal scroll.
- 320px width overflow check and 1440px desktop sanity screenshot.
- Dark mode screenshots at 390px for the same pages.
- Keyboard pass on tab bar, segmented control and More search.
