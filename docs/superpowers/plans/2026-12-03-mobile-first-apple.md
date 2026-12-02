# Mobile-first Apple Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the admin into a native-feeling iOS app on phones — bottom tabs, large titles, inset grouped lists, segmented controls, system dark mode — for the shell plus dashboard, members, payments, attendance, store and reports.

**Architecture:** New `components/ios/*` primitives carry the mobile chrome and row/list patterns. `PageHeader` owns the large title and the compact scroll bar. `TabBar` replaces the mobile hamburger sheet. Each page keeps its desktop table/card layout behind `md:` and renders an iOS list below `md`, sharing the same query state so no data or actions are duplicated. Tokens live in `globals.css`; dark mode follows `prefers-color-scheme`.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind CSS 4, Recharts, Radix/shadcn, lucide-react, TanStack Query.

**Spec:** `docs/superpowers/specs/2026-12-03-mobile-first-apple-design.md`

## Global Constraints

- All existing routes, permissions, API calls and mutations stay unchanged.
- Desktop `md:` layout keeps the dark sidebar and tables; no desktop redesign.
- No new dependencies.
- Breakpoint: mobile `< 768px` (`md`), test at 320px and 390px; desktop at 1440px.
- Tokens (light): ground `#f2f2f7`, surface `#fff`, label `#1d1d1f`, secondary `#8e8e93`, separator `rgb(60 60 67 / .29)`, fill `#e9e9eb`, tint `#5e5ce6`.
- Tokens (dark): ground `#000`, surface `#1c1c1e`, elevated `#2c2c2e`, label `#f5f5f7`, secondary `#98989d`, separator `rgb(84 84 88 / .65)`.
- Interactive targets ≥44×44 on mobile; safe-area padding via `env(safe-area-inset-bottom)`.
- Respect `prefers-reduced-motion: reduce`.
- `npm run typecheck` and `npm run build` must pass before each milestone commit.
- Do not mutate production records during verification (no check-outs, no member/store creation).

## Review Focus

- Bottom tab bar or fixed tight header covering the last list row at 390/320 — verify by scrolling to the bottom of members and payments (Tasks 4, 6, 7).
- Dark mode turning untouched modules unreadable because of hard-coded white/black classes — spot-check `/classes` and `/settings` in dark at the end (Tasks 1, 12).
- Long names, store names and amounts overflowing at 320px — verify with the longest real rows on members, payments, store (Tasks 6, 7, 9).
- Permission filtering in More leaking hidden destinations — the list must use `can(user, item.permission)` exactly like the sidebar (Task 3).
- Scroll-collapse header flicker or permanently visible compact bar on short pages — verify More, reports and a filtered empty members list (Tasks 3, 10).

---

### Task 1: iOS tokens, dark mode, viewport, toaster

**Files:**
- Modify: `frontend/src/app/globals.css`
- Modify: `frontend/src/app/layout.tsx`
- Modify: `frontend/src/components/providers.tsx`

**Interfaces:**
- Produces CSS vars: `--ios-ground`, `--ios-surface`, `--ios-elevated`, `--ios-label`, `--ios-secondary`, `--ios-separator`, `--ios-fill`, `--ios-tint`, `--ios-bar`, `--ios-ease`.
- Produces classes: `.ios-group`, `.ios-row`, `.ios-segmented`, `.ios-tabbar`, `.ios-titlebar`, `.ios-search`.

- [ ] **Step 1: Add tokens, utilities and dark mapping in `globals.css`**

Add the light token block after the existing `:root` block, the dark override inside `@media (prefers-color-scheme: dark)`, and these rules:

```css
:root {
  --ios-ground: #f2f2f7;
  --ios-surface: #ffffff;
  --ios-elevated: #ffffff;
  --ios-label: #1d1d1f;
  --ios-secondary: #8e8e93;
  --ios-separator: rgb(60 60 67 / 0.29);
  --ios-fill: #e9e9eb;
  --ios-tint: #5e5ce6;
  --ios-bar: rgb(249 249 249 / 0.82);
  --ios-ease: cubic-bezier(0.32, 0.72, 0, 1);
  --dash-ground: var(--ios-ground);
  --dash-ink: var(--ios-label);
}
```

The dark media block must also repeat the existing `.dark` theme variables (`--background`, `--foreground`, `--card`, `--card-foreground`, `--popover`, `--muted-foreground`, `--border`, `--input`, `--ring`, `--sidebar*`, `--chart*`) so shadcn components follow the system. Set `--dash-ground: #000`, `--dash-ink: #f5f5f7` there.

Utilities:

```css
.ios-group { background: var(--ios-surface); border-radius: 16px; overflow: hidden; }
.ios-row { position: relative; display: flex; min-height: 44px; align-items: center; gap: 12px; padding: 10px 16px; color: var(--ios-label); }
.ios-row:active { background: var(--ios-fill); }
.ios-search { height: 44px; border: 0; border-radius: 10px; background: var(--ios-fill); color: var(--ios-label); padding-left: 34px; font-size: 17px; }
.ios-segmented { display: flex; gap: 2px; padding: 2px; border-radius: 10px; background: var(--ios-fill); }
.ios-segmented label { flex: 1; }
.ios-segmented span { display: flex; min-height: 32px; align-items: center; justify-content: center; border-radius: 8px; font-size: 13px; font-weight: 500; color: var(--ios-label); transition: background 180ms var(--ios-ease), box-shadow 180ms var(--ios-ease); }
.ios-segmented input:checked + span { background: var(--ios-surface); box-shadow: 0 1px 3px rgb(0 0 0 / 0.12); }
.ios-segmented input:focus-visible + span { outline: 2px solid var(--ios-tint); outline-offset: 2px; }
.ios-tabbar { position: fixed; inset-inline: 0; bottom: 0; z-index: 40; padding-bottom: env(safe-area-inset-bottom); background: var(--ios-bar); backdrop-filter: blur(20px); border-top: 1px solid var(--ios-separator); }
.ios-titlebar { background: var(--ios-bar); backdrop-filter: blur(20px); border-bottom: 1px solid var(--ios-separator); }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
```

Replace `.dashboard-panel { background: #fff; ... }` with `background: var(--ios-surface);` and a single soft shadow. Delete the `.dashboard-hero`, `.dashboard-hero::before`, `.dashboard-hero::after`, `.dashboard-hero h1` and the forced-colors block; they are dead after Task 5. Add `body { -webkit-tap-highlight-color: transparent; }`.

- [ ] **Step 2: Add the viewport export in `layout.tsx`**

```ts
import type { Metadata, Viewport } from "next";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" }
  ]
};
```

- [ ] **Step 3: Follow the system in the toaster**

In `providers.tsx`, set `theme="system"` on `<Toaster>` and remove the hard-coded `style` object and the now-unused `CSSProperties` import.

- [ ] **Step 4: Verify**

Run: `cd frontend && npm run typecheck && npm run build`
Expected: both exit 0.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/globals.css frontend/src/app/layout.tsx frontend/src/components/providers.tsx
git commit -m "feat(web): add iOS design tokens and system dark mode"
```

---

### Task 2: iOS primitives — PageHeader, TabBar, ListRow, SegmentedControl

**Files:**
- Create: `frontend/src/components/ios/page-header.tsx`
- Create: `frontend/src/components/ios/tab-bar.tsx`
- Create: `frontend/src/components/ios/list-row.tsx`
- Create: `frontend/src/components/ios/segmented-control.tsx`

**Interfaces:**
- `PageHeader({ title, subtitle, actions, showAvatar = true }: { title: string; subtitle?: string; actions?: React.ReactNode; showAvatar?: boolean })` — client component; renders a large title row with an avatar link to `/more`, an optional subtitle/actions, and a fixed 44px compact bar (`md:hidden`) that fades in after a 1px sentinel leaves the viewport.
- `TabBar()` — client component; no props. Five fixed tabs: Dashboard `/dashboard`, Members `/members`, Payments `/billing`, Check-ins `/attendance`, More `/more`.
- `ListSection({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode })`.
- `ListEmpty({ children }: { children: React.ReactNode })` — 44px+ centered secondary text row inside a group.
- `ListRow({ title, subtitle, leading, trailing, href, onClick, chevron, className }: { title: React.ReactNode; subtitle?: React.ReactNode; leading?: React.ReactNode; trailing?: React.ReactNode; href?: string; onClick?: () => void; chevron?: boolean; className?: string })` — renders a `div.ios-row`; if `href` is set, an absolutely positioned `<Link>` overlays the row and `trailing` gets `relative z-10` so nested buttons still work. Chevron defaults to `true` when `href` is set.
- `SegmentedControl({ options, value, onChange, label }: { options: { value: string; label: string }[]; value: string; onChange: (value: string) => void; label: string })` — native radios inside `fieldset.ios-segmented`, unique name via `useId`.

- [ ] **Step 1: Implement `ListRow` and `ListSection`**

Use `next/link`, `lucide-react`'s `ChevronRight`, and `cn`. Section header: `px-4 pb-1.5 text-[13px] font-normal uppercase tracking-[0.02em] text-[var(--ios-secondary)]`, with an optional trailing action. The group uses `divide-y divide-[var(--ios-separator)]` on `.ios-group`.

- [ ] **Step 2: Implement `SegmentedControl`**

Each option:

```tsx
<label key={option.value}>
  <input
    type="radio"
    name={name}
    value={option.value}
    checked={value === option.value}
    onChange={() => onChange(option.value)}
    className="sr-only"
  />
  <span>{option.label}</span>
</label>
```

- [ ] **Step 3: Implement `PageHeader`**

Client component with `usePathname`, `useSession`, `IntersectionObserver` and `useState`. Structure:

```tsx
const [compact, setCompact] = useState(false);
useEffect(() => {
  const node = sentinel.current;
  if (!node) return;
  const observer = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting));
  observer.observe(node);
  return () => observer.disconnect();
}, []);
```

Mobile large title: `text-[34px] leading-[41px] font-bold tracking-[-0.02em]`; subtitle `text-[13px] text-[var(--ios-secondary)]`; actions row below on mobile, inline right on `md`. Avatar: 40px circle with the user's first initial, link to `/more`, `aria-label="Open more"`, hidden in both the large-title row and the compact bar when `showAvatar === false`. The fixed bar: `fixed inset-x-0 top-0 z-40 h-11 md:hidden`, `transition duration-200`, `opacity-0 -translate-y-2 pointer-events-none` when not compact; centered 17px semibold title and 32px avatar on the right. Put the sentinel immediately after the header block. Desktop title stays `md:text-2xl md:font-semibold md:tracking-tight`.

- [ ] **Step 4: Implement `TabBar`**

`usePathname`; `isActive` = exact or startsWith(`${href}/`). Container `ios-tabbar md:hidden print:hidden`; inner grid of five equal columns, each `<Link>` `flex min-h-[49px] flex-col items-center justify-center gap-0.5` with 22px icon and 10px label. Active `text-[var(--ios-tint)]`, inactive `text-[var(--ios-secondary)]`; `aria-current={active ? "page" : undefined}`; `<nav aria-label="Primary">`. More is active for `/more`.

- [ ] **Step 5: Verify and commit**

Run: `cd frontend && npm run typecheck && npm run build`
Expected: exit 0.

```bash
git add frontend/src/components/ios
git commit -m "feat(web): add iOS shell primitives"
```

---

### Task 3: More page, shared branch switcher, visible navigation helper

**Files:**
- Create: `frontend/src/app/(app)/more/page.tsx`
- Create: `frontend/src/components/more/more-screen.tsx`
- Create: `frontend/src/components/branch-switcher.tsx`
- Create: `frontend/src/lib/use-logout.ts`
- Modify: `frontend/src/lib/navigation.ts`
- Modify: `frontend/src/components/app-shell.tsx`

**Interfaces:**
- `visibleNavigation(user: User | null): NavGroup[]` — same filtering the sidebar does today, exported from `navigation.ts`.
- `BranchSwitcher({ tone = "light" }: { tone?: "light" | "dark" })` — returns `null` when the user has fewer than two branches; writes the branch cookie and reloads.
- `useLogout(): { logout: () => void; isPending: boolean }` — clears the branch cookie, calls `/auth/logout`, clears the query cache and routes to `/login`.
- `MoreScreen()` — client component; `PageHeader title="More" showAvatar={false}`, search input, all permitted groups by section, branch, account and sign out.

- [ ] **Step 1: Add `visibleNavigation` to `navigation.ts`**

```ts
import { can } from "./permissions";
import type { User } from "./types";

export function visibleNavigation(user: User | null): NavGroup[] {
  return navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || can(user, item.permission))
    }))
    .filter((group) => group.items.length > 0);
}
```

- [ ] **Step 2: Extract `BranchSwitcher` and `useLogout`**

Move the branch logic from `app-shell.tsx` into `branch-switcher.tsx`. Light tone uses `ios-search`-like sizes and `var(--ios-surface)`; dark tone keeps the current white-on-dark classes. Move the logout mutation into `use-logout.ts`.

- [ ] **Step 3: Build `MoreScreen`**

`const groups = visibleNavigation(user)`; `const q = query.trim().toLowerCase()`; filter items by `label.toLowerCase().includes(q)` then drop empty groups. Render `PageHeader`, an `ios-search` input with `Search` icon and `aria-label="Search menu"`, then each `navSections` block using `ListSection` + `ListRow` (label, chevron, section label as the section header). Below: `BranchSwitcher`, account row (initial avatar, name, role), and a destructive `Sign out` row calling `logout`. Match the sidebar's section order via `navSections`.

- [ ] **Step 4: Add the route**

`frontend/src/app/(app)/more/page.tsx`:

```tsx
import { MoreScreen } from "@/components/more/more-screen";

export default function MorePage() {
  return <MoreScreen />;
}
```

- [ ] **Step 5: Update `app-shell.tsx` to consume the extracted pieces**

Replace the internal `BranchSwitcher` and logout mutation with the new imports; keep the dark sidebar rendering identical.

- [ ] **Step 6: Verify**

Run: `cd frontend && npm run typecheck`

Start dev: `cd frontend && API_ORIGIN=https://six19-fitness-api.onrender.com NEXT_PUBLIC_REALTIME_ENABLED=false npm run dev`

Use Playwright at 390×844: log in with `owner@619fitness.local` / `PmYjpBDwnkDmUOtLca0P`, open `/more`. Expected: sections Daily/Team/Growth/System, search filters labels, sign out returns to `/login`, no horizontal scroll. At 1440×900 `/more` renders inside the desktop shell.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/app/\(app\)/more frontend/src/components/more frontend/src/components/branch-switcher.tsx frontend/src/lib/use-logout.ts frontend/src/lib/navigation.ts frontend/src/components/app-shell.tsx
git commit -m "feat(web): add the More screen and shared account controls"
```

---

### Task 4: Shell integration — tab bar, compact header spacing, no hamburger

**Files:**
- Modify: `frontend/src/components/app-shell.tsx`

**Interfaces:**
- Consumes `TabBar`, `BranchSwitcher`, `useLogout`.

- [ ] **Step 1: Remove the mobile header and sheet**

Delete the `<header>` block with `Sheet`, `SheetTrigger`, `Menu`, the mobile `Brand` usage, and their imports (`Sheet*`, `Menu`, `Brand` if desktop still needs it — keep `Brand` dark for the sidebar). The desktop `<aside>` stays byte-identical apart from imports.

- [ ] **Step 2: Add the tab bar and content padding**

Render `<TabBar />` after the content wrapper. Mobile `main`:

```tsx
<main className="mx-auto w-full max-w-6xl px-4 pt-2 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:p-8 md:pb-8 print:max-w-none print:p-0">
```

- [ ] **Step 3: Verify**

At 390×844: `/dashboard` shows no hamburger, five tabs with Payments active on `/billing` and Check-ins on `/attendance`, More opens `/more`, last row of `/members` is reachable above the bar. At 1440×900: dark sidebar present, no tab bar. Toggle system dark: tab bar and ground switch. Check `prefers-reduced-motion` emulation: no transitions.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/app-shell.tsx
git commit -m "feat(web): replace the mobile drawer with iOS bottom tabs"
```

---

### Task 5: Dashboard — remove hero, grouped KPIs, segmented range, native lists

**Files:**
- Modify: `frontend/src/components/dashboard/dashboard-client.tsx`
- Modify: `frontend/src/components/dashboard/ai-today-card.tsx`
- Modify: `frontend/src/components/dashboard/stats-cards.tsx`
- Modify: `frontend/src/components/dashboard/recent-lists.tsx`
- Modify: `frontend/src/components/dashboard/revenue-chart.tsx`
- Modify: `frontend/src/components/dashboard/checkins-chart.tsx`

**Interfaces:**
- Consumes `PageHeader`, `SegmentedControl`, `ListSection`, `ListRow`.
- No prop or API changes.

- [ ] **Step 1: Add the page header and remove the hero**

In `DashboardClient`, render `<PageHeader title="Dashboard" subtitle={rangeLabel} />` before the `aiToday` conditional, and pass `{errorBanner}{content}` to `AiTodayCard` exactly as today. Delete the entire hero `<section>` and its blur divs from `AiTodayCard`; keep the attention/task content and the `AiDraftDialog`. No other prop or child-order change.

- [ ] **Step 2: Make the range control an iOS segmented control**

Replace the custom button group in `PerformanceRail` with `<SegmentedControl label="Date range" ... />`. Section heading becomes `text-[17px] font-semibold tracking-[-0.01em]`.

- [ ] **Step 3: Restyle `StatsCards`**

One `.ios-group` with `grid grid-cols-2 gap-px bg-[var(--ios-separator)] md:grid-cols-4`; each cell `bg-[var(--ios-surface)] px-4 py-4 md:px-5 md:py-5`. Metric `text-[28px] leading-none font-semibold tracking-[-0.03em]`; label `text-[11px] uppercase tracking-[0.12em] text-[var(--ios-secondary)]`; note `text-xs text-[var(--ios-secondary)]`. Keep the tinted icon chips.

- [ ] **Step 4: Restyle charts**

`Card` classes: `dashboard-panel gap-0 rounded-[22px] py-0 ring-0 md:rounded-[2rem]`; content `h-52 md:h-64`. Replace hard-coded chart colors with CSS vars: grid `var(--ios-separator)`, ticks `var(--ios-secondary)`, tooltip background `var(--ios-elevated)`, color `var(--ios-label)`, border `1px solid var(--ios-separator)`. Keep the indigo area and the coral/amber bars.

- [ ] **Step 5: Add mobile rows to `RecentLists`**

Keep the existing tables inside `<div className="hidden md:block">`. Add a `<div className="space-y-5 md:hidden">` with three `ListSection`s: Expiring (`name` / `plan · ends date`), Follow-ups (`name` / `phone · due date`), Recent payments (`member` / `date · mode`, trailing amount). Use `ListRow href` to the member or receipt. Preserve the empty messages.

- [ ] **Step 6: Restyle the attention section**

Use `.ios-group` for buckets and tasks; rows min 44px; `Draft message` button min 44px; headings 17px. Replace `border-black/5` with `border-[var(--ios-separator)]`.

- [ ] **Step 7: Verify**

390×844: no gradient hero; title "Dashboard"; KPI grid 2×2; segmented range switches and the subtitle updates; charts fit; attention rows tappable; bottom of page clears the tab bar. 320px: no horizontal scroll. Dark mode: surfaces and chart text readable. 1440: two-column charts, four-column KPIs.

- [ ] **Step 8: Commit**

```bash
git add frontend/src/components/dashboard
git commit -m "feat(web): redesign the dashboard as a native mobile screen"
```

---

### Task 6: Members — native search, rows, pagination

**Files:**
- Modify: `frontend/src/components/members/members-table.tsx`

**Interfaces:**
- Consumes `PageHeader`, `ListSection`, `ListRow`.
- No query or pagination changes.

- [ ] **Step 1: Replace the page header**

`<PageHeader title="Members" subtitle="Search, filter and open member profiles." actions={...}>` with the existing Referrals and New member buttons. On mobile the action row sits below the title; give each button `h-11`.

- [ ] **Step 2: Restyle search and filter**

Search input `className="ios-search w-full pl-9 text-base"`; keep the status `Select` but give the trigger `h-11` on mobile. Keep the error banner.

- [ ] **Step 3: Add the mobile list**

Wrap the existing `<Table>` in `<div className="hidden md:block">`. Add `<div className="md:hidden">` with `<ListSection>` and one `ListRow` per member:

- `href={`/members/${member.id}`}`
- `leading`: 40px rounded-full tinted tile with initials
- `title`: full name
- `subtitle`: `${member.code} · ${member.phone}${member.trainer_name ? ` · ${member.trainer_name}` : ""}`
- `trailing`: `<StatusBadge status={member.status} />`
- `chevron`

`truncate` the title/subtitle. Empty and skeleton states: one `ListEmpty` row / three skeleton rows.

- [ ] **Step 4: Pagination**

Keep one pagination block below both layouts. Summary `Showing X–Y of Z` in 13px; Previous/Next buttons `size="lg"` (36px) with `min-h-11 min-w-11` on mobile. Disable logic unchanged.

- [ ] **Step 5: Verify**

390: search narrows rows, status filter works, first row opens the profile, page 2 loads, last row clears the tab bar. 320: longest member name/phone truncates, no overflow. Dark: rows and badges legible. 1440: table still renders with all columns.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/members/members-table.tsx
git commit -m "feat(web): give members an iOS list and search"
```

---

### Task 7: Payments — native summary and receipt rows

**Files:**
- Modify: `frontend/src/components/billing/payments-register.tsx`

**Interfaces:**
- Consumes `PageHeader`, `ListSection`, `ListRow`.

- [ ] **Step 1: Replace the header**

`<PageHeader title="Payments" subtitle="Receipts, collections and outstanding bills." />`.

- [ ] **Step 2: Restyle the summary**

Mobile: one `.ios-group` with `grid grid-cols-2 gap-px bg-[var(--ios-separator)] md:grid-cols-4`; four cells (Total billed, Collected, Cancelled, Balance), each `bg-[var(--ios-surface)] px-4 py-3.5`, label 11px secondary, amount 22px semibold tabular. Use this single responsive group instead of the four `Card`s.

- [ ] **Step 3: Search and filters**

Search `ios-search` with left padding; date inputs, status/mode/plan selects keep their labels and `aria-label`s, but get `h-11 md:h-10`. Keep the 300ms debounce and all query params unchanged.

- [ ] **Step 4: Mobile receipt rows**

Wrap the table in `hidden md:block`. Add `.md:hidden` list: title `payment.client_name || \`Member #${payment.client_id}\``, subtitle `${payment.receipt_no} · ${formatDate(payment.paid_at)} · ${payment.mode}`, trailing amount `formatINR(payment.amount_paise)` (tabular, right aligned) plus `StatusBadge`. `href={`/billing/receipts/${payment.id}`}`. Empty and skeleton states.

- [ ] **Step 5: Verify**

390: rows open receipts, long names and ₹ amounts fit, filters still change results, pagination clears the tab bar. 320: no overflow. Dark: summary and rows readable. 1440: table with all eight columns.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/billing/payments-register.tsx
git commit -m "feat(web): give payments an iOS register"
```

---

### Task 8: Attendance — native check-in list

**Files:**
- Modify: `frontend/src/components/attendance/traffic-table.tsx`

**Interfaces:**
- Consumes `PageHeader`, `ListSection`, `ListRow`.

- [ ] **Step 1: Replace the header**

`<PageHeader title="Check-ins" subtitle="Members in the gym right now and daily footfall." actions={canWrite ? <Button className="h-11">…Check in member</Button> : undefined} />`.

- [ ] **Step 2: Restyle the summary**

Mobile: two groups — a 2-cell `.ios-group` for Check-ins and Currently in (28px numbers), then a 3-cell `.ios-group` for Men/Women/Other (22px numbers). Desktop keeps five cards (`md:grid`/`md:flex`). Keep every value visible.

- [ ] **Step 3: Filters**

Keep from/to/search/status/current-only and their query params. Search `ios-search`; date inputs `h-11` on mobile. `Current only` becomes a compact toggle row or checkbox with a 44px label — do not remove it.

- [ ] **Step 4: Mobile rows**

Wrap the table in `hidden md:block`. Add `.md:hidden`:

- `title`: member name; `subtitle`: `${row.client_code} · ${row.phone} · ${row.source}`
- `leading`: 40px tinted avatar tile
- `trailing`: check-in time `formatDateTime(row.checkin_at)` (11px secondary) and, when `canWrite && !row.checkout_at`, a 44px `Check out` button that calls the existing mutation with `onClick` (row is a `div`, no overlay link, so the button is safe)
- status badge under the name or in the subtitle

Empty/skeleton states. Keep `aria-label` on the checkout button naming the member.

- [ ] **Step 5: Verify**

390: summary shows all five values; rows show time and checkout action; search/date filters still run. Do **not** click checkout against production data. 320: no overflow. Dark: readable. 1440: table unchanged.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/attendance/traffic-table.tsx
git commit -m "feat(web): give check-ins an iOS list"
```

---

### Task 9: Store — native stores and products

**Files:**
- Modify: `frontend/src/components/store/store-manager.tsx`

**Interfaces:**
- Consumes `PageHeader`, `ListSection`, `ListRow`.

- [ ] **Step 1: Replace the header**

`<PageHeader title="Store" subtitle="Stores and products for this branch." actions={canWrite ? <Button className="h-11">New store</Button> : undefined} />`.

- [ ] **Step 2: Mobile store rows**

Keep the search form; input `ios-search`. Wrap the store table in `hidden md:block`. Add `.md:hidden` rows: title `row.name`, subtitle `${row.code} · ${row.phone ?? "No phone"}`, trailing `Badge` (Active/Inactive) and a 44px edit icon button (`aria-label` unchanged). Selecting a store sets `selectedId` and shows the products block. Mark the selected row with a tint check (`Check` icon).

- [ ] **Step 3: Mobile product rows**

Products header stays `Products — {selectedStore.name}`. Wrap the product table in `hidden md:block`; add `.md:hidden` rows: title `row.name`, subtitle `formatINR(row.price_paise) · ${row.stock} in stock`, trailing `Badge` and 44px edit button. Empty state "No products yet."

- [ ] **Step 4: Verify**

390: select a store, products switch, edit dialogs open (open and close without saving), long store names truncate. 320: no overflow. Dark: rows, badges, dialogs readable. 1440: both tables unchanged.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/store/store-manager.tsx
git commit -m "feat(web): give the store an iOS list"
```

---

### Task 10: Reports — grouped native index

**Files:**
- Modify: `frontend/src/app/(app)/reports/page.tsx`

**Interfaces:**
- Consumes `PageHeader`, `ListSection`, `ListRow`.

- [ ] **Step 1: Replace the header**

`<PageHeader title="Reports" subtitle="Registers and analysis for this branch." />` and remove the old `<h1>` block.

- [ ] **Step 2: Add the mobile list**

Keep the desktop grid in `<div className="hidden md:block">` (both sections). Add `<div className="space-y-5 md:hidden">` with a `ListSection` per section: `title` = report title, `subtitle` = description, `href={`/reports/${item.slug}`}`, chevron. Section headings stay "Registers" and "Analysis" in 17px semibold.

- [ ] **Step 3: Verify**

390: both sections list every report; row opens the detail page; compact bar appears on scroll and not before; short list does not flicker. 320: no overflow. Dark: readable. 1440: existing card grid.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/\(app\)/reports/page.tsx
git commit -m "feat(web): give reports an iOS index"
```

---

### Task 11: Login — mobile polish

**Files:**
- Modify: `frontend/src/app/login/page.tsx`
- Modify: `frontend/src/components/login-form.tsx`

**Interfaces:** none.

- [ ] **Step 1: Adjust the mobile login shell**

Section padding `px-4 py-8 sm:px-6 sm:py-12`; keep the desktop split. Add `min-h-svh` and safe-area bottom padding on the form section.

- [ ] **Step 2: Make fields and button iOS-sized**

`Input` gets `className="h-[52px] text-base"`; labels 13px; submit button `className="h-12 w-full rounded-[14px] text-base"`. Change the card title to "Welcome back" and keep the description. Card: `rounded-[22px] border-0 shadow-none md:shadow-xl md:shadow-foreground/5`. Ensure the error text does not shift the button off-screen at 320px.

- [ ] **Step 3: Verify**

390: full-width card, fields 52px, no iOS zoom (16px text), login succeeds to `/dashboard`. 320: no overflow. Dark: card and inputs readable. 1440: split screen unchanged.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/login/page.tsx frontend/src/components/login-form.tsx
git commit -m "feat(web): polish the mobile login"
```

---

### Task 12: Cross-page verification and deploy

**Files:** none unless a check fails.

- [ ] **Step 1: Static checks**

Run: `cd frontend && npm run typecheck && npm run lint && npm run build`
Expected: all exit 0 (fix only regressions introduced by this branch).

- [ ] **Step 2: Light sweep at 390×844**

Dashboard, members, payments, attendance, store, reports, more, login. For each: scroll to the bottom, confirm no horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`), tab bar active state correct, compact title appears only after scrolling.

- [ ] **Step 3: 320px sweep**

Same pages: no horizontal scroll; names/amounts truncate; buttons remain ≥44px. Longest member name and longest store name in view.

- [ ] **Step 4: Dark sweep**

Emulate `prefers-color-scheme: dark` at 390: same eight pages, plus `/classes` and `/settings` spot-check for token regressions. Text contrast readable; charts and separators visible.

- [ ] **Step 5: Desktop sanity**

1440×900: `/dashboard` two-column charts, `/members` table, `/store` tables, sidebar, no tab bar.

- [ ] **Step 6: Reduced motion and keyboard**

Emulate reduced motion: no press/compact-bar transition. Keyboard: tab bar links reachable in order, segmented controls change with arrow keys, More search reachable.

- [ ] **Step 7: Push and live check**

```bash
git push origin main
```

Wait for the Vercel production deploy, then re-run the 390 login + dashboard + members + bottom-tab check on `https://619-fitness-admin.vercel.app`.

- [ ] **Step 8: Commit any fixes**

```bash
git add frontend docs/superpowers
git commit -m "fix(web): resolve mobile QA findings"
```
