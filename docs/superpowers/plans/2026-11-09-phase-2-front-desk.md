# Phase 2 — Front Desk Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Phase 2 vertical slice — one full front-desk day runs on the new stack: an enquiry is captured, followed up, and converted; a member checks in and out; staff attendance is marked; appointments are booked and attended; and a batch session is booked, attended, and fed back.

**Architecture:** Add five NestJS modules on top of the Phase 0/1 base: enquiries, attendance, staff, appointments, and classes. The Prisma schema already contains every table these modules need. Keep the existing Next.js app and add screens under the Phase 2 navigation items. Every response keeps legacy snake_case column names; request bodies are camelCase. Every query is branch-scoped from the session; every mutation writes `audit_log` in the same Prisma transaction as the business write.

**Tech Stack:** Node 24.22.2, NestJS 12.4.0, Prisma 7.10.1, Postgres 17, Redis 8, Zod 4.6.7, Vitest 5.1.0, Supertest 7.3.2, Next.js 16.4.5, React 19.3.1, TanStack Query 5, Tailwind 4, shadcn/radix-ui.

**Spec:** `docs/superpowers/specs/2026-11-08-backend-modernization-design.md`

**Phase split:** This plan covers Phase 2 only. Do not build payroll, expenses, vendors, transformations (Phase 3b), reports, notifications, CSV exports, AI, Razorpay, or realtime (Phase 3/4). Waitlist auto-promotion and appointment notification delivery stay out; the schema fields stay available.

## Global Constraints

- API base path `/api/v1`. Error envelope is exactly `{ "error": { "code": string, "message": string, "fields"?: Record<string, string> } }`.
- Money is integer paise everywhere in the API and database. API input fields are `*Paise`; response fields are `*_paise`. The browser converts rupees ↔ paise at the edge.
- Date-only values are ISO `YYYY-MM-DD`; timestamps are ISO 8601 UTC strings. Calendar days, traffic ranges, month grids, attendance days, and follow-up due dates use `Asia/Kolkata`.
- Traffic and staff-attendance ranges use the Kolkata day boundaries from `kolkataDayStart`/`kolkataDayEnd`. Do not compare timestamps with string prefixes.
- Every query is branch-scoped from the session, never from the request body. Cross-branch records return `404`, not `403`.
- Zod validation is strict: unknown body fields are rejected with `VALIDATION_FAILED` (HTTP 400). Query schemas validate every parameter the controller reads.
- Every mutation writes an `audit_log` row in the same Prisma transaction as the business write.
- Mutations require the per-session `x-csrf-token` header.
- Pagination is `page` (default 1) and `limit` (default 25, max 200); list responses include `rows`, `total`, `page`, `limit`.
- Responses for enquiries, follow-ups, attendance, staff, appointments, batches, sessions, bookings, programs, and feedback reuse legacy snake_case column names.
- Permissions used by this plan: `enquiries:read`, `enquiries:write`, `attendance:read`, `attendance:write`, `staff:read`, `staff:write`, `staff:access`, `appointments:read`, `appointments:write`, `classes:read`, `classes:write`. Manager gets `staff:write`; `staff:access` is owner-only and is never written into a user override.
- Staff access control is additive only: a permission entry set to `true` adds to the role defaults, and there is no way to deny a role default through the API.
- Member check-in takes a transaction-scoped advisory lock on `hashtext('attendance:' || clientId)` so two simultaneous requests cannot create two open rows.
- Class booking takes a transaction-scoped advisory lock on `hashtext('class-session:' || sessionId)` so two simultaneous requests cannot both take the last seat.
- Class capacity `0` means unlimited. `booked` and `attended` consume capacity; `waiting`, `cancelled`, and `no_show` do not.
- Marking a booking `attended` triggers a best-effort member check-in with `source = 'class'` and the session's `batch_id`. A check-in failure never rolls back the booking update.
- Follow-up tabs mean: `open` = status open; `due` = open and due today or earlier; `missed` = open and due before today; `done` = status done; `closed` = status closed; `expected` = open with an expected date.
- Marking an enquiry `lost` or `deleted` closes its open follow-ups. Completing a follow-up sets `done` or `closed`; rescheduling reopens it; transfer only moves open follow-ups; tap sets the linked enquiry stage to `tapped`.
- No schema changes are expected. If a required column is missing, stop and report it rather than adding a migration in this plan.
- No new runtime dependencies. Add no test framework to `frontend/`; verify the UI with typecheck, lint, production build, and a scripted browser walkthrough.
- Phase 0 external gates remain open. Phase 2 code may ship to staging, but do not expose these screens to staff until the production snapshot, permission-mapping sign-off, and the 28 client status changes are confirmed.

## Review Focus

These are the failure modes the happy-path tests will miss. Each is covered by a named test in the task that owns the code.

1. **IST midnight boundaries:** a check-in at 23:59 IST belongs to that Kolkata day; one at 00:01 IST belongs to the next. Follow-up due dates and staff-attendance days use the same calendar. Task 3.
2. **Concurrent duplicate check-in:** two simultaneous check-ins for one member create exactly one open attendance row; the loser gets `409 ALREADY_CHECKED_IN`. Task 3.
3. **Concurrent last-seat booking:** two simultaneous bookings on a capacity-1 session produce one `booked` and one `waiting`, never two `booked`. Task 11.
4. **Access-control escalation:** front desk cannot read staff or change access; a manager can create and edit staff but cannot open access control; a trainer cannot read staff; the owner can. An override cannot remove a role default or grant `staff:access`. Task 5.
5. **No-subscription class check-in:** marking a booking `attended` for a member with no active subscription still updates the booking and returns 200, creates no attendance row, and does not surface an error. Task 11.
6. **Zero-capacity semantics:** capacity `0` books every member; capacity `1` puts the second member on the waiting list. Task 11.
7. **Enquiry closure:** lost and delete close open follow-ups; complete/reschedule/transfer/tap keep their legacy status semantics. Task 1.

---

## Task 1: Shared Phase 2 helpers, permissions, and the enquiries API

**Files:**
- Create: `api/src/common/phone.ts`
- Modify: `api/src/common/dates.ts`
- Modify: `api/src/members/members.schemas.ts`
- Modify: `api/src/members/members.service.ts`
- Modify: `api/src/auth/permissions.ts`
- Modify: `api/src/auth/auth.types.ts`
- Modify: `api/src/auth/auth.service.ts`
- Modify: `api/test/auth.e2e-spec.ts`
- Modify: `api/test/permissions.spec.ts`
- Modify: `api/test/dates.spec.ts`
- Create: `api/src/enquiries/enquiries.module.ts`
- Create: `api/src/enquiries/enquiries.controller.ts`
- Create: `api/src/enquiries/enquiries.service.ts`
- Create: `api/src/enquiries/enquiries.schemas.ts`
- Create: `api/src/enquiries/enquiries.serializer.ts`
- Modify: `api/src/billing/billing.schemas.ts`
- Modify: `api/src/billing/billing.service.ts`
- Modify: `api/src/app.module.ts`
- Create: `api/test/enquiries.e2e-spec.ts`

**Interfaces:**
- Produces: `normalizePhone(value: string | null | undefined): string` in `api/src/common/phone.ts`. Move the existing private function out of `members.service.ts` unchanged: strip non-digits, keep the last 15.
- Produces: `kolkataDayStart(iso: string): Date`, `kolkataDayEnd(iso: string): Date`, `kolkataDateTime(iso: string, time: string): Date`, and `monthRange(month: string): { from: string; to: string }` in `api/src/common/dates.ts`.
  - `kolkataDayStart("2026-11-09")` is `2026-11-08T18:30:00.000Z`.
  - `kolkataDayEnd("2026-11-09")` is `2026-11-09T18:29:59.999Z`.
  - `kolkataDateTime("2026-11-09", "09:00")` is `2026-11-09T03:30:00.000Z`.
  - `monthRange("2026-02")` is `{ from: "2026-02-01", to: "2026-02-28" }`; leap years include the 29th.
- Produces: `createClientInTx(tx, user, branchId, input, status = "enquiry"): Promise<ClientBase>` exported from `api/src/members/members.service.ts`, where `ClientBase` is the existing type in `members.serializer.ts`. Move the insert/code/emergency/audit block out of `MembersService.create` unchanged and return the row with `clientBaseInclude`; keep the duplicate-phone check in `MembersService.create` and in `EnquiriesService.create` resolve an existing client first.
- Extends `createMemberSchema` with optional `company`, `gstNo`, `aadhaar`, `pan`, `employmentStatus`, `occupation`, `referralType`, and `referralUserId`; map them in `createClientInTx`.
- Produces: `effectivePermissions(user: SessionUser): string[]` in `api/src/auth/permissions.ts` — role defaults plus every override key whose value is `true`, with `all` mapped to `*`. Refactor `can()` to match against `effectivePermissions(user)`. Add `permissions: string[]` to `PublicUser`; `AuthService.toPublicUser` fills it. Update the exact `auth.e2e-spec.ts` login expectation.
- Produces: `EnquiriesService` with:
  - `lookups(user): Promise<EnquiryLookups>`
  - `list(user, query): Promise<{ rows: EnquiryJson[]; total: number; page: number; limit: number }>`
  - `create(user, input): Promise<{ client: MemberJson; enquiry: EnquiryJson; followup: FollowupJson }>`
  - `lost(user, id, input): Promise<{ enquiry: EnquiryJson }>`
  - `remove(user, id): Promise<{ enquiry: EnquiryJson }>`
  - `addFollowup(user, enquiryId, input): Promise<{ followup: FollowupJson }>`
  - `listFollowups(user, query): Promise<{ rows: FollowupJson[]; counts: FollowupCounts; tab: string }>`
  - `completeFollowup(user, id, input): Promise<{ followup: FollowupJson }>`
  - `rescheduleFollowup(user, id, input): Promise<{ followup: FollowupJson }>`
  - `transferFollowups(user, input): Promise<{ moved: number }>`
  - `addStandaloneFollowup(user, input): Promise<{ followup: FollowupJson }>`
  - `tapFollowup(user, id): Promise<{ followup: FollowupJson }>`
- Produces: `EnquiryJson` — every `Enquiry` scalar mapped to snake_case, `date`/`created_at`/`updated_at` as ISO strings, `interested_services` parsed to `number[]`, plus `client_code`, `first_name`, `last_name`, `phone`, `handled_by_name`, `next_followup` (`YYYY-MM-DD | null`), and `next_assignee`.
- Produces: `FollowupJson` — every `Followup` scalar mapped to snake_case, `due_date`/`expected_date`/`completed_at`/`created_at` as ISO strings, plus `client_code`, `first_name`, `last_name`, `phone`, `assigned_name`, and `enquiry_code`.
- Produces: `FollowupCounts = { open: number; due: number; missed: number; done: number; closed: number; expected: number }`.
- Exports constants: `ENQUIRY_SOURCES` (`Walk In`, `Facebook`, `Instagram`, `Google`, `Referral`, `Flyer`, `WhatsApp`, `Website`, `Unknown`), `FOLLOWUP_RESPONSES`, `CONVERTIBILITY`, `EMPLOYMENT_STATUSES` copied from `backend/src/routes/enquiries.js`.
- Consumes: `PrismaService`, `SessionGuard`, `PermissionGuard`, `CsrfGuard`, `resolveBranchId`, `can`, `writeAudit`, `dateOnly`, `todayISO`, `addDays`.

**Routes:**
- `GET /api/v1/enquiries/lookups` → `{ staff, trainers, services, sources, responses, convertibility, employment }`
- `GET /api/v1/enquiries?status=&q=&page=&limit=` → `{ rows, total, page, limit }`
- `POST /api/v1/enquiries` → `{ client, enquiry, followup }` (201)
- `POST /api/v1/enquiries/:id/lost` → `{ enquiry }`
- `POST /api/v1/enquiries/:id/delete` → `{ enquiry }`
- `POST /api/v1/enquiries/:id/followups` → `{ followup }` (201)
- `GET /api/v1/followups?tab=open|due|missed|done|closed|expected&staffId=&from=&to=&q=` → `{ rows, counts, tab }`
- `POST /api/v1/followups` → `{ followup }` (201)
- `POST /api/v1/followups/transfer` → `{ moved }`
- `POST /api/v1/followups/:id/complete` → `{ followup }`
- `POST /api/v1/followups/:id/reschedule` → `{ followup }`
- `POST /api/v1/followups/:id/tap` → `{ followup }`

Read routes require `enquiries:read`; writes require `enquiries:write`. Declare `/followups/transfer` before `/followups/:id/...` in the controller. Use `@UseGuards(SessionGuard, PermissionGuard)` at controller level and `@UseGuards(CsrfGuard)` on every `POST`.

**Enquiry rules:**
- Enquiry create runs in one transaction.
  1. Normalize the phone. Find a client in the branch with that phone and `status != 'deleted'`. Reuse it; do not overwrite its name or other details.
  2. If none, call `createClientInTx` with `status = 'enquiry'` and the supplied identity fields.
  3. Create the enquiry with a temporary code, `date` default today, `handled_by` default `user.id`, `stage = 'untapped'`, `status = 'open'`, `source_promo` from input then client then `Unknown`, `source_enquiry` from input then client, `interested_services` as JSON, `expected_value_paise` default 0, and notes.
  4. Set `code = \`ENQ-${100000000 + id}\``.
  5. Insert the first follow-up through the shared helper with legacy defaults: type `Enquiry`, assignedTo `handledBy`, response `Follow up Again`, convertibility `Warm`, dueDate today, contactType `Phone`, and expectedAmountPaise from the enquiry. The helper sets the enquiry stage to `tapped`.
  6. Audit `enquiry.create` with `{ code, clientId, followupId }` in the same transaction.
- Validate every supplied user id (`handledBy`, `assignedTo`, `assignedTrainerId`, `referralUserId`) belongs to the branch and is active. Invalid ids return `400 VALIDATION_FAILED` with a field message.
- `date`, `dueDate`, and `expectedDate` accept `YYYY-MM-DD`; empty string becomes `null`/today as appropriate.
- Enquiry list orders by `date desc, id desc`. Search matches first name, last name, phone, or enquiry code. Status is an exact filter. Include the earliest open follow-up and its assignee.
- Follow-up list uses the tab rules from Global Constraints. Counts are branch-wide and ignore the search/date filters, matching the legacy header. Rows order open first, then `due_date asc, id desc`.
- Complete verifies the follow-up belongs to the branch, sets `status` to `closed` when `outcome === 'closed'` else `done`, overwrites `response`/`notes` only when supplied, sets `completed_at = now`, and audits `followup.complete`.
- Reschedule sets `due_date` (default tomorrow), `status = 'open'`, `completed_at = null`, and audits `followup.reschedule`.
- Transfer validates at least one id and an active branch assignee, then updates only rows with `status = 'open'`; audit once with `{ ids, to, moved }`.
- Standalone follow-up resolves `clientId` or `clientCode` in the branch. `clientCode` is trimmed and exact. Audit `followup.create`.
- Tap sets the linked enquiry stage to `tapped` when present and audits `followup.tap`.
- Lost sets `status = 'lost'`, keeps existing notes when no reason is supplied, closes open follow-ups, and audits `enquiry.lost`. Delete sets `status = 'deleted'`, closes open follow-ups, and audits `enquiry.delete`.
- Conversion: add optional `enquiryId` to `saleInputSchema`. In `BillingService.createSale`, after the subscription row and code exist and before the sale commit, find the enquiry in the same branch with the same `clientId`; `404 NOT_FOUND` if absent, `400 ENQUIRY_CLOSED` when `lost`/`deleted`. Set `status = 'converted'`, `stage = 'successful'`, and write `enquiry.convert` with `{ subscriptionId }` in the same transaction. A failed sale must leave the enquiry open.

- [ ] **Step 1: Write the failing date and permission tests**

```ts
// api/test/dates.spec.ts
it("uses Kolkata day boundaries", () => {
  expect(kolkataDayStart("2026-11-09").toISOString()).toBe("2026-11-08T18:30:00.000Z");
  expect(kolkataDayEnd("2026-11-09").toISOString()).toBe("2026-11-09T18:29:59.999Z");
  expect(kolkataDateTime("2026-11-09", "09:00").toISOString()).toBe("2026-11-09T03:30:00.000Z");
});
it("returns a month range including leap days", () => {
  expect(monthRange("2026-11-09")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  expect(monthRange("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
});
```

```ts
// api/test/permissions.spec.ts
it("returns role defaults plus additive overrides", () => {
  const desk = {
    role: "front_desk",
    permissionsJson: { "attendance:write": true, "staff:access": true }
  } as SessionUser;
  expect(effectivePermissions(desk)).toContain("members:*");
  expect(effectivePermissions(desk)).toContain("attendance:write");
});
```

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npm --prefix api test -- dates.spec permissions.spec`
Expected: FAIL because `kolkataDayStart`, `monthRange`, and `effectivePermissions` are not exported.

- [ ] **Step 3: Implement the shared helpers**

Add the date helpers, extract `normalizePhone`, export `effectivePermissions`, extend the public user, and move the client insert into `createClientInTx`. Keep `MembersService.create` behaviour and Phase 1 tests unchanged. Update `auth.e2e-spec.ts` to include `permissions: ["*"]` in the owner login expectation and `permissions.spec.ts` for the new helper.

- [ ] **Step 4: Write the failing enquiries tests**

```ts
it("creates an enquiry, reuses a client by phone, and marks the follow-up tapped", async () => {
  const first = await desk.post("/api/v1/enquiries").set("x-csrf-token", csrf).send({
    firstName: "Asha", phone: "9000000001", sourcePromo: "Walk In",
    interestedServiceIds: [], expectedValuePaise: 250000,
    followUp: { response: "Follow up Again", convertibility: "Warm", dueDate: "2026-11-09" }
  }).expect(201);
  expect(first.body.enquiry.code).toMatch(/^ENQ-\d{9}$/);
  expect(first.body.client.code).toMatch(/^YDL-\d{9}$/);
  expect(first.body.enquiry.stage).toBe("tapped");

  const second = await desk.post("/api/v1/enquiries").set("x-csrf-token", csrf).send({
    firstName: "Different", phone: "9000000001", followUp: { dueDate: "2026-11-10" }
  }).expect(201);
  expect(second.body.enquiry.client_id).toBe(first.body.enquiry.client_id);
  expect(second.body.client.first_name).toBe("Asha");
});

it("closes open follow-ups when an enquiry is lost or deleted", async () => {
  await desk.post(`/api/v1/enquiries/${enquiryId}/lost`).set("x-csrf-token", csrf)
    .send({ reason: "Chose another gym" }).expect(201);
  expect(await ctx.prisma.followup.count({ where: { enquiryId, status: "open" } })).toBe(0);
});

it("converts the enquiry in the sale transaction", async () => {
  const sale = await desk.post("/api/v1/subscriptions").set("x-csrf-token", csrf).send({
    clientId, planId, enquiryId, receivedAmountPaise: 200000
  }).expect(201);
  expect(sale.body.subscription.id).toBeTruthy();
  expect(await ctx.prisma.enquiry.findUniqueOrThrow({ where: { id: enquiryId } }))
    .toMatchObject({ status: "converted", stage: "successful" });
});
```

Also cover: follow-up tab counts and dates; complete with `done`/`closed`; reschedule reopens; transfer only moves open rows; tap; strict unknown-field rejection; cross-branch `404`; trainer `403` on create; audit rows for create/lost/delete/follow-up changes.

- [ ] **Step 5: Run the enquiries tests and watch them fail**

Run: `npm --prefix api test -- enquiries.e2e-spec`
Expected: FAIL with `404` for `/api/v1/enquiries`.

- [ ] **Step 6: Implement the enquiries module and conversion hook**

Implement the schemas, serializer, service, and controller. Add `EnquiriesModule` to `AppModule`. Add the `enquiryId` field and conversion block to billing. Keep every write in a transaction and audit in that transaction.

- [ ] **Step 7: Run the API checks**

```bash
npm --prefix api test -- dates.spec permissions.spec enquiries.e2e-spec
npm --prefix api run lint
npm --prefix api run build
```

- [ ] **Step 8: Commit**

```bash
git add api/src/common/phone.ts api/src/common/dates.ts api/src/auth api/src/members api/src/enquiries api/src/billing/billing.schemas.ts api/src/billing/billing.service.ts api/src/app.module.ts api/test/dates.spec.ts api/test/permissions.spec.ts api/test/auth.e2e-spec.ts api/test/enquiries.e2e-spec.ts
git commit -m "feat(api): add enquiries, follow-ups and conversion"
```

---

## Task 2: Enquiry and follow-up screens

**Files:**
- Create: `frontend/src/app/(app)/enquiries/page.tsx`
- Create: `frontend/src/app/(app)/enquiries/new/page.tsx`
- Create: `frontend/src/app/(app)/enquiries/follow-ups/page.tsx`
- Create: `frontend/src/components/enquiries/enquiries-table.tsx`
- Create: `frontend/src/components/enquiries/enquiry-form.tsx`
- Create: `frontend/src/components/enquiries/followups-board.tsx`
- Create: `frontend/src/lib/permissions.ts`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/schemas.ts`
- Modify: `frontend/src/lib/navigation.ts`
- Modify: `frontend/src/components/app-shell.tsx`
- Modify: `frontend/src/components/billing/billing-action-dialog.tsx`
- Modify: `frontend/src/app/(app)/members/[id]/page.tsx`

**Interfaces:**
- Produces types: `EnquiryRow`, `EnquiriesResponse`, `FollowupRow`, `FollowupsResponse`, `EnquiryLookups`, `EnquiryCreateResponse`.
- Produces `can(user: User | null, permission: string): boolean` in `frontend/src/lib/permissions.ts`, mirroring the server matcher: `*`, exact, and `resource:*`. `User` gains `permissions: string[]`.
- Produces `enquirySchema` in `frontend/src/lib/schemas.ts`: `memberSchema` plus `sourceEnquiry`, `date`, `handledBy`, `expectedValueRupees`, `interestedServiceIds` (string array), `followUpType`, `assignedTo`, `response`, `convertibility`, `dueDate`, `expectedDate`, `contactType`, and `followUpNotes`.
- Modifies `navigation` items to carry an optional `permission` string. `app-shell.tsx` hides items whose permission the signed-in user lacks and hides a group when every item is filtered out. Tag Enquiries and Follow-ups with `enquiries:read`, Check-ins with `attendance:read`, Classes with `classes:read`, Appointments with `appointments:read`, and Staff with `staff:read`. Add `Follow-ups` under the existing Enquiries group. Later tasks add and tag their own entries when their screens exist.
- Modifies `BillingPanel` to accept `enquiryId?: number` and include it in the `POST /subscriptions` payload. The member profile reads `searchParams.enquiry`, validates it as digits, passes it down, and auto-opens the sale dialog when present.

**Screens:**
- `/enquiries` — filter bar (search, status), paginated table with enquiry code, client, date, source, handler, next follow-up/assignee, stage/status badges. Row actions: add follow-up dialog, mark lost dialog, delete confirmation, convert link to `/members/{client_id}?enquiry={id}`, open client.
- `/enquiries/new` — client identity fields from `memberSchema`, enquiry fields, interested-services checkboxes from lookups, and first follow-up fields. On save, route to the list and show a toast with the enquiry code and due date.
- `/enquiries/follow-ups` — six tabs with counts, staff/date/search filters, rows with client, enquiry code, due/expected values, response, convertibility, assignee, status. Row actions: complete (done/closed, response, notes), reschedule, tap, open client. Bulk transfer for selected open rows. Add-follow-up dialog by member code.
- Hide every write control when `can(user, "enquiries:write")` is false. Front desk, manager, and owner can write; trainers cannot.
- Keep the existing visual language: `Card`, `Table`, `Button`, `Input`, `Select`, `Dialog`, `Tabs`, `Badge`, `Textarea`.

- [ ] **Step 1: Add types, permissions, navigation, and the enquiry form schema**

Add the response types and the shared `can()` matcher. Add Phase 2 navigation entries and filter them in the sidebar. Extend `memberSchema` with the enquiry fields.

- [ ] **Step 2: Build the enquiry list and form**

The list is a client component receiving the first page from the server page. Use `apiSend` for mutations and invalidate `["enquiries"]`. The form uses RHF + Zod, converts rupees to paise, and posts `POST /enquiries` with the flat form fields plus `followUp: { type, assignedTo, response, convertibility, dueDate, expectedDate, contactType, notes }`.

- [ ] **Step 3: Build the follow-up board**

Fetch `GET /followups` with the active tab and filters. Render counts from the response. Complete/reschedule/transfer/tap call the matching endpoints and refresh. Keep selection state local to the table.

- [ ] **Step 4: Wire conversion through the member profile**

Read `searchParams.enquiry` in `/members/[id]`, pass `enquiryId` to `BillingPanel`, include it in the sale payload, and auto-open the sale dialog when the parameter is present. The member profile shows a small "Converting enquiry ENQ-…" hint until the sale succeeds.

- [ ] **Step 5: Verify**

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Manual: as front desk, create an enquiry for a new phone, add a follow-up, complete it, reschedule another, transfer two, mark one lost, and convert an open enquiry into a sale. Confirm the enquiry becomes `converted`/`successful` and the client is reused when the phone already exists. As trainer, confirm the Enquiries navigation group is hidden and direct API writes return 403.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/\(app\)/enquiries frontend/src/components/enquiries frontend/src/lib frontend/src/components/app-shell.tsx frontend/src/components/billing/billing-action-dialog.tsx frontend/src/app/\(app\)/members/\[id\]/page.tsx
git commit -m "feat(web): add enquiry and follow-up screens"
```

---
## Task 3: Attendance API

**Files:**
- Create: `api/src/attendance/attendance.module.ts`
- Create: `api/src/attendance/attendance.controller.ts`
- Create: `api/src/attendance/attendance.service.ts`
- Create: `api/src/attendance/attendance.schemas.ts`
- Create: `api/src/attendance/attendance.serializer.ts`
- Modify: `api/src/app.module.ts`
- Create: `api/test/attendance.e2e-spec.ts`

**Interfaces:**
- Produces `AttendanceService` with:
  - `checkIn(user, input: { clientId: number; batchId?: number | null; source?: "manual" | "class" }): Promise<{ attendance: AttendanceJson }>`
  - `checkOut(user, attendanceId: number): Promise<{ attendance: AttendanceJson }>`
  - `traffic(user, query: { from?: string; to?: string; q?: string; status?: string; current?: 0 | 1 }): Promise<{ rows: AttendanceJson[]; summary: TrafficSummary; from: string; to: string }>`
  - `leaderboard(user, query: { from?: string; to?: string }): Promise<{ rows: LeaderboardJson[]; from: string; to: string }>`
  - `memberAttendance(user, clientId: number): Promise<{ current: AttendanceJson | null; rows: AttendanceJson[] }>`
  - `staffAttendance(user, month: string): Promise<{ month: string; users: LookupUser[]; rows: StaffAttendanceJson[]; summary: StaffAttendanceSummary[] }>`
  - `markStaffAttendance(user, input: { date?: string; status: "present" | "absent" | "leave" | "half_day"; userIds: number[] }): Promise<{ saved: number }>`
- Produces `AttendanceJson` — every `Attendance` scalar mapped to snake_case, timestamps as ISO strings, plus `client_code`, `first_name`, `last_name`, `phone`, `gender`, `client_status`, `plan_name`, `end_date`, and `batch_name`.
- Produces `TrafficSummary = { checkins: number; current: number; men: number; women: number; other: number }`.
- Produces `LeaderboardJson = { id, code, first_name, last_name, phone, visits, last_visit, open_visits }`.
- Produces `StaffAttendanceJson` — every `StaffAttendance` scalar mapped to snake_case plus `name`, `role`, `designation`; `StaffAttendanceSummary = { id, name, role, present, absent, leave, half_day, records }`.
- Consumes: `PrismaService`, `resolveBranchId`, `writeAudit`, `todayISO`, `addDays`, `dateOnly`, `kolkataDayStart`, `kolkataDayEnd`, `kolkataDateTime`, `monthRange`.

**Routes:**
- `GET /api/v1/attendance/traffic?from=&to=&q=&status=&current=0|1` → `{ rows, summary, from, to }`
- `GET /api/v1/attendance/leaderboard?from=&to=` → `{ rows, from, to }`
- `GET /api/v1/attendance/staff?month=YYYY-MM` → `{ month, users, rows, summary }`
- `GET /api/v1/attendance/members/:clientId` → `{ current, rows }`
- `POST /api/v1/attendance/check-in` → `{ attendance }` (201)
- `POST /api/v1/attendance/staff/mark` → `{ saved }`
- `POST /api/v1/attendance/:id/check-out` → `{ attendance }`

Read routes require `attendance:read`; writes require `attendance:write`. Declare the static routes before `:id`.

**Rules:**
- `checkIn` runs in a transaction:
  1. Verify the client exists in the branch and is not deleted; `404 NOT_FOUND` otherwise.
  2. Take `SELECT pg_advisory_xact_lock(hashtext('attendance:' || ${clientId}))`.
  3. Find an attendance row with `checkout_at IS NULL`. If found, throw `409 ALREADY_CHECKED_IN` with `fields: { attendanceId: String(row.id) }`.
  4. Find an active subscription for the client in the branch where `status = 'active'`, `start_date <= today`, `end_date >= today`, ordered by `end_date desc`. If none, throw `400 NO_ACTIVE_SUBSCRIPTION`.
  5. Insert with `checkin_at = now`, `subscription_id = subscription.id`, `source` default `manual`, `created_by = user.id`, and the supplied `batch_id` (validated in the branch when present).
  6. Audit `attendance.checkin` with `{ clientId, source }` in the same transaction. Return the serialized row with client/plan/batch fields.
- `checkOut` finds the attendance row by id and branch through its client, `404` if absent, `409 ALREADY_CHECKED_OUT` when `checkout_at` is set, sets `checkout_at = now`, audits `attendance.checkout`, and returns the serialized row.
- `traffic` defaults `from = today - 6` and `to = today`. Reject `from > to` with `400 VALIDATION_FAILED`. Filter `checkin_at` with `gte: kolkataDayStart(from)` and `lte: kolkataDayEnd(to)`. `current = 1` adds `checkout_at: null`. Search matches first name, last name, phone, or client code. Status filters `client.status`. Order `checkin_at desc`. The summary is computed over the date range only, ignoring search/status/current filters, and counts current rows by gender (`male`, `female`, other).
- `leaderboard` defaults from `today - 29` to today (30 days inclusive), groups attendance by client in the branch, counts visits, records the latest check-in, and counts open visits. Order by visits desc then last visit desc, limit 50.
- `memberAttendance` returns the current open row plus the last 100 rows ordered `checkin_at desc`, including batch name. Trainer scope is not applied; attendance reads are branch-wide for `attendance:read`.
- `markStaffAttendance` validates every user id belongs to the branch and is active, rejects an empty list, upserts on `(userId, date)`, sets `checkin_at = kolkataDateTime(date, "09:00")` for `present`/`half_day` and `null` otherwise, clears `checkout_at`, and audits `staff_attendance.mark` once with `{ date, ids, status }`. Unknown statuses are rejected by the schema.
- `staffAttendance` uses `monthRange(month)`, lists active users in the branch, selects records with `date` in the range, and builds per-user counts for `present`, `absent`, `leave`, `half_day`, and `records`. Rows order `date desc, name asc`.

- [ ] **Step 1: Write the failing attendance tests**

```ts
it("creates one open row under concurrent check-ins", async () => {
  const [first, second] = await Promise.all([
    desk.post("/api/v1/attendance/check-in").set("x-csrf-token", csrf).send({ clientId }),
    desk.post("/api/v1/attendance/check-in").set("x-csrf-token", csrf).send({ clientId })
  ]);
  expect([first.status, second.status].sort()).toEqual([201, 409]);
  expect(await ctx.prisma.attendance.count({ where: { clientId, checkoutAt: null } })).toBe(1);
});

it("rejects a check-in without an active subscription", async () => {
  const res = await desk.post("/api/v1/attendance/check-in").set("x-csrf-token", csrf)
    .send({ clientId: noPlanClientId }).expect(400);
  expect(res.body.error.code).toBe("NO_ACTIVE_SUBSCRIPTION");
});

it("uses Kolkata day boundaries for traffic", async () => {
  await ctx.prisma.attendance.create({ data: { branchId, clientId, checkinAt: new Date("2026-11-09T18:29:59Z") } });
  await ctx.prisma.attendance.create({ data: { branchId, clientId: clientB, checkinAt: new Date("2026-11-09T18:30:00Z") } });
  const first = await desk.get("/api/v1/attendance/traffic?from=2026-11-09&to=2026-11-09").expect(200);
  expect(first.body.rows).toHaveLength(1);
  const second = await desk.get("/api/v1/attendance/traffic?from=2026-11-10&to=2026-11-10").expect(200);
  expect(second.body.rows).toHaveLength(1);
});
```

Also cover: check-out and double check-out; traffic search/current/status/summary; leaderboard ordering; member attendance history; staff attendance mark/upsert/month summary; cross-branch `404`; trainer `403` on check-in; audit rows.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npm --prefix api test -- attendance.e2e-spec`
Expected: FAIL with `404` for `/api/v1/attendance/...`.

- [ ] **Step 3: Implement the attendance module**

Implement schemas, serializer, service, controller, and module registration. Keep the advisory lock and the open-row check in the same transaction. Use `kolkataDayStart`/`kolkataDayEnd` for traffic, never string prefixes.

- [ ] **Step 4: Run the API checks**

```bash
npm --prefix api test -- attendance.e2e-spec
npm --prefix api run lint
npm --prefix api run build
```

- [ ] **Step 5: Commit**

```bash
git add api/src/attendance api/src/app.module.ts api/test/attendance.e2e-spec.ts
git commit -m "feat(api): add check-in, traffic and staff attendance"
```

---

## Task 4: Attendance screens and the member attendance card

**Files:**
- Create: `frontend/src/app/(app)/attendance/page.tsx`
- Create: `frontend/src/app/(app)/attendance/leaderboard/page.tsx`
- Create: `frontend/src/app/(app)/attendance/staff/page.tsx`
- Create: `frontend/src/components/attendance/traffic-table.tsx`
- Create: `frontend/src/components/attendance/checkin-dialog.tsx`
- Create: `frontend/src/components/attendance/staff-attendance-grid.tsx`
- Create: `frontend/src/components/attendance/member-attendance-card.tsx`
- Modify: `frontend/src/app/(app)/members/[id]/page.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces types: `AttendanceRow`, `TrafficResponse`, `LeaderboardResponse`, `MemberAttendanceResponse`, `StaffAttendanceRow`, `StaffAttendanceResponse`.
- Adds `Leaderboard` (`/attendance/leaderboard`, `attendance:read`) and `Staff attendance` (`/attendance/staff`, `attendance:read`) under the existing Attendance group.
- Adds `MemberAttendanceCard` to the member profile, fetched through `GET /attendance/members/:id` with the same optional-error pattern used for medical/documents.
- The card shows the current open visit (check-in time, source, batch), a check-in button when none, a check-out button when open, and the last 10 visits. Hide both buttons unless `can(user, "attendance:write")`.

**Screens:**
- `/attendance` — summary cards (check-ins, currently in, men, women, other), date range defaulting to the last 7 days, search/status filters, current-only toggle, and a table with member, status, plan, check-in, check-out, source, and a check-out action. A "Check in member" dialog searches `GET /members?q=&limit=10` and posts `POST /attendance/check-in`; show API errors (`NO_ACTIVE_SUBSCRIPTION`, `ALREADY_CHECKED_IN`) inline.
- `/attendance/leaderboard` — date range and table of member, visits, last visit, open visits.
- `/attendance/staff` — month picker, per-user summary counts, daily records, and a "Mark attendance" dialog with date, status, and multi-select staff. Post `POST /attendance/staff/mark`.
- Hide all write controls when `can(user, "attendance:write")` is false. Front desk, manager, and owner can write; trainers cannot.

- [ ] **Step 1: Add attendance types and the member card**

Add the response types, fetch the member attendance in the profile server page using the optional helper, and render `MemberAttendanceCard` beside the medical/documents cards.

- [ ] **Step 2: Build the traffic page and check-in dialog**

Use the server page for the first page and a client table for filters/mutations. Invalidate `["attendance"]` after check-in/out and call `router.refresh()`.

- [ ] **Step 3: Build the leaderboard and staff attendance pages**

Keep the tables read-only on the leaderboard. Staff attendance uses the month response for both the summary and the day rows; the mark dialog refreshes the month after saving.

- [ ] **Step 4: Verify**

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Manual: as front desk, check in an active member, confirm the card and traffic summary update, check out, try a member with no active plan and read the inline error, try the same member twice and read the duplicate error, then mark a staff member present and absent for two days.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/\(app\)/attendance frontend/src/components/attendance frontend/src/app/\(app\)/members/\[id\]/page.tsx frontend/src/lib/types.ts frontend/src/lib/navigation.ts
git commit -m "feat(web): add attendance, traffic and staff attendance screens"
```

---

## Task 5: Staff, access control, targets, and leave API

**Files:**
- Create: `api/src/staff/staff.module.ts`
- Create: `api/src/staff/staff.controller.ts`
- Create: `api/src/staff/staff.service.ts`
- Create: `api/src/staff/staff.schemas.ts`
- Create: `api/src/staff/staff.serializer.ts`
- Modify: `api/src/auth/permissions.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/test/permissions.spec.ts`
- Create: `api/test/staff.e2e-spec.ts`

**Interfaces:**
- Produces `StaffService` with:
  - `list(user, query: { role?: string; q?: string; active?: 0 | 1 }): Promise<{ rows: StaffJson[] }>`
  - `create(user, input: CreateStaffInput): Promise<{ staff: StaffJson }>`
  - `update(user, id, input: UpdateStaffInput): Promise<{ staff: StaffJson }>`
  - `toggle(user, id): Promise<{ staff: StaffJson }>`
  - `accessControl(user): Promise<AccessControlResponse>`
  - `updateAccess(user, id, input: { role: "manager" | "front_desk" | "trainer"; permissions: string[] }): Promise<{ staff: StaffJson }>`
  - `targets(user, period: string): Promise<{ period: string; rows: TargetJson[] }>`
  - `saveTargets(user, input: { period: string; rows: Array<{ userId: number; targetPaise: number; achievedPaise: number }> }): Promise<{ period: string; rows: TargetJson[] }>`
  - `leaveRequests(user): Promise<{ rows: LeaveJson[] }>`
  - `createLeave(user, input: { userId: number; fromDate: string; toDate: string; reason?: string }): Promise<{ leave: LeaveJson }>`
  - `decideLeave(user, id, input: { status: "approved" | "rejected" }): Promise<{ leave: LeaveJson }>`
- Produces `StaffJson` — every safe `User` scalar mapped to snake_case (never `password_hash`), plus `clients` (assigned active clients) and `upcoming_classes` (sessions from today onward).
- Produces `AccessControlResponse = { rows, roles, permissions }`. `rows` contain `id`, `name`, `role`, `extra_permissions`, `default_permissions`, and `effective_permissions`. `permissions` is the fixed grantable list.
- Produces `TargetJson = { user_id, name, role, period, target_paise, achieved_paise }` and `LeaveJson` — leave scalars plus `name` and `role`.
- Adds `"staff:write"` to the manager defaults. `staff:access` remains owner-only via `*` and is not in `GRANTABLE_PERMISSIONS`.
- `GRANTABLE_PERMISSIONS` covers the Phase 1/2 keys: `members:read`, `members:write`, `enquiries:read`, `enquiries:write`, `billing:read`, `billing:sell`, `billing:adjust`, `attendance:read`, `attendance:write`, `classes:read`, `classes:write`, `appointments:read`, `appointments:write`, `staff:read`, `staff:write`, `reports:read`, `settings:read`, `settings:write`, `payments:discount`, `payments:refund`, `payments:write-off`, `payments:edit`, `trainer-content:read`, `trainer-content:write`, `feedback:read`, `feedback:write`.
- Uses `hashArgon2` for new staff passwords and password changes. Minimum password length is 8.
- Consumes: `PrismaService`, `resolveBranchId`, `writeAudit`, `can`, `effectivePermissions`, `rolePermissions`, `todayISO`.

**Routes:**
- `GET /api/v1/staff?role=&q=&active=` → `{ rows }`
- `GET /api/v1/staff/access-control` → `{ rows, roles, permissions }`
- `GET /api/v1/staff/targets?period=YYYY-MM` → `{ period, rows }`
- `PUT /api/v1/staff/targets` → `{ period, rows }`
- `GET /api/v1/staff/leave-requests` → `{ rows }`
- `POST /api/v1/staff/leave-requests` → `{ leave }` (201)
- `POST /api/v1/staff/leave-requests/:id/status` → `{ leave }`
- `POST /api/v1/staff` → `{ staff }` (201)
- `PATCH /api/v1/staff/:id` → `{ staff }`
- `POST /api/v1/staff/:id/toggle` → `{ staff }`
- `PATCH /api/v1/staff/:id/access` → `{ staff }`

`GET` routes require `staff:read`; create/update/toggle/targets/leave writes require `staff:write`; access control requires `staff:access`. Declare the static staff routes before `:id`.

**Rules:**
- List is branch-scoped, ordered `is_active desc, name asc`. `role` filters exactly; `q` matches name, email, or phone; `active=0|1` filters. `clients` counts `clientsAsTrainer` with `status != 'deleted'`; `upcoming_classes` counts `classSessions` with `date >= today`.
- Create accepts roles `front_desk` and `trainer` only. Lowercase and trim the email; a duplicate email returns `409 EMAIL_TAKEN`. Hash the password with Argon2id. Write audit `user.create` in the same transaction.
- Update only supplied fields; `role` is not accepted. A supplied password is rehashed. Email uniqueness is rechecked. Audit `user.update`.
- Toggle flips `is_active`; disabling yourself returns `400 CANNOT_DISABLE_SELF`. Audit `user.toggle`.
- Access control is owner-only. `updateAccess` rejects the owner account and the caller's own account with `400 VALIDATION_FAILED`. The role is one of `manager`, `front_desk`, `trainer`. The permissions array may contain only `GRANTABLE_PERMISSIONS`; unknown keys return `400 VALIDATION_FAILED`. Replace `permissions_json` with `{ [key]: true }` for exactly the supplied keys. Audit `user.permissions` with `{ role, permissions }`.
- `accessControl` returns `extra_permissions` from the current JSON, `default_permissions` from `rolePermissions`, and `effective_permissions` from `effectivePermissions`.
- Targets list every active user in the branch, left-joined to the requested period. `saveTargets` upserts each row on `(userId, period)` after verifying the user is active in the branch; amounts are non-negative integers; audit `target.save` once.
- Leave requests list joins the requester, ordered `from_date desc`. Create validates the user is active in the branch and `fromDate <= toDate`, inserts `pending`, and audits `leave.create`. Decide accepts `approved`/`rejected`, sets `decided_by = user.id`, and audits `leave.decide`.
- Cross-branch ids return `404`.

- [ ] **Step 1: Write the failing staff tests**

```ts
it("prevents access-control escalation", async () => {
  await desk.get("/api/v1/staff/access-control").expect(403);
  await manager.get("/api/v1/staff/access-control").expect(403);
  await manager.patch(`/api/v1/staff/${deskId}/access`).set("x-csrf-token", csrf)
    .send({ role: "manager", permissions: [] }).expect(403);
  const res = await owner.patch(`/api/v1/staff/${deskId}/access`).set("x-csrf-token", csrf)
    .send({ role: "manager", permissions: ["staff:access"] }).expect(400);
  expect(res.body.error.code).toBe("VALIDATION_FAILED");
});

it("keeps role defaults when overrides are replaced", async () => {
  await owner.patch(`/api/v1/staff/${deskId}/access`).set("x-csrf-token", csrf)
    .send({ role: "front_desk", permissions: ["reports:read"] }).expect(200);
  const me = await desk.get("/api/v1/auth/me").expect(200);
  expect(me.body.user.permissions).toContain("members:*");
  expect(me.body.user.permissions).toContain("reports:read");
  expect(me.body.user.permissions).not.toContain("staff:access");
});
```

Also cover: create staff with each allowed role; manager can create/edit but not access; duplicate email `409`; short password `400`; update without role; self-toggle `400`; targets upsert and period validation; leave create/approve/reject; cross-branch `404`; audit rows.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npm --prefix api test -- staff.e2e-spec permissions.spec`
Expected: FAIL with `404` for `/api/v1/staff` and missing manager `staff:write`.

- [ ] **Step 3: Implement the staff module**

Implement schemas, serializer, service, controller, and module registration. Keep `password_hash` out of every response. Use `effectivePermissions` for the access-control display.

- [ ] **Step 4: Run the API checks**

```bash
npm --prefix api test -- staff.e2e-spec permissions.spec
npm --prefix api run lint
npm --prefix api run build
```

- [ ] **Step 5: Commit**

```bash
git add api/src/staff api/src/auth/permissions.ts api/src/app.module.ts api/test/staff.e2e-spec.ts api/test/permissions.spec.ts
git commit -m "feat(api): add staff records, access control, targets and leave"
```

---

## Task 6: Staff screens

**Files:**
- Create: `frontend/src/app/(app)/staff/page.tsx`
- Create: `frontend/src/app/(app)/staff/access/page.tsx`
- Create: `frontend/src/app/(app)/staff/targets/page.tsx`
- Create: `frontend/src/app/(app)/staff/leave/page.tsx`
- Create: `frontend/src/components/staff/staff-table.tsx`
- Create: `frontend/src/components/staff/staff-form-dialog.tsx`
- Create: `frontend/src/components/staff/access-control-panel.tsx`
- Create: `frontend/src/components/staff/targets-table.tsx`
- Create: `frontend/src/components/staff/leave-table.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces types: `StaffRow`, `StaffResponse`, `AccessControlResponse`, `TargetRow`, `TargetsResponse`, `LeaveRow`, `LeaveResponse`.
- Adds `Access control` (`/staff/access`, `staff:access`), `Targets` (`/staff/targets`, `staff:read`), and `Leave` (`/staff/leave`, `staff:read`) under the existing Staff group. The Staff page itself replaces the Phase 2 placeholder at `/staff`.
- `/staff/access` catches `ApiError` 403 and renders an "Owner only" card instead of throwing; the sidebar shows the link only to owners.

**Screens:**
- `/staff` — search/role/active filters, staff table with name, role, contact, designation, assigned clients, upcoming classes, status. Create/edit dialog with identity, employment, salary, and password fields (password optional on edit). Toggle active action with self-disable protection surfaced from the API.
- `/staff/access` — role selector and permission checkboxes grouped by resource, current extra permissions, and effective defaults. Save posts the full role + permissions array. The owner row and the signed-in user's own row are read-only. Owner only.
- `/staff/targets` — period picker, table of active staff with target and achieved rupee inputs, save all. Manager and owner can write.
- `/staff/leave` — leave request table with requester, dates, reason, status, approve/reject actions, and a create dialog with a staff selector, date range, and reason.
- Use `MoneyInput` for salary/target/achieved. Hide staff write controls unless `can(user, "staff:write")`; hide access control unless `user.role === "owner"`.

- [ ] **Step 1: Add staff types and pages**

Add the response types and server pages. Use the same optional-error pattern for the access page so a manager sees an empty state instead of a server error.

- [ ] **Step 2: Build the staff list and form**

Use a client table with filters and invalidation of `["staff"]`. Keep the form schema local to the component (or add it to `schemas.ts` if it exceeds 40 lines). Convert salary and penalty rupees to paise.

- [ ] **Step 3: Build access control, targets, and leave**

Access control checkbox state starts from `extra_permissions`; show role defaults as checked-and-disabled. Targets use `PUT /staff/targets` with the whole period. Leave actions post to the status endpoint.

- [ ] **Step 4: Verify**

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Manual: as owner, create a front-desk user, edit the phone, grant `reports:read`, promote to manager, disable and re-enable, set a monthly target, create leave and approve it. As manager, confirm staff edit works and access control is hidden/403. As front desk, confirm the Staff navigation group is hidden and direct requests return 403.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/\(app\)/staff frontend/src/components/staff frontend/src/lib
git commit -m "feat(web): add staff, access control, target and leave screens"
```

---

## Task 7: Appointments API

**Files:**
- Create: `api/src/appointments/appointments.module.ts`
- Create: `api/src/appointments/appointments.controller.ts`
- Create: `api/src/appointments/appointments.service.ts`
- Create: `api/src/appointments/appointments.schemas.ts`
- Create: `api/src/appointments/appointments.serializer.ts`
- Modify: `api/src/app.module.ts`
- Create: `api/test/appointments.e2e-spec.ts`

**Interfaces:**
- Produces `AppointmentsService` with:
  - `lookups(user): Promise<{ staff: LookupUser[]; clients: MemberJson[]; statuses: string[]; purposes: string[] }>`
  - `list(user, query: { from?: string; to?: string; status?: string; purpose?: string; staffId?: number }): Promise<{ rows: AppointmentJson[]; from: string; to: string }>`
  - `create(user, input): Promise<{ appointment: AppointmentJson }>`
  - `update(user, id, input): Promise<{ appointment: AppointmentJson }>`
  - `status(user, id, status): Promise<{ appointment: AppointmentJson }>`
  - `remove(user, id): Promise<{ deleted: true }>`
- Produces `AppointmentJson` — every `Appointment` scalar mapped to snake_case, `date`/`created_at` as ISO strings, plus `client_code`, `first_name`, `last_name`, `phone`, and `staff_name`.
- Uses `APPOINTMENT_STATUSES = ["open", "no_action", "attended", "no_show", "cancelled", "confirmed", "wait_list", "other"]` and `APPOINTMENT_PURPOSES` copied from `backend/src/routes/appointments.js`.
- Consumes: `PrismaService`, `resolveBranchId`, `writeAudit`, `todayISO`, `dateOnly`.

**Routes:**
- `GET /api/v1/appointments/lookups` → `{ staff, clients, statuses, purposes }`
- `GET /api/v1/appointments?from=&to=&status=&purpose=&staffId=` → `{ rows, from, to }`
- `POST /api/v1/appointments` → `{ appointment }` (201)
- `PATCH /api/v1/appointments/:id` → `{ appointment }`
- `POST /api/v1/appointments/:id/status` → `{ appointment }`
- `DELETE /api/v1/appointments/:id` → `{ deleted: true }`

Read routes require `appointments:read`; writes require `appointments:write`. Declare `lookups` before `:id`.

**Rules:**
- `from`/`to` default to today..today; reject `from > to`. Filters are exact. Order `date, start_time`, then id.
- Create requires a client in the branch, a non-empty purpose, date, start/end times matching `HH:MM`, and `endTime > startTime`. `handledBy` must be an active branch user when supplied. Status defaults to `open`; invalid statuses are rejected by the schema.
- `notifyClient` is stored on the appointment only. Do not create a `messages` row in Phase 2; notification delivery is Phase 3.
- Update replaces the supplied fields; client, time, and purpose validation is the same as create. Status-only changes use the status route.
- Delete hard-deletes the appointment scoped to the branch and audits `appointment.delete`.
- Audit `appointment.create`, `appointment.update`, `appointment.status`, and `appointment.delete` in the same transaction.
- Cross-branch client, staff, or appointment ids return `404`.

- [ ] **Step 1: Write the failing appointments tests**

```ts
it("validates the time range and stores notify_client without sending", async () => {
  await desk.post("/api/v1/appointments").set("x-csrf-token", csrf).send({
    clientId, purpose: "PT Session", date: "2026-11-09",
    startTime: "18:00", endTime: "17:00"
  }).expect(400);

  const res = await desk.post("/api/v1/appointments").set("x-csrf-token", csrf).send({
    clientId, purpose: "PT Session", date: "2026-11-09",
    startTime: "18:00", endTime: "19:00", notifyClient: true
  }).expect(201);
  expect(res.body.appointment.notify_client).toBe(true);
  expect(await ctx.prisma.message.count({ where: { relatedType: "appointment" } })).toBe(0);
});

it("lists the day view and updates status", async () => {
  const day = await desk.get("/api/v1/appointments?from=2026-11-09&to=2026-11-09").expect(200);
  expect(day.body.rows).toHaveLength(1);
  await desk.post(`/api/v1/appointments/${id}/status`).set("x-csrf-token", csrf)
    .send({ status: "attended" }).expect(201);
  expect(await ctx.prisma.appointment.findUniqueOrThrow({ where: { id } }))
    .toMatchObject({ status: "attended" });
});
```

Also cover: lookups, create/update/delete, invalid client `404`, cross-branch `404`, trainer read access, front-desk write access, strict body rejection, audit rows.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npm --prefix api test -- appointments.e2e-spec`
Expected: FAIL with `404` for `/api/v1/appointments`.

- [ ] **Step 3: Implement the appointments module**

Implement schemas, serializer, service, controller, and module registration. Keep `notifyClient` storage-only.

- [ ] **Step 4: Run the API checks**

```bash
npm --prefix api test -- appointments.e2e-spec
npm --prefix api run lint
npm --prefix api run build
```

- [ ] **Step 5: Commit**

```bash
git add api/src/appointments api/src/app.module.ts api/test/appointments.e2e-spec.ts
git commit -m "feat(api): add the appointments day view API"
```

---

## Task 8: Appointments screen

**Files:**
- Create: `frontend/src/app/(app)/appointments/page.tsx`
- Create: `frontend/src/components/appointments/appointments-calendar.tsx`
- Create: `frontend/src/components/appointments/appointment-dialog.tsx`
- Modify: `frontend/src/lib/types.ts`

**Interfaces:**
- Produces types: `AppointmentRow`, `AppointmentsResponse`, `AppointmentLookups`.
- The page receives `searchParams.month` and `searchParams.date`; month defaults to the current Kolkata month, date to today. A day panel lists the selected day; a month grid shows counts per day.
- The dialog creates/edits with member search, purpose, date, start/end time, handler, room, status, and notify-client checkbox. Status actions are available on each row: confirmed, attended, no-show, cancelled, wait list, no action, other. Delete asks for confirmation.

**Screens:**
- `/appointments` — month navigation, calendar grid, selected-day list ordered by start time, filters for status/purpose/staff, and a "New appointment" action. Front desk, manager, trainer, and owner can use it; hide writes unless `can(user, "appointments:write")`.
- The notify-client checkbox is labelled "Queue notification (delivery in Phase 3)" so staff do not expect a message yet.

- [ ] **Step 1: Add types and the page shell**

Fetch the month range and selected day server-side, pass them to the client calendar, and keep the selected date in the URL.

- [ ] **Step 2: Build the calendar, day list, and dialog**

Use the existing `Card`, `Table`, `Dialog`, `Select`, and date input patterns. Invalidate `["appointments"]` and refresh after each mutation.

- [ ] **Step 3: Verify**

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Manual: as front desk, create an appointment for today, confirm it appears in the day list, change it to confirmed then attended, create one with an invalid time range and read the field error, edit the room, and delete one. Confirm the notify checkbox stores but no message is sent.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/\(app\)/appointments frontend/src/components/appointments frontend/src/lib/types.ts
git commit -m "feat(web): add the appointments calendar and day view"
```

---
## Task 9: Batches and class sessions API

**Files:**
- Create: `api/src/classes/classes.module.ts`
- Create: `api/src/classes/classes.controller.ts`
- Create: `api/src/classes/classes.service.ts`
- Create: `api/src/classes/classes.schemas.ts`
- Create: `api/src/classes/classes.serializer.ts`
- Modify: `api/src/app.module.ts`
- Create: `api/test/classes.e2e-spec.ts`

**Interfaces:**
- Produces `ClassesService` batch methods:
  - `listBatches(user, query: { active?: 0 | 1 }): Promise<{ rows: BatchJson[] }>`
  - `getBatch(user, id): Promise<{ batch: BatchJson }>`
  - `createBatch(user, input): Promise<{ batch: BatchJson }>`
  - `updateBatch(user, id, input): Promise<{ batch: BatchJson }>`
  - `toggleBatch(user, id): Promise<{ batch: BatchJson }>`
  - `batchMembers(user, id): Promise<{ batch: BatchJson; members: MemberJson[]; available: MemberJson[] }>`
  - `addBatchMembers(user, id, input: { clientIds: number[] }): Promise<{ added: number }>`
  - `removeBatchMember(user, id, clientId): Promise<{ removed: true }>`
- Produces session methods:
  - `listSessions(user, query: { from?: string; to?: string; batchId?: number; status?: string }): Promise<{ rows: ClassSessionJson[]; from: string; to: string }>`
  - `getSession(user, id): Promise<{ session: ClassSessionJson; bookings: BookingJson[] }>`
  - `createSession(user, input): Promise<{ session: ClassSessionJson }>`
  - `setSessionStatus(user, id, status): Promise<{ session: ClassSessionJson }>`
- Produces `BatchJson` — every `Batch` scalar mapped to snake_case, `start_date`/`end_date`/`created_at` as ISO strings, plus `trainer_name`, `service_name`, `members` (count), and `slots: Array<{ id, weekday, start_time, end_time, gender }>`. `days` is not returned; the UI renders weekday names from `slots`.
- Produces `ClassSessionJson` — every `ClassSession` scalar mapped to snake_case, `date`/`created_at` as ISO strings, plus `batch_name`, `batch_capacity`, `trainer_name`, `booked` (statuses `booked|attended`), `waiting`, `attended`, and `no_show`. Task 11 fills the booking counts; Task 9 returns `booked`/`waiting` and zero for `attended`/`no_show`.
- Produces `BookingJson` in Task 11; Task 9 only needs the session response.
- Consumes: `PrismaService`, `resolveBranchId`, `writeAudit`, `todayISO`, `addDays`, `dateOnly`.

**Routes:**
- `GET /api/v1/batches?active=0|1` → `{ rows }`
- `POST /api/v1/batches` → `{ batch }` (201)
- `GET /api/v1/batches/:id` → `{ batch }`
- `PATCH /api/v1/batches/:id` → `{ batch }`
- `POST /api/v1/batches/:id/toggle` → `{ batch }`
- `GET /api/v1/batches/:id/members` → `{ batch, members, available }`
- `POST /api/v1/batches/:id/members` → `{ added }`
- `DELETE /api/v1/batches/:id/members/:clientId` → `{ removed: true }`
- `GET /api/v1/class-sessions?from=&to=&batchId=&status=` → `{ rows, from, to }`
- `POST /api/v1/class-sessions` → `{ session }` (201)
- `GET /api/v1/class-sessions/:id` → `{ session, bookings }`
- `POST /api/v1/class-sessions/:id/status` → `{ session }`

All routes require `classes:read` for reads and `classes:write` for writes. Declare static/session collection routes before `:id`.

**Batch rules:**
- Input: `{ name, info?, capacity (default 0), room?, trainerId?, serviceId?, startDate?, endDate?, gender (default "unisex"), slots: [{ weekday 0..6, startTime "HH:MM", endTime "HH:MM", gender? }] }`.
- `capacity` is a non-negative integer; `0` means unlimited. `endDate` may be null; when both dates are present require `endDate >= startDate`. `startTime < endTime` for every slot. Weekdays must be unique within the request.
- Validate `trainerId`/`serviceId` belong to the branch (trainer active) when supplied.
- Create/update replaces all slots in the same transaction (`deleteMany` then `createMany`). Audit `batch.create` or `batch.update`.
- Toggle flips `active` and audits `batch.toggle`.
- Batch list orders by name and includes slots and counts. `available` members are branch clients with `status = 'active'` not already in the batch; `members` include `joined_at`.
- Add members validates each client belongs to the branch and is not deleted, uses `createMany({ skipDuplicates: true })`, returns the inserted count, and audits `batch.members.add` with `{ clientIds }`. Remove deletes the join row and audits `batch.members.remove`.
- Cross-branch batch/client ids return `404`.

**Session rules:**
- Input: `{ batchId, date?, startTime?, endTime?, capacity?, room?, trainerId? }`.
- The batch must belong to the branch. Missing times come from the batch's first slot; if the batch has no slot, default `18:00`–`19:00`. Missing capacity/room/trainer come from the batch. Default date is today.
- Validate `startTime < endTime` and `capacity >= 0`.
- Status is `scheduled`, `cancelled`, `deleted`, or `completed`. Creating audits `class_session.create`; status changes audit `class_session.status` with the new status.
- Session list defaults `from = today - 7`, `to = today + 21`, orders `date, start_time, id`, and includes batch/trainer and booking counts. `status` filters exactly.
- `getSession` returns the session and its bookings ordered by status then client name; cross-branch returns `404`.

- [ ] **Step 1: Write the failing classes tests**

```ts
it("replaces batch slots and defaults a session from the batch", async () => {
  const batch = await manager.post("/api/v1/batches").set("x-csrf-token", csrf).send({
    name: "Morning Strength", capacity: 12, room: "Studio A",
    slots: [
      { weekday: 1, startTime: "06:00", endTime: "07:00" },
      { weekday: 3, startTime: "06:00", endTime: "07:00" }
    ]
  }).expect(201);
  expect(batch.body.batch.slots).toHaveLength(2);

  const session = await manager.post("/api/v1/class-sessions").set("x-csrf-token", csrf)
    .send({ batchId: batch.body.batch.id, date: "2026-11-09" }).expect(201);
  expect(session.body.session).toMatchObject({
    start_time: "06:00", end_time: "07:00", capacity: 12, room: "Studio A", status: "scheduled"
  });
});

it("keeps front desk out of classes", async () => {
  await desk.get("/api/v1/batches").expect(403);
  await desk.post("/api/v1/batches").set("x-csrf-token", csrf).send({ name: "Nope" }).expect(403);
});
```

Also cover: update replaces slots; toggle; add/remove members with duplicates ignored; available list excludes existing members; invalid time range `400`; cross-branch `404`; trainer can read/write; audit rows.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npm --prefix api test -- classes.e2e-spec`
Expected: FAIL with `404` for `/api/v1/batches`.

- [ ] **Step 3: Implement the batches and sessions module**

Implement schemas, serializer, service, controller, and module registration. Keep slot replacement and audit in one transaction.

- [ ] **Step 4: Run the API checks**

```bash
npm --prefix api test -- classes.e2e-spec
npm --prefix api run lint
npm --prefix api run build
```

- [ ] **Step 5: Commit**

```bash
git add api/src/classes api/src/app.module.ts api/test/classes.e2e-spec.ts
git commit -m "feat(api): add batches, slots and class sessions"
```

---

## Task 10: Batches and class calendar screens

**Files:**
- Create: `frontend/src/app/(app)/classes/page.tsx`
- Create: `frontend/src/app/(app)/classes/new/page.tsx`
- Create: `frontend/src/app/(app)/classes/[id]/edit/page.tsx`
- Create: `frontend/src/app/(app)/classes/[id]/members/page.tsx`
- Create: `frontend/src/app/(app)/classes/calendar/page.tsx`
- Create: `frontend/src/components/classes/batches-table.tsx`
- Create: `frontend/src/components/classes/batch-form.tsx`
- Create: `frontend/src/components/classes/batch-members.tsx`
- Create: `frontend/src/components/classes/class-calendar.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces types: `BatchSlotJson`, `BatchRow`, `BatchesResponse`, `BatchMembersResponse`, `ClassSessionRow`, `ClassSessionsResponse`.
- Adds `Batches` (`/classes`, `classes:read`) and `Calendar` (`/classes/calendar`, `classes:read`) under the existing Classes group.
- Batch form fields: name, info, capacity (`0` labelled "Unlimited"), room, trainer, service, start/end date, gender, weekday checkboxes, and one start/end time applied to all selected weekdays. Editing sends the existing slots rebuilt from the form.
- Calendar: month picker, weekday headings, sessions grouped by date, each chip showing time, batch, trainer, booked/waiting/capacity. Clicking a day opens "Schedule class" with batch, date, times, capacity, room, trainer. Session status actions: scheduled, completed, cancelled, deleted.

**Screens:**
- `/classes` — batch table with name, trainer, service, days, members, capacity, active badge, edit/members/toggle actions.
- `/classes/new` and `/classes/[id]/edit` — batch form.
- `/classes/[id]/members` — current members, searchable available active members, add selected, remove row action.
- `/classes/calendar` — month grid and session dialog.
- All class pages require `classes:read`; hide create/edit/toggle/status controls unless `can(user, "classes:write")`. Manager, trainer, and owner can use them; front desk cannot.

- [ ] **Step 1: Add class types and batch screens**

Add the types, list page, and batch form. Use `GET /lookups` for trainers/services and `GET /members?limit=200` for the member picker.

- [ ] **Step 2: Build batch members and the calendar**

Batch members uses `GET /batches/:id/members` and posts client ids. The calendar fetches `GET /class-sessions?from=&to=` for the visible month, renders the grid, and posts new sessions/status changes.

- [ ] **Step 3: Verify**

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Manual: as manager, create a Mon/Wed 06:00 batch with capacity 12, edit it to add Friday, toggle it inactive/active, add two active members, remove one, schedule a session from the calendar, and mark it completed. As front desk, confirm the Classes navigation group is hidden and direct requests return 403.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/\(app\)/classes frontend/src/components/classes frontend/src/lib/types.ts frontend/src/lib/navigation.ts
git commit -m "feat(web): add batch and class calendar screens"
```

---

## Task 11: Class bookings, waiting list, registers, and batch attendance API

**Files:**
- Modify: `api/src/classes/classes.controller.ts`
- Modify: `api/src/classes/classes.service.ts`
- Modify: `api/src/classes/classes.schemas.ts`
- Modify: `api/src/classes/classes.serializer.ts`
- Modify: `api/test/classes.e2e-spec.ts`
- Create: `api/test/class-bookings.e2e-spec.ts`

**Interfaces:**
- Adds `ClassesService` methods:
  - `book(user, sessionId, input: { clientId: number }): Promise<{ booking: BookingJson }>`
  - `setBookingStatus(user, bookingId, status: BookingStatus): Promise<{ booking: BookingJson }>`
  - `waitingList(user): Promise<{ rows: BookingJson[] }>`
  - `batchAttendance(user, query: { from?: string; to?: string }): Promise<{ rows: BatchAttendanceJson[]; from: string; to: string }>`
- Produces `BookingJson` — every `ClassBooking` scalar mapped to snake_case, `booked_at` ISO, plus `client_code`, `first_name`, `last_name`, `phone`, `client_status`, `date`, `start_time`, `end_time`, and `batch_name`.
- Produces `BatchAttendanceJson = { batch_id, name, members, checkins, unique_visitors }`.
- `getSession` now includes `bookings` with client fields and returns `attended`/`no_show` counts in the session.
- `BookingStatus = "booked" | "attended" | "no_show" | "cancelled" | "waiting"`.
- Consumes: `AttendanceService` for best-effort check-in (export it from `AttendanceModule`), `kolkataDayStart`, `kolkataDayEnd`.

**Routes:**
- `POST /api/v1/class-sessions/:id/bookings` → `{ booking }` (201)
- `POST /api/v1/bookings/:id/status` → `{ booking }`
- `GET /api/v1/bookings/waiting` → `{ rows }`
- `GET /api/v1/batches/attendance?from=&to=` → `{ rows, from, to }`

Reads require `classes:read`; writes require `classes:write`. Declare `GET /batches/attendance` before `GET /batches/:id`.

**Rules:**
- `book` runs in a transaction:
  1. Find the session through its batch in the branch; `404` if absent. Reject `cancelled`/`deleted` sessions with `400 SESSION_NOT_AVAILABLE`.
  2. Verify the client is in the branch and not deleted.
  3. Take `SELECT pg_advisory_xact_lock(hashtext('class-session:' || ${sessionId}))`.
  4. Count bookings with status `booked` or `attended`. Capacity `0` is unlimited; otherwise `status = booked >= capacity ? "waiting" : "booked"`.
  5. Upsert on `(sessionId, clientId)` and set the computed status. If the existing row is already `booked` or `attended`, return it unchanged so a duplicate request never downgrades or double-counts a seat. Rebooking a `cancelled`/`no_show`/`waiting` row recalculates from the current count.
  6. Audit `class_booking.create` with `{ sessionId, clientId, status }` in the same transaction.
- `setBookingStatus` finds the booking through its session/batch branch, validates the status, updates it, audits `class_booking.status`, and then, when the new status is `attended`, calls `AttendanceService.checkIn` outside the booking transaction in a `try/catch`. Pass `source: "class"` and the session's `batchId`. The check-in is best-effort: swallow every error and return the booking successfully, so a missing subscription or a race never fails a completed class. No logging in Phase 2.
- Do not auto-promote the first waiting member when a booking is cancelled. This matches the legacy app; add `shortcut: waitlist auto-promotion is manual, promote in Phase 3 when notifications exist` near the status update.
- `waitingList` joins session, batch, and client for the branch, filters `status = 'waiting'`, orders `date, start_time, id`.
- `batchAttendance` defaults from `today - 29` to today (30 days inclusive), counts distinct batch members, attendance rows with `batch_id` in the range, and distinct clients. Use Kolkata boundaries. Order by check-ins desc.
- Cross-branch session/booking/batch ids return `404`.

- [ ] **Step 1: Write the failing booking tests**

```ts
it("gives the last seat to one of two simultaneous bookings", async () => {
  const [first, second] = await Promise.all([
    manager.post(`/api/v1/class-sessions/${sessionId}/bookings`).set("x-csrf-token", csrf)
      .send({ clientId: clientA }),
    manager.post(`/api/v1/class-sessions/${sessionId}/bookings`).set("x-csrf-token", csrf)
      .send({ clientId: clientB })
  ]);
  expect([first.status, second.status]).toEqual([201, 201]);
  const rows = await ctx.prisma.classBooking.findMany({ where: { sessionId } });
  expect(rows.map((row) => row.status).sort()).toEqual(["booked", "waiting"]);
});

it("treats capacity zero as unlimited", async () => {
  const unlimited = await manager.post("/api/v1/class-sessions").set("x-csrf-token", csrf)
    .send({ batchId, date: "2026-11-10", capacity: 0 }).expect(201);
  const first = await manager.post(`/api/v1/class-sessions/${unlimited.body.session.id}/bookings`)
    .set("x-csrf-token", csrf).send({ clientId: clientA }).expect(201);
  const second = await manager.post(`/api/v1/class-sessions/${unlimited.body.session.id}/bookings`)
    .set("x-csrf-token", csrf).send({ clientId: clientB }).expect(201);
  expect([first.body.booking.status, second.body.booking.status]).toEqual(["booked", "booked"]);
});
it("marks attended without a subscription and does not fail the booking", async () => {
  const booking = await manager.post(`/api/v1/class-sessions/${sessionId}/bookings`)
    .set("x-csrf-token", csrf).send({ clientId: noPlanClientId }).expect(201);
  const res = await manager.post(`/api/v1/bookings/${booking.body.booking.id}/status`)
    .set("x-csrf-token", csrf).send({ status: "attended" }).expect(201);
  expect(res.body.booking.status).toBe("attended");
  expect(await ctx.prisma.attendance.count({ where: { clientId: noPlanClientId } })).toBe(0);
});
```

The suite's `beforeEach` creates the branch, the manager and desk users, a batch, a capacity-1 session (id `sessionId`) dated `2026-11-09`, and three clients: `clientA` with an active subscription, `clientB` with no subscription, and `noPlanClientId` with no subscription.

Also cover: attended with an active subscription creates an attendance row with `source = 'class'` and `batch_id`; attended when already checked in still updates the booking; waiting list; register counts (`attended`, `no_show`); batch attendance; cancelled session `400`; cross-branch `404`; audit rows.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npm --prefix api test -- class-bookings.e2e-spec`
Expected: FAIL with `404` for `/api/v1/class-sessions/:id/bookings`.

- [ ] **Step 3: Implement bookings and registers**

Add the schemas, service methods, controller routes, and serializer changes. Export `AttendanceService` from `AttendanceModule` and import it in `ClassesModule`. Keep the advisory lock and capacity count in the same transaction.

- [ ] **Step 4: Run the API checks**

```bash
npm --prefix api test -- classes.e2e-spec class-bookings.e2e-spec
npm --prefix api run lint
npm --prefix api run build
```

- [ ] **Step 5: Commit**

```bash
git add api/src/classes api/src/attendance api/test/classes.e2e-spec.ts api/test/class-bookings.e2e-spec.ts
git commit -m "feat(api): add class bookings, waiting list and registers"
```

---

## Task 12: Bookings, waiting list, registers, and batch attendance screens

**Files:**
- Create: `frontend/src/app/(app)/classes/bookings/page.tsx`
- Create: `frontend/src/app/(app)/classes/waiting/page.tsx`
- Create: `frontend/src/app/(app)/classes/registers/page.tsx`
- Create: `frontend/src/app/(app)/classes/attendance/page.tsx`
- Create: `frontend/src/components/classes/session-bookings.tsx`
- Create: `frontend/src/components/classes/waiting-list.tsx`
- Create: `frontend/src/components/classes/class-registers.tsx`
- Create: `frontend/src/components/classes/batch-attendance.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces types: `BookingRow`, `SessionBookingsResponse`, `WaitingListResponse`, `BatchAttendanceResponse`.
- Adds `Bookings` (`/classes/bookings`, `classes:read`), `Waiting list` (`/classes/waiting`, `classes:read`), `Registers` (`/classes/registers`, `classes:read`), and `Batch attendance` (`/classes/attendance`, `classes:read`) under Classes.
- Bookings screen: date range default last 7..today, session selector, selected session summary (time, trainer, capacity, booked, waiting), bookings table with member, status, booked-at, and status actions. Member search adds a booking. Status actions: booked, attended, no-show, cancelled, waiting.
- Waiting list: all waiting bookings with date/time/batch/member and a link to the session.
- Registers: date range and status filter (`all`, `cancelled`, `deleted`), session rows with date, time, batch, trainer, attended, no-show, and status. Add links that open the bookings screen for that session.
- Batch attendance: date range and table of batch, members, check-ins, unique visitors.

**Screens:**
- Hide booking/status controls unless `can(user, "classes:write")`. Manager, trainer, and owner can write; front desk cannot.

- [ ] **Step 1: Add booking types and the session bookings screen**

Fetch sessions for the range, select the first or `?session=` id, fetch `GET /class-sessions/:id`, and render the table. Book and status mutations invalidate the session query.

- [ ] **Step 2: Build the waiting list, registers, and batch attendance pages**

Keep them read-only except the waiting list's link. Use the existing table and filter patterns.

- [ ] **Step 3: Verify**

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Manual: as manager, book two members into a capacity-1 session and confirm the second shows waiting, mark the first attended and confirm a check-in appears for an active member, mark the second no-show, open the waiting list and registers, and confirm batch attendance counts. Repeat with a member with no active plan and confirm the booking becomes attended with no check-in and no error toast.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/\(app\)/classes frontend/src/components/classes frontend/src/lib/types.ts frontend/src/lib/navigation.ts
git commit -m "feat(web): add class bookings, waiting list and register screens"
```

---
## Task 13: Programs, enrollment, program attendance, and feedback API

**Files:**
- Create: `api/src/programs/programs.module.ts`
- Create: `api/src/programs/programs.controller.ts`
- Create: `api/src/programs/programs.service.ts`
- Create: `api/src/programs/programs.schemas.ts`
- Create: `api/src/programs/programs.serializer.ts`
- Create: `api/src/feedback/feedback.module.ts`
- Create: `api/src/feedback/feedback.controller.ts`
- Create: `api/src/feedback/feedback.service.ts`
- Create: `api/src/feedback/feedback.schemas.ts`
- Create: `api/src/feedback/feedback.serializer.ts`
- Modify: `api/src/auth/permissions.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/test/permissions.spec.ts`
- Create: `api/test/programs.e2e-spec.ts`
- Create: `api/test/feedback.e2e-spec.ts`

**Interfaces:**
- Produces `ProgramsService` with:
  - `list(user, query: { active?: 0 | 1; q?: string }): Promise<{ rows: ProgramJson[] }>`
  - `get(user, id): Promise<{ program: ProgramJson }>`
  - `create(user, input): Promise<{ program: ProgramJson }>`
  - `update(user, id, input): Promise<{ program: ProgramJson }>`
  - `toggle(user, id): Promise<{ program: ProgramJson }>`
  - `members(user, id): Promise<{ program: ProgramJson; members: ProgramMemberJson[]; available: MemberJson[] }>`
  - `addMembers(user, id, input: { clientIds: number[] }): Promise<{ added: number }>`
  - `removeMember(user, id, clientId): Promise<{ removed: true }>`
  - `attendance(user, query: { programId?: number }): Promise<{ programs: ProgramJson[]; program: ProgramJson | null; members: ProgramMemberJson[]; from: string; to: string }>`
- Produces `ProgramJson` — every `Program` scalar mapped to snake_case, `start_date`/`end_date`/`created_at` as ISO strings, plus `trainer_name` and `enrolled`.
- Produces `ProgramMemberJson` — `id`, `code`, `first_name`, `last_name`, `phone`, `status`, `joined_at`, and `visits`.
- Produces `FeedbackService` with:
  - `listClassFeedback(user, query: { sessionId?: number; clientId?: number; from?: string; to?: string }): Promise<{ rows: ClassFeedbackJson[]; from: string; to: string }>`
  - `createClassFeedback(user, input): Promise<{ feedback: ClassFeedbackJson }>`
  - `listSessionFeedback(user, query: { status?: string; trainerId?: number; from?: string; to?: string }): Promise<{ rows: SessionFeedbackJson[]; from: string; to: string }>`
  - `createSessionFeedback(user, input): Promise<{ feedback: SessionFeedbackJson }>`
  - `setSessionFeedbackStatus(user, id, status: "open" | "closed" | "deleted"): Promise<{ feedback: SessionFeedbackJson }>`
- Produces `ClassFeedbackJson` — every `ClassFeedback` scalar mapped to snake_case, `created_at` ISO, plus `client_code`, `first_name`, `last_name`, `session_date`, and `batch_name`.
- Produces `SessionFeedbackJson` — every `SessionFeedback` scalar mapped to snake_case, `created_at` ISO, plus `client_code`, `first_name`, `last_name`, and `trainer_name`.
- Adds `"feedback:*"` to the manager defaults, matching the spec's "manager: everything except owner-only settings, staff deletion, role/permission changes, and payment edits". Trainer already has `feedback:*`; front desk does not.
- Consumes: `PrismaService`, `resolveBranchId`, `writeAudit`, `todayISO`, `addDays`, `dateOnly`, `kolkataDayStart`, `kolkataDayEnd`, `can`.

**Routes:**
- `GET /api/v1/programs?active=0|1&q=` → `{ rows }`
- `POST /api/v1/programs` → `{ program }` (201)
- `GET /api/v1/programs/attendance?programId=` → `{ programs, program, members, from, to }`
- `GET /api/v1/programs/:id` → `{ program }`
- `PATCH /api/v1/programs/:id` → `{ program }`
- `POST /api/v1/programs/:id/toggle` → `{ program }`
- `GET /api/v1/programs/:id/members` → `{ program, members, available }`
- `POST /api/v1/programs/:id/members` → `{ added }` (201)
- `DELETE /api/v1/programs/:id/members/:clientId` → `{ removed: true }`
- `GET /api/v1/class-feedback?sessionId=&clientId=&from=&to=` → `{ rows, from, to }`
- `POST /api/v1/class-feedback` → `{ feedback }` (201)
- `GET /api/v1/session-feedback?status=&trainerId=&from=&to=` → `{ rows, from, to }`
- `POST /api/v1/session-feedback` → `{ feedback }` (201)
- `POST /api/v1/session-feedback/:id/status` → `{ feedback }`

Program routes require `classes:read` for reads and `classes:write` for writes. Feedback routes require `feedback:read` for reads and `feedback:write` for writes. Declare `GET /programs/attendance` before `GET /programs/:id`.

**Program rules:**
- Input: `{ name, description?, schedule?, startDate?, endDate?, capacity (default 0), trainerId?, pricePaise (default 0), active? }`.
- `capacity` and `pricePaise` are non-negative integers; `name` is trimmed and required. When both dates are present, `endDate >= startDate`. `trainerId` must be an active user in the branch when supplied.
- List filters `active` when provided and searches name/description. Order `start_date desc, id desc` with nulls last.
- Create and update audit `program.create` / `program.update` in the same transaction. Toggle flips `active` and audits `program.toggle`.
- `members` lists enrolled clients ordered by first name with `joined_at`; `available` lists active, non-deleted branch clients not enrolled. Add validates every client belongs to the branch, uses `createMany({ skipDuplicates: true })`, returns the inserted count, and audits `program.members.add` with `{ clientIds }`. Remove deletes the join row and audits `program.members.remove`.
- `attendance` picks `programId` or the newest program. The visit window is `start_date` (or `1970-01-01`) through `end_date` (or today), using `kolkataDayStart`/`kolkataDayEnd`. Count `attendance` rows per enrolled client in that window. Return the real `from`/`to` used. This matches the legacy program attendance list while fixing its UTC boundary.
- Cross-branch program/client ids return `404`.

**Feedback rules:**
- Both feedback tables have no `branchId`. Scope through the client when present, otherwise through the session's batch, the subscription, or the trainer.
- `listClassFeedback` defaults `from = today - 30`, `to = today`, filters `created_at` with Kolkata boundaries, and orders `created_at desc`. `sessionId`/`clientId` filter exactly. `batch_name` and `session_date` are null when `session_id` is null.
- `createClassFeedback` requires `sessionId` and `clientId`, with the session reachable through a batch in the branch and the client in the branch. Rating is an integer `1..5` (default 5). Audit `class_feedback.create`.
- `listSessionFeedback` defaults the same 30-day window, filters `status`/`trainerId` exactly, and orders `created_at desc`. Deleted rows remain visible when no status filter is given, matching the legacy list.
- `createSessionFeedback` requires `clientId`; optional `trainerId` and `subscriptionId` must belong to the branch. Rating `1..5`, status `open`. Audit `session_feedback.create`.
- `setSessionFeedbackStatus` accepts `open`, `closed`, or `deleted`, scopes through the client, and audits `session_feedback.status`.
- Cross-branch session/client/trainer/subscription ids return `404`.

- [ ] **Step 1: Write the failing programs and feedback tests**

```ts
it("enrolls members and counts visits inside the program window", async () => {
  const program = await manager.post("/api/v1/programs").set("x-csrf-token", csrf).send({
    name: "12-Week Transformation", capacity: 20, pricePaise: 500000,
    startDate: today, endDate: today
  }).expect(201);
  expect(program.body.program.enrolled).toBe(0);

  const added = await manager.post(`/api/v1/programs/${program.body.program.id}/members`)
    .set("x-csrf-token", csrf).send({ clientIds: [clientId] }).expect(201);
  expect(added.body.added).toBe(1);

  const attendance = await manager.get(
    `/api/v1/programs/attendance?programId=${program.body.program.id}`
  ).expect(200);
  expect(attendance.body.members).toHaveLength(1);
  expect(attendance.body.members[0].visits).toBe(1);
});

it("records class and session feedback and closes session feedback", async () => {
  const feedback = await trainer.post("/api/v1/class-feedback").set("x-csrf-token", csrf)
    .send({ sessionId, clientId, rating: 4, comments: "Good pace" }).expect(201);
  expect(feedback.body.feedback.batch_name).toBeTruthy();

  const request = await trainer.post("/api/v1/session-feedback").set("x-csrf-token", csrf)
    .send({ clientId, trainerId, rating: 5, comments: "Need a PT slot" }).expect(201);
  expect(request.body.feedback.status).toBe("open");

  const closed = await trainer.post(`/api/v1/session-feedback/${request.body.feedback.id}/status`)
    .set("x-csrf-token", csrf).send({ status: "closed" }).expect(201);
  expect(closed.body.feedback.status).toBe("closed");
});
```

The suite's `beforeEach` creates the branch, the manager/trainer/desk users, a batch and session for today, two clients, and one manual attendance row for `clientId` checked in today.

Also cover: list filters and 30-day default; update/toggle; duplicate enrollment ignored; removing a member; available excludes enrolled; invalid date range `400`; cross-branch `404`; front-desk `403` on programs and feedback; trainer can read/write programs and feedback; manager can read feedback after the default change; audit rows.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npm --prefix api test -- programs.e2e-spec feedback.e2e-spec permissions.spec`
Expected: FAIL with `404` for `/api/v1/programs` and `/api/v1/class-feedback`, and the manager defaults assertion fails.

- [ ] **Step 3: Implement the programs and feedback modules**

Implement schemas, serializers, services, controllers, and module registration. Add `feedback:*` to the manager defaults and update `permissions.spec.ts`. Keep program enrollment replacement/audit and feedback writes transactional.

- [ ] **Step 4: Run the API checks**

```bash
npm --prefix api test -- programs.e2e-spec feedback.e2e-spec permissions.spec
npm --prefix api run lint
npm --prefix api run build
```

- [ ] **Step 5: Commit**

```bash
git add api/src/programs api/src/feedback api/src/auth/permissions.ts api/src/app.module.ts api/test/programs.e2e-spec.ts api/test/feedback.e2e-spec.ts api/test/permissions.spec.ts
git commit -m "feat(api): add programs, program attendance and feedback"
```

---

## Task 14: Programs and feedback screens

**Files:**
- Create: `frontend/src/app/(app)/programs/page.tsx`
- Create: `frontend/src/app/(app)/programs/new/page.tsx`
- Create: `frontend/src/app/(app)/programs/[id]/edit/page.tsx`
- Create: `frontend/src/app/(app)/programs/[id]/members/page.tsx`
- Create: `frontend/src/app/(app)/programs/attendance/page.tsx`
- Create: `frontend/src/app/(app)/classes/feedback/page.tsx`
- Create: `frontend/src/app/(app)/classes/session-feedback/page.tsx`
- Create: `frontend/src/components/programs/programs-table.tsx`
- Create: `frontend/src/components/programs/program-form.tsx`
- Create: `frontend/src/components/programs/program-members.tsx`
- Create: `frontend/src/components/programs/program-attendance.tsx`
- Create: `frontend/src/components/feedback/class-feedback-panel.tsx`
- Create: `frontend/src/components/feedback/session-feedback-panel.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces types: `ProgramRow`, `ProgramsResponse`, `ProgramMembersResponse`, `ProgramAttendanceResponse`, `ClassFeedbackRow`, `ClassFeedbackResponse`, `SessionFeedbackRow`, `SessionFeedbackResponse`.
- Adds navigation entries under Classes: `Programs` (`/programs`, `classes:read`), `Program attendance` (`/programs/attendance`, `classes:read`), `Feedback` (`/classes/feedback`, `feedback:read`), `Session feedback` (`/classes/session-feedback`, `feedback:read`).

**Screens:**
- `/programs` — search/active filter and a table of name, trainer, schedule, dates, enrolled/capacity, price, active badge. Actions: edit, members, toggle.
- `/programs/new` and `/programs/[id]/edit` — name, description, schedule, dates, capacity (`0` labelled "Unlimited"), trainer, price (`MoneyInput`), active.
- `/programs/[id]/members` — enrolled table with joined date and visits, searchable active-member picker, add selected, remove.
- `/programs/attendance` — program selector, start/end summary, table of member, phone, joined date, visits.
- `/classes/feedback` — 30-day range, session/client filters, class-feedback table (date, batch, member, rating, comments) and a create dialog using recent sessions and member search.
- `/classes/session-feedback` — status/trainer/date filters, table (member, trainer, rating, comments, status, created), create dialog, and open/closed/deleted actions.
- Hide create/edit/toggle/enroll/status controls unless `can(user, "classes:write")` or `can(user, "feedback:write")` respectively. Manager, trainer, and owner can use both; front desk cannot.

- [ ] **Step 1: Add program types and screens**

Add the response types and server pages. The member picker searches `GET /members?q=&limit=20`; the attendance page reads the program list response and keeps the selected program in the URL.

- [ ] **Step 2: Build the feedback screens**

Use the existing table, dialog, and range patterns. Invalidate `["class-feedback"]` and `["session-feedback"]` after mutations and call `router.refresh()` so the server page reflects the change.

- [ ] **Step 3: Verify**

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Manual: as manager, create a program, enroll two members, remove one, open program attendance and confirm the visit count, record class feedback for a session, record session feedback and close it. As trainer, confirm the same write controls are available but the Staff group is not. As front desk, confirm the Programs and Feedback entries are hidden and direct API calls return 403.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/\(app\)/programs frontend/src/app/\(app\)/classes/feedback frontend/src/app/\(app\)/classes/session-feedback frontend/src/components/programs frontend/src/components/feedback frontend/src/lib/types.ts frontend/src/lib/navigation.ts
git commit -m "feat(web): add program and feedback screens"
```

---

## Task 15: Phase 2 exit scenario, full verification, and evidence

**Files:**
- Create: `api/test/phase2-exit.e2e-spec.ts`
- Create: `docs/superpowers/plans/2026-11-09-phase-2-evidence.md`
- Modify: `docs/superpowers/plans/2026-11-09-phase-2-front-desk.md` (check the boxes you complete)
- Modify: `docs/superpowers/plans/2026-11-09-phase-0-evidence.md` only if a measured Phase 0 statement changed

**Interfaces:**
- Consumes every route and service from Tasks 1–14.
- Produces one deterministic full-front-desk-day test and an evidence document with command output, the manual walkthrough, and the remaining Phase 0 blockers.

- [x] **Step 1: Write the failing exit test**

```ts
it("runs one front-desk day from enquiry to feedback", async () => {
  const today = todayISO();

  // Enquiry → follow-up → conversion
  const enquiry = await desk.post("/api/v1/enquiries").set("x-csrf-token", csrf).send({
    firstName: "Asha", phone: "9000000001", sourcePromo: "Walk In",
    interestedServiceIds: [], expectedValuePaise: 210000,
    followUp: { response: "Follow up Again", convertibility: "Hot", dueDate: today }
  }).expect(201);
  const clientId = enquiry.body.client.id;

  const followups = await desk.get("/api/v1/followups?tab=due").expect(200);
  expect(followups.body.rows).toHaveLength(1);
  await desk.post(`/api/v1/followups/${followups.body.rows[0].id}/complete`)
    .set("x-csrf-token", csrf).send({ outcome: "done", response: "Interested" }).expect(201);

  const sale = await desk.post("/api/v1/subscriptions").set("x-csrf-token", csrf).send({
    clientId, planId, enquiryId: enquiry.body.enquiry.id, receivedAmountPaise: 210000
  }).expect(201);
  expect(sale.body.subscription.status).toBe("active");
  expect(await ctx.prisma.enquiry.findUniqueOrThrow({ where: { id: enquiry.body.enquiry.id } }))
    .toMatchObject({ status: "converted", stage: "successful" });

  // Check-in → traffic → check-out
  const checkin = await desk.post("/api/v1/attendance/check-in").set("x-csrf-token", csrf)
    .send({ clientId }).expect(201);
  expect((await desk.get("/api/v1/attendance/traffic?current=1").expect(200)).body.summary.current).toBe(1);
  await desk.post(`/api/v1/attendance/${checkin.body.attendance.id}/check-out`)
    .set("x-csrf-token", csrf).expect(201);
  expect((await desk.get("/api/v1/attendance/traffic?current=1").expect(200)).body.rows).toHaveLength(0);

  // Batch, session, last seat, class attendance
  const batch = await manager.post("/api/v1/batches").set("x-csrf-token", managerCsrf).send({
    name: "Evening Strength", capacity: 1, trainerId,
    slots: [{ weekday: 1, startTime: "18:00", endTime: "19:00" }]
  }).expect(201);
  const session = await manager.post("/api/v1/class-sessions").set("x-csrf-token", managerCsrf)
    .send({ batchId: batch.body.batch.id, date: today }).expect(201);
  const first = await manager.post(`/api/v1/class-sessions/${session.body.session.id}/bookings`)
    .set("x-csrf-token", managerCsrf).send({ clientId }).expect(201);
  const second = await manager.post(`/api/v1/class-sessions/${session.body.session.id}/bookings`)
    .set("x-csrf-token", managerCsrf).send({ clientId: otherClientId }).expect(201);
  expect([first.body.booking.status, second.body.booking.status].sort()).toEqual(["booked", "waiting"]);

  await manager.post(`/api/v1/bookings/${first.body.booking.id}/status`)
    .set("x-csrf-token", managerCsrf).send({ status: "attended" }).expect(201);
  const classRow = await ctx.prisma.attendance.findFirstOrThrow({
    where: { clientId, source: "class" }, orderBy: { id: "desc" }
  });
  expect(classRow.batchId).toBe(batch.body.batch.id);

  // Appointment
  const appointment = await desk.post("/api/v1/appointments").set("x-csrf-token", csrf).send({
    clientId, purpose: "PT Session", date: today, startTime: "18:00", endTime: "19:00",
    handledBy: trainerId, notifyClient: true
  }).expect(201);
  await desk.post(`/api/v1/appointments/${appointment.body.appointment.id}/status`)
    .set("x-csrf-token", csrf).send({ status: "attended" }).expect(201);

  // Staff attendance, target, leave
  await desk.post("/api/v1/attendance/staff/mark").set("x-csrf-token", csrf)
    .send({ date: today, status: "present", userIds: [trainerId] }).expect(201);
  await manager.put("/api/v1/staff/targets").set("x-csrf-token", managerCsrf)
    .send({ period: today.slice(0, 7), rows: [{ userId: trainerId, targetPaise: 500000, achievedPaise: 0 }] })
    .expect(200);
  const leave = await manager.post("/api/v1/staff/leave-requests").set("x-csrf-token", managerCsrf)
    .send({ userId: trainerId, fromDate: today, toDate: today, reason: "Personal" }).expect(201);
  await manager.post(`/api/v1/staff/leave-requests/${leave.body.leave.id}/status`)
    .set("x-csrf-token", managerCsrf).send({ status: "approved" }).expect(201);

  // Program, enrollment, visits, feedback
  const program = await manager.post("/api/v1/programs").set("x-csrf-token", managerCsrf)
    .send({ name: "Foundation", startDate: today, endDate: today, pricePaise: 100000 }).expect(201);
  await manager.post(`/api/v1/programs/${program.body.program.id}/members`)
    .set("x-csrf-token", managerCsrf).send({ clientIds: [clientId] }).expect(201);
  const attendance = await manager.get(`/api/v1/programs/attendance?programId=${program.body.program.id}`)
    .expect(200);
  expect(attendance.body.members[0].visits).toBe(2);

  await trainer.post("/api/v1/class-feedback").set("x-csrf-token", trainerCsrf)
    .send({ sessionId: session.body.session.id, clientId, rating: 5, comments: "Strong session" })
    .expect(201);
  const feedback = await trainer.post("/api/v1/session-feedback").set("x-csrf-token", trainerCsrf)
    .send({ clientId, trainerId, rating: 4 }).expect(201);
  await trainer.post(`/api/v1/session-feedback/${feedback.body.feedback.id}/status`)
    .set("x-csrf-token", trainerCsrf).send({ status: "closed" }).expect(201);
});

it("enforces the Phase 2 permission boundaries", async () => {
  await desk.get("/api/v1/staff").expect(403);
  await desk.get("/api/v1/staff/access-control").expect(403);
  await desk.get("/api/v1/batches").expect(403);
  await desk.get("/api/v1/class-feedback").expect(403);
  await desk.post("/api/v1/programs").set("x-csrf-token", csrf).send({ name: "Nope" }).expect(403);
  await trainer.post("/api/v1/enquiries").set("x-csrf-token", trainerCsrf)
    .send({ firstName: "Nope", phone: "9000000009" }).expect(403);
  await manager.get("/api/v1/staff/access-control").expect(403);
  await manager.patch(`/api/v1/staff/${deskId}/access`).set("x-csrf-token", managerCsrf)
    .send({ role: "manager", permissions: [] }).expect(403);
  await owner.patch(`/api/v1/staff/${deskId}/access`).set("x-csrf-token", ownerCsrf)
    .send({ role: "front_desk", permissions: ["staff:access"] }).expect(400);
});
```

`beforeEach` resets the database, creates one branch, a plan, and owner/manager/front-desk/trainer users with `createUser`, then logs each in through `loginAgent`. Two clients are created: `clientId` through the enquiry, and `otherClientId` through `POST /members` with a second phone. The trainer is the batch trainer and appointment handler.

- [ ] **Step 2: Run the exit test and watch it fail** (test passed on first run; Tasks 1-14 were already complete, so no red phase was possible)

Run: `npm --prefix api test -- phase2-exit.e2e-spec`
Expected: FAIL until the API is complete.

- [x] **Step 3: Run the full verification**

```bash
npm test                         # legacy, unchanged, 23/23
npm --prefix api run check:schema
npm --prefix api test -- --hookTimeout=60000
npm --prefix api run lint
npm --prefix api run build
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Expected: legacy 23/23, schema check `64 legacy tables checked`, all API tests pass (Phase 1 + Phase 2), lint/build clean.

- [x] **Step 4: Run the browser walkthrough and record it**

Start Postgres/Redis, the API on `3002` against the seeded dev database, and Next on `3101`. As front desk, create an enquiry, complete a follow-up, convert it to a sale, check in and out, and create an appointment. As owner/manager, create a batch and session, book two members, mark one attended, set a target, mark staff attendance, approve leave, create a program, enroll a member, and read program attendance. As trainer, record class and session feedback and confirm the Staff and Enquiries groups are hidden. Record exact steps and results in the evidence document.

- [x] **Step 5: Write the evidence document**

`docs/superpowers/plans/2026-11-09-phase-2-evidence.md` must contain:
- Branch and latest commit.
- The command/result table from Step 3.
- The exit scenario result: enquiry/client codes, follow-up and conversion, attendance ids and traffic counts, session/booking statuses, appointment status, target/leave status, program visit counts, feedback ids.
- Permission denials for front desk, manager, and trainer, with the 403/400 codes.
- The browser walkthrough result and any UI issues.
- Remaining Phase 0 blockers and the explicit note that Phase 1/2 screens are not exposed to staff until they close.

- [x] **Step 6: Commit**

```bash
git add api/test/phase2-exit.e2e-spec.ts docs/superpowers/plans/2026-11-09-phase-2-evidence.md docs/superpowers/plans/2026-11-09-phase-2-front-desk.md
git commit -m "test(api): cover the Phase 2 front-desk exit scenario"
```

---

## Self-Review

**Spec coverage:**
- Enquiries, follow-ups, conversion → Tasks 1–2.
- Member check-in/out, traffic, leaderboard, staff attendance, member attendance card → Tasks 3–4.
- Staff records, roles, access control, targets, leave → Tasks 5–6.
- Appointment day view, month calendar, statuses, notification flag stored only → Tasks 7–8.
- Batches, slots, sessions, class calendar, bookings, waitlist, registers, batch attendance → Tasks 9–12.
- Programs, enrollment, program attendance, class feedback, session feedback → Tasks 13–14.
- Exit scenario and permission boundaries → Task 15.
- Review Focus items 1–3 (Kolkata boundaries, duplicate check-in, last seat) → Tasks 3 and 11; items 4–7 (access escalation, no-subscription check-in, zero capacity, enquiry closure) → Tasks 5, 11, and 1.

**Type consistency:**
- Every list response uses `rows`; single-record writes return the entity named in the route table (`enquiry`, `followup`, `attendance`, `staff`, `appointment`, `batch`, `session`, `booking`, `program`, `feedback`).
- `MemberJson` from Phase 1 is reused for client pickers and joins.
- `StaffJson` and `AccessControlResponse` share `permissions`/`*_permissions` naming with `PublicUser.permissions`.
- Class booking counts use `booked = booked + attended` in every serializer and capacity check.
- Feedback serializers use `client_code`, `first_name`, `last_name` consistently with attendance and bookings.

**Step granularity:**
- Each API task writes failing tests first, then implements, runs its own tests plus lint/build, and commits.
- Each UI task ends with typecheck/lint/build and a manual walkthrough.
- Task 15 is the only task that depends on every earlier task; no task depends on a later one.

**Proportion:**
- No new dependencies; no migration; no queue, websocket, or notification work.
- Waitlist auto-promotion, appointment delivery, payroll/expenses/vendors/transformations, reports, notifications, and CSV exports stay out, as agreed.
- Front desk is intentionally excluded from `classes:*` and `feedback:*`; manager gains `staff:write` and `feedback:*` per the spec, while `staff:access` stays owner-only.

**Known risks:**
- The exit test's "visits = 2" assertion assumes the program window and Kolkata day include the manual and class check-ins. The implementer must create the program with `startDate`/`endDate` equal to today; if the suite runs across IST midnight, the test is flaky. Pin `todayISO()` once at the top of the test and use a fixed clock where the suite supports it.
- SQLite legacy behaviour differs on program visit boundaries; the plan deliberately uses Kolkata boundaries, so counts can differ from the old app around midnight.
- The access-control additive model cannot deny a role default. That is intentional and matches the approved spec.



