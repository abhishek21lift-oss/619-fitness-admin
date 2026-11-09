# Phase 1 exit evidence

- Date: 2026-11-09
- Branch: `phase-0-foundation`
- Latest code commit before this evidence: `dce206c` — `feat: add the dashboard API and re-enable the dashboard screen`
- Environment: isolated worktree, Node 24.22.2, Postgres 17 + pgvector on `55432`, Redis 8, Next.js 16.4.5
- Database used by the API suite: `ydl_test` (`TEST_DATABASE_URL`), reset before every test

## 1. Branch and latest commit

Branch `phase-0-foundation` at `dce206c`. This document and
`api/test/phase1-exit.e2e-spec.ts` are committed by the Task 9 commit.

## 2. Automated verification

Run from the repository root on 2026-11-09:

| Command | Result |
| --- | --- |
| `npm test` (legacy) | 23/23 pass, 0 fail, duration 3469 ms |
| `npm --prefix api run check:schema` | `64 legacy tables checked` |
| `npm --prefix api test -- --hookTimeout=60000` | 17 files / 94 tests pass, duration 134.77 s |
| `npm --prefix api run lint` | clean |
| `npm --prefix api run build` | clean |
| `npm --prefix frontend run typecheck` | clean |
| `npm --prefix frontend run lint` | clean |
| `npm --prefix frontend run build` | clean, 13 routes generated |

The API suite includes the two new tests in `api/test/phase1-exit.e2e-spec.ts`. The exit test
passed on its first run because Tasks 1–8 had already delivered the routes it exercises; the
pre-implementation failure gate was covered by the failing tests written in those tasks.

## 3. Exit scenario result

`api/test/phase1-exit.e2e-spec.ts` creates its own branch, front-desk user, and plan in
`beforeEach` after `resetDb`, so these identifiers are deterministic. Values read back from
`ydl_test` after the first test:

- Member: id `1`, code `YDL-100000001`, `Exit Scenario`, final status `frozen`.
- Plan: id `1`, `Monthly`, price `200000` paise (₹2,000), tenure 1 month.
- Sale: subscription `SUB-100000001`, `2026-11-05` to `2026-12-04`, total `200000` paise,
  received `100000` paise, receipt `RCPT-000001` / invoice `INV-000001` (pending).
- Second payment: `RCPT-000002` / `INV-000002`, `100000` paise on `2026-11-06`; the
  subscription became paid.
- Renewal: subscription `SUB-100000002`, start `2026-12-05`, end `2027-01-04`,
  `previous_subscription_id = 1`, received `200000` paise, receipt `RCPT-000003` /
  invoice `INV-000003`.
- Freeze: `2026-12-10` to `2026-12-16`, 7 days, reason `Travel`; end date moved to
  `2027-01-11`, subscription and member status `frozen`.
- Receipt `RCPT-000003`: plan name `Monthly`, one payment, top-level `balance_paise = 0`.
- Member detail: two subscriptions; member status `frozen`.
- Dues after the flow: `total_paise = 0`.

The test also asserts the member code format, subscription totals, receipt-number format,
freeze event dates, and that the renewal links to the original subscription.

## 4. Front-desk permission denials

`it("enforces the front-desk money restrictions end to end")` uses the front-desk user with no
custom permissions. Every denial returns HTTP 403 with `error.code = PERMISSION_DENIED`, and the
test asserts that nothing was created or changed:

| Attempt | Result | State check |
| --- | --- | --- |
| Sale with `discountPaise: 1000` | 403 `PERMISSION_DENIED` | 0 subscriptions for the member |
| `PATCH /api/v1/plans/:id` (price change) | 403 `PERMISSION_DENIED` | plan price still `200000` |
| Cancel with `refundPaise: 1000` | 403 `PERMISSION_DENIED` | subscription still `active`, 0 subscription events |
| `POST /api/v1/billing/write-offs` | 403 `PERMISSION_DENIED` | 0 write-off rows, dues still `100000` |
| `PATCH /api/v1/payments/:id` | 403 `PERMISSION_DENIED` | payment still `100000`, dues still `100000` |

## 5. Browser walkthrough result

This is the recorded Task 9 browser walkthrough. The controller performed the owner and
front-desk UI checks in Tasks 6–8; the Task 9 implementer did not repeat or extend them.

Owner walkthrough, on the seeded dev database through API `3002` and Next `3101`:

- `/members`: list, detail, create and edit screens rendered and saved correctly.
- `/memberships`: plan `Monthly` edited to ₹2,100; coupon `MONSOON10` present; combo
  `Monthly + Quarterly` present; service `Locker` added; settings tab reachable.
- `/billing`: partial sale `RCPT-000004` for ₹1,000 of ₹2,415, balance ₹1,415; payments
  register showed member names and the pending filter; receipt link opened the print view.
- `/billing/dues`: dues row showed member, phone, balance and a `Collect` link.
- `/dashboard`: today/7/30/90 ranges, stats matched the database (active 1, collected
  ₹3,000, pending ₹1,415, expiring 0, follow-ups 0), charts rendered, recent payments
  ordered by paid date descending.
- `/settings/billing`: CGST 9% / SGST 6% saved and the sale dialog pre-filled ₹189 / ₹126 /
  ₹2,415; tax rates restored to 0 / 0 afterwards.
- Receipt print: sidebar and actions hidden, tax breakdown and balance rendered.
- Task 6 lifecycle flow also passed: ₹2,000 sale with ₹1,000 received, second ₹1,000 payment
  cleared the balance, renewal, 7-day freeze, 10-day extend, and cancelling the original
  subscription left the member active.

Front-desk walkthrough (imported user `sonam@ydl.local` on the rehearsal data):

- `/settings/billing` was read-only: inputs disabled, no save/add/toggle controls.
- `/memberships` showed no create, edit or toggle controls.
- Direct `POST /plans`, `PATCH /billing/settings`, `PATCH /plans/:id`, and `POST /services`
  returned 403 `PERMISSION_DENIED` with no database writes.

UI issues: no blocking issue. The only console noise was the pre-existing favicon 404. Known
minors recorded in Tasks 7–8: the billing settings form can show stale values until refetch,
payment modes are hard-coded, and trainer navigation links return 403.

## 6. Remaining blockers

Phase 0 external gates are still open:

- Staff sign-off of the permission mappings is outstanding.
- Staff sign-off of the 28 client status changes produced by the migration is outstanding.
- Deployed staging login is blocked: deployment and DNS access have not been supplied.
- The local 70-client snapshot is not confirmed as the production snapshot;
  `inspection/DOCUMENTATION.md` describes 1,130 clients.

**Phase 1 screens are not exposed to staff until those blockers close.** Phase 1 code may ship
to staging, but the owner and front-desk screens must stay unreleased to staff until the
snapshot, staging login, and sign-offs are confirmed.

Phase 1 open risks recorded in the plan remain: the Phase 0 migration report computes balances
from payments only and must subtract write-offs if production ever contains them; manual refunds
are recorded on the subscription event and do not create a negative payment; the imported
`billing:*` front-desk override grants billing sale/adjust but not `settings:write` or the
sensitive `payments:*` permissions.
