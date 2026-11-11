# Phase 2 exit evidence

- Date: 2026-11-10
- Branch: `phase-2-front-desk`
- Last code commit before this evidence: `69d75e1` (`fix(web): send trainers to classes instead of the billing dashboard`)
- Environment: isolated worktree, Node 24.22.2, Postgres 17 + pgvector, Redis 8, Next.js 16.4.5
- Host ports: Postgres `55432`, Redis `56379`, API `3002`, frontend walkthrough on `3101` (3001 was occupied by another process)

## Automated checks

| Command | Result |
| --- | --- |
| `npm test` (legacy) | 23/23 pass, includes maintenance mode and WAL-safe backup |
| `npm --prefix api run check:schema` | `64 legacy tables checked` |
| `npm --prefix api test -- --hookTimeout=60000` | 156/156 pass across 26 files (all Phase 1 + Phase 2 suites, including the new exit test) |
| `npm --prefix api run lint` | clean |
| `npm --prefix api run build` | clean (`nest build`) |
| `npm --prefix frontend run typecheck` | clean (`tsc --noEmit`) |
| `npm --prefix frontend run lint` | clean for `eslint src` |
| `npm --prefix frontend run build -- --webpack` | compiled successfully, 36/36 pages |
| `npm --prefix api test -- phase2-exit.e2e-spec` | 2/2 pass, 17.8s |

Environment notes:

- `eslint .` does not finish inside the worktree because `node_modules` is a symlink to another worktree outside the project root, so ESLint follows it. `eslint src` covers every first-party file and is clean.
- `next build` uses `--webpack`; Turbopack rejects the same out-of-root symlink.
- The plan's verification block lists plain `npm --prefix frontend run build`; the webpack flag is the only deviation, and the output is the production build.

## Exit scenario result

`api/test/phase2-exit.e2e-spec.ts` drives one front-desk day through the API. The run below used the test database `ydl_test` and left this state:

| Step | Result |
| --- | --- |
| Enquiry | `ENQ-100000001`, client `YDL-100000002`, phone `9000000001` |
| Follow-up | `1`, created due today, completed with response `Interested`, status `done` |
| Conversion | subscription active, enquiry `converted` / `successful` |
| Check-in | attendance `1`, source `manual`, open then checked out |
| Traffic | `current` 1 while checked in, rows 0 after check-out |
| Batch / session | batch capacity `1`, one session for today |
| Bookings | booking `1` `attended`, booking `2` `waiting` (last seat enforced) |
| Class attendance | attendance `2`, source `class`, batch `1`, created by marking the booking attended |
| Appointment | `1`, `PT Session`, status `attended` |
| Staff attendance | `1`, trainer marked `present` for 2026-11-10 |
| Target | `1`, trainer `500000` paise for period `2026-11` |
| Leave | `1`, approved |
| Program | `1` `Foundation`, member enrolled |
| Program visits | `2` (manual + class check-in inside the program window) |
| Class feedback | `1`, rating `5` on session `1` |
| Session feedback | `1`, rating `4`, status `closed` |

The suite resets the database before each test, so the identifiers above are from the filtered first-test run and the corresponding `psql` read-back. The second test covers permission boundaries and resets the database again.

## Permission boundaries

| Actor | Request | Result |
| --- | --- | --- |
| Front desk | `GET /api/v1/staff` | `403 PERMISSION_DENIED` |
| Front desk | `GET /api/v1/staff/access-control` | `403 PERMISSION_DENIED` |
| Front desk | `GET /api/v1/batches` | `403 PERMISSION_DENIED` |
| Front desk | `GET /api/v1/class-feedback` | `403 PERMISSION_DENIED` |
| Front desk | `POST /api/v1/programs` | `403 PERMISSION_DENIED` |
| Trainer | `POST /api/v1/enquiries` | `403 PERMISSION_DENIED` |
| Manager | `GET /api/v1/staff/access-control` | `403 PERMISSION_DENIED` |
| Manager | `PATCH /api/v1/staff/:id/access` | `403 PERMISSION_DENIED` |
| Owner | `PATCH /api/v1/staff/:id/access` with `permissions: ["staff:access"]` | `400 VALIDATION_FAILED` (`staff:access` is not grantable) |

## Browser walkthrough

Accounts were the seeded dev users (`admin@ydl.local` owner, `sonam@ydl.local` front desk, `narayan@ydl.local` trainer; password `admin123`).

Owner:

- All 19 Phase 2 routes rendered with the expected heading and no runtime error: `/enquiries`, `/enquiries/follow-ups`, `/attendance`, `/attendance/staff`, `/staff`, `/staff/access`, `/staff/targets`, `/staff/leave`, `/appointments`, `/classes`, `/classes/calendar`, `/classes/bookings`, `/classes/waiting`, `/classes/registers`, `/classes/attendance`, `/programs`, `/programs/attendance`, `/classes/feedback`, `/classes/session-feedback`.

Front desk:

- Navigation showed Enquiries, Attendance and Appointments; Classes, Staff and Feedback groups were absent.
- Created an enquiry through the form: `ENQ-100000001`, client `YDL-100000001`, phone `9111100001`.
- Completed its follow-up from the follow-ups board: Done count changed 0 to 1, toast `Follow-up updated`.
- Sold the Monthly plan from the member page: active subscription, total/paid ₹2,000, receipt `RCPT-000001`.
- Checked in and out from the member page: attendance row `10 Nov, 04:50 pm` with source `manual`; the check-ins page showed `1` check-in and `0` currently in.
- Created an appointment from the day view: `PT Session`, 09:00–10:00, handler Narayan Singh, status open.
- Marked staff attendance present for Narayan Singh: toast `1 attendance record(s) saved`, monthly present count `1`.

Trainer:

- Navigation showed Classes and Appointments, and hid Dashboard, Enquiries, Attendance and Staff.
- `/classes/feedback` and `/classes/session-feedback` rendered with the expected headings.

Not exercised through the browser: batch/session creation, class booking, targets, leave decisions, program creation/enrolment and feedback submission. Their screens rendered for the owner and the API exit test covers every flow.

### UI issue found and fixed

Before the fix, a trainer login redirected to `/dashboard`, which calls `GET /dashboard` and requires `billing:read`. The trainer received `403 PERMISSION_DENIED`, so the first page after login was `This page couldn't load`. The Dashboard navigation item was also visible to trainers.

Fix (`69d75e1`): `/dashboard` redirects to `/classes` when the user cannot read billing, and the Dashboard navigation item now requires `billing:read`. Re-checked: trainer login lands on `/classes`, the Dashboard and Staff/Enquiries groups stay hidden, and the owner/front-desk dashboards are unchanged.

## Phase 0 blockers — resolved 2026-11-11

- Production snapshot confirmation — **waived**. The owner signed the greenfield waiver: no production data exists to migrate.
- Deployed staging login — **deferred and waived for the greenfield launch**. Not a passed gate; run the staging checklist before any real-data hosted launch.
- Permission mapping and client status derivation — **approved as-is** on 2026-11-11.

Phase 0 is closed for greenfield launch. Phase 1 and Phase 2 screens may be exposed to staff for a fresh-data launch. The role permissions and navigation gates ship with this branch.

There is no git remote in this environment, so no pull request was opened.
