# Phase 4a Evidence — AI Today Assistant

Completed 2026-11-13.

## Commit range

`ce9b3d2..30ff328` — nine commits: expiring bucket and module, overdue/follow-up buckets, enquiry/inactive/task buckets, provider adapters, streamed and cached briefing, quotas and budget, drafts, read-only card, streaming and draft dialog.

No database migration and no new runtime dependency.

## Suite results

| Gate | Command | Result |
|---|---|---|
| New AI specs | `npm --prefix api test -- test/ai.e2e-spec.ts test/ai.provider.spec.ts test/ai.quota.spec.ts` | 3 files passed, 30 tests passed, 0 failed |
| API | `npm --prefix api test` | 46 files passed, 364 tests passed, 0 failed |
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
- The first full API run hit a 10s `beforeAll` timeout in `test/seed.e2e-spec.ts` under 46-worker load. That file passed alone (2/2) and the full suite passed on rerun (46 files / 364 tests).

## Residual risks

- The SSE `error` event after the first delta has no end-to-end trigger; the suite covers the happy path and the pre-stream 503 only. The OpenAI adapter's malformed-frame unit test does not exercise the browser `apiStream` parser or the server's error event.
- Streaming through the Next.js `/api` rewrite is proven by the manual walkthrough, not by an automated test.
- The OpenAI adapter has no live-key test; its request shape, frame parsing, and error mapping are covered with a stubbed `fetch`.
- Staff tasks stay empty in normal use until a tasks module creates them; only seeded or directly inserted rows appear.
- The mock provider echoes the WhatsApp template verbatim, so a template placeholder such as `{{name}}` can appear in mock drafts. The OpenAI prompt asks the model to write the final text.
