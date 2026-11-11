# Phase 3 — Reports, Settings, Notifications, Facility, App Content, Help

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Phase 3 at parity with the legacy clone: all 43 registers and analyses with CSV and print, the remaining branch and fitness-center settings, the local notification outbox with WhatsApp settings/history, facility records (equipment, notices, rules, events, general feedback), member-app content (four asset types, app permissions, social links), and the help page.

**Architecture:** Add five NestJS modules (reports, settings, notifications, facility, app-content) on the Phase 0–2 base, plus Next.js screens under the existing shell. Reports are a data-driven registry of 43 definitions that build parameterized `Prisma.Sql`; one engine resolves the date range, normalizes raw rows, projects columns, summarizes, and writes CSV. Every response keeps legacy snake_case column names; request bodies are camelCase. Every query is branch-scoped from the session except Branch Analysis, the one deliberate cross-branch report. Every mutation writes `audit_log` in the same Prisma transaction as the business write.

**Tech Stack:** Node 24.22.2, NestJS 12.4.0, Prisma 7.10.1, Postgres 17, Redis 8, Zod 4.6.7, Vitest 5.1.0, Supertest 7.3.2, Next.js 16.4.5, React 19.3.1, TanStack Query 5, Tailwind 4, shadcn/radix-ui.

**Spec:** `docs/superpowers/specs/2026-11-08-backend-modernization-design.md`

**Phase split:** This plan covers Phase 3 only. Trainer content, community/wallet, payroll/expenses/vendors, multi-branch records and branch switching, store, biometrics, SMS/email/DLT, course-order commerce, AI, payments, realtime, and queues remain Phase 3b/3c/4. Reports that read Phase 3b tables (Expenses, Transformation records, Branch records) still ship in this plan and render empty until those workflows exist. No schema changes and no new runtime dependencies.

## Global Constraints

- API base path `/api/v1`. Error envelope is exactly `{ "error": { "code": string, "message": string, "fields"?: Record<string, string> } }`.
- Money is integer paise everywhere in the API and database. API input fields are `*Paise`; response fields are `*_paise`. The browser converts rupees ↔ paise at the edge.
- Date-only values are ISO `YYYY-MM-DD`; timestamps are ISO 8601 UTC strings. Calendar days, report ranges, traffic buckets, month grids, notification stats, and feedback defaults use `Asia/Kolkata`. Never compare timestamps with string prefixes; use `(column AT TIME ZONE 'Asia/Kolkata')::date` or range boundaries built from `kolkataDayStart` / `kolkataDayEnd`.
- Every query is branch-scoped from the session, never from the request body. Cross-branch records return `404`, not `403`. The single exception is Branch Analysis, which reads all branches and is gated by `reports:read`.
- Zod validation is strict: unknown body fields are rejected with `VALIDATION_FAILED` (HTTP 400). Query schemas validate every parameter the controller reads.
- Every mutation writes an `audit_log` row in the same Prisma transaction as the business write.
- Mutations require the per-session `x-csrf-token` header.
- Pagination for facility resource lists, app-content assets, and WhatsApp history is `page` (default 1) and `limit` (default 25, max 200, except WhatsApp history default 500/max 500); list responses include `rows`, `total`, `page`, `limit`. General facility feedback is not paginated: it returns at most 500 rows plus a summary. Reports are not paginated: row-level reports cap at 1000 rows like the legacy queries, and analysis reports return their grouped rows.
- Responses for reports, settings, notifications, messages, facility records, content assets, and feedback reuse legacy snake_case column names where one exists. New settings objects use the legacy `fc_settings`, `app_permissions`, `social_links`, and `whatsapp_settings` key names verbatim.
- Permissions used by this plan: `reports:read`, `settings:read`, `settings:write`, `notifications:read`, `notifications:write`, `facility:read`, `facility:write`, `app-content:read`, `app-content:write`. The manager defaults already include `notifications:*`, `facility:*`, `app-content:*`, `reports:*`, and `settings:*`; the front desk already has `notifications:*`. Task 1 adds the six missing entries to `GRANTABLE_PERMISSIONS` so the owner can grant them from Access Control.
- Report slug is the last segment of the legacy path, verbatim including legacy spellings (`sales-resgister`, `expiry-membership-resgister`). There are exactly 43: 23 registers and 20 analyses. Task 1 asserts 7, Task 2 asserts 23, Task 3 asserts 43.
- Report range defaults: `default` = today−29 … today; `all` = today−730 … today+180; `future` = today … today+`span` (30 for Expired Session, 90 for Revenue Forecast). An explicit `from` or `to` overrides that endpoint independently. `from > to` returns `400 VALIDATION_FAILED` on field `to`.
- Report search uses `q` only when the definition sets `searchable`; `q` on a non-searchable report is ignored. Escape `\`, `%`, and `_` in the user's text before wrapping it in `%…%` for `ILIKE`.
- CSV is generated server-side: UTF-8 BOM, CRLF line endings, every cell quoted, doubled internal quotes, money as rupees with two decimals, dates `DD-MM-YYYY`, datetime as the raw ISO string, percent with a `%` suffix, and a leading `'` on any cell beginning with `=`, `+`, `-`, or `@` (formula-injection guard).
- Raw Prisma queries return `BigInt` for `COUNT`/`SUM` and `Decimal` for `AVG`/`ROUND`. Normalize both before summarizing or serializing; `Date` becomes `YYYY-MM-DD` for a `date` column and an ISO timestamp otherwise.
- Settings JSON is stored with legacy `0`/`1` values for booleans, but the API accepts and returns real booleans. Updates merge into the stored JSON and must preserve keys they do not own (biometric, vital, DLT, email, and `freeze_max_days` are Phase 3c/Phase 1 and must survive a Phase 3 save).
- Notifications never leave the server. Every queued row uses `provider = 'local-outbox'`; `status = 'queued'` means stored, not delivered.
- General facility feedback is independent of Phase 2 class and session feedback. It is list/CSV only; members submit it from the app, which is not built in this plan.
- Help is static frontend content. It has no API and no permission of its own; the app shell session guard protects it.
- No schema changes are expected. If a required column is missing, stop and report it rather than adding a migration in this plan.
- No new runtime dependencies. Add no test framework to `frontend/`; verify the UI with typecheck, lint, production build, and a scripted browser walkthrough.
- Phase 0 external gates remain open. Phase 3 code may ship to staging, but do not expose these screens to staff until the production snapshot, permission-mapping sign-off, and the 28 client status changes are confirmed.

## Workspace Setup (execution time)

- Create the Phase 3 worktree from `main` with the `using-git-worktrees` skill; work on branch `phase-3-reports-settings`.
- Dependencies: `npm ci --prefix api` and `npm ci --prefix frontend` inside the worktree. If the machine already has a warm `frontend/node_modules`, symlink it as Phase 2 did; do not symlink `api/node_modules` because Prisma generates into it per checkout.
- Start the compose project (Postgres `55432`, Redis `56379`) before running API tests. `api/test/global-setup.ts` migrates `ydl_test`.
- API commands run from the repo root with `npm --prefix api …`.
- Frontend commands: `npm --prefix frontend run typecheck`, `npm --prefix frontend run lint`, and `npm --prefix frontend run build -- --webpack`. In a worktree with a symlinked `node_modules`, run `cd frontend && npx eslint src` instead of `eslint .`.

## Review Focus

These are the failure modes the happy-path tests will miss. Each is covered by a named test in the task that owns the code.

1. **IST midnight boundaries:** a coupon, session feedback, receipt-log entry, or program enrolment at 00:30 IST belongs to that Kolkata day; 23:30 IST the previous day belongs to the previous day. Task 1 covers the CSV date formatting; Task 2 covers the timestamp registers and receipt log; Task 3 covers traffic/PT/weight-loss analysis.
2. **Money exactness:** cancelled payments are excluded from "collected" but included in "billed"; balances never go negative; write-offs and taxes keep exact paise. Task 1.
3. **Search wildcards:** a member typing `%` or `_` must not match everything. Task 1 engine test plus one register test.
4. **CSV injection and encoding:** a cell starting with `=`, `+`, `-`, or `@` is prefixed with `'`; output has a BOM and CRLF; money and dates use the legacy formats. Task 1.
5. **Branch Analysis only:** every other report is branch-scoped; Branch Analysis shows all branches and is not reachable by front desk. Task 1 engine tests and Task 3 Branch Analysis test.
6. **Settings merge preserves foreign keys:** saving `fc_settings` must not wipe biometric/vital/DLT keys or `freeze_max_days`. Task 5.
7. **Queued, not sent:** notification recipient filtering, personalization, appointment hook in the same transaction, and WhatsApp resend restricted to the current branch and channel. Task 6.
8. **Branch isolation and hard delete in facility/app-content:** cross-branch IDs return 404; deleted assets disappear from the list; app permissions and social links preserve unknown keys. Task 7 and Task 9.

---

## Report Matrix (43)

| # | Slug | Title | Group | Date basis | Default range | Search |
|---|------|-------|-------|-----------|---------------|--------|
| R1 | `gym-collection-report` | Collection Report | register | `p.paid_at` | default | yes |
| R2 | `sales-resgister` | Subscriptions Register | register | `s.start_date` | default | yes |
| R3 | `cash-payment-register` | Cash Register | register | `p.paid_at`, mode Cash | default | yes |
| R4 | `pt-register` | Session Register | register | `sf.created_at` IST | default | yes |
| R5 | `recorded_session` | Recorded Session Register | register | `sf.created_at` IST | default | yes |
| R6 | `delete-pt-register` | Deleted Session Register | register | `sf.created_at` IST | default | yes |
| R7 | `coupon-code-register` | Coupon Code Register | register | `created_at` IST | default | yes |
| R8 | `expiry-membership-resgister` | Expired Membership Register | register | `s.end_date` | all | yes |
| R9 | `expiry-membership-resgister-future` | Expired Session Register | register | `s.end_date` | future 30 | yes |
| R10 | `balance-due-register` | Balance Due Register | register | `s.end_date` | all | yes |
| R11 | `gst-register` | TAX Register | register | `p.paid_at` | default | yes |
| R12 | `write-off-register` | Write Off Register | register | `w.date` | all | yes |
| R13 | `deleted-subs-register` | Deleted Subscription Register | register | `s.start_date` | all | yes |
| R14 | `trial-subs-register` | Trial Register | register | `s.start_date` | all | yes |
| R15 | `cancel-subs-register` | Cancel Subscription Register | register | `e.created_at` IST | all | yes |
| R16 | `transfer-subs-register` | Transfer Register | register | `e.created_at` IST | all | yes |
| R17 | `freeze-subs-register` | Freeze Register | register | `e.created_at` IST | all | yes |
| R18 | `upgrade-register` | Upgrade Register | register | `e.created_at` IST | all | yes |
| R19 | `extend-subs-register` | Extension Register | register | `e.created_at` IST | all | yes |
| R20 | `downgrade-subs-register` | Downgrade Register | register | `e.created_at` IST | all | yes |
| R21 | `course-my-orders` | Course Orders | register | `pm.joined_at` IST | all | yes |
| R22 | `updated-receipt-register` | Receipt Register Log | register | `p.created_at` IST | default | yes |
| R23 | `recurring-subs-register` | Recurring Payments Register | register | `s.end_date` | all | yes |
| A1 | `gym-traffic` | Traffic Analysis | analysis | `a.checkin_at` IST | default | no |
| A2 | `gym-members-report` | Members Analysis | analysis | `c.created_at` IST | default | no |
| A3 | `gym-enquiry-report` | Enquiry FollowUp Stage Analysis | analysis | `f.due_date` | default | no |
| A4 | `gym-collection-analysis` | Collection Analysis | analysis | `p.paid_at` | default | no |
| A5 | `gym-subscription-analysis` | Subscriptions Analysis | analysis | `s.start_date` | default | no |
| A6 | `followup-analysis` | Follow up Analysis | analysis | `f.due_date` | default | no |
| A7 | `conversion-analysis` | Conversion Analysis | analysis | `e.date` | default | no |
| A8 | `enquiry-analysis` | Enquiry Analysis | analysis | `e.date` | default | no |
| A9 | `staff-conversion-analysis` | Enquiry Conversion Report | analysis | `e.date` | default | no |
| A10 | `gym-expense-analysis` | Expense Analysis | analysis | `x.date` | default | no |
| A11 | `profit-loss-analysis` | Profit & Loss Analysis | analysis | `p.paid_at` / `x.date` | all | no |
| A12 | `payments-graph` | Billing Analysis | analysis | `p.paid_at` | default | no |
| A13 | `sales-leaderboard` | Sales Leaderboard | analysis | `p.paid_at` | default | no |
| A14 | `daily-collection-analysis` | Daily Collection Analysis | analysis | `p.paid_at` | default | no |
| A15 | `pt-analysis` | PT Analysis | analysis | `sf.created_at` IST | default | no |
| A16 | `tr-sales-leaderboard` | Leaderboard | analysis | `s.start_date` | default | no |
| A17 | `revenue-forecast` | Revenue Forecast | analysis | `s.end_date` | future 90 | no |
| A18 | `measurement_list` | Weight Loss Analysis | analysis | `tr.created_at` IST | all | no |
| A19 | `lead-source-analysis` | Lead Source Analysis | analysis | `e.date` | default | no |
| A20 | `multi-branch-analysis` | Branch Analysis | analysis | `p.paid_at` / `x.date` | default | no, cross-branch |

---

## Task 1: Report engine, CSV writer, permissions, and the money registers

**Files:**
- Create: `api/src/common/csv.ts`
- Create: `api/src/reports/report.types.ts`
- Create: `api/src/reports/reports.engine.ts`
- Create: `api/src/reports/registers.ts`
- Create: `api/src/reports/analysis.ts`
- Create: `api/src/reports/reports.schemas.ts`
- Create: `api/src/reports/reports.service.ts`
- Create: `api/src/reports/reports.controller.ts`
- Create: `api/src/reports/reports.module.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/staff/staff.schemas.ts`
- Create: `api/test/helpers/report-fixtures.ts`
- Create: `api/test/reports.e2e-spec.ts`
- Create: `api/test/report-csv.spec.ts`
- Create: `api/test/report-registers.e2e-spec.ts`

**Interfaces:**
- Produces in `api/src/reports/report.types.ts`:
  ```ts
  export type ReportColumnType = "text" | "date" | "datetime" | "money" | "number" | "percent" | "badge" | "client";
  export type ReportRow = Record<string, unknown>;
  export type ReportColumn = { key: string; label: string; type?: ReportColumnType; value?: (row: ReportRow) => string | number | null };
  export type ReportSummary = { label: string; value: string | number; type?: "money" };
  export type ReportContext = { branchId: number; from: string; to: string; like: string | null };
  export type ReportDefinition = {
    slug: string; title: string; description: string; group: "registers" | "analysis";
    range?: "future" | "all"; span?: number; searchable?: boolean; crossBranch?: boolean;
    build(ctx: ReportContext): Prisma.Sql;
    columns: ReportColumn[];
    summary(rows: ReportRow[]): ReportSummary[];
  };
  export type ReportListItem = Pick<ReportDefinition, "slug" | "title" | "description" | "searchable">;
  export type ReportResponse = { slug: string; title: string; description: string; from: string; to: string; searchable: boolean; columns: ReportColumn[]; rows: ReportRow[]; summary: ReportSummary[] };
  ```
- Produces in `api/src/common/csv.ts`:
  ```ts
  export type CsvColumn = { key: string; label: string; type?: ReportColumnType; value?: (row: ReportRow) => unknown };
  export function csvCell(value: unknown): string;      // quote, double quotes, formula guard
  export function csvDate(iso: string): string;         // DD-MM-YYYY
  export function toCsv(columns: CsvColumn[], rows: ReportRow[]): string; // BOM + CRLF
  ```
  Move `ReportColumnType` into `report.types.ts` and import it here; `csv.ts` must not import the reports module back.
- Produces in `api/src/reports/reports.engine.ts`:
  - `resolveReportRange(def: ReportDefinition, query: { from?: string; to?: string }, today?: string): { from: string; to: string }`
  - `searchPattern(q?: string): string | null` — trims, escapes `\ % _`, returns `%text%` or `null` for empty.
  - `normalizeRows(def: ReportDefinition, rows: ReportRow[]): ReportRow[]` — `BigInt` → number, Decimal-like (`typeof value === "object" && "toNumber" in value`) → number, `Date` → `isoDate` for a `date` column else ISO timestamp, all other values unchanged.
  - `runDefinition(prisma: PrismaService, def: ReportDefinition, ctx: ReportContext): Promise<{ rows: ReportRow[]; summary: ReportSummary[] }>` — executes `def.build(ctx)`, normalizes, computes `def.summary(normalized)`, then projects each row to the definition's columns. `client` columns project `[first_name, last_name].filter(Boolean).join(" ")`; a column `value` wins; otherwise `row[key] ?? null`.
  - `csvForReport(def: ReportDefinition, rows: ReportRow[]): string` — `toCsv(def.columns, rows)`.
- Produces in `api/src/reports/registers.ts`: `export const REGISTERS: ReportDefinition[]` (7 in this task, 23 after Task 2).
- Produces in `api/src/reports/analysis.ts`: `export const ANALYSIS: ReportDefinition[] = []` in this task (20 after Task 3).
- Produces in `api/src/reports/reports.service.ts`:
  - `list(): { registers: ReportListItem[]; analysis: ReportListItem[] }`
  - `run(user: SessionUser, slug: string, query: ReportQuery): Promise<ReportResponse>`
  - `csv(user: SessionUser, slug: string, query: ReportQuery): Promise<{ filename: string; body: string }>`
  - Unknown slug throws `ApiError(404, "NOT_FOUND", "Report not found.")`. Branch Analysis uses `user.branchId ?? 0` and ignores it; all others call `resolveBranchId(user)`.
- Produces in `api/src/reports/reports.controller.ts`:
  - `GET /reports` → `{ registers, analysis }`, `reports:read`
  - `GET /reports/:slug/csv?from&to&q` → `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="<slug>.csv"`, `reports:read`
  - `GET /reports/:slug?from&to&q` → `ReportResponse`, `reports:read`
  - Declare the CSV route before the plain `:slug` route.
- Produces in `api/src/reports/reports.schemas.ts`:
  ```ts
  const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  export const reportQuerySchema = z.object({
    from: dateString.optional(),
    to: dateString.optional(),
    q: z.string().trim().max(100).optional()
  }).strict().superRefine((input, ctx) => {
    if (input.from && input.to && input.to < input.from) ctx.addIssue({ code: "custom", path: ["to"], message: "End date must be on or after the start date" });
  });
  export type ReportQuery = z.infer<typeof reportQuerySchema>;
  ```
- Consumes: `resolveBranchId` from `api/src/auth/branch-scope.js`, `writeAudit` only where mutations exist (reports have none), `PrismaService`, `ApiError`.

**Behavior:**
- Port the seven money registers from `backend/src/reports/registers.js` exactly: Collection, Subscriptions, Cash, TAX, Write Off, Balance Due, Recurring Payments.
- Postgres rewrites: `ILIKE` for search, direct `BETWEEN ${from}::date AND ${to}::date` for date-only columns (`p.paid_at`, `s.start_date`, `s.end_date`, `w.date`), `(col AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date` for timestamptz columns (`p.created_at`, `sf.created_at`, `e.created_at`, `coupon.created_at`), `to_char(timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')` for day columns, `COALESCE(SUM(...), 0)` for nullable sums, `true/false` for booleans, `LIMIT 1000` for row-level registers.
- Keep every legacy filter and every column label/value function from the legacy definition. The matrix above is the source for ranges and search flags.
- `write-off-register` reads `write_offs.date` directly (a date column); `balance-due-register` and `recurring-subs-register` use the correlated paid subquery from legacy.
- `staff.schemas.ts`: append `notifications:read`, `notifications:write`, `facility:read`, `facility:write`, `app-content:read`, `app-content:write` to `GRANTABLE_PERMISSIONS`. Do not change role defaults in `api/src/auth/permissions.ts`.

**Shared report fixture (`api/test/helpers/report-fixtures.ts`):** export `seedReportFixtures(prisma, branchId, suffix)` returning a typed object. Fixed values, all inside the given branch (branch A in these tests):

| Record | Values |
|---|---|
| users | `trainer1` "Trainer One" (trainer), `trainer2` "Trainer Two" (trainer), `desk1` "Desk One" (front_desk); each with `hashScrypt("admin123")` |
| plans | Standard (`100000` paise), Premium (`200000`), Trial (`0`, `isFreeTrial: true`) |
| clients | C1 Aarav male active, C2 Diya female active, C3 Kabir male expired, C4 Meera female enquiry, C5 Rohan male deleted, C6 Isha female active; `createdAt` 2026-10-01 … 2026-10-06 |
| subscriptions | S1 C1 Standard 2026-10-01…2026-12-31 total `100000` active partial, trainer1, sessions 10/3 · S2 C2 Premium 2026-10-05…2026-10-20 total `200000` expired paid, trainer2, sessions 8/8 · S3 C3 Standard 2026-09-01…2026-09-30 total `100000` expired pending, trainer1 · S4 C5 Standard 2026-10-10…2026-11-09 total `100000` deleted paid, trainer2 · S5 C1 Trial 2026-10-15…2026-10-24 total `0` active paid, trainer1, sessions 4/1 |
| payments | P1 S1 `paid_at` 2026-10-02 `40000`/`100000` UPI paid, next due 2026-11-01, created 2026-10-02T04:30Z, createdBy desk1 · P2 S2 2026-10-06 `200000`/`200000` Cash paid cgst 9000 sgst 9000, created 2026-10-06T04:30Z, createdBy trainer2 · P3 S1 2026-10-07 `50000`/`50000` Cash cancelled, created 2026-10-07T04:30Z, createdBy desk1 · P4 S1 2026-10-20 `10000`/`100000` Card paid, created 2026-11-02T04:30Z, createdBy desk1 · P5 S4 2026-10-10 `100000`/`100000` UPI paid, created 2026-10-10T04:30Z, createdBy desk1 |
| coupons | CP1 `SAVE10` percent 10 used 3 limit 100 active created 2026-10-03T04:30Z · CP2 `OLD5` created 2026-09-30T04:30Z |
| write-off | W1 C1 `5000` date 2026-10-04 reason Goodwill, createdBy desk1 |
| session feedback | SF1 C1 trainer1 rating 4 open created 2026-10-08T04:30Z · SF2 C2 trainer2 rating 5 closed created 2026-10-09T04:30Z · SF3 C1 trainer1 rating 3 deleted created 2026-10-10T04:30Z |
| attendance | C1 2026-10-01T04:30Z; C2 2026-10-01T05:30Z; C1 2026-10-02T04:30Z |
| enquiries | E1 C4 2026-10-01 Facebook tapped converted expected `50000` handledBy desk1 · E2 C4 2026-10-02 Google untapped open expected `30000` handledBy trainer1 |
| follow-ups | F1 E1 trainer1 done due 2026-10-03 · F2 E2 trainer1 open due 2026-10-04 · F3 E1 unassigned open due 2026-10-05 |
| expenses | X1 Rent `30000` 2026-10-05 · X2 Salary `50000` 2026-10-06 · X3 Rent `10000` 2026-09-30 |
| subscription events | EV1 cancel `1000` fee `100` · EV2 transfer to C6 fee `500` · EV3 freeze 2026-10-13…2026-10-20 days 7 fee `200` · EV4 upgrade to Premium `50000` · EV5 extend 2026-10-20…2026-10-27 days 7 `20000` fee `100` · EV6 downgrade to Standard `0`; all created 2026-10-11…16 at 04:30Z |
| program | PR1 Foundation 2026-10-01…2026-10-31 price `150000`; PM1 C1 joined 2026-10-02T04:30Z |
| transformation | C1 trainer1 before "80" after "75" notes Cut created 2026-10-17T04:30Z |

The helper returns `{ users: { trainer1, trainer2, desk1 }, plans: { standard, premium, trial }, clients: { c1, c2, c3, c4, c5, c6 }, subscriptions: { s1, s2, s3, s4, s5 }, payments: { p1, p2, p3, p4, p5 }, coupons: { cp1, cp2 }, writeOffs: { w1 }, sessionFeedback: { sf1, sf2, sf3 }, enquiries: { e1, e2 }, followUps: { f1, f2, f3 }, expenses: { x1, x2, x3 }, subscriptionEvents: { ev1, ev2, ev3, ev4, ev5, ev6 }, program: { pr1, pm1 }, transformation: { tr1 } }`, where every leaf is the created Prisma row (so tests can read `id`, `code`, and fields).

Also export `seedBranchBFixtures(prisma, branchId, suffix)` returning `{ client, payment, expense }`: one client in the given branch, one October payment of `25000` paise, and one October expense of `5000` paise. Task 3 and Task 12 call it with branch B so cross-branch expected values are explicit.

**Expected values for this task's seven registers:**
- Collection, Cash, TAX, Write Off, Subscriptions Register: query `from=2026-10-01&to=2026-10-31`.
- Balance Due and Recurring Payments: query `from=2026-10-01&to=2026-12-31` (S1 ends 2026-12-31; the other subscriptions are outside, paid, or deleted).
- Collection: 5 rows; collected `350000`; billed `550000`; cancelled `1`.
  - Note P3 is included in the 5 rows and "billed", excluded from "collected".
- Cash: 2 rows (P2 paid, P3 cancelled); cash collected `200000`; cancelled `1`.
- TAX: 1 row (P2); CGST `9000`; SGST `9000`; total tax `18000`.
- Write Off: 1 row; total written off `5000`.
- Balance Due: 1 row (S1); paid `50000`; balance `50000`; next due `2026-11-01`.
- Recurring Payments: 1 row (S1); outstanding `50000`.
- Subscriptions Register: 4 rows (S1, S2, S4, S5); sale value `400000`; collected `350000`; balance `50000`.

**Steps:**
- [ ] **Step 1: Write the failing CSV unit test and report contract test**

  `api/test/report-csv.spec.ts`:
  - `toCsv` header is the labels joined by `",\r\n"` with every cell quoted.
  - starts with `\uFEFF`.
  - a value containing `"` becomes `""`; a value containing a comma stays one quoted cell; a newline stays inside quotes.
  - `=1+1`, `+91`, `-5`, `@name` become `"'=1+1"`, `"'+91"`, `"'-5"`, `"'@name"`.
  - money `123456` → `"1234.56"`, percent `33` → `"33%"`, date `2026-10-02` → `"02-10-2026"`, datetime `2026-10-02T04:30:00.000Z` unchanged.

  `api/test/reports.e2e-spec.ts`:
  - `GET /api/v1/reports` as manager → 7 registers, 0 analyses, no duplicate slugs.
  - `GET /api/v1/reports/not-a-report` → 404 `NOT_FOUND`.
  - `GET /api/v1/reports/gym-collection-report?from=2026-10-31&to=2026-10-01` → 400 with field `to`.
  - default range: pin `today = todayISO()` at the top of the test; call without dates → `from=addDays(today, -29)`, `to=today`; `balance-due-register` → `from=addDays(today, -730)`, `to=addDays(today, 180)`. Import `addDays` and `todayISO` from `api/src/common/dates.js`; do not hard-code calendar dates.
  - front desk → 403; trainer → 403; owner B sees branch B only (branch A rows excluded).

  `api/test/report-registers.e2e-spec.ts`: one `describe` per money register, each asserting the exact rows and summary values listed above. This task asserts the paid-at date range behavior; Task 2 adds the receipt-log IST boundary test.

- [ ] **Step 2: Run the tests to verify they fail**

  Run: `npm --prefix api test -- test/report-csv.spec.ts test/reports.e2e-spec.ts test/report-registers.e2e-spec.ts`
  Expected: FAIL — modules and exports do not exist.

- [ ] **Step 3: Implement the CSV writer, engine, definitions, service, controller, and module**

  Follow the interfaces above. Add `ReportsModule` to `api/src/app.module.ts`. Extend `GRANTABLE_PERMISSIONS`. No migration.

  Ports for the seven definitions (Postgres):
  - Collection: `p.branch_id = ${branchId}` and `p.paid_at BETWEEN ${from}::date AND ${to}::date`; join clients/subscriptions/plans; order `paid_at DESC, id DESC`; `LIMIT 1000`.
  - Subscriptions Register: `s.start_date BETWEEN ${from}::date AND ${to}::date`; correlated paid subquery excludes `status = 'cancelled'`.
  - Cash Register: adds `p.mode = 'Cash'`.
  - TAX Register: adds `(p.cgst_paise + p.sgst_paise) > 0`.
  - Write Off: `w.date BETWEEN ${from}::date AND ${to}::date`.
  - Balance Due: `s.status NOT IN ('cancelled','deleted')`, `s.end_date` range, `s.total_amount_paise >` paid subquery, min `next_due_date`.
  - Recurring Payments: `s.status NOT IN ('cancelled','deleted')`, `s.end_date` range, `payment_status IN ('pending','partial') OR total > paid`.
  - Keep the legacy `client` columns by selecting `c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone` and setting the column type to `client`.
  - Branch Analysis is not in this task.

- [ ] **Step 4: Run the tests to verify they pass**

  Run: `npm --prefix api test -- test/report-csv.spec.ts test/reports.e2e-spec.ts test/report-registers.e2e-spec.ts`
  Expected: PASS.

  Then: `npm --prefix api run lint` and `npm --prefix api run build` → clean.

- [ ] **Step 5: Commit**

  ```bash
  git add api/src/common/csv.ts api/src/reports api/src/app.module.ts api/src/staff/staff.schemas.ts api/test/helpers/report-fixtures.ts api/test/reports.e2e-spec.ts api/test/report-csv.spec.ts api/test/report-registers.e2e-spec.ts
  git commit -m "feat(api): add the report engine and money registers"
  ```

## Task 2: The remaining sixteen registers

**Files:**
- Modify: `api/src/reports/registers.ts`
- Modify: `api/test/report-registers.e2e-spec.ts`
- Modify: `api/test/reports.e2e-spec.ts` (metadata count 7 → 23)

**Interfaces:**
- Consumes: `ReportDefinition`, `ReportContext`, `REGISTERS`, the engine, and `seedReportFixtures` from Task 1.
- Produces: `REGISTERS.length === 23`. No new public functions.

**Behavior:** Port each definition from `backend/src/reports/registers.js` with the same SQL filters, joins, order, `LIMIT 1000`, columns, and summary functions. Postgres rewrites are the same as Task 1. The six subscription-event registers are one factory over `["cancel", "transfer", "freeze", "upgrade", "extend", "downgrade"]`, mirroring legacy: each filters `e.type = ${type}` and uses the shared columns with conditional transfer/new-plan/from-to columns.

Notes per register:
- Session / Recorded / Deleted Session: join `session_feedback`, `clients`, `users`; filter `sf.status` for recorded (`closed`) and deleted (`deleted`); range on `sf.created_at` converted to IST date; search on client name, phone, or trainer name.
- Coupon: `created_at` IST date; `active` boolean; `value` stays a text column; summary sums `used_count` and counts active.
- Expired Membership: end date range, `s.status NOT IN ('cancelled','deleted')`, client not deleted. This is the legacy filter; it intentionally includes active memberships whose end date falls in the range.
- Expired Session: same status filter, `sessions_total` / `sessions_used`, summary sums `GREATEST(sessions_total - sessions_used, 0)`.
- Deleted Subscription: `(s.status = 'deleted' OR c.status = 'deleted')` and start-date range.
- Trial: `pl.is_free_trial = true`.
- Subscription events: join `subscription_events` → subscriptions → clients/plans, left join new plan and `new_client`; `to_client` is `TRIM(nc.first_name || ' ' || COALESCE(nc.last_name,''))` (the expected transfer row is `Isha`); `COALESCE(e.amount_paise,0)` and `COALESCE(e.fee_paise,0)` so summaries never sum nulls.
- Course Orders: `program_members.joined_at` IST date, program price, `fee_status = CASE WHEN p.price_paise = 0 THEN 'free' ELSE 'not_collected' END`.
- Receipt Register Log: range on `p.created_at` IST date (not `paid_at`), order by `created_at DESC`.
- Recurring Payments: same filter as legacy (`payment_status IN ('pending','partial') OR total > paid`).

**Expected values (2026-10-01 … 2026-10-31 unless stated):**

| Register | Rows and summary |
|---|---|
| Session | 3 rows; sessions 3; average rating 4.0; open requests 1 |
| Recorded Session | 1 row (SF2); recorded 1; average 5.0 |
| Deleted Session | 1 row (SF3); deleted 1 |
| Coupon | 1 row (CP1); coupons 1; redemptions 3; active 1 |
| Expired Membership (2026-09-01…2026-10-31) | 3 rows (S2, S3, S5); sale value 300000; outstanding 100000 |
| Expired Session (2026-10-01…2026-10-31) | 2 rows (S2, S5); remaining sessions 3 |
| Deleted Subscription | 1 row (S4); value 100000 |
| Trial | 1 row (S5); trials 1; active trials 1; converted 0 |
| Cancel | 1 row; amount 1000; fees 100 |
| Transfer | 1 row; `to_client` "Isha"; fees 500 |
| Freeze | 1 row; from 2026-10-13; to 2026-10-20; days 7; fees 200 |
| Upgrade | 1 row; `new_plan_name` Premium; amount 50000 |
| Extension | 1 row; days 7; amount 20000; fees 100 |
| Downgrade | 1 row; `new_plan_name` Standard; amount 0 |
| Course Orders | 1 row; course orders 1; recorded value 150000; free enrolments 0 |
| Receipt Register Log | 4 rows (P1, P2, P3, P5; P4 is excluded because it was created in November); paid total 340000 |
| Recurring Payments | 1 row (S1); outstanding 50000 |

**Steps:**
- [ ] **Step 1: Extend the failing register tests**

  Add one `describe` per register with the rows and summaries above. Add:
  - `GET /reports/coupon-code-register?from=2026-10-01&to=2026-10-01` after seeding one coupon at `2026-10-01T00:30:00+05:30` and one at `2026-09-30T23:30:00+05:30` → exactly 1 row (the IST-midnight boundary).
  - `GET /reports/coupon-code-register?from=2026-10-01&to=2026-10-31&q=%25` → 0 rows (wildcard escaped); `q=SAVE` → 1 row.
  - `GET /reports/updated-receipt-register?from=2026-10-01&to=2026-10-31` excludes P4 and includes P1/P2/P3/P5.
  - `GET /reports/updated-receipt-register?from=2026-10-01&to=2026-10-01` after seeding payments created at `2026-09-30T23:30:00+05:30` and `2026-10-01T00:30:00+05:30` → exactly 1 row (the IST-midnight boundary).
  - Future range: pin `today = todayISO()` in `reports.e2e-spec.ts`; call `expiry-membership-resgister-future` without dates → `from=today`, `to=addDays(today, 30)`.
  - Change `reports.e2e-spec.ts` metadata expectation to 23 registers and 0 analyses.

- [ ] **Step 2: Run the tests to verify they fail**

  Run: `npm --prefix api test -- test/report-registers.e2e-spec.ts test/reports.e2e-spec.ts`
  Expected: FAIL — the sixteen slugs are unknown (404).

- [ ] **Step 3: Implement the sixteen definitions**

  Add them to `REGISTERS` and reorder the array to exactly R1–R23 from the report matrix: the seven registers from Task 1 plus the sixteen here, with the six event registers in cancel, transfer, freeze, upgrade, extend, downgrade order.

- [ ] **Step 4: Run the tests to verify they pass**

  Run: `npm --prefix api test -- test/report-registers.e2e-spec.ts test/reports.e2e-spec.ts`
  Expected: PASS.

  Then `npm --prefix api run lint` and `npm --prefix api run build` → clean.

- [ ] **Step 5: Commit**

  ```bash
  git add api/src/reports/registers.ts api/test/report-registers.e2e-spec.ts api/test/reports.e2e-spec.ts
  git commit -m "feat(api): add the remaining account registers"
  ```

## Task 3: The twenty analyses

**Files:**
- Modify: `api/src/reports/analysis.ts`
- Create: `api/test/report-analysis.e2e-spec.ts`
- Modify: `api/test/reports.e2e-spec.ts` (metadata count 23 → 43)

**Interfaces:**
- Consumes: `ReportDefinition`, `ReportContext`, `ANALYSIS`, the engine, `seedReportFixtures`, `seedBranchBFixtures`.
- Produces: `ANALYSIS.length === 20` and `REGISTERS.length === 23` (43 total).

**Behavior:** Port all twenty definitions from `backend/src/reports/analysis.js` exactly. Postgres grouping:
- Day buckets: `to_char(<timestamp> AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day`, grouped by the same expression, ordered `day DESC`.
- Month buckets: `to_char(<date>, 'YYYY-MM') AS month`.
- Traffic uses `COUNT(*)` and `COUNT(DISTINCT a.client_id)`; repeat visits stay a JS column value.
- P&L uses two CTEs (`months`, `spend`) and a `UNION` so a month present only in expenses still appears.
- Branch Analysis sets `crossBranch: true` and ignores `branchId`; it counts all branches, including clients with status `deleted` (legacy `COUNT(*)`), active subscriptions, paid collections in range, and expenses in range.
- Percent columns are JS `value` functions returning integers; CSV adds `%`.
- Normalize `Decimal` from `AVG`/`ROUND` through the engine; do not cast to string.
- Revenue Forecast has `range: "future"`, `span: 90`; Expired Session already has `span: 30`.

**Expected values (2026-10-01 … 2026-10-31 unless stated):**

| Analysis | Rows and summary |
|---|---|
| Traffic | 2 rows: 2026-10-02 (1, 1, 0), 2026-10-01 (2, 2, 0); check-ins 3; days 2; average 1.5; busiest 2026-10-01 |
| Members | 5 groups: active/Female 2, active/Male 1, expired/Male 1, enquiry/Female 1, deleted/Male 1; members joined 6; active 3; groups 5 |
| Enquiry FollowUp Stage | 3 rows: tapped/done 1, untapped/open 1, tapped/open 1; follow-ups 3; done 1; open 2 |
| Collection | 3 rows: Cash (2, 250000, 50000), UPI (2, 140000, 0), Card (1, 10000, 0); receipts 5; collected 400000; modes 3 |
| Subscriptions | 3 rows: Standard (2, 1, 200000, 150000), Premium (1, 0, 200000, 200000), Trial (1, 1, 0, 0); subscriptions 4; sale value 400000; collected 350000 |
| Follow up | 2 rows: Trainer One (2, 1, 1, 50), Unassigned (1, 0, 1, 0); follow-ups 3; done 1; completion 33% |
| Conversion | Facebook (1, 1, 100), Google (1, 0, 0); enquiries 2; converted 1; conversion 50% |
| Enquiry | tapped/converted (1, 50000), untapped/open (1, 30000); enquiries 2; expected value 80000; stages 2 |
| Staff conversion | Desk One (1, 1, 100), Trainer One (1, 0, 0); enquiries 2; converted 1; conversion 50% |
| Expense | Rent (1, 30000), Salary (1, 50000); expenses 80000; entries 2; top category Salary |
| P&L (2026-09-01…2026-10-31) | 2026-10 (350000, 80000, 270000), 2026-09 (0, 10000, −10000); collected 350000; expenses 90000; profit 260000; margin 74% |
| Billing | 4 days: 10-02 (1, 40000, 100000), 10-06 (1, 200000, 200000), 10-10 (1, 100000, 100000), 10-20 (1, 10000, 100000); receipts 4; collected 350000; billed 500000 |
| Sales leaderboard | Desk One (3, 150000), Trainer Two (1, 200000); top seller Trainer Two (legacy `ORDER BY collected DESC`); receipts 4; collected 350000 |
| Daily collection | 5 days; collected 350000; cancelled 50000; days 5 |
| PT | Trainer One (2, 3.5, 1, 0), Trainer Two (1, 5, 0, 1); sessions 3; trainers 2; open requests 1 |
| TR leaderboard | Trainer One (1, 2, 100000), Trainer Two (2, 2, 300000); top Trainer Two; subscriptions 4; sale value 400000 |
| Revenue Forecast (2026-10-01…2026-12-31) | 2026-10 (1, 0, 0), 2026-12 (1, 100000, 100000); expected renewals 2; forecast 100000; unpaid 100000 |
| Weight Loss | 1 row (C1, 80, 75); transformations 1; members 1; trainers 1 |
| Lead Source | Facebook (1, 1, 50000), Google (1, 0, 30000); enquiries 2; converted 1; sources 2 |
| Branch Analysis | Branch A (6 members, 2 active subs, 350000, 80000, 270000), Branch B (1, 0, 25000, 5000, 20000); branches 2; members 7; collected 375000 |

**Steps:**
- [ ] **Step 1: Write the failing analysis tests**

  `api/test/report-analysis.e2e-spec.ts` seeds the shared fixture with `seedReportFixtures` for A and `seedBranchBFixtures` for B, logs in as manager A, and asserts the table above. Where the legacy `ORDER BY` leaves a tie (Members, Subscriptions, Conversion, Enquiry, Staff conversion, Lead Source), assert the rows by their group key and values, not by array order. Add:
  - `GET /reports/gym-traffic?from=2026-10-01&to=2026-10-01` includes the 00:30 IST check-in and excludes the 23:30 IST previous-day check-in.
  - Branch Analysis returns both branches for manager A and manager B (it is the one cross-branch report); front desk gets 403.
  - `reports.e2e-spec.ts` metadata expects 23 registers and 20 analyses, 43 unique slugs total.

- [ ] **Step 2: Run the tests to verify they fail**

  Run: `npm --prefix api test -- test/report-analysis.e2e-spec.ts test/reports.e2e-spec.ts`
  Expected: FAIL — analysis is empty and the slugs are unknown.

- [ ] **Step 3: Implement the twenty analyses**

  Add them to `ANALYSIS` in legacy order. Set `crossBranch: true` only on Branch Analysis.

- [ ] **Step 4: Run the tests to verify they pass**

  Run: `npm --prefix api test -- test/report-analysis.e2e-spec.ts test/reports.e2e-spec.ts`
  Expected: PASS.

  Then `npm --prefix api run lint` and `npm --prefix api run build` → clean.

- [ ] **Step 5: Commit**

  ```bash
  git add api/src/reports/analysis.ts api/test/report-analysis.e2e-spec.ts api/test/reports.e2e-spec.ts
  git commit -m "feat(api): add all report analyses"
  ```

## Task 4: Report screens

**Files:**
- Create: `frontend/src/app/(app)/reports/page.tsx`
- Create: `frontend/src/app/(app)/reports/[slug]/page.tsx`
- Create: `frontend/src/components/reports/report-view.tsx`
- Modify: `frontend/src/lib/api.ts` (add `apiDownload`)
- Modify: `frontend/src/lib/types.ts` (add report types)
- Modify: `frontend/src/lib/navigation.ts` (add the `reports:read` permission to the Reports item)

**Interfaces:**
- Produces in `frontend/src/lib/api.ts`:
  ```ts
  export function apiDownload(path: string, fallbackFilename: string): Promise<void>;
  ```
  Fetches `/api/v1${path}` with `accept: text/csv`; on `!ok` throws `ApiError` parsed from JSON; otherwise reads `blob()`, takes the filename from `content-disposition` (`filename="..."`) or the fallback, creates an object URL, clicks a temporary anchor, and revokes the URL.
- Produces in `frontend/src/lib/types.ts`:
  ```ts
  export type ReportColumnType = "text" | "date" | "datetime" | "money" | "number" | "percent" | "badge" | "client";
  export interface ReportColumn { key: string; label: string; type?: ReportColumnType }
  export interface ReportSummary { label: string; value: string | number; type?: "money" }
  export interface ReportListItem { slug: string; title: string; description: string; searchable?: boolean }
  export interface ReportsIndexResponse { registers: ReportListItem[]; analysis: ReportListItem[] }
  export interface ReportResponse { slug: string; title: string; description: string; from: string; to: string; searchable: boolean; columns: ReportColumn[]; rows: Record<string, unknown>[]; summary: ReportSummary[] }
  ```
- `ReportView({ initialData }: { initialData: ReportResponse })` is a client component.

**Routes and behavior:**
- `/reports` is a Server Component: `apiGetServer<ReportsIndexResponse>("/reports")`, renders two sections ("Registers", "Analysis") of linked cards, each with title, description, and a "Searchable" hint where true.
- `/reports/[slug]` is a Server Component with `params: Promise<{ slug: string }>`. It fetches `/reports/${slug}`, and on `ApiError` status 404 calls `notFound()`.
- Controls: `from` and `to` date inputs (defaults from the response), `q` input shown only when `searchable`, "Apply", "Reset" (restores the response defaults), "Download CSV", "Print". Apply and Reset are `print:hidden`.
- Fetching: TanStack Query with key `["report", slug, applied.from, applied.to, applied.q]`; `initialData` only for the first key; `placeholderData: (previous) => previous` so the table stays visible while refetching.
- Summary renders as cards above the table; a `money` summary uses `formatINR`.
- Table headers use the column labels; each cell renders by type: `money` → `formatINR(Number(value))`, `date` → `formatDate(String(value))`, `datetime` → `formatDateTime(String(value))`, `percent` → `${value}%`, `badge` → `<Badge variant="outline">{value}</Badge>`, `number`/`text` → `String(value ?? "—")`, `client` already a string. `null` renders `—`. An empty result renders one row spanning all columns with "No records in this range."
- CSV: `apiDownload(`/reports/${slug}/csv?${new URLSearchParams({ from, to, ...(q ? { q } : {}) })}`, `${slug}.csv`)`.
- Print: `window.print()`. The existing `print:hidden` on the app sidebar/header and `@media print` rules in `globals.css` already handle layout; the report page keeps the summary and table visible and hides controls.
- Accessibility: every input has a `<Label>`; the Apply button submits a `<form>`; the table has `<th scope="col">`; the print button has an accessible name.

**Steps:**
- [ ] **Step 1: Add the types and `apiDownload`**

  Implement exactly as above; reuse `parseJson`/`ApiError` semantics.

- [ ] **Step 2: Build the index and detail pages**

  `frontend/src/app/(app)/reports/page.tsx` and `frontend/src/app/(app)/reports/[slug]/page.tsx`, following the existing server-page pattern (`apiGetServer`, `params: Promise<…>`, `notFound()`). Add `permission: "reports:read"` to the existing Reports navigation item so front desk and trainer do not see it.

- [ ] **Step 3: Build `ReportView`**

  Controls, query, summary cards, table, CSV, print. Use existing UI primitives (`Button`, `Input`, `Label`, `Card`, `Badge`, `EmptyState` if present).

- [ ] **Step 4: Verify**

  Run: `npm --prefix frontend run typecheck` → PASS.
  Run: `npm --prefix frontend run lint` → PASS.
  Run: `npm --prefix frontend run build -- --webpack` → PASS.
  Manual walkthrough with the API and frontend running, logged in as owner: open `/reports`, open Collection Report, change the range, search, download CSV, print preview. Record the result in the task notes (not a committed file).

- [ ] **Step 5: Commit**

  ```bash
  git add frontend/src/app/'(app)'/reports frontend/src/components/reports frontend/src/lib/api.ts frontend/src/lib/types.ts frontend/src/lib/navigation.ts
  git commit -m "feat(web): add the reports browser and CSV download"
  ```

## Task 5: Branch and fitness-center settings

**Files:**
- Create: `api/src/settings/settings.module.ts`
- Create: `api/src/settings/settings.schemas.ts`
- Create: `api/src/settings/settings.service.ts`
- Create: `api/src/settings/settings.controller.ts`
- Modify: `api/src/app.module.ts`
- Create: `api/test/settings.e2e-spec.ts`
- Create: `frontend/src/app/(app)/settings/page.tsx`
- Create: `frontend/src/app/(app)/settings/branch/page.tsx`
- Create: `frontend/src/app/(app)/settings/fitness-center/page.tsx`
- Create: `frontend/src/components/settings/branch-profile-form.tsx`
- Create: `frontend/src/components/settings/fitness-center-form.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces `api/src/settings/settings.schemas.ts`:
  ```ts
  export const CURRENCIES = ["INR","USD","CHF","EUR","AED","SCR","KWD","MAD","OMR","QAR","PKR"] as const;
  export const branchProfileSchema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    code: z.string().trim().regex(/^[A-Za-z0-9-]{2,20}$/).transform((value) => value.toUpperCase()).optional(),
    address1: optionalText(160), address2: optionalText(160), city: optionalText(80), state: optionalText(80),
    pincode: optionalText(10), phone: optionalText(20),
    email: z.union([z.literal(""), z.null(), z.string().trim().email().max(160)]).optional(),
    currency: z.enum(CURRENCIES).optional(),
    timezone: z.string().trim().min(1).max(64).optional()
  }).strict().refine((input) => Object.keys(input).length > 0, "Provide at least one field");
  export const FC_BOOL_KEYS = [...] as const;
  export const FC_TEXT_KEYS = [...] as const;
  export const FC_NUMBER_KEYS = ["mem_block_days"] as const;
  export const fitnessCenterSchema = z.object({ ...each key optional with the right type }).strict();
  ```
- `FC_BOOL_KEYS`: `send_message_on_enquiry`, `send_message_on_expiry`, `send_message_on_birthday`, `email_on_bill_generation`, `show_live_traffic`, `allow_diet_plan`, `allow_workout_plan`, `allow_personal_training`, `allow_qr_tab`, `allow_recipes`, `show_batch_info`, `show_appointments`, `allow_freezing`, `class_limiter`, `auto_approve_challenge`, `auto_approve_community`, `nav_left_align`, `renew_add_subs`, `only_pt_request_cancel`.
- `FC_TEXT_KEYS`: `website_url`, `web_app_url`, `android_app_url`, `ios_app_url`, `daily_export_email`, `dashboard_select`, `checkin_search_by`, `cancel_pt_session_access`, `push_notification_to` (each `z.string().trim().max(300).optional()`).
- `FC_NUMBER_KEYS`: `mem_block_days` (`z.number().int().min(0).max(3650).optional()`).
- Deliberately excluded from the schema and response: `freeze_max_days` (Phase 1 billing), `has_biometric`, `essl_server`, `biometric_serial`, `biometric_serial_two`, `enable_pt_biometric`, `biometric_email_alert`, `biometric_alert_email`, `has_vital`, `vital_device_id`, `vital_mqtt_client_id`, `vital_display_message`, `vital_display_ou_id`.
- Produces `settings.service.ts`:
  - `getBranch(user): Promise<BranchJson>` — `{ id, name, code, address1, address2, city, state, country, pincode, phone, email, logo, currency, timezone, created_at }`.
  - `updateBranch(user, input)` — resolves branch from session, uppercases `code`, checks another branch does not own it (case-sensitive after uppercase), updates only provided fields, writes audit `branch.update` with `{ name, code }` in the same transaction, returns `getBranch`.
  - `getFitnessCenter(user): Promise<Record<string, boolean | string | number>>` — reads `fc_settings`, merges defaults, returns only the allowed keys with booleans as real booleans.
  - `updateFitnessCenter(user, input)` — reads the raw stored JSON, merges only provided allowed keys, writes `1`/`0` for booleans, floors non-negative numbers, trims text, writes the setting, audits `fc.settings`, returns the merged view. Unknown stored keys survive untouched.
  - Defaults match legacy: every boolean except `email_on_bill_generation`, `class_limiter`, `auto_approve_challenge`, `auto_approve_community`, `nav_left_align`, `only_pt_request_cancel` defaults to `1`; those six default to `0`; `mem_block_days` 0; `dashboard_select` "New UI"; `checkin_search_by` "Mobile Number"; `cancel_pt_session_access` "Head Trainer"; all URLs/email/push text empty.
- Routes:
  - `GET /settings/branch` → `BranchJson`, `settings:read`
  - `PATCH /settings/branch` → `BranchJson`, `settings:write`
  - `GET /settings/fitness-center` → flat settings object, `settings:read`
  - `PATCH /settings/fitness-center` → flat settings object, `settings:write`
- Frontend types: `BranchProfileJson` mirrors `BranchJson` (`id`, `name`, `code`, `address1`, `address2`, `city`, `state`, `country`, `pincode`, `phone`, `email`, `logo`, `currency`, `timezone`, `created_at`); `FitnessCenterSettings` is `Record<string, boolean | string | number>`.
- Screens:
  - `/settings` overview: cards linking to Billing settings, Branch profile, Fitness center.
  - `/settings/branch`: form with name, code, address1, address2, city, state, pincode, phone, email, currency select, timezone. Save via `apiSend` PATCH, toast, `router.refresh()`. Disable Save while pending.
  - `/settings/fitness-center`: grouped toggles (Messaging, App, Operations, Links, Preferences) using the key lists above; number input for `mem_block_days`; text inputs for the text keys. Save via PATCH.
  - Navigation Settings group: `Overview /settings`, `Billing settings /settings/billing`, `Branch profile /settings/branch`, `Fitness center /settings/fitness-center`, all with `permission: "settings:read"`.
- Tests:
  - manager GET branch A → name/code/currency/timezone; PATCH name and city → 200 and persisted; audit row `branch.update` exists.
  - PATCH code to branch B's code → 400 `VALIDATION_FAILED`, field `code`; PATCH the same branch's own code → 200.
  - fc defaults: `send_message_on_enquiry === true`, `email_on_bill_generation === false`, `mem_block_days === 0`, `dashboard_select === "New UI"`.
  - PATCH `{ allow_qr_tab: false, website_url: "https://example.com" }` → response has both changed, other defaults intact; raw `setting.value` JSON has `allow_qr_tab: 0`.
  - Seed raw `fc_settings` with `has_biometric: 1`, `vital_device_id: "v1"`, `freeze_max_days: "45"`; PATCH a Phase 3 key; read the raw setting row and assert all three foreign keys are unchanged.
  - Unknown body key → 400; invalid currency → 400; invalid code `A` → 400; invalid email → 400.
  - Front desk → 403 on both GETs and PATCHes; trainer → 403; owner B sees branch B only.

**Steps:**
- [ ] **Step 1: Write the failing settings API tests**

  `api/test/settings.e2e-spec.ts` covers every bullet in Tests above, including the raw foreign-key preservation and the cross-branch `code` collision.

- [ ] **Step 2: Run the tests and watch them fail**

  Run: `npm --prefix api test -- test/settings.e2e-spec.ts`
  Expected: FAIL with `404` for `/api/v1/settings/branch`.

- [ ] **Step 3: Implement the settings module**

  Add the schemas, service, controller, and `SettingsModule`; register it in `api/src/app.module.ts`. Keep the excluded legacy keys out of the schema and the response.

- [ ] **Step 4: Run the API checks**

  Run: `npm --prefix api test -- test/settings.e2e-spec.ts` → PASS.
  Then `npm --prefix api run lint` and `npm --prefix api run build` → clean.

- [ ] **Step 5: Commit the API**

  ```bash
  git add api/src/settings api/src/app.module.ts api/test/settings.e2e-spec.ts
  git commit -m "feat(api): add branch and fitness-center settings"
  ```

- [ ] **Step 6: Build the settings screens**

  Add the types, the three pages, the two forms, and the Settings navigation group exactly as described above. The overview links to the existing `/settings/billing` page; do not recreate it.

- [ ] **Step 7: Verify and walk through**

  Run: `npm --prefix frontend run typecheck` → PASS.
  Run: `npm --prefix frontend run lint` → PASS.
  Run: `npm --prefix frontend run build -- --webpack` → PASS.
  As owner: edit the branch name and city, reload, toggle one app setting, edit `mem_block_days`, save, reload, and confirm the values persist. As front desk: the Settings group is absent.

- [ ] **Step 8: Commit the screens**

  ```bash
  git add frontend/src/app/'(app)'/settings frontend/src/components/settings frontend/src/lib/types.ts frontend/src/lib/navigation.ts
  git commit -m "feat(web): add settings screens"
  ```

## Task 6: Local notifications, WhatsApp settings/history, and the appointment hook

**Files:**
- Create: `api/src/notifications/notifications.module.ts`
- Create: `api/src/notifications/notifications.schemas.ts`
- Create: `api/src/notifications/notifications.serializer.ts`
- Create: `api/src/notifications/notifications.service.ts`
- Create: `api/src/notifications/notifications.controller.ts`
- Create: `api/src/notifications/whatsapp.service.ts`
- Create: `api/src/notifications/whatsapp.controller.ts`
- Modify: `api/src/appointments/appointments.service.ts`
- Modify: `api/src/app.module.ts`
- Create: `api/test/notifications.e2e-spec.ts`
- Modify: `api/test/appointments.e2e-spec.ts`
- Create: `frontend/src/app/(app)/notifications/page.tsx`
- Create: `frontend/src/app/(app)/notifications/whatsapp/page.tsx`
- Create: `frontend/src/app/(app)/notifications/whatsapp/settings/page.tsx`
- Create: `frontend/src/app/(app)/notifications/whatsapp/history/page.tsx`
- Create: `frontend/src/components/notifications/compose-form.tsx`
- Create: `frontend/src/components/notifications/whatsapp-panel.tsx`
- Create: `frontend/src/components/notifications/whatsapp-settings-form.tsx`
- Create: `frontend/src/components/notifications/whatsapp-history.tsx`
- Modify: `frontend/src/components/appointments/appointment-dialog.tsx` (label only)
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- `NOTIFICATION_GROUPS` (value/label): `all_enquiries` "All enquiries", `male_enquiries` "Male enquiries", `female_enquiries` "Female enquiries", `male_members` "Male members", `female_members` "Female members", `expired` "Expired members", `all_members` "Active members". The form defaults to `all_enquiries`.
- `WA_TRIGGERS` (key/label): `birthday`, `balance_due`, `on_expiry`, `before_expiry`, `after_expiry`, `irregular`, `event`, `welcome`.
- `WA_SALUTATIONS`: `First name`, `Full name`, `Dear member`, `Sir / Madam`.
- `WHATSAPP_DEFAULTS` exactly as the legacy `readJson` fallback in `backend/src/routes/notifications.js`: all eight triggers `1` except `event: 0`; `salutation: "First name"`; the birthday, irregular, enquiry, and bill templates; and the bill/before-expiry/after-expiry/on-expiry/balance-due/paid suffixes.
- Message serializer: `{ id, branch_id, channel, client_id, recipient, subject, body, status, provider, related_type, related_id, error, sent_at, created_at }` with ISO timestamps.
- Frontend types: `MessageJson` mirrors the message serializer; `NotificationsResponse` is `{ groups: { value: string; label: string }[]; services: { id: number; name: string }[]; recent: MessageJson[] }`; `WhatsAppResponse` is `{ number: string; linked_at: string; settings: WhatsAppSettings; tests: MessageJson[] }`; `WhatsAppSettings` holds the eight boolean triggers, `salutation`, and the ten template/suffix strings; `WhatsAppHistoryResponse` is `{ rows: MessageJson[]; total: number; page: number; limit: number; stats: Record<string, number>; from: string; to: string }`.
- Routes:
  - `GET /notifications` → `{ groups: NOTIFICATION_GROUPS, services: [{ id, name }], recent: MessageJson[] }` (active branch services; recent 20 `channel = 'notification'` rows ordered `id DESC`), `notifications:read`
  - `POST /notifications` body `{ group, serviceId?, title, body }` → `{ queued: number }` 201, `notifications:write`
  - `GET /whatsapp` → `{ number, linked_at, settings, tests: MessageJson[] }` (last 10 WhatsApp rows), `notifications:read`
  - `POST /whatsapp/number` body `{ phone }` → `{ number }`, `notifications:write`
  - `POST /whatsapp/logout` → `{ linked_at: "" }`, `notifications:write`
  - `POST /whatsapp/test` body `{ countryCode?, mobile, body }` → `{ message: MessageJson }` 201, `notifications:write`
  - `GET /whatsapp/settings` → `{ triggers: WA_TRIGGERS, salutations: WA_SALUTATIONS, settings }`, `notifications:read`
  - `PATCH /whatsapp/settings` → `{ settings }`, `notifications:write`
  - `GET /whatsapp/history?from&to&status&page&limit` → `{ rows, total, page, limit, stats, from, to }`, `notifications:read`
  - `POST /whatsapp/history/resend` body `{ ids: number[] }` → `{ requeued: number }`, `notifications:write`
- Request schemas are `.strict()`: notification `group` is the seven-value enum, `serviceId` a positive integer, `title` 1–160, `body` 1–2000; WhatsApp number/test and history filters validate every query parameter the controller reads; settings PATCH accepts only the eight triggers, salutation, and ten template/suffix keys.
- Notification queue behavior:
  - Recipient filter mirrors legacy: `all_enquiries` = status `enquiry`; `male_enquiries`/`female_enquiries` = enquiry + gender; `male_members`/`female_members` = status `active` + gender; `expired` = `expired`/`inactive`; `all_members` = `active`; always exclude `deleted`.
  - With `serviceId`, keep clients that have an active subscription whose plan `categories_json::text LIKE '%<serviceId>%'`. Validate the service belongs to the branch and is active, otherwise 400.
  - `{{name}}` (case-insensitive, optional spaces) is replaced with the client first name.
  - Each row: `channel = 'notification'`, `recipient = phone`, `subject = title`, `body = personalized`, `status = 'queued'`, `provider = 'local-outbox'`, `relatedType = 'notification'`, `createdBy = user.id`. Batched `createMany` inside the transaction, then audit `notification.queue` with `{ group, serviceId, count }`.
  - Zero recipients is a valid 201 with `{ queued: 0 }` and an audit row.
- WhatsApp behavior:
  - Number: strip everything except digits and `+`, require 10–15 digits, store `whatsapp_number`; audit `whatsapp.number` with `{ number }`.
  - Logout: clear `whatsapp_linked_at`; audit `whatsapp.logout`.
  - Test: `countryCode` defaults `+91`, digits only, mobile 10–15 digits; queue `channel='whatsapp'`, subject "Test message", `relatedType='test'`, provider `local-outbox`; audit `whatsapp.test` with `{ recipient }`.
  - Settings: read `whatsapp_settings`, merge defaults, return booleans; PATCH merges provided trigger booleans (store `0`/`1`), salutation enum, and the ten template/suffix strings (max 2000). Preserve stored keys not in the schema; audit `whatsapp.settings` with `{ fields: Object.keys(input) }`.
  - History: default `from = today − 6`, `to = today`; Kolkata day boundaries; optional status `queued|sent|failed`; order `id DESC`; `limit` default 500 max 500 for history rows (screen needs the full week), `page` defaults 1. Stats: today count, today sent, week count (last 7 days including today), week sent, and total queued for the branch/channel.
  - Resend: dedupe positive integer ids, max 100, `updateMany` where `id in ids`, `branchId`, `channel = 'whatsapp'`; set `status='queued'`, `sentAt=null`, `error=null`; audit `whatsapp.resend` with `{ ids, count }`; return the actual count.
- Appointment hook: modify `assertClient` to select `{ id, firstName, phone }` and return it. In `create`, after the appointment row is written and before the audit, if `notifyClient` is true create a message in the same `tx`:
  `channel: "whatsapp"`, `clientId`, `recipient: client.phone`, `subject: "Appointment scheduled"`, `body: "Hello ${client.firstName}, your ${purpose} appointment is booked for ${input.date} at ${input.startTime}."`, `status: "queued"`, `provider: "local-outbox"`, `relatedType: "appointment"`, `relatedId: row.id`, `createdBy: user.id`.
  In `update`, queue only when `input.notifyClient === true`, using the merged `purpose ?? existing.purpose`, `input.date ?? isoDate(existing.date)` (always format the date as `YYYY-MM-DD` in the body), `input.startTime ?? existing.startTime`, and the client after any `clientId` change. If the appointment has no client, queue nothing.
- Screens:
  - `/notifications`: compose form (group select, service select optional, title, body) + recent 20 table.
  - `/notifications/whatsapp`: current number, linked-at text, save-number form, logout, test-message form, last 10 messages.
  - `/notifications/whatsapp/settings`: eight trigger toggles, salutation select, ten template/suffix textareas.
  - `/notifications/whatsapp/history`: date range, status filter, stats cards, table, checkboxes + "Re-queue selected".
  - Navigation group "Notifications" (icon `Bell`): Send notification `/notifications`, WhatsApp `/notifications/whatsapp`, WhatsApp settings `/notifications/whatsapp/settings`, Message history `/notifications/whatsapp/history`; all `permission: "notifications:read"`.
  - Appointment dialog: change "Queue notification (delivery in Phase 3)" to "Queue WhatsApp notification (local outbox)".
- Tests:
  - Notification queue: group `all_members` queues 3 (C1, C2, C6), `male_members` queues 1 (C1), `expired` queues 1 (C3), `all_enquiries` queues 1 (C4); service filter narrows correctly; `{{ name }}` personalizes; zero recipients returns 0.
  - WhatsApp number invalid → 400; valid normalizes; test message row; settings defaults and merge; history stats with rows at IST boundaries; status filter; resend only touches branch A WhatsApp rows (seed a branch B row and a branch A notification row and prove both unchanged).
  - Appointment create with `notifyClient: true` → one WhatsApp message with the exact body; create with false → none; update with `notifyClient: true` → a second queued message; update without → none. Update the existing appointment test that asserted "stores notify_client without sending".
  - Front desk can read notifications and queue; front desk gets 403 on `app-content`/`facility`/`settings`/`reports` (covered in those tasks); trainer gets 403 on notifications.

**Steps:**
- [ ] **Step 1: Write the failing notification, WhatsApp, and appointment-hook tests**

  `api/test/notifications.e2e-spec.ts` covers every bullet in Tests above, including the IST-boundary history rows and the branch/channel resend filter. Extend `api/test/appointments.e2e-spec.ts` for the create/update hook and replace the old "stores notify_client without sending" assertion.

- [ ] **Step 2: Run the tests and watch them fail**

  Run: `npm --prefix api test -- test/notifications.e2e-spec.ts test/appointments.e2e-spec.ts`
  Expected: FAIL with `404` for `/api/v1/notifications`, `/api/v1/whatsapp`, and the missing message assertions.

- [ ] **Step 3: Implement the notifications and WhatsApp modules**

  Add the schemas, serializer, services, controllers, and `NotificationsModule`; register it in `api/src/app.module.ts`. Keep every queued row local (`provider = "local-outbox"`).

- [ ] **Step 4: Add the appointment hook**

  Modify `assertClient`, `create`, and `update` as described. The message insert and the appointment write share one transaction.

- [ ] **Step 5: Run the API checks**

  Run: `npm --prefix api test -- test/notifications.e2e-spec.ts test/appointments.e2e-spec.ts` → PASS.
  Then `npm --prefix api run lint` and `npm --prefix api run build` → clean.

- [ ] **Step 6: Commit the API**

  ```bash
  git add api/src/notifications api/src/appointments api/src/app.module.ts api/test/notifications.e2e-spec.ts api/test/appointments.e2e-spec.ts
  git commit -m "feat(api): add the local notification outbox"
  ```

- [ ] **Step 7: Build the notification and WhatsApp screens**

  Add the types, four pages, four components, the Notifications navigation group, and the appointment dialog label change exactly as described above.

- [ ] **Step 8: Verify and walk through**

  Run: `npm --prefix frontend run typecheck` → PASS.
  Run: `npm --prefix frontend run lint` → PASS.
  Run: `npm --prefix frontend run build -- --webpack` → PASS.
  As manager: queue an `all_members` notification; save a WhatsApp number; send a test message; change one trigger and one template; filter history by status and re-queue a row. Confirm every row stays `queued`. As front desk: notifications are visible and queueable; as trainer: the group is absent.

- [ ] **Step 9: Commit the screens**

  ```bash
  git add frontend/src/app/'(app)'/notifications frontend/src/components/notifications frontend/src/components/appointments/appointment-dialog.tsx frontend/src/lib/types.ts frontend/src/lib/navigation.ts
  git commit -m "feat(web): add notification and WhatsApp screens"
  ```

## Task 7: Facility API (equipment, notices, rules, events, general feedback)

**Files:**
- Create: `api/src/facility/facility.module.ts`
- Create: `api/src/facility/facility.schemas.ts`
- Create: `api/src/facility/facility.serializers.ts`
- Create: `api/src/facility/facility.service.ts`
- Create: `api/src/facility/facility.controller.ts`
- Modify: `api/src/app.module.ts`
- Create: `api/test/facility.e2e-spec.ts`

**Interfaces:**
- Constants: `EQUIPMENT_STATUSES = ["Working","Faulty","Inactive"]`, `NOTICE_AUDIENCES = ["Customer","Trainer","All"]`, `EVENT_TYPES = ["Gym Holiday","Public Holiday","Government Holiday","Member Wish"]`.
- Schemas (all `.strict()`):
  - `equipmentFields = { name: string 1–120, serialNumber: optionalText(80), purchaseDate: optionalDate, status: enum optional }`
  - `noticeFields = { title: 1–160, description: optionalText(2000), audience: enum optional, active: boolean optional }`
  - `ruleFields = { title: 1–160, description: optionalText(2000), active: boolean optional }`
  - `eventFields = { title: 1–160, eventDate: required date, type: enum optional, wishText: optionalText(300), description: optionalText(2000), active: boolean optional }`
  - `listQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(200).default(25), q: z.string().trim().max(100).optional() }).strict()`
  - `feedbackQuerySchema = z.object({ from: dateString.optional(), to: dateString.optional() }).strict().superRefine(from <= to)`.
  - Create schemas include required fields; update schemas make every field optional and refine at least one key.
- Serializers (snake_case):
  - equipment `{ id, branch_id, name, serial_number, purchase_date, status, created_at }`
  - notice `{ id, branch_id, title, description, audience, active, created_at }`
  - rule `{ id, branch_id, title, description, active, created_at }`
  - event `{ id, branch_id, title, event_date, type, wish_text, description, active, created_at }`
  - feedback `{ id, client_id, client_code, first_name, last_name, phone, email, rating, body, created_at }`
- Routes (`@Controller("facility")`, `SessionGuard` + `PermissionGuard`):
  - `GET /facility/equipment|notices|rules|events?page&limit&q` → `{ rows, total, page, limit }`, `facility:read`
  - `POST /facility/equipment|notices|rules|events` → created row, `facility:write`, `CsrfGuard`
  - `PATCH /facility/equipment|notices|rules|events/:id` → updated row, `facility:write`, `CsrfGuard`
  - `DELETE /facility/equipment|notices|rules|events/:id` → `{ deleted: true }`, `facility:write`, `CsrfGuard`
  - `GET /facility/feedback?from&to` → `{ rows, total, summary: { count, average }, from, to }`, `facility:read`
  - `GET /facility/feedback/csv?from&to` → `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="feedback.csv"`, `facility:read`
- Service rules:
  - Branch from `resolveBranchId(user)` for every method. List where `{ branchId, ...(q ? { OR: [...] }) }` with `contains` + `mode: "insensitive"` on the legacy search columns (equipment name/serial/status; notice title/description; rule title/description; event title/description).
  - Order `createdAt DESC, id DESC`; `page`/`limit` with `skip`/`take`; `rows` and `total` read in one `$transaction`.
  - Create sets `branchId`; update/delete use `findFirst({ id, branchId })` and throw `404 NOT_FOUND` when absent. Deletes are hard deletes (no `deleted_at` column).
  - Audits in the same transaction: `equipment.create|update|delete`, `notice.*`, `rule.*`, `event.*` (singular entity names).
  - Feedback default `from = addDays(todayISO(), -89)`, `to = todayISO()`; range boundaries `kolkataDayStart(from) … kolkataDayEnd(to)`; join client fields (left join); order `createdAt DESC`; take 500 (legacy cap); `total` is the full filtered count; `summary.count` is the returned row count; `summary.average` is `Number((sum/count).toFixed(1))` or `null`.
  - Feedback CSV columns: Feedback No. (`id`), Customer (first + last), Date & Time (`created_at` ISO), Customer Email (`email`), Rating, Feedback (`body`). Reuse `toCsv`.
- Tests (`api/test/facility.e2e-spec.ts`):
  - CRUD each resource: create → list contains it → update → delete → list empty; audit rows exist.
  - Search by name/title; pagination returns `total` and the requested window.
  - Branch isolation: manager A cannot see branch B rows; `PATCH`/`DELETE` a branch B id → 404.
  - Validation: empty name/title → 400; invalid equipment status, notice audience, event type → 400; unknown body key → 400; event without date → 400.
  - Feedback: seed two rows ratings 4 and 5 in range and one outside; API returns 2 rows, average 4.5; CSV starts with BOM, uses CRLF, has the six headers, money/date rules, and prefixes a body starting `=`.
  - Front desk and trainer → 403 on reads and writes; manager succeeds.
**Steps:**
- [ ] **Step 1: Write the failing facility tests**

  `api/test/facility.e2e-spec.ts` covers every bullet in Tests above, including the CSV encoding and the cross-branch `404`.

- [ ] **Step 2: Run the tests and watch them fail**

  Run: `npm --prefix api test -- test/facility.e2e-spec.ts`
  Expected: FAIL with `404` for `/api/v1/facility/equipment`.

- [ ] **Step 3: Implement the facility module**

  Add the schemas, serializers, service, controller, and `FacilityModule`; register it in `api/src/app.module.ts`. Reuse `toCsv` for the feedback export.

- [ ] **Step 4: Run the API checks**

  Run: `npm --prefix api test -- test/facility.e2e-spec.ts` → PASS.
  Then `npm --prefix api run lint` and `npm --prefix api run build` → clean.

- [ ] **Step 5: Commit**

  ```bash
  git add api/src/facility api/src/app.module.ts api/test/facility.e2e-spec.ts
  git commit -m "feat(api): add the facility records module"
  ```

## Task 8: Facility screens

**Files:**
- Create: `frontend/src/components/records/record-table.tsx`
- Create: `frontend/src/app/(app)/facility/equipment/page.tsx`
- Create: `frontend/src/app/(app)/facility/notices/page.tsx`
- Create: `frontend/src/app/(app)/facility/rules/page.tsx`
- Create: `frontend/src/app/(app)/facility/events/page.tsx`
- Create: `frontend/src/app/(app)/facility/feedback/page.tsx`
- Create: `frontend/src/components/facility/feedback-panel.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- `RecordField` union: `text`, `textarea`, `date`, `number`, `select` (with `options: string[]`), `checkbox`; `name` is the camelCase API key, `rowKey` optionally maps the snake_case response key, `required?: boolean`, `defaultValue?: string | number | boolean`.
- `RecordColumn`: `{ key, label, type?: "date" | "boolean" | "badge" }`.
- `RecordTable({ endpoint, title, singular, columns, fields, searchPlaceholder, initialData, listQuery, createDefaults })` is a client component:
  - `initialData` is `{ rows, total, page, limit }`; `listQuery` is an optional `Record<string, string>` (for example `{ type: "gallery" }`); `createDefaults` is merged into the create body (for example `{ type: "gallery" }`).
  - Builds the list URL with `URLSearchParams` from `listQuery`, `page`, and the applied `q`, and fetches with `apiGet`; TanStack Query key `["records", endpoint, listQuery, page, appliedQ]`, `initialData` only for the first key, `placeholderData: (previous) => previous`.
  - "New {singular}" opens a Dialog; edit opens the same Dialog prefilled from `row[rowKey ?? name]`; delete opens a confirm dialog. Mutations use `apiSend` with the session CSRF token; success invalidates the query and shows a toast. Updates send only the field values; creates send `{ ...createDefaults, ...values }`.
  - Previous/Next pagination from `total`, `page`, `limit`; a search form applies `q` and resets `page` to 1.
  - Boolean columns render "Yes"/"No"; date columns `formatDate`; badge columns `<Badge variant="outline">`.
  - Empty state: "No {title.toLowerCase()} yet."
- Pages pass legacy configs:
  - Equipment: columns `name`, `serial_number`, `purchase_date`, `status`; fields `name` (text, required), `serialNumber` (text, rowKey `serial_number`), `purchaseDate` (date, rowKey `purchase_date`), `status` (select `Working/Faulty/Inactive`).
  - Notices: columns `title`, `description`, `audience`, `active`; fields `title` (required), `description` (textarea), `audience` (select `Customer/Trainer/All`), `active` (checkbox).
  - Rules: columns `title`, `description`, `active`; fields `title` (required), `description` (textarea), `active` (checkbox).
  - Events: columns `title`, `event_date`, `type`, `wish_text`, `description`, `active`; fields `title` (required), `eventDate` (date, rowKey `event_date`, required), `type` (select `Gym Holiday/Public Holiday/Government Holiday/Member Wish`), `wishText` (textarea, rowKey `wish_text`), `description` (textarea), `active` (checkbox).
- `/facility/feedback` is a Server Component shell rendering `FeedbackPanel` (client): from/to defaults `addDaysISO(todayISO(), -89)`/`todayISO()` from `frontend/src/lib/format.ts`, fetch `/facility/feedback`, summary cards ("Feedback", "Average rating"), table (member, email, rating, body, date), "Download CSV" via `apiDownload("/facility/feedback/csv?…", "feedback.csv")`.
- Navigation Facility group: Equipment, Notices, Rules, Events, Feedback; each `phase: "3"` and `permission: "facility:read"`.

**Steps:**
- [ ] **Step 1: Add the facility types**

  Append `FacilityEquipment`, `FacilityNotice`, `FacilityRule`, `FacilityEvent`, `FacilityFeedback`, and their list/response types to `frontend/src/lib/types.ts`, matching the serializers above.

- [ ] **Step 2: Build `RecordTable`**

  Implement the client component with the search form, pagination, create/edit Dialog, delete confirm, TanStack Query, and the field/column rendering described above.

- [ ] **Step 3: Add the four facility pages**

  Create the equipment, notices, rules, and events server pages with the exact configs above. Each page fetches its first page with `apiGetServer`, typed with that resource's list response, from `/facility/<resource>?page=1&limit=25`, and passes it as `initialData`. Expand the Facility navigation group.

- [ ] **Step 4: Build the feedback screen**

  Create the server shell and `FeedbackPanel` with the date range, summary cards, table, and CSV download.

- [ ] **Step 5: Verify and walk through**

  Run: `npm --prefix frontend run typecheck` → PASS.
  Run: `npm --prefix frontend run lint` → PASS.
  Run: `npm --prefix frontend run build -- --webpack` → PASS.
  As owner: create, edit, and delete one row in each of the four resources; search by name/title; page through results; open Feedback with a seeded row, check the average, and download the CSV. As front desk: the Facility group is absent.

- [ ] **Step 6: Commit**

  ```bash
  git add frontend/src/components/records frontend/src/app/'(app)'/facility frontend/src/components/facility frontend/src/lib/types.ts frontend/src/lib/navigation.ts
  git commit -m "feat(web): add facility screens"
  ```

## Task 9: App content API (assets, permissions, social links)

**Files:**
- Create: `api/src/app-content/app-content.module.ts`
- Create: `api/src/app-content/app-content.schemas.ts`
- Create: `api/src/app-content/app-content.serializers.ts`
- Create: `api/src/app-content/app-content.service.ts`
- Create: `api/src/app-content/app-content.controller.ts`
- Modify: `api/src/app.module.ts`
- Create: `api/test/app-content.e2e-spec.ts`

**Interfaces:**
- Constants:
  - `ASSET_TYPES = ["gallery","banner","action","quick_action"]`.
  - `APP_PERMISSIONS`: the 33 legacy entries, verbatim keys/labels/defaults from `backend/src/routes/app-content.js`: `online_training` 0; `workout_analysis`, `cardio_analysis`, `volume_graph`, `personal_training`, `qr_code`, `diet_plan`, `workout_plan`, `parq_form`, `recipes`, `batch_info`, `appointments`, `live_traffic`, `show_diary`, `show_diary_video`, `freeze_memberships`, `add_food`, `edit_meal`, `calorie_breakdown`, `book_appointment`, `trainer_call`, `whatsapp_trainer`, `refer_friend`, `sign_up`, `browse_plans`, `slot_datewise_history`, `cartnote_address`, `show_subscription_price`, `community`, `challenges`, `leaderboard`, `wallet`, `store` all 1.
  - `SOCIAL_KEYS = ["facebook","instagram","twitter","youtube","video","linkedin","whatsapp"]`.
- Schemas (`.strict()`):
  - `assetListQuerySchema = { type: z.enum(ASSET_TYPES), page: coerce int min 1 default 1, limit: coerce int min 1 max 200 default 25, q: string trim max 100 optional }`.
  - `createAssetSchema = { type: enum, title: 1–160, body: optionalText(2000), image: optionalText(500), sortOrder: int min 0 optional, active: boolean optional }`.
  - `updateAssetSchema` = same without `type`, all optional, at least one key.
  - `permissionsSchema = { values: z.record(z.enum(APP_PERMISSION_KEYS), z.boolean()).optional(), food_type: z.enum(["All","Vegetarian","Non-Vegetarian"]).optional(), trainer_prefix: optionalText(40), customer_prefix: optionalText(40) }.strict()` — `values` only accepts known keys.
  - `socialLinksSchema = { facebook, instagram, twitter, youtube, video, linkedin, whatsapp: optionalText(300) }.strict()` with at least one key.
- Routes (`@Controller("app-content")`):
  - `GET /app-content/assets?type&q&page&limit` → `{ rows, total, page, limit }`, `app-content:read`
  - `POST /app-content/assets` → row, 201, `app-content:write`, `CsrfGuard`
  - `PATCH /app-content/assets/:id` → row, `app-content:write`, `CsrfGuard`
  - `DELETE /app-content/assets/:id` → `{ deleted: true }`, `app-content:write`, `CsrfGuard`
  - `GET /app-content/permissions` → `{ rows: [{ key, label, default, value }], food_type, trainer_prefix, customer_prefix }`, `app-content:read`
  - `PATCH /app-content/permissions` → same shape, `app-content:write`, `CsrfGuard`
  - `GET /app-content/social-links` → flat `{ facebook, … }`, `app-content:read`
  - `PATCH /app-content/social-links` → flat, `app-content:write`, `CsrfGuard`
- Serializer: asset `{ id, branch_id, type, title, body, image, sort_order, active, created_at }`.
- Service rules:
  - Assets branch-scoped from session; list filters `type` and `q` over `title`/`body` (insensitive), order `sortOrder ASC, createdAt DESC`; create sets branchId; update/delete `findFirst({ id, branchId })` else 404; hard delete; audits `content_asset.create|update|delete`.
  - Permissions stored in `settings.app_permissions`: read raw JSON, merge defaults (`food_type: "All"`, `trainer_prefix: "Coach"`, `customer_prefix: "Member"`, and the 33 legacy permission values), return real booleans; update merges provided `values` and prefixes, stores `0`/`1`, preserves unknown keys; audit `app.permissions`.
  - Social links stored in `settings.social_links`: merge defaults (all empty), preserve unknown keys; audit `social.links`.
- Tests:
  - Create one of each type; list `type=gallery` returns only gallery; branch B asset invisible; update title/sortOrder; delete then list empty; cross-branch `PATCH`/`DELETE` → 404.
  - Missing/invalid type → 400; update with `type` → 400 (immutable); unknown body key → 400; invalid image length → 400.
  - Permissions defaults: `online_training === false`, `workout_analysis === true`; PATCH `{ values: { online_training: true } }` updates one and leaves others; raw setting JSON has `1`; seed `app_permissions` with `future_key: 1` and prove it survives.
  - Social links round-trip; partial PATCH preserves other values; unknown stored key survives.
  - Front desk and trainer → 403; manager succeeds.

**Steps:**
- [ ] **Step 1: Write the failing app-content tests**

  `api/test/app-content.e2e-spec.ts` covers every bullet in Tests above, including the 33 permission defaults, unknown-key preservation, and cross-branch `404`.

- [ ] **Step 2: Run the tests and watch them fail**

  Run: `npm --prefix api test -- test/app-content.e2e-spec.ts`
  Expected: FAIL with `404` for `/api/v1/app-content/assets`.

- [ ] **Step 3: Implement the app-content module**

  Add the schemas, serializer, service, controller, and `AppContentModule`; register it in `api/src/app.module.ts`. Keep assets hard-deleted and settings merges additive.

- [ ] **Step 4: Run the API checks**

  Run: `npm --prefix api test -- test/app-content.e2e-spec.ts` → PASS.
  Then `npm --prefix api run lint` and `npm --prefix api run build` → clean.

- [ ] **Step 5: Commit**

  ```bash
  git add api/src/app-content api/src/app.module.ts api/test/app-content.e2e-spec.ts
  git commit -m "feat(api): add member-app content management"
  ```

## Task 10: App content screens

**Files:**
- Create: `frontend/src/app/(app)/app-content/page.tsx`
- Create: `frontend/src/app/(app)/app-content/gallery/page.tsx`
- Create: `frontend/src/app/(app)/app-content/banners/page.tsx`
- Create: `frontend/src/app/(app)/app-content/actions/page.tsx`
- Create: `frontend/src/app/(app)/app-content/quick-actions/page.tsx`
- Create: `frontend/src/app/(app)/app-content/permissions/page.tsx`
- Create: `frontend/src/app/(app)/app-content/social-links/page.tsx`
- Create: `frontend/src/components/app-content/app-permissions-form.tsx`
- Create: `frontend/src/components/app-content/social-links-form.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Add to `frontend/src/lib/types.ts`:
  ```ts
  export interface ContentAssetJson {
    id: number; branch_id: number | null; type: string; title: string;
    body: string | null; image: string | null; sort_order: number; active: boolean; created_at: string;
  }
  export interface ContentAssetsResponse { rows: ContentAssetJson[]; total: number; page: number; limit: number }
  export interface AppPermissionJson { key: string; label: string; default: number; value: boolean }
  export interface AppPermissionsResponse {
    rows: AppPermissionJson[]; food_type: string; trainer_prefix: string; customer_prefix: string;
  }
  export interface SocialLinksJson {
    facebook: string; instagram: string; twitter: string; youtube: string;
    video: string; linkedin: string; whatsapp: string;
  }
  ```
- Reuse `RecordTable` from Task 8; no second asset table component.
- Asset page configs:
  - Gallery: type `gallery`, title "Gallery", singular "gallery image"; columns `title`, `image`, `active` (boolean), `created_at` (date); fields `title` (text, required), `image` (text), `body` (textarea, label "Caption"), `active` (checkbox, default true).
  - Banners: type `banner`, title "Banners", singular "banner"; columns `title`, `body`, `sort_order`, `active` (boolean), `created_at` (date); fields `title` (text, required), `image` (text), `body` (text, label "Website URL"), `sortOrder` (number, rowKey `sort_order`, default 0), `active` (checkbox, default true).
  - Action items: type `action`, title "Action items", singular "action item"; columns `title`, `image`, `body`, `sort_order`, `active` (boolean); fields `title` (text, required), `image` (text), `body` (text, label "Link or target"), `sortOrder` (number, rowKey `sort_order`, default 0), `active` (checkbox, default true).
  - Quick actions: type `quick_action`, title "Quick actions", singular "quick action"; columns `title`, `body`, `sort_order`, `active` (boolean), `created_at` (date); fields `title` (text, required), `image` (text), `body` (text, label "Link or target"), `sortOrder` (number, rowKey `sort_order`, default 0), `active` (checkbox, default true).
- Each asset page is a Server Component:
  ```tsx
  const initialData = await apiGetServer<ContentAssetsResponse>(
    "/app-content/assets?type=gallery&page=1&limit=25"
  );
  return <RecordTable endpoint="/app-content/assets" listQuery={{ type: "gallery" }} createDefaults={{ type: "gallery" }} ... />;
  ```
- `/app-content` overview: heading and six linked cards (Gallery, Banners, Action items, Quick actions, App permissions, Social links), each with a one-line description from the legacy labels. No data fetch.
- `AppPermissionsForm({ initialData }: { initialData: AppPermissionsResponse })` is a client component:
  - Local state for the 33 booleans (keyed by `row.key`), `food_type`, `trainer_prefix`, `customer_prefix`.
  - Render the 33 permissions as a responsive grid of `<label>` + native `<input type="checkbox">` pairs using `row.label`; the food-type `<Select>` offers `All`, `Vegetarian`, `Non-Vegetarian`; the two prefixes are text inputs.
  - Save `PATCH /app-content/permissions` with `{ values: Record<string, boolean>, food_type, trainer_prefix, customer_prefix }` via `apiSend`, toast "App permissions saved", `router.refresh()`, disable Save while pending; show `save.error.message` in a destructive box.
- `SocialLinksForm({ initialData }: { initialData: SocialLinksJson })` is a client component: seven labelled text inputs, save `PATCH /app-content/social-links` with all seven strings, toast "Social links saved", `router.refresh()`, disable Save while pending.
- Navigation: replace the single `App content` item with Overview `/app-content`, Gallery, Banners, Action items, Quick actions, App permissions, Social links. Every item keeps `phase: "3"` and `permission: "app-content:read"`.

**Steps:**
- [ ] **Step 1: Add the content types**

  Append the interfaces above to `frontend/src/lib/types.ts`.

- [ ] **Step 2: Add the asset pages**

  Create the four pages and the overview. Each asset page passes its `type`, `listQuery`, `createDefaults`, columns, and fields to `RecordTable`. The overview uses `Card` + `Link` and no API call.

- [ ] **Step 3: Build the permissions and social-links forms**

  Create `app-permissions-form.tsx` and `social-links-form.tsx`, and the two server pages that fetch their initial data.

- [ ] **Step 4: Update navigation**

  Expand the App content group as described. Confirm the group disappears for a front-desk or trainer session.

- [ ] **Step 5: Verify**

  Run: `npm --prefix frontend run typecheck` → PASS.
  Run: `npm --prefix frontend run lint` → PASS.
  Run: `npm --prefix frontend run build -- --webpack` → PASS.

  Manual walkthrough as owner: open every `/app-content` page; create one gallery image, one banner, one action item, and one quick action; edit the banner sort order; delete the gallery image; toggle `online_training` off and save; save a Facebook link. Record the walkthrough in the task notes (not a committed file).

- [ ] **Step 6: Commit**

  ```bash
  git add frontend/src/app/'(app)'/app-content frontend/src/components/app-content frontend/src/lib/types.ts frontend/src/lib/navigation.ts
  git commit -m "feat(web): add app content screens"
  ```

## Task 11: Help page

**Files:**
- Create: `frontend/src/app/(app)/help/page.tsx`

**Behavior:**
- Server Component, static content, no API call, no permission of its own. The app shell session guard is the only gate; the existing Help navigation item and `/help` placeholder are replaced by this page.
- Header: "Help & FAQ" with a one-line introduction. Two sections with `<section aria-labelledby>`:
  - "Tutorial videos": six cards, one per legacy tutorial, each with its title, a `{minutes} min` badge, and an ordered list of steps. Copy the six tutorials verbatim from `backend/src/routes/help.js`.
  - "Frequently asked questions": ten native `<details>`/`<summary>` items. Copy the ten legacy questions and answers, with these two corrections:
    - "Where is the data stored?" → "In PostgreSQL on the server that runs the API. Backups are taken from the database, not from a file on a workstation."
    - "Why are messages marked queued?" → "No external provider is configured in this build. Queued means the message is saved in the local outbox and waiting for a provider. It has not been delivered."
- The remaining eight FAQ answers are unchanged from legacy. The first `<details>` starts open (`open` attribute); the rest are closed. Do not render raw HTML from the legacy file; write the text as JSX so apostrophes and quotes are escaped normally.
- Use existing primitives (`Card`, `Badge`, headings) and keep the page readable at mobile width. No client state, no new dependency.

**Steps:**
- [ ] **Step 1: Build the page**

  Copy the six tutorials and ten FAQs from `backend/src/routes/help.js`, apply the two corrections, and render them in the two sections. Keep the list of questions in the same order as legacy.

- [ ] **Step 2: Verify**

  Run: `npm --prefix frontend run typecheck` → PASS.
  Run: `npm --prefix frontend run lint` → PASS.
  Run: `npm --prefix frontend run build -- --webpack` → PASS.

  Manual check: `/help` renders from the sidebar for owner, manager, front desk, and trainer; every `<summary>` expands with the keyboard; the PostgreSQL and queued answers show the corrected text.

- [ ] **Step 3: Commit**

  ```bash
  git add frontend/src/app/'(app)'/help
  git commit -m "feat(web): add the help and FAQ page"
  ```

## Task 12: Exit test, full verification, and evidence

**Files:**
- Create: `api/test/phase3-exit.e2e-spec.ts`
- Create: `docs/superpowers/plans/2026-11-10-phase-3-evidence.md`

**Interfaces:**
- Consumes `createTestApp`, `resetDb`, `createUser`, `loginAgent`, `seedReportFixtures`, `seedBranchBFixtures`, `todayISO`, and `addDays`.
- The exit test has two cases: one happy-path day across every Phase 3 module, and one permission/branch-isolation case.

**Test 1 — one Phase 3 back-office day:**
- Reset the database; create branches A and B; create owner, manager, front desk, and trainer users in A and an owner in B; call `seedReportFixtures` for A and `seedBranchBFixtures` for B; log in the manager.
- Reports: `GET /reports` returns 23 registers and 20 analyses; `GET /reports/gym-collection-report?from=2026-10-01&to=2026-10-31` returns 5 rows, collected `350000`, billed `550000`; the CSV response is `text/csv`, starts with `\uFEFF`, and has `Content-Disposition: attachment; filename="gym-collection-report.csv"`.
- Settings: `PATCH /settings/branch` with `{ name: "Branch A Updated", city: "Pune" }` persists both values. Seed a raw `fc_settings` row containing `has_biometric: 1`, `vital_device_id: "v1"`, and `freeze_max_days: "45"`; `PATCH /settings/fitness-center` with `{ allow_qr_tab: false, website_url: "https://example.com" }` returns real booleans and the raw row still contains all three foreign keys plus `allow_qr_tab: 0`.
- Notifications: `POST /notifications` with `{ group: "all_members", title: "Hello", body: "Hi {{name}}" }` queues 3 rows; every row has `status = "queued"` and `provider = "local-outbox"`.
- Appointment hook: `POST /appointments` with `{ clientId: fixtures.clients.c1.id, purpose: "PT Session", date: todayISO(), startTime: "09:00", endTime: "10:00", notifyClient: true }` creates exactly one WhatsApp message whose body is `Hello Aarav, your PT Session appointment is booked for <today> at 09:00.` and whose `related_type` is `appointment`.
- WhatsApp: `POST /whatsapp/number` normalizes `+91 90000 00001`; `POST /whatsapp/test` creates a queued `whatsapp` row with `provider = "local-outbox"`; `GET /whatsapp/history` returns the row and non-zero stats.
- Facility: create equipment `{ name: "Treadmill", serialNumber: "TR-1", purchaseDate: "2026-10-01", status: "Working" }`; `GET /facility/equipment?q=Treadmill` returns it with `serial_number`; create a notice and a rule; general feedback CSV returns the six legacy headers.
- App content: create a `gallery` asset; list `type=gallery` contains it; `PATCH /app-content/permissions` with `{ values: { online_training: true } }` flips one permission and leaves `workout_analysis` true; `PATCH /app-content/social-links` with `{ facebook: "https://facebook.com/example" }` round-trips.
- Audit: assert rows exist for `branch.update`, `fc.settings`, `notification.queue`, `equipment.create`, `content_asset.create`, `app.permissions`, and `social.links`.

**Test 2 — permissions and branch isolation:**
- Front desk: `GET /reports`, `GET /settings/branch`, `GET /facility/equipment`, and `GET /app-content/assets?type=gallery` all return `403 PERMISSION_DENIED`; `GET /notifications` returns 200 and `POST /notifications` returns 201.
- Trainer: `GET /notifications` returns 403.
- Manager: every Phase 3 read returns 200, and every write above succeeds.
- Branch isolation: create a branch B equipment row and a branch B gallery asset; manager A cannot see them in lists, and `PATCH`/`DELETE` their ids returns `404 NOT_FOUND`; the branch B owner sees only branch B's rows.
- Reports: `GET /reports/multi-branch-analysis?from=2026-10-01&to=2026-10-31` as manager A returns both branches; front desk gets 403; no other report returns branch B rows.

**Steps:**
- [ ] **Step 1: Write and run the exit test**

  Write `api/test/phase3-exit.e2e-spec.ts` with the two cases above. Run:
  `npm --prefix api test -- test/phase3-exit.e2e-spec.ts`
  Expected: PASS. If it fails, fix the owning module and rerun that module's tests before continuing.

- [ ] **Step 2: Run the full verification**

  Run each from the repo root and record the actual result:
  - `npm test` (legacy suite)
  - `npm --prefix api test`
  - `npm --prefix api run lint`
  - `npm --prefix api run build`
  - `npm --prefix frontend run typecheck`
  - `npm --prefix frontend run lint`
  - `npm --prefix frontend run build -- --webpack`

  All must pass. Do not write the evidence file until these commands have actually run in this worktree.

- [ ] **Step 3: Browser walkthrough**

  Start the API and frontend, log in as owner, manager, front desk, and trainer, and walk every Phase 3 route:
  `/reports`, one report detail, `/settings`, `/settings/branch`, `/settings/fitness-center`, `/notifications`, `/notifications/whatsapp`, `/notifications/whatsapp/settings`, `/notifications/whatsapp/history`, `/facility/equipment`, `/facility/notices`, `/facility/rules`, `/facility/events`, `/facility/feedback`, `/app-content`, all six app-content subpages, and `/help`.

  Confirm: reports render values and download CSV; print preview hides controls; settings save and reload; notification compose queues and history shows the rows; facility CRUD works; app-content CRUD and permissions save; help expands; front desk/trainer navigation hides the groups they cannot read. Record actual route names and any issue found, with the fix commit if one was needed.

- [ ] **Step 4: Write the evidence file**

  Fill `docs/superpowers/plans/2026-11-10-phase-3-evidence.md` with the actual outputs, using the Phase 2 evidence file as the template:
  - Date, branch, last code commit, environment, host ports.
  - Automated checks table with command and actual result (counts, not "pass" alone).
  - Report parity: 43/43 slugs present, 23 registers + 20 analyses, which test file asserted each group, and the CSV checks.
  - Exit scenario table: step and observed result for reports, settings merge, notification queue, appointment hook, facility, app content, and help.
  - Permission boundaries table with actor, request, and result.
  - Browser walkthrough with the routes and behaviours actually exercised.
  - Remaining Phase 0 blockers and the note that Phase 1–3 screens must not be exposed to staff until they close.
  - Risks/notes: no schema change, no new dependency, local outbox only, and any deviation from the plan.

- [ ] **Step 5: Commit**

  ```bash
  git add api/test/phase3-exit.e2e-spec.ts docs/superpowers/plans/2026-11-10-phase-3-evidence.md docs/superpowers/plans/2026-11-10-phase-3-reports-settings.md
  git commit -m "test(api): cover the Phase 3 reports and settings exit scenario"
  ```

---

## Self-Review

**Spec coverage:**
- Report engine, 23 registers, 20 analyses, CSV, and print → Tasks 1–4.
- Remaining branch and fitness-center settings, with foreign-key preservation → Task 5.
- Local notification outbox, WhatsApp settings/history, appointment hook → Task 6.
- Facility equipment, notices, rules, events, general feedback → Tasks 7–8.
- App content assets, app permissions, social links → Tasks 9–10.
- Help/FAQ → Task 11.
- Exit test, full verification, and evidence → Task 12.
- Review Focus items 1–8 map to Tasks 1–3 (IST boundaries, money, search, CSV, Branch Analysis), Task 5 (settings merge), Task 6 (queued only), and Tasks 7, 9, 10, 12 (branch isolation, hard delete, unknown-key preservation).

**Type consistency:**
- Paginated lists use `rows`, `total`, `page`, `limit`; report responses use `slug`, `title`, `description`, `from`, `to`, `searchable`, `columns`, `rows`, `summary`.
- Request bodies are camelCase; responses keep legacy snake_case, including `serial_number`, `purchase_date`, `event_date`, `wish_text`, `sort_order`, `created_at`, and `branch_id`.
- `fc_settings`, `app_permissions`, and `social_links` are stored as JSON with legacy `0`/`1` booleans; the API returns real booleans and preserves unknown keys.
- Notification rows always use `provider = "local-outbox"` and `status = "queued"`; `status` means stored, never delivered.
- `RecordTable` uses `name` for the camelCase API key and `rowKey` for the snake_case response key; Task 8 and Task 10 configs follow that contract.

**Step granularity:**
- Each API task writes failing tests first, then implements, runs targeted tests, lint, and build, and commits.
- Each UI task ends with typecheck, lint, production build, and a manual walkthrough.
- Task 12 is the only task that depends on every earlier task; no task depends on a later one.
- The plan has no schema migration and no new runtime dependency.

**Proportion:**
- Out of scope and left untouched: trainer content, community/wallet, payroll/expenses/vendors, multi-branch records and switching, store, biometrics, SMS/email/DLT, course-order commerce, AI, payments, realtime, and queues.
- Reports that read Phase 3b tables render empty until those workflows exist.
- No frontend test framework is added; verification is typecheck, lint, production build, and a scripted browser walkthrough.
- Phase 0 external gates remain open; the code may ship to staging but the screens must not be exposed to staff yet.

**Known risks:**
- Report parity is the largest risk: 43 definitions are ported from legacy SQL by hand. The shared fixture and exact expected values catch regressions, but production data can still expose a missed legacy filter. The implementer must port the legacy definition line by line, not rewrite it from memory.
- Default report ranges use the server's `todayISO()`; tests pin dates with `todayISO()`/`addDays`, so they do not break on the calendar date.
- General facility feedback averages only the returned (capped at 500) rows, matching legacy; the full count is in `total`.
- WhatsApp history defaults to 500 rows because the screen shows the whole week; other lists use 25. This is deliberate and documented in the global constraints.
- Branch Analysis deliberately includes deleted clients and all branches, matching legacy `COUNT(*)`; every other report is branch-scoped.
- App permissions and social links preserve unknown stored keys, but the frontend sends all known keys on save; a key added by a future phase is preserved only until a client sends a replacement for it. That is acceptable for this phase.
- If a required column or table is missing, stop and report it rather than adding a migration in this plan.

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-11-10-phase-3-reports-settings.md`.

Two execution options:

1. **Subagent-Driven (recommended)** — use the `subagent-driven-development` skill, one fresh subagent per task, with review between tasks.
2. **Inline Execution** — use the `executing-plans` skill in this session, with checkpoints for review.

Create the `phase-3-reports-settings` worktree from `main` first (see Workspace Setup). Which approach do you want?
