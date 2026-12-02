# Dark Studio Sidebar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Replace the flat white sidebar with the approved dark ink rail, grouped into four labelled sections, without changing any route, permission, or mobile behaviour.

**Architecture:** Navigation data gains a `section` field and a `navSections` order table. The shell renders the same groups through one row grammar, with section headings and the active page as a gradient pill. The dark surface is two CSS classes plus utility classes in `app-shell.tsx`; the mobile top bar stays light.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind CSS v4, Radix Sheet/Select, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-02-sidebar-redesign-design.md`

## Global Constraints

- No route, permission, branch, sign-out, or mobile-sheet behaviour changes.
- No new dependencies.
- WCAG 2.2 AA: 30px rows, visible white focus ring, `aria-current`, `aria-expanded`.
- The dark rail is the only dark chrome; the dashboard hero remains the only saturated band.
- Do not commit or push until the user asks.
- This repo has no frontend test runner (`npm test` is a stub). Task checks are `npm run typecheck`, `npm run lint`, and the final visual + axe pass; do not add a test framework for a styling change.

## Review Focus

- A group reduced to one visible item by permissions must render as a direct row, not an empty expander.
- An active sub-item must show the pill and its parent must show the active-group wash.
- Long labels ("Payroll & expenses", "Community & wallet") must truncate, never wrap or widen the rail.
- The mobile sheet close control must stay visible and focusable on the dark surface.
- The branch switcher's popover is portaled and stays light; only its trigger goes dark.

---

### Task 1: Navigation section data

**Files:**
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces: `type NavSection = "daily" | "team" | "growth" | "system"`; `NavGroup.section: NavSection`; `navSections: { id: NavSection; label: string; dot: string }[]` in order Daily, Team & operations, Growth, System.

- [x] **Step 1: Add the section type and order table**

```ts
export type NavSection = "daily" | "team" | "growth" | "system";

export const navSections: { id: NavSection; label: string; dot: string }[] = [
  { id: "daily", label: "Daily", dot: "#5e5ce6" },
  { id: "team", label: "Team & operations", dot: "#0a84ff" },
  { id: "growth", label: "Growth", dot: "#ff9f0a" },
  { id: "system", label: "System", dot: "#8e8e93" }
];
```

- [x] **Step 2: Add `section` to every group**

Daily: Dashboard, Members, Enquiries, Memberships, Billing, Attendance, Classes, Appointments.
Team: Notifications, Staff, Trainer content, Facility, Payroll & expenses, Multi-branch.
Growth: App content, Community & wallet, Store & e-commerce, Biometrics, SMS & email.
System: Reports, Settings, Help.

- [x] **Step 3: Check**

Run: `cd frontend && npm run typecheck`
Expected: PASS (the slug page only reads `items`).

---

### Task 2: Dark rail surface

**Files:**
- Modify: `frontend/src/app/globals.css:131-146`

**Interfaces:**
- Produces: `.sidebar-rail` background-image class; `.sidebar-scroll` scrollbar recoloured for dark surfaces.

- [x] **Step 1: Add the rail background**

```css
.sidebar-rail {
  background-image:
    radial-gradient(120% 90% at 0% 0%, rgb(94 92 230 / 0.3), transparent 62%),
    radial-gradient(90% 70% at 100% 0%, rgb(224 30 90 / 0.14), transparent 60%),
    linear-gradient(180deg, #1c1b2e 0%, #15151b 48%, #101014 100%);
}
```

- [x] **Step 2: Recolour the shared scrollbar**

Set `scrollbar-color` and the thumb to `rgb(255 255 255 / 0.22)`. `.sidebar-scroll` is only used by the desktop rail and the mobile sheet.

- [x] **Step 3: Check**

Run: `cd frontend && npm run lint`
Expected: PASS.

---

### Task 3: Shell markup

**Files:**
- Modify: `frontend/src/components/app-shell.tsx`

**Interfaces:**
- Consumes: `navSections` and `NavGroup.section` from Task 1; `.sidebar-rail` from Task 2.

- [x] **Step 1: Recolour `Brand` with a `dark` prop**

`Brand({ dark = false })`: logo gets `rounded-lg bg-white p-1` when dark; name `text-white`; subtitle `text-white/50`. Light usage keeps `text-foreground` / `text-muted-foreground`. Desktop rail and sheet pass `dark`; the mobile top bar does not.

- [x] **Step 2: Rewrite `Navigation`**

Build `visible` groups by filtering items with `can(user, item.permission)`, dropping empty groups. Render `navSections` in order, skipping empty sections. Each section: 10px uppercase `text-white/55` label with a 4px dot (`section.dot`) and `px-2 pb-1 pt-3`.

One row grammar for all groups:
- Row: `flex h-[30px] w-full items-center gap-2.5 rounded-[9px] px-2 text-[13px] font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70`.
- Icon tile: `flex size-[22px] shrink-0 items-center justify-center rounded-[7px] bg-white/[0.07] text-white/60`; icon `size-3.5`.
- Label: `flex-1 truncate text-left`.
- Active group: `bg-white/10 text-white`; tile `bg-white/[0.16] text-white`.
- Active page: `bg-gradient-to-r from-[#5e5ce6] to-[#8b2fd6] text-white shadow-[0_4px_14px_-5px_rgba(139,47,214,0.7)]`; tile `bg-white/[0.16] text-white`.
- One visible item: direct `Link` to that item using the group label, no chevron.
- Multiple: `button` with `aria-expanded`/`aria-controls` and a `ChevronRight` (`size-3 text-white/35`, rotate 90 when open); panel `hidden={!open}` with sub-list `ml-[18px] space-y-0.5 border-l border-white/10 py-0.5 pl-2.5`.
- Sub-row: `flex h-7 items-center rounded-[7px] px-2 text-xs text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:...`; active gets the same gradient pill plus `font-medium text-white`.
- Keep `key={pathname}` on `Navigation` so the active group reopens on navigation.

- [x] **Step 3: Darken the rail and sheet**

Desktop aside: `sidebar-rail bg-[#101014] text-white border-r border-white/5 p-4`; keep `w-64`, `fixed`, `md:flex`, `print:hidden`.
Mobile `SheetContent`: `sidebar-rail w-72 bg-[#101014] p-4 text-white` plus close-button overrides `[&_[data-slot=sheet-close]]:text-white/60 [&_[data-slot=sheet-close]]:hover:bg-white/10 [&_[data-slot=sheet-close]]:hover:text-white [&_[data-slot=sheet-close]]:focus-visible:ring-white/70`. Top bar unchanged.

- [x] **Step 4: Darken `BranchSwitcher` and `UserBlock`**

Branch label `text-white/55`; trigger `border-white/15 bg-white/8 text-white/80 hover:bg-white/10 focus-visible:ring-white/70` (popover stays light). User block: `border-t border-white/10 pt-4`; user card `rounded-xl border border-white/10 bg-white/[0.06] p-2.5`; name `text-white`, role `text-white/50`; sign-out `text-white/60 hover:bg-white/10 hover:text-white focus-visible:ring-white/70`. Avatar gradient unchanged.

- [x] **Step 5: Check**

Run: `cd frontend && npm run typecheck && npm run lint`
Expected: PASS, 0 errors.

---

### Task 4: Design documentation

**Files:**
- Modify: `DESIGN.md` (Navigation section, `nav-item-active` token, Do's)
- Modify: `.impeccable/surfaces/dashboard.md` (pinned exception)
- Modify: `.impeccable/design.json` (Navigation Item snippet)

- [x] **Step 1: Rewrite `DESIGN.md` Navigation**

Document: 256px ink rail, four sections with dots, 30px rows, active group white/10, active page indigo→fuchsia pill, white focus ring, dark mobile sheet with light top bar. Add a Do: keep the rail as the only dark chrome and the gradient only on the active pill. Update `nav-item-active` to `backgroundColor: "#5e5ce6"`, `textColor: "{colors.surface}"`, `rounded: "10px"`, `padding: "0 8px"`.

- [x] **Step 2: Record the exception in the dashboard brief**

Append: the shared sidebar is a dark ink rail by user choice; it is the frame, not a second hero, so keep it low-chroma and reserve its gradient for the single active pill.

- [x] **Step 3: Update the `Navigation Item` snippet in `.impeccable/design.json`**

Replace its HTML/CSS with the dark rail row and active pill; keep `refersTo: "nav-item-active"`. Validate JSON with `python3 -m json.tool .impeccable/design.json > /dev/null`.

---

### Task 5: Build and verify

**Files:**
- Rebuild: Docker `web` image.

- [x] **Step 1: Rebuild and restart**

From `deploy/`: `docker compose -f compose.prod.yml --env-file .env build web && docker compose -f compose.prod.yml --env-file .env up -d web`.

- [x] **Step 2: Capture**

Desktop 1440×900: dashboard, members (Billing → Payments active), a long-label group. Mobile 390×844: dashboard, nav sheet open. Confirm: four section labels, no wrapping, active pill, close button visible, branch trigger dark.

- [x] **Step 3: Axe**

Run the existing axe check on dashboard and members, desktop and mobile, plus the open sheet. Expected: 0 violations at WCAG 2.2 AA. Manually confirm the white focus ring is visible on rail links and the sheet close button.

- [x] **Step 4: Smoke**

Confirm login, navigation to Billing → Payments, branch switcher (if multiple branches), and sign-out still work; no failed network requests.

- [x] **Step 5: Report**

Leave changes uncommitted. Report the plan path, verification results, and any visual deltas from the mockup.
