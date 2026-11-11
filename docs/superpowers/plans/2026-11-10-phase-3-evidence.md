# Phase 3 exit evidence

- Date: 2026-11-11
- Branch: `phase-3-reports-settings`
- Last code commit before this evidence: `c886dae` (`feat(web): add the help and FAQ page`)
- Environment: isolated worktree, Node 24.22.2, Postgres 17 + pgvector, Redis 8, Next.js 16.4.5
- Host ports: Postgres `55432`, Redis `56379`, API `3002`, frontend walkthrough on `3101`

## Automated checks

| Command | Result |
| --- | --- |
| `npm test` (legacy) | 23/23 pass |
| `npm --prefix api test` | 264/264 pass across 35 files (540.8s) |
| `npm --prefix api run lint` | clean (`eslint src test`) |
| `npm --prefix api run build` | clean (`nest build`) |
| `npm --prefix frontend run typecheck` | clean (`tsc --noEmit`) |
| `npm --prefix frontend run lint` | clean (`eslint .`) |
| `npm --prefix frontend run build -- --webpack` | compiled successfully, 66 app routes |
| `npm --prefix api test -- test/phase3-exit.e2e-spec.ts` | 2/2 pass, 12.8s |

Environment notes:

- `next build` uses `--webpack`; Turbopack rejects the out-of-root `frontend/node_modules` symlink. This is the same deviation as Phase 2; the output is the production build.
- Typecheck and `next build` must run sequentially. Running them at the same time once produced transient `TS6053` errors for missing `.next/types` files; a standalone rerun passed.
- Frontend lint uses `eslint .` in this worktree and completes clean.
- The API test run emits pre-existing pg deprecation warnings; no test failure is associated with them.

## Report parity

- 43/43 report slugs are present: 23 registers and 20 analyses.
- `api/test/reports.e2e-spec.ts` (8 tests) covers the index, counts, range defaults, validation, authentication and CSV routing.
- `api/test/report-registers.e2e-spec.ts` (28 tests) asserts every register’s rows, summary values, date boundaries, search and branch scoping.
- `api/test/report-analysis.e2e-spec.ts` (22 tests) asserts every analysis’s rows and summaries, including Collection, Subscription, Follow-up, Conversion, Enquiry, Staff Conversion, Expense, Profit & Loss, Daily Collection, PT, Lead Source and Branch Analysis.
- `api/test/report-csv.spec.ts` (6 unit tests) covers the CSV writer: BOM, CRLF, quoting, formula-injection guard and filename.
- The exit test requests all 42 non-cross-branch slugs and asserts none contains branch B’s payment receipt, client code or member name. Branch Analysis is the only cross-branch report and is covered separately.
- Legacy slug spellings are preserved verbatim, including `sales-resgister` and `expiry-membership-resgister`.

CSV checks:

- Content type contains `text/csv`; disposition is `attachment; filename="gym-collection-report.csv"`.
- Body starts with `\uFEFF`, uses CRLF, quotes cells, writes money in rupees and dates as `DD-MM-YYYY`.
- Browser download produced `gym-collection-report.csv` with header `"Receipt","Invoice","Member","Plan","Date","Mode","Bill total","Paid","Status"` and row `"WALK-R1","WALK-I1","Asha","","11-11-2026","Cash","1200.00","1200.00","paid"`.

## Exit scenario result

`api/test/phase3-exit.e2e-spec.ts` runs one Phase 3 back-office day as a manager, then a permission and branch-isolation pass. It resets the database before each test.

| Step | Observed result |
| --- | --- |
| Reports index | 23 registers, 20 analyses |
| Collection register, October | 5 rows; Receipts 5, Collected `350000`, Billed `550000`, Cancelled 1 |
| Collection CSV | `text/csv`, BOM, attachment filename, October rows |
| Branch settings | `{ name: "Branch A Updated", city: "Pune" }` persisted to the branch row |
| Fitness-center merge | Response `allow_qr_tab: false`, `website_url: "https://example.com"`; response omits biometric keys; raw `fc_settings` still has `has_biometric: 1`, `vital_device_id: "v1"`, `freeze_max_days: "45"` and now `allow_qr_tab: 0` |
| Notification queue | 3 rows, every row `status = "queued"`, `provider = "local-outbox"` |
| Appointment hook | Exactly one WhatsApp message: `Hello Aarav, your PT Session appointment is booked for <today> at 09:00.`; `related_type = "appointment"`; queued local outbox |
| WhatsApp | `+91 90000 00001` normalized to `+919000000001`; test row queued on `whatsapp` and `local-outbox`; history includes it with non-zero today stats |
| Facility | Equipment `Treadmill` / `TR-1` found by `q`; notice and rule created; feedback CSV starts with the six legacy headers |
| App content | Gallery asset listed by `type=gallery`; `online_training` flips to true while `workout_analysis` stays true; Facebook link round-trips |
| Audit | Rows exist for `branch.update`, `fc.settings`, `notification.queue`, `equipment.create`, `content_asset.create`, `app.permissions`, `social.links` |
| Help | Frontend-only; browser check confirmed six tutorials, ten FAQs, first open by default, and the corrected PostgreSQL and queued-message answers |

## Permission boundaries

| Actor | Request | Result |
| --- | --- | --- |
| Front desk | `GET /api/v1/reports` | `403 PERMISSION_DENIED` |
| Front desk | `GET /api/v1/settings/branch` | `403 PERMISSION_DENIED` |
| Front desk | `GET /api/v1/settings/fitness-center` | `403 PERMISSION_DENIED` |
| Front desk | `GET /api/v1/facility/equipment` | `403 PERMISSION_DENIED` |
| Front desk | `GET /api/v1/app-content/assets?type=gallery` | `403 PERMISSION_DENIED` |
| Front desk | `GET /api/v1/notifications` | `200` |
| Front desk | `POST /api/v1/notifications` | `201` |
| Trainer | `GET /api/v1/notifications` | `403` |
| Manager | Every Phase 3 read listed in the exit test | `200` |
| Manager | `PATCH` / `DELETE` a branch B equipment or gallery id | `404 NOT_FOUND` |
| Manager | `GET /api/v1/reports/multi-branch-analysis` | `200`, rows `Branch A`, `Branch B` |
| Front desk | `GET /api/v1/reports/multi-branch-analysis` | `403` |
| Branch B owner | Facility and gallery lists | Only branch B rows |

Branch isolation also covers list visibility: manager A’s equipment and gallery lists exclude branch B’s rows, and every non-cross-branch report excludes branch B’s receipt, client code and member name.

## Browser walkthrough

Accounts were the seeded dev users (`admin@ydl.local` owner, `sonam@ydl.local` front desk, `narayan@ydl.local` trainer) plus a manually created `manager@ydl.local`; password `admin123`.

Owner:

- All 22 Phase 3 routes rendered with the expected `h1` and no page-level error: `/reports`, `/reports/gym-collection-report`, `/settings`, `/settings/branch`, `/settings/fitness-center`, `/notifications`, `/notifications/whatsapp`, `/notifications/whatsapp/settings`, `/notifications/whatsapp/history`, `/facility/equipment`, `/facility/notices`, `/facility/rules`, `/facility/events`, `/facility/feedback`, `/app-content`, `/app-content/gallery`, `/app-content/banners`, `/app-content/actions`, `/app-content/quick-actions`, `/app-content/permissions`, `/app-content/social-links`, `/help`.
- Collection Report showed the seeded Asha payment (₹1,200). Range `2026-10-01`–`2026-10-31` excluded it; searching `Asha` returned the row. CSV download produced the file checked above. Print called `window.print`; print media hid the download/print buttons and the filter card.
- Settings: branch city `Walkthrough City` persisted after reload; fitness-center `website_url` persisted after reload. `allow_qr_tab` was read as a real checked boolean.
- Notifications: composing for active members queued 3 rows and showed them in the recent table. A WhatsApp test message queued and appeared in WhatsApp history with Today = 1.
- Facility: created and deleted an equipment item (`Walkthrough Rower`); created a notice, a rule and an event. The notice and event appeared after reload; the deleted equipment did not.
- App content: created a gallery image, banner, action item and quick action; edited banner display order to 5; deleted the gallery image; toggled `online_training` on then off with both values persisting; saved Facebook and Instagram links.
- Help: six tutorial cards and ten FAQs; the first FAQ was open by default and another expanded on click. The PostgreSQL and local-outbox answers shown were the corrected ones, not the legacy SQLite text.

Front desk:

- Navigation showed Notifications but hid Reports, Settings, Facility and App content.
- Direct `/reports` showed the application error boundary (`This page couldn’t load`).

Trainer:

- Landed on `/classes`; Notifications was absent, as were Reports and App content.
- Direct `/notifications` showed the application error boundary.

Manager:

- Navigation showed Reports, Settings, Facility and App content.
- Direct `/reports` rendered the Reports page.

Only console error observed was the pre-existing `favicon.ico` 404.

## Phase 0 blockers — resolved 2026-11-11

- Production snapshot confirmation — **waived**. The owner signed the greenfield waiver: no production data exists to migrate.
- Deployed staging login — **deferred and waived for the greenfield launch**. Not a passed gate; run the staging checklist before any real-data hosted launch.
- Permission mapping and client status derivation — **approved as-is** on 2026-11-11.

Phase 0 is closed for greenfield launch. Phase 1–3 screens may be exposed to staff for a fresh-data launch. The role permissions and navigation gates ship with this branch.

## Post-close auth error handling (2026-11-11)

- Unauthenticated page fetches previously logged `ApiError 401` while the layout redirected to `/login`; permission-less direct URLs threw 403 into a generic error boundary.
- `apiGetServer` now redirects 401 to `/login` and calls `forbidden()` for 403; `frontend/src/app/(app)/forbidden.tsx` renders the access-denied state inside the app shell.
- Pages that intentionally handle 403 themselves (staff access control, optional member cards) pass `allowForbidden`.
- Verified against the production build: unauthenticated `/reports` → `307 /login`; front desk `/reports` → `403 Access denied`; trainer `/notifications` → `403 Access denied`; owner `/reports` → `200`; front desk `/staff/access` → `200 Owner only`. No `ApiError` lines in the Next server log.

## Risks and notes

- No schema changes and no new runtime dependencies. The report, settings, notification, facility and app-content slices use existing tables and modules.
- Notifications are a local outbox only. Every row is queued with `provider = "local-outbox"`; nothing is sent to a real notification or WhatsApp provider.
- `PATCH /settings/fitness-center` writes only the provided keys, so raw `fc_settings` does not materialize defaults; the response does. This is the brief’s stated behavior; revisit only if another consumer reads raw `fc_settings` expecting defaults.
- Task 2’s expected top seller was corrected to Trainer Two before this evidence. Legacy `ORDER BY collected DESC` makes `200000` (Trainer Two) outrank `150000` (Desk One); the plan’s original value was arithmetically wrong.
- The WhatsApp service filter mirrors legacy `categories_json::text LIKE '%<id>%'`, which could match id 1 inside 10/21. Legacy has the same behavior; revisit if service ids exceed single digits.
- The notification compose button is not hidden for a read-only custom permission override; the API returns 403.
- The `RecordTable` edit dialog sends all configured fields, which is fine for these APIs; revisit if a future API distinguishes omitted from unchanged fields.
- No git remote exists in this environment, so no pull request was opened.
