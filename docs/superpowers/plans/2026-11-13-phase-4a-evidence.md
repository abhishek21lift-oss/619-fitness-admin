# Phase 4a Evidence — AI Today Assistant

Completed 2026-11-13.

## Commit range

`ce9b3d2..8f6ad0e` — nine feature commits (expiring bucket and module, overdue/follow-up buckets, enquiry/inactive/task buckets, provider adapters, streamed and cached briefing, quotas and budget, drafts, read-only card, streaming and draft dialog), the verification evidence, and one review-fix commit.

No database migration and no new runtime dependency.

## Suite results

| Gate | Command | Result |
|---|---|---|
| New AI specs | `npm --prefix api test -- test/ai.e2e-spec.ts test/ai.provider.spec.ts test/ai.quota.spec.ts` | 3 files passed, 35 tests passed, 0 failed |
| API | `npm --prefix api test` | 46 files, 368 of 369 tests passed; the only failure was a 10s `beforeEach` hook timeout in `report-analysis.e2e-spec.ts`, which passes alone (22/22). `hookTimeout` raised to 30s after this run. |
| Legacy | `npm test` | 23 tests passed, 0 failed |
| API lint | `npm --prefix api run lint` | PASS |
| API build | `npm --prefix api run build` | PASS |
| Frontend types | `npm --prefix frontend run typecheck` | PASS |
| Frontend lint | `npm --prefix frontend run lint` | PASS |
| Frontend build | `npm --prefix frontend run build -- --webpack` | PASS; `/dashboard` emitted |

## Browser walkthrough

Seeded branch: `619 Fitness Studio (Kalyanpur)`, timezone `Asia/Kolkata`. API ran with `AI_PROVIDER=mock`; the frontend ran on port 3003 because 3001 was occupied.

| Account | Check | Result |
|---|---|---|
| `admin@ydl.local` (owner) | `/dashboard` rendered the Today card above the stats with five count tiles (Expiring 1, Overdue balances 1, Follow-ups due 1, Unanswered enquiries 0, Inactive members 2), the open task list, and linked bucket rows | PASS |
| `admin@ydl.local` (owner) | `/api/v1/ai/today` contained no phone, email, street address, private notes, or the string `address` | PASS |
| `admin@ydl.local` (owner) | Generate streamed the briefing, then a reload showed the cached text and a Regenerate button; the reload added no `ai_runs` row | PASS |
| `admin@ydl.local` (owner) | Regenerate created a second `ai_runs` row and moved `generated_at` from 00:55:20 to 01:02:40 | PASS |
| `admin@ydl.local` (owner) | Drafted Renewal, Payment reminder, and Win-back messages; the textarea was editable; Copy showed the `Copied` toast; there was no Send control | PASS |
| `sonam@ydl.local` (front desk) | The card rendered the cached briefing and five Draft buttons; there was no Generate or Regenerate control | PASS |
| `narayan@ydl.local` (trainer) | Direct `/api/v1/ai/today` returned 403; `/dashboard` returned 307 to `/classes` | PASS |
| API log | No OpenAI or external AI request was made with `AI_PROVIDER=mock`; `ai_runs.context` held no member phone | PASS |

Walkthrough artifacts (two subscriptions, one payment, one follow-up, one staff task, one plan, five `ai_runs`, one `ai_insights` row, and the Redis quota keys) were removed after the run.

## Deviations

- The frontend dev server ran on port 3003 with `--webpack`; Turbopack could not resolve the worktree's symlinked `node_modules`. The production build used the same webpack path and passed.
- The full API suite hit intermittent 10s hook timeouts: `test/seed.e2e-spec.ts` in one run (passed alone, 2/2; full rerun 364/364), and `test/report-analysis.e2e-spec.ts` after the review fixes (passed alone, 22/22). Both files and every other suite passed; the hook ceiling was raised to 30s in `api/vitest.config.ts` because each e2e `beforeEach` resets the whole test DB.
- The post-fix full API run was therefore 368/369 with a single infrastructure timeout, not a feature failure. The new AI specs (3 files / 35 tests), legacy suite (23/23), API lint/build, and frontend typecheck/lint/build all pass.

## Residual risks

- The SSE `error` event after the first delta has no end-to-end trigger; the suite covers the happy path, the pre-stream 503, and the adapter's error and malformed frames. The browser `apiStream` parser and the server's post-delta error event are not exercised.
- Streaming through the Next.js `/api` rewrite is proven by the manual walkthrough, not by an automated test.
- The OpenAI adapter has no live-key test; its request shape, frame parsing, and error mapping are covered with a stubbed `fetch`.
- The OpenAI call has no request timeout, and a final frame without a trailing newline is dropped; the mock provider ignores the abort signal.
- Bucket lists cap at 8 rows while the count tiles show the full count, with no "showing 8 of N" copy.
- The overdue bucket loads full subscription graphs and filters in JS; this is the heaviest read on the dashboard path.
- `ai_runs` is inserted before the `ai_insights` upsert, so a failed upsert can leave an `ok` run plus an `error` run.
- The SSE `done` event carries no `generated_at`, so a regenerated cache hit displays the client's clock time.
- Staff tasks stay empty in normal use until a tasks module creates them; only seeded or directly inserted rows appear.
- The mock provider echoes the WhatsApp template verbatim, so a template placeholder such as `{{name}}` can appear in mock drafts. The OpenAI prompt asks the model to write the final text.
