# Phase 3b — Remaining parity modules design

- Date: 2026-11-11
- Status: Approved (owner, 2026-11-11)
- Parent design: `docs/superpowers/specs/2026-11-08-backend-modernization-design.md`
- Builds on: Phase 0–3, all committed on `phase-3-reports-settings`
- Approach: four independently shippable slices

## Intent

Finish the remaining launch-scope modules that Phase 3 left out, using the existing
NestJS + Prisma + Postgres API and the Next.js admin. The four slices are trainer
content, payroll/expenses/vendors, community/wallet, and multi-branch.

Phase 3 reports already read `expenses`, `payroll`, `transformation_records`, and
`branches`; those reports currently render empty. This phase makes them real.

## Goals

- Trainer content: workout plans, diet plans, exercises, recipes/diet items, client
  plan assignment, and measurement settings.
- Payroll, expenses, vendors: generate and pay monthly payroll, record expenses, and
  manage vendors.
- Community and wallet: moderate community posts, run challenges with teams and a
  simple leaderboard, and maintain wallet categories, activities, transactions, and
  a client register.
- Multi-branch: branch records, a branch switcher, per-user branch access, and
  cross-branch report access.
- Keep the existing contract: snake_case responses, integer paise, ISO dates,
  Asia/Kolkata day boundaries, branch scope, strict Zod, audit in the same transaction.

## Non-goals

- No database schema changes. Every table and relation already exists.
- No new runtime dependencies.
- No frontend test framework.
- Store, biometrics, SMS/email/DLT, course orders, AI, payments, realtime, and queues
  remain Phase 3c/4.
- No member mobile app; these are admin screens only.
- No automatic late-penalty calculation: the schema has no working-hours/shift data.
  Payroll uses monthly base plus absent-day deduction and editable adjustments.

## Approaches considered

1. **One large Phase 3b plan for every module.** Fewer documents, but a long feedback
   loop and every module blocks the others.
2. **Four slice plans with an exit test each.** More commits, but each slice can ship,
   be reviewed, and be tested independently.
3. **Only trainer content first, then re-plan.** Lowest upfront scope, but payroll and
   the empty reports stay broken and the phase has no visible finish line.

Chosen: approach 2, in this order — trainer content, payroll/expenses/vendors,
community/wallet, multi-branch. Trainer content is the core member-facing feature;
payroll is small and makes existing reports useful; community/wallet follows;
multi-branch is last because it touches auth, session, and every branch-scoped query.

## Shared rules

- New permissions are added to `GRANTABLE_PERMISSIONS` and role defaults; no schema
  change is needed. Owner keeps `*`.
- Every module uses the existing controller/service/schema/serializer layout, the
  shared `ZodValidationPipe`, `SessionGuard`, `PermissionGuard`, `CsrfGuard`, and
  `writeAudit` inside the same transaction as the write.
- Lists are paginated (`page`, `limit`, `q`) and return `{ rows, total, page, limit }`
  unless a register/report shape is more useful.
- Soft state changes use explicit toggle/status endpoints. Destructive deletes are
  limited to child/template rows; financial rows are never deleted.
- Frontend pages use the existing `RecordTable`/`Card`/`Dialog` patterns. No new UI
  framework.

## Slice 1 — Trainer content

API module `trainer-content`, prefix `/api/v1/trainer-content`:

- `workout-plans`: list/create/update/toggle; fields `name`, `goal`, `level`,
  `days` (array of strings, max 31), `active`.
- `diet-plans`: list/create/update/toggle; fields `name`, `calories`, `meals`
  (array of strings, max 31), `active`.
- `exercises`: list/create/update/toggle; fields `name`, `muscle_group`,
  `equipment`, `media_url`, `active`.
- `recipes` and `diet-items`: use `content_assets` with new asset types `recipe` and
  `diet_item`, reusing the app-content CRUD and serializers. The asset type list is
  extended; existing gallery/banner/action/quick-action behavior is unchanged.
- Measurement settings: a typed key/value form stored in the branch
  `settings_json` under `measurement_fields` (list of field names). No new table.
- Client assignment:
  - `GET /members/:id/trainer-content` returns assigned workouts, assigned diets,
    and the branch's available plans.
  - `POST /members/:id/trainer-content` with `{ kind: "workout" | "diet", planId }`
    assigns and audits.
  - `DELETE /members/:id/trainer-content/:kind/:assignmentId` unassigns and audits.
  - Assignment is limited to the member's branch; trainer access follows
    `members:read` plus `trainer-content:write` for writes.

Frontend:

- `/trainer-content/workouts`, `/trainer-content/diets`, `/trainer-content/exercises`,
  `/trainer-content/recipes`, `/trainer-content/diet-items`,
  `/trainer-content/measurements`.
- Member detail gets a "Workout & diet" card with the assigned plans and assign/remove
  controls. No new member tab is required.
- Navigation: Trainer content group expands to the six routes with
  `trainer-content:read`; trainers and managers see it.

Permissions: `trainer-content:read`, `trainer-content:write` (already role defaults;
add both to the grantable list if missing).

Exit test: create a workout, a diet, and an exercise; assign both plans to a member;
list the member's assignments; unassign; verify trainer can read/write assigned
content and front desk gets 403.

## Slice 2 — Payroll, expenses, vendors

API modules `payroll`, `expenses`, `vendors` (prefix `/api/v1`):

- `GET /payroll?month=YYYY-MM`: rows per active staff user with `base_paise`,
  `incentives_paise`, `deductions_paise`, `net_paise`, `status`, `paid_at`; summary
  totals.
- `POST /payroll/generate` `{ month }`: idempotent upsert for active users in the
  current branch. Base converts the staff salary to a monthly amount:
  `month` as-is, `week × 52 / 12`, `day × 30`, rounded. When `deduct_absent` is on,
  absent `staff_attendance` days in the month are deducted at `base / 30` per day.
  Incentives and extra deductions start at zero and are editable while pending.
- `PATCH /payroll/:id`: update incentives/deductions while `pending`; recompute net.
- `POST /payroll/:id/pay`: mark `paid`, set `paid_at` to the Asia/Kolkata date;
  paid rows are immutable.
- `GET/POST/PATCH/DELETE /expenses`: branch-scoped, amount in paise, optional vendor,
  date, mode, notes; audit every write.
- `GET/POST/PATCH/DELETE /vendors`: branch-scoped plus global vendors, name, phone,
  email, address, GST number; audit every write.
- Payroll is owner/manager only. Expenses/vendors use `expenses:*` and `vendors:*`.

Frontend:

- `/payroll` month picker, generate action, editable pending rows, pay action, totals.
- `/expenses` list/create/edit/delete with vendor select and money formatting.
- `/expenses/vendors` list/create/edit/delete.
- Navigation: Payroll & expenses group expands; no route is hidden from managers.

Permissions: add `payroll:read`, `payroll:write`, `expenses:read`, `expenses:write`,
`vendors:read`, `vendors:write` to the grantable list. Owner and manager defaults get
payroll and existing expenses/vendors access.

Exit test: generate payroll for one month, verify absent-day deduction and net,
edit a pending row, pay it, prove a paid row cannot change; create an expense and a
vendor; verify front desk is denied payroll and a trainer cannot see another branch's
expenses.

## Slice 3 — Community and wallet

Two Nest modules, `community` and `wallet`, each following the existing
controller/service/schemas/serializers layout. No migration and no new dependency: every
table already exists. Admin-created rows take `branch_id = resolveBranchId(user)`, and all
reads and writes filter to that branch. Rows with a null branch stay invisible; they do not
become global.

Community:

- `GET /community/posts?status=`: moderation queue with client name, body, image, branch and
  submitted date, newest first. Status filter accepts `pending` (default), `approved`,
  `rejected`, `all`.
- `POST /community/posts/:id/moderate` `{ status: "approved" | "rejected" }`: sets `status`
  and `moderated_by`, and writes an audit entry. Approved posts are the only ones visible to
  the app. Moderating twice replaces the decision.
- `GET/POST/PATCH/DELETE /community/challenges`: title, description, start and end date
  (both required, end not before start), rules, status (`draft`, `active`, `completed`).
  List and mutations are branch-scoped.
- `GET/POST/DELETE /community/challenges/:id/teams`: team name. Team delete cascades its
  members.
- `GET/POST/DELETE /community/teams/:id/members`: client membership. The service rejects a
  client already on another team in the same challenge; the schema only enforces uniqueness
  per team.
- `GET /community/challenges/:id/leaderboard`: teams ranked by member count desc, then by
  `Attendance.checkinAt` count for its members inside the challenge date range desc, then
  team name. Returns `rank`, `memberCount`, `checkIns` per team. No score table is invented.

Wallet:

- `GET/POST/PATCH/DELETE /wallet/categories`: name, active. A category with activities
  cannot be deleted (409); deactivate it instead.
- `GET/POST/PATCH/DELETE /wallet/activities`: category (same branch), name, price in paise,
  sessions, active. An activity with transactions cannot be deleted (409); deactivate it
  instead.
- `GET/POST /wallet/transactions`: client (same branch), optional activity (same branch),
  amount in paise (`> 0`), type (`credit` | `debit`), date, notes. Append-only: no update or
  delete route; a correction is a reversing entry. Each entry is audited.
- `GET /wallet/register?clientId=`: balance (credits − debits over all rows) and transaction
  history with activity/category names, newest first, capped at the latest 200 rows.
- Branch scope: posts/challenges/categories by their `branch_id`; activities through their
  category; transactions through their client.

Frontend:

- `/community` moderation queue with status filter and approve/reject actions.
- `/community/challenges` challenge CRUD, with a detail panel for teams, members and the
  leaderboard.
- `/wallet` category and activity management.
- `/wallet/transactions` transaction entry and client register browser.
- Navigation: the Community & wallet group expands with `community:read` and `wallet:read`.

New focused client components rather than `RecordTable`, because these screens need status
filters, custom row actions, dynamic selects, money fields and the challenge detail panel.

Permissions: add `community:read`, `community:write`, `wallet:read`, `wallet:write` to the
grantable list. Manager defaults already have `community:*` and `wallet:*`; trainers and
front desk do not.

Exit test: moderate a pending post both ways, create a challenge with two teams and members,
reject the same client on a second team, verify leaderboard ordering, create a wallet
category/activity and a credit plus debit, verify the client balance, and prove transaction
update/delete routes do not exist.

## Slice 4 — Multi-branch

API and session:

- `GET/POST/PATCH /branches`: branch records. Create/update is owner-only; no branch
  delete endpoint because financial and member rows hang off it.
- Branch selection: the client sends `x-branch-id`. A small guard validates that the
  user is owner/admin or has a `user_branches` link, then sets
  `user.activeBranchId`. `resolveBranchId` uses `activeBranchId` when present and
  falls back to `user.branchId`.
- `GET /auth/me` adds `branches` (accessible branches) and `branch_id` becomes the
  active branch. The session cookie stays the same; the selected branch is sent on
  every request, not stored in the session row.
- Staff create/update accepts `branchIds` (owner-only) and writes `user_branches`.
  A user always keeps their home branch.
- Cross-branch reports: Branch Analysis remains cross-branch for owner/manager;
  every other report stays scoped to the active branch.

Frontend:

- `/branches` list/create/edit.
- A branch switcher in the app shell (visible when the user has more than one branch).
  Changing it writes a cookie and refreshes the session/navigation; the API client
  sends `x-branch-id`.
- Staff form gains an "Allowed branches" multi-select for the owner.
- Navigation: Multi-branch group with `branches:read`; write controls owner-only.

Permissions: add `branches:read`, `branches:write` to the grantable list. Owner is the
only role with write by default; managers get read.

Exit test: create a second branch, grant a manager access to both, switch branches and
prove members/expenses are isolated, prove a non-linked user gets 403, and confirm
Branch Analysis still spans both while another report stays scoped.

## Testing and exit

- Each slice ships an API e2e exit spec, permission-boundary cases, and a production
  frontend build.
- The full API suite and legacy suite run before the Phase 3b evidence commit.
- A browser walkthrough covers every new route with owner, manager, trainer, and front
  desk accounts, including 403 states.
- Evidence goes in `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md`.
- No schema migration is expected. If a slice discovers a missing column, stop and
  bring it back as a design change instead of adding a migration silently.

## Risks

- Payroll auto-calculation is intentionally partial: no working-hours data means no
  late-penalty automation. The UI must say deductions are editable.
- Challenge leaderboard uses check-ins because the schema has no challenge score
  table. This is a product-visible interpretation and needs owner sign-off.
- Multi-branch touches every query through `resolveBranchId`; the guard must default
  to the home branch so existing single-branch behavior cannot change.
- The app-content asset type list is shared with Phase 3; extending it must not change
  existing gallery/banner/action/quick-action filters.
