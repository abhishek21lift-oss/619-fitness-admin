# Sidebar redesign — dark studio rail

Date: 2026-12-02
Status: approved and implemented 2026-12-02

## Intent

The sidebar is a plain white rail with 22 equal-weight uppercase groups. It feels flat next to the gradient dashboard and takes too long to scan. The user picked the dark studio rail (option C) from three visual directions.

## Goals

- Give the shell a distinct, premium identity that frames the light dashboard.
- Make 22 destinations scannable with four labelled sections and one consistent hierarchy.
- Preserve every route, permission, branch, and mobile behaviour.
- Meet WCAG 2.2 AA.

## Non-goals

- No route, permission, or navigation-data changes beyond a section label.
- No search, favourites, or collapsible sections.
- No change to the light mobile top bar; only the mobile sheet becomes dark.
- No new dependencies.

## Approaches considered

- **A — edge-to-edge glass rail:** coherent and lowest risk, but still close to the current look.
- **B — floating glass panel:** premium and more dramatic, slightly less content width.
- **C — dark studio rail (chosen):** strongest contrast and identity. The risk is competing with the hero; keep the dark surface low-chroma and reserve the gradient for the active pill.

## Design

- **Rail:** fixed 256px, full height. Background `linear-gradient(180deg, #1c1b2e 0%, #15151b 48%, #101014 100%)`, 1px white/6 right border, soft indigo/coral radial wash behind the brand.
- **Brand:** white logo tile (32px, 8px radius), white name, white/50 subtitle.
- **Sections:** Daily (Dashboard, Members, Enquiries, Memberships, Billing, Attendance, Classes, Appointments), Team & operations (Notifications, Staff, Trainer content, Facility, Payroll & expenses, Multi-branch), Growth (App content, Community & wallet, Store & e-commerce, Biometrics, SMS & email), System (Reports, Settings, Help). 10px uppercase labels at white/55 with a 4px coloured dot: indigo, sky, amber, gray.
- **Rows:** 30px tall, 13px text at white/70, 26px icon tile at white/7, chevron only on multi-item groups. Hover white/6.
- **Active group:** white/10 background, white text, icon tile white/16. **Active page:** indigo→fuchsia gradient pill with white text and a soft shadow. Single-item active groups use the same pill. The active group auto-opens; clicking toggles it.
- **Sub-items:** 28px, 12px at white/60, indented under a white/10 hairline; the active sub-item gets the gradient pill.
- **Bottom:** user card at white/6 with a white/8 border; gradient avatar; name white, role white/50, sign-out white/50. The branch trigger goes dark (white/8, white/10 border) when multiple branches exist.
- **Mobile:** the sheet uses the same dark rail; the top bar stays light. The sheet close control must stay visible.
- **Focus:** 2px white/70 ring on rail controls; the global indigo ring stays for light surfaces.
- **Scroll:** thin white/22 scrollbar; the user card stays pinned.
- **Motion:** colour transitions only, 150ms; chevron rotation 150ms.

## Accessibility

- Contrast on `#17171c`: white/70 ≈ 8.6:1, white/55 ≈ 5.3:1, white on the gradient pill ≈ 5.1–6.0:1.
- Rows are 30px tall and full width, above the 24px target minimum.
- Focus is visible on every control; `aria-current` and `aria-expanded` stay intact; section labels are non-interactive.
- Axe scan on dashboard and members, desktop and mobile.

## Files

- `frontend/src/lib/navigation.ts` — section field on each group.
- `frontend/src/components/app-shell.tsx` — sections, dark rail, brand tone, user block, mobile sheet.
- `frontend/src/app/globals.css` — rail background and scrollbar.
- `DESIGN.md` and `.impeccable/design.json` — document the rail.
- `.impeccable/surfaces/dashboard.md` — record the pinned exception to the white-chrome direction.

## Verification

- `tsc --noEmit` and ESLint pass.
- Rebuild the Docker web image; capture dashboard and members at desktop and mobile, plus the nav sheet.
- Axe WCAG 2.2 AA reports 0 violations; no failed requests.

## Risks

- The dark rail is a second visual world; the dashboard hero must remain the only saturated band.
- Long labels ("Payroll & expenses", "Community & wallet") must truncate, not wrap.
- The dark mobile sheet must keep its close button and focus ring visible.
