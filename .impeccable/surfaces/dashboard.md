---
version: 1
slug: "dashboard"
primary_target: "dashboard"
related_targets: ["app-shell"]
---

# Dashboard surface brief

- Scope: `/dashboard` content plus the shared app shell (sidebar, mobile top bar). Other page content stays as-is.
- Mode: Operate.
- Audience: owner and front desk, daylight at the studio, desktop browser; owner checks the day before opening the floor.
- Job: answer "what needs me now?" first, then "how did we do?"; keep every existing control and data source working.
- Constraints: WCAG 2.2 AA, current API/data shapes, no new routes or dependencies, rehearsal stack must still pass smoke.
- Chosen direction: premium, colourful, Apple-grade light dashboard. User-pinned words: "premium colourful apple style version". Light + vibrant colour confirmed; dashboard + shell confirmed.

## Direction contract

THESIS: The front desk's morning brief as one sunlit surface — attention first, routine counts second. It refuses the six identical KPI cards that opened the old dashboard.

OWN-WORLD: Apple-grade light admin. Warm silver ground `#f5f5f7`, translucent white panels, 24–32px radii, system SF-style sans, hairline separators. Palette roles: indigo revenue, coral attention and check-ins, amber pending, green collected, sky blue members. One saturated full-colour hero band; every other field stays calm.

STORY: The owner arrives, reads the day's five attention counts and the briefing action, then the performance rail, trends, and the front-desk lists. The page answers "what needs me now?" before "how did we do?".

FIRST VIEWPORT: A full-width indigo→fuchsia→coral "Today" band: date, greeting, five attention counts as translucent pills, and the Generate briefing action. Below it, a single white performance rail with four colour-coded columns; the revenue and check-in charts begin at the fold.

FORM: pinned direction, no roll; the user named the world and the surface. seed: none (pinned) — "premium colourful apple style version", dashboard + shell, light + vibrant colour.

PINNED EXCEPTION (2026-12-02): the shared sidebar is a dark ink rail, chosen by the user from three visual directions. It is the frame, not a second hero: keep the rail low-chroma and reserve its indigo→fuchsia gradient for the single active pill.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
