# Phase 3b Evidence

Slice 1: trainer content. Completed 2026-11-11.

## Scope shipped

- Workout plans, diet plans, and exercises with CRUD, branch scope, pagination, and audits.
- Recipes and diet items stored as typed rows in `content_assets`, reusing the app-content serializer.
- Measurement field settings stored in `Branch.settings_json` without disturbing other keys.
- Member workout/diet assignment with duplicate protection, branch scope, and trainer row scope.
- Six trainer content screens: workouts, diets, exercises, recipes, diet items, measurements.
- Member detail assignment card with assign/unassign and read-only rendering for front-desk users.
- Permissions reuse the existing `trainer-content:read` / `trainer-content:write` role defaults.
- No database schema change and no new runtime dependency.

## Files added

- `api/src/trainer-content/trainer-content.controller.ts`
- `api/src/trainer-content/trainer-content.module.ts`
- `api/src/trainer-content/trainer-content.schemas.ts`
- `api/src/trainer-content/trainer-content.serializers.ts`
- `api/src/trainer-content/trainer-content.service.ts`
- `api/test/trainer-content.e2e-spec.ts`
- `frontend/src/app/(app)/trainer-content/workouts/page.tsx`
- `frontend/src/app/(app)/trainer-content/diets/page.tsx`
- `frontend/src/app/(app)/trainer-content/exercises/page.tsx`
- `frontend/src/app/(app)/trainer-content/recipes/page.tsx`
- `frontend/src/app/(app)/trainer-content/diet-items/page.tsx`
- `frontend/src/app/(app)/trainer-content/measurements/page.tsx`
- `frontend/src/components/members/trainer-content-card.tsx`
- `frontend/src/components/trainer-content/measurement-fields-form.tsx`

## Files modified

- `api/src/app-content/app-content.schemas.ts` — accept `recipe` and `diet_item` asset types.
- `api/src/app.module.ts` — register the trainer-content module.
- `frontend/src/app/(app)/members/[id]/page.tsx` — render the assignment card.
- `frontend/src/components/records/record-table.tsx` — support the new list field shapes.
- `frontend/src/lib/navigation.ts` — add the Trainer content nav group.
- `frontend/src/lib/types.ts` — add trainer content response types.

## Suite results

| Check | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | 36 test files passed, 273 tests passed |
| Legacy | `npm test` | 23 tests passed, 0 failed |
| Frontend types | `npm --prefix frontend run typecheck` | PASS |
| Frontend lint | `npm --prefix frontend run lint` | PASS |
| Frontend build | `npm --prefix frontend run build -- --webpack` | PASS; all six trainer content routes emitted |

The Next server log contained no `ApiError` lines during the walkthrough.

## Browser walkthrough

| Account | Check | Result |
|---|---|---|
| Unauthenticated | `/trainer-content/workouts` redirects to `/login` | PASS |
| `admin@ydl.local` | Opened all six trainer content routes | PASS |
| `admin@ydl.local` | Created workout `Strength 101` (Monday, Wednesday) and diet `Lean bulk` (2400 kcal, Breakfast/Lunch/Dinner) | PASS |
| `admin@ydl.local` | Assigned both plans to member 1; member card showed both | PASS |
| `admin@ydl.local` | Saved measurement fields `Weight/Chest/Waist` | PASS |
| `narayan@ydl.local` (trainer) | Trainer content routes load | PASS |
| `narayan@ydl.local` (trainer) | Assigned member 1 shows the card; created and assigned `Mobility 20` (Friday) | PASS |
| `narayan@ydl.local` (trainer) | `/members/2` (not assigned to this trainer) returns 404 | PASS |
| `sonam@ydl.local` (front desk) | Direct `/trainer-content/workouts` returns 403 Access denied | PASS |
| `sonam@ydl.local` (front desk) | Trainer content nav group is absent | PASS |
| `sonam@ydl.local` (front desk) | `/members/1` shows the card read-only: plans visible, selects and Assign disabled, no Remove buttons | PASS |

## Notes

- No schema migration was written or run. Measurement fields reuse `Branch.settings_json`; recipes and diet items reuse `content_assets`.
- No dependency was added.
- Front desk sees the member assignment card read-only while the trainer content list endpoints return 403 for that role.
- Final review fixed two defects: notification recipient filtering now matches plan service categories exactly, and member plan assignment serializes concurrent requests per member so duplicate protection holds under load. Both fixes carry regression tests.

## Slice 2: Payroll, expenses, vendors

Completed 2026-11-11.

### Scope shipped

- Monthly payroll generation from active staff salary, weekly/day conversion, and absent-day deduction.
- Pending payroll edits, payment, paid-row immutability, and the payroll register.
- Expense records with vendor, date, mode, notes, money, and branch scope.
- Vendor management including global vendor reads.
- Permissions `payroll:read/write`, `expenses:read/write`, `vendors:read/write`; manager defaults include payroll.
- Three screens: `/payroll`, `/expenses`, `/expenses/vendors`.

### Files added

- `api/src/vendors/*`
- `api/src/expenses/*`
- `api/src/payroll/*`
- `api/test/payroll-expenses-vendors.e2e-spec.ts`
- `frontend/src/app/(app)/payroll/page.tsx`
- `frontend/src/app/(app)/expenses/page.tsx`
- `frontend/src/app/(app)/expenses/vendors/page.tsx`
- `frontend/src/components/payroll/payroll-table.tsx`
- `frontend/src/components/expenses/expense-table.tsx`

### Files modified

- `api/src/app.module.ts` — register the three modules.
- `api/src/staff/staff.schemas.ts` — grantable permissions.
- `api/src/auth/permissions.ts` — manager payroll default.
- `frontend/src/lib/navigation.ts` — permissions and the Vendors item.
- `frontend/src/lib/types.ts` — payroll, expense and vendor types.

### Suite results

| Check | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | 37 test files passed, 279 tests passed |
| Legacy | `npm test` | 23 tests passed, 0 failed |
| Frontend types | `npm --prefix frontend run typecheck` | PASS |
| Frontend lint | `npm --prefix frontend run lint` | PASS |
| Frontend build | `npm --prefix frontend run build -- --webpack` | PASS; routes `/payroll`, `/expenses`, `/expenses/vendors` emitted |

### Browser walkthrough

| Account | Check | Result |
|---|---|---|
| Unauthenticated | `/payroll`, `/expenses`, `/expenses/vendors` redirect to `/login` | PASS |
| `admin@ydl.local` | Edited trainer salary `30000`, period `month`, deduct absent on; saved | PASS |
| `admin@ydl.local` | `/payroll` Generate created the row; incentives `500`, deductions `200`, Net `₹30,300`; Pay marked it paid; refresh kept it paid | PASS |
| `admin@ydl.local` | `/expenses/vendors` created `Metro Power`, row appeared; edit and delete worked | PASS |
| `admin@ydl.local` | `/expenses` created an expense against `Metro Power`; row showed vendor name and `₹4,750`; edit and delete worked | PASS |
| `manager@ydl.local` | `/payroll`, `/expenses`, `/expenses/vendors` load; Payroll & expenses nav group visible | PASS |
| `sonam@ydl.local` (front desk) | Each of the three routes returns the 403 Access denied page; nav group absent | PASS |
| `narayan@ydl.local` (trainer) | Each of the three routes returns the 403 Access denied page; nav group absent | PASS |

### Notes

- No schema migration was written or run.
- No dependency was added.
- Regenerating payroll recalculates base and absent-day deduction for pending rows; incentives are preserved and paid rows are untouched.
- Payroll pays every active user in the branch, including the owner, matching the legacy register.
- Deleting a vendor leaves its expenses in place with an empty vendor.

## Slice 3: Community and wallet

Completed 2026-11-12.

### Scope shipped

- Community post moderation with pending/approved/rejected filters and an audit entry.
- Challenge CRUD with required dates, teams, one team per client per challenge, and a leaderboard ranked by member count, in-range check-ins, then team name.
- Wallet category and activity management with destructive-delete guards.
- Append-only wallet credits/debits, reversing entries, transaction register and all-time balance.
- Permissions `community:read/write` and `wallet:read/write`; manager defaults already grant both modules.
- Four screens: `/community`, `/community/challenges`, `/wallet`, `/wallet/transactions`.

### Files added

- `api/src/community/*`
- `api/src/wallet/*`
- `api/test/community.e2e-spec.ts`
- `api/test/wallet.e2e-spec.ts`
- `frontend/src/app/(app)/community/page.tsx`
- `frontend/src/app/(app)/community/challenges/page.tsx`
- `frontend/src/app/(app)/wallet/page.tsx`
- `frontend/src/app/(app)/wallet/transactions/page.tsx`
- `frontend/src/components/community/*`
- `frontend/src/components/wallet/*`

### Files modified

- `api/src/app.module.ts` — register the two modules.
- `api/src/staff/staff.schemas.ts` — grantable permissions.
- `frontend/src/lib/navigation.ts` — four items under Community & wallet.
- `frontend/src/lib/types.ts` — community and wallet types.
- `frontend/src/lib/api.ts` — shared `apiErrorText` helper for API error banners.

### Suite results

| Check | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | 39 test files passed, 288 tests passed |
| Legacy | `npm test` | 23 tests passed, 0 failed |
| Frontend types | `npm --prefix frontend run typecheck` | PASS |
| Frontend lint | `npm --prefix frontend run lint` | PASS |
| Frontend build | `npm --prefix frontend run build -- --webpack` | PASS; routes `/community`, `/community/challenges`, `/wallet`, `/wallet/transactions` emitted |

### Browser walkthrough

| Account | Check | Result |
|---|---|---|
| Unauthenticated | `/community`, `/community/challenges`, `/wallet`, `/wallet/transactions` redirect to `/login` | PASS |
| `admin@ydl.local` | `/community` showed the pending post; Approve emptied the pending queue; the approved filter showed the post as Approved | PASS |
| `admin@ydl.local` | `/community/challenges` created a challenge dated 12 Nov–12 Dec 2026, added teams `Alpha` and `Beta`, added Asha Rao and Bela Shah to Alpha; leaderboard ranked Alpha (2 members) first, Beta second | PASS |
| `admin@ydl.local` | `/wallet` created a category and an activity at ₹500, edited the activity price to ₹650; deleting the category showed `Category has activities. Deactivate it instead.` and kept the row | PASS |
| `admin@ydl.local` | `/wallet/transactions` searched Asha Rao, recorded a ₹1,500 credit and a ₹500 debit; the register showed Credit ₹1,500, Debit ₹500, Balance ₹1,000; no edit or delete action exists | PASS |
| `manager@ydl.local` | All four routes loaded; the Community & wallet nav group appeared with four items | PASS |
| `sonam@ydl.local` (front desk) | Each of the four routes returned the 403 Access denied page; the nav group was absent | PASS |
| `narayan@ydl.local` (trainer) | Each of the four routes returned the 403 Access denied page; the nav group was absent | PASS |

### Notes

- No schema migration was written or run.
- No dependency was added.
- Wallet transactions are append-only; corrections are reversing entries.
- Legacy rows with a null branch remain invisible to branch-scoped admin queries.

## Slice 4: Multi-branch

Completed 2026-11-12.

### Scope shipped

- `GET/POST/PATCH /branches` with owner-default write access, case-folded unique codes, audits, and no delete route.
- `x-branch-id` active-branch selection validated against owner/admin or `user_branches`; `/auth/me` returns accessible branches and the active `branch_id`.
- Staff create/update `branchIds` for owners, with the home branch always retained.
- `/branches` list/create/edit screen and a branch switcher in the app shell.
- Branch Analysis stays cross-branch; every other report follows the active branch.

### Files added

- `api/src/branches/*`
- `api/test/branches.e2e-spec.ts`
- `frontend/src/lib/branch-cookie.ts`
- `frontend/src/app/(app)/branches/page.tsx`
- `frontend/src/components/branches/*`

### Files modified

- `api/src/auth/*` — active branch resolution and `/auth/me`.
- `api/src/staff/*` — branch ids.
- `api/src/auth/permissions.ts`, `api/src/staff/staff.schemas.ts` — permissions.
- `frontend/src/lib/api.ts`, `api-server.ts`, `types.ts`, `navigation.ts`.
- `frontend/src/components/app-shell.tsx`, `session-provider.tsx`, `login-form.tsx`.
- `frontend/src/app/(app)/layout.tsx`, `frontend/src/components/staff/staff-form-dialog.tsx`.

### Suite results

| Check | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | 40 test files passed, 298 tests passed |
| Legacy | `npm test` | 23 tests passed, 0 failed |
| Frontend types | `npm --prefix frontend run typecheck` | PASS |
| Frontend lint | `npm --prefix frontend run lint` | PASS |
| Frontend build | `npm --prefix frontend run build -- --webpack` | PASS; `/branches` emitted |

### Browser walkthrough

| Account | Check | Result |
|---|---|---|
| Unauthenticated | `/branches` redirects to `/login` | PASS |
| `admin@ydl.local` | `/branches` lists every branch; created `Branch B Walkthrough` with code `WALK-B`; edited its city; the branch switcher appeared | PASS |
| `admin@ydl.local` | Switched to `Branch B Walkthrough`; created member `Walkthrough BranchB` and expense `Walkthrough Power`; switched back and neither was visible in the original branch | PASS |
| `admin@ydl.local` | `/staff` → edited the manager, ticked `Branch B Walkthrough`, saved; the manager's allowed branches included both, with the home branch checked and disabled | PASS |
| `manager@ydl.local` | `/branches` listed only accessible branches, had no create/edit controls; the switcher listed both; switching scoped members and expenses | PASS |
| `sonam@ydl.local` (front desk) | `/branches` returned the 403 page; the Multi-branch nav group was absent | PASS |
| `narayan@ydl.local` (trainer) | `/branches` returned the 403 page; the Multi-branch nav group was absent | PASS |

### Notes

- No schema migration was written or run.
- No dependency was added.
- The selected branch is sent per request and is never stored in the session row.
- A stale or inaccessible branch cookie is ignored by `/auth/me` and repaired by the shell.
- Post-review fixes: switching branches reloads the shell so branch-scoped forms re-seed; document downloads send `x-branch-id`; logout works even when the header names an inaccessible branch.
