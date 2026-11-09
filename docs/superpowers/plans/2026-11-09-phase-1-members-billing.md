# Phase 1 — Members, Memberships, Billing, and Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Phase 1 vertical slice — a member can be created, sold a plan, paid, renewed, frozen, and receipted end to end on the NestJS/Postgres API and the Next.js app.

**Architecture:** Add four NestJS modules on top of the Phase 0 base: members, billing (catalog + ledger + numbering), dashboard, and the shared date/audit helpers. Keep the existing Next.js member and dashboard components and feed them legacy-compatible snake_case JSON. Every query is branch-scoped from the session; every mutation writes `audit_log` in the same transaction.

**Tech Stack:** Node 24.22.2, NestJS 12.4.0, Prisma 7.10.1, Postgres 17, Redis 8, Zod 4.6.7, Vitest 5.1.0, Supertest 7.3.2, Next.js 16.4.5, React 19.3.1, TanStack Query 5, Tailwind 4, shadcn/radix-ui.

**Spec:** `docs/superpowers/specs/2026-11-08-backend-modernization-design.md`

**Phase split:** This plan covers Phase 1 only. Do not build enquiries, attendance, classes, appointments, staff, reports, notifications, AI, or Razorpay in this plan.

## Global Constraints

- API base path `/api/v1`. Error envelope is exactly `{ "error": { "code": string, "message": string, "fields"?: Record<string, string> } }`.
- Money is integer paise everywhere in the API and database. API input fields are `*Paise`; response fields are `*_paise`. The browser converts rupees ↔ paise at the edge.
- Date-only values are ISO `YYYY-MM-DD` strings; timestamps are ISO 8601 UTC strings. "Today", plan end dates, freeze days, and dashboard ranges use the `Asia/Kolkata` calendar day.
- Every query is branch-scoped from the session, never from the request body. Cross-branch records return `404`, not `403`.
- Zod validation is strict: unknown fields are rejected (`VALIDATION_FAILED`, HTTP 400).
- Every mutation writes an `audit_log` row in the same Prisma transaction as the business write.
- Mutations require the per-session `x-csrf-token` header.
- Pagination is `page` (default 1) and `limit` (default 25, max 200); list responses include `rows`, `total`, `page`, `limit`.
- List and read responses for members, subscriptions, and payments reuse the legacy snake_case column names so the existing Next components keep working. Request bodies are camelCase.
- Receipt and invoice numbers are global, not per branch. They continue from the highest existing numeric suffix; the prefix comes from branch settings. Allocation takes a transaction-scoped Postgres advisory lock so concurrent sales cannot reuse a number.
- Payments: `status = 'paid' | 'pending' | 'cancelled'`. Subscription balance is `max(0, total_amount_paise - paid - written_off)`.
- `clients.status` is a cache. Recalculate it on every billing write: active current subscription → `active`; otherwise current frozen → `frozen`; otherwise `inactive`; an `active` subscription whose end date has passed becomes `expired`.
- Permissions used by this plan: `members:read`, `members:write`, `billing:read`, `billing:sell`, `billing:adjust`, `settings:write`, `payments:discount`, `payments:edit`, `payments:refund`, `payments:write-off`. Owner gets `*`. Manager gets billing plus discount/refund/write-off but not `payments:edit`. Front desk gets `billing:*` and `members:*` but none of the `settings:*` or sensitive `payments:*` permissions. Trainer gets `members:read` and is scoped to `assigned_trainer_id = self`.
- No new runtime dependencies. Add no test framework to `frontend/`; verify the UI with typecheck, lint, production build, and a scripted browser walkthrough.
- Never commit generated databases, SQLite snapshots, uploads, migration reports, `.env` files, or Playwright artifacts.
- Phase 0 external gates remain open: the 70-client snapshot is not confirmed as production, deployed staging login is blocked, and staff sign-off is outstanding. Phase 1 code may ship to staging, but do not expose these screens to staff until those gates close.

## Review Focus

These are the failure modes the happy-path tests will miss. Each is covered by a named test in the task that owns the code.

1. **Money at the boundary:** zero-price trial plans, a 100% coupon, a payment exactly equal to the balance, an overpayment, and a zero-rupee receipt. Task 5.
2. **Date boundary:** month-end tenure (`31 Jan + 1 month`), freeze on the last day of a membership, a payment made after midnight IST, and a backdated renewal. Tasks 1 and 5.
3. **Concurrent money writes:** two simultaneous payments must not both clear the same balance; two simultaneous sales must not reuse a receipt or invoice number. Task 5.
4. **Permission boundaries:** front desk cannot discount without `payments:discount`, cannot edit a recorded payment, cannot change plan prices, and cannot refund or write off. A trainer sees only assigned members; cross-branch reads are 404. Tasks 1, 3, and 5.
5. **Stale cache:** a client stored as `active` with no current subscription must not count as active on the dashboard; cancelling or expiring a subscription must recalculate the member immediately. Tasks 5 and 8.

---

## Task 1: Shared date/audit helpers, permissions, and the members API

**Files:**
- Create: `api/src/common/dates.ts`
- Create: `api/src/common/audit.ts`
- Create: `api/src/members/members.module.ts`
- Create: `api/src/members/members.controller.ts`
- Create: `api/src/members/members.service.ts`
- Create: `api/src/members/members.serializer.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/auth/permissions.ts`
- Create: `api/test/helpers/auth.ts`
- Create: `api/test/members.e2e-spec.ts`
- Create: `api/test/dates.spec.ts`

**Interfaces:**
- Produces: `todayISO(now?: Date): string`, `addDays(iso: string, days: number): string`, `addMonths(iso: string, months: number): string`, `planEndDate(startDate: string, value: number, unit: string): string`, `daysBetween(from: string, to: string): number`, `dateOnly(iso: string): Date`, `isoDate(value: Date): string` in `api/src/common/dates.ts`. Copy the arithmetic from `backend/src/lib/dates.js`; keep the `Asia/Kolkata` formatter and the month-end clamp.
- Produces: `writeAudit(tx: Prisma.TransactionClient, input: { branchId: number | null; userId: number | null; action: string; entity?: string; entityId?: number; details?: Record<string, unknown> }): Promise<void>` in `api/src/common/audit.ts`.
- Produces: `MembersService` with:
  - `lookups(user: SessionUser): Promise<{ users: UserLookup[]; trainers: UserLookup[]; plans: PlanJson[]; services: ServiceJson[] }>`
  - `list(user, query: { q?: string; status?: string; page: number; limit: number }): Promise<{ rows: MemberJson[]; total: number; page: number; limit: number }>`
  - `detail(user, id: number): Promise<{ member: MemberJson; subscriptions: SubscriptionJson[] }>`
  - `create(user, input: CreateMemberInput): Promise<MemberJson>`
  - `update(user, id: number, input: UpdateMemberInput): Promise<MemberJson>`
  - `birthdays(user, month: string): Promise<{ month: string; rows: MemberJson[] }>`
- Produces: `MemberJson` — every `Client` scalar field mapped to snake_case, plus `trainer_name`, `membership_end` (latest subscription end date), `membership_status`, `trainer: { id, name, phone } | null`, `rep: { id, name } | null`, and `emergency: { name, phone, email, relationship } | null`.
- Produces: `api/test/helpers/auth.ts`:
  - `createUser(prisma, { branchId, role, email, name?, permissionsJson? }): Promise<User>`
  - `loginAgent(app, email, password?): Promise<{ agent: request.SuperAgentTest; csrfToken: string }>` — GET `/api/v1/auth/me`, then POST `/api/v1/auth/login` with the returned token. Default password `admin123`.
- Consumes: `PrismaService`, `SessionGuard`, `PermissionGuard`, `CsrfGuard`, `resolveBranchId`, `can`.

**Routes:**
- `GET /api/v1/lookups` → `{ users, trainers, plans, services }`
- `GET /api/v1/members?q=&status=&page=&limit=` → `{ rows, total, page, limit }`
- `GET /api/v1/members/birthdays?month=MM` → `{ month, rows }`
- `GET /api/v1/members/:id` → `{ member, subscriptions }`
- `POST /api/v1/members` → `{ member }` (201)
- `PATCH /api/v1/members/:id` → `{ member }`

Read routes require `members:read`; writes require `members:write`. Declare `birthdays` before `:id` in the controller. Use `@UseGuards(SessionGuard, PermissionGuard)` at controller level and `@UseGuards(CsrfGuard)` on `POST`/`PATCH`.

**Member rules:**
- Normalize phone to digits only, keep the last 15. First name and phone are required. Email empty string becomes `null`.
- Duplicate phone in the same branch (excluding deleted) returns HTTP 409 `DUPLICATE_PHONE` with `fields: { existingId: String(existing.id) }`.
- Create inside a transaction: insert with a temporary unique code, then set `code = \`YDL-${100000000 + id}\``, write `source_promo` default `"Unknown"`, `status = "enquiry"`, and audit `client.create`.
- Update only supplied fields; `firstName` and `phone` cannot be cleared. Upsert one emergency contact. Audit `client.update`.
- `list` orders by `created_at desc, id desc`; search matches first name, last name, phone, code, or email. Filter by exact `status`.
- Trainer scope: when `user.role === "trainer"` add `assignedTrainerId: user.id` to every list/detail query. For trainer roles, `lookups.trainers` still lists active trainers in the branch; do not expose other members.
- Lookups only return active users, active trainers, active plans ordered by `sequence, id`, and active services for the branch or global (`branchId = null`).
- Add `"members:read"` to the trainer defaults in `api/src/auth/permissions.ts`.

- [ ] **Step 1: Write the failing date tests**

```ts
// api/test/dates.spec.ts
import { describe, expect, it } from "vitest";
import { planEndDate, todayISO } from "../src/common/dates.js";

describe("dates", () => {
  it("uses the Asia/Kolkata calendar day", () => {
    expect(todayISO(new Date("2026-11-08T19:00:00.000Z"))).toBe("2026-11-09");
  });
  it("clamps month-end tenure before subtracting a day", () => {
    expect(planEndDate("2026-11-05", 1, "months")).toBe("2026-12-04");
    expect(planEndDate("2026-01-31", 1, "months")).toBe("2026-02-27");
    expect(planEndDate("2026-02-28", 1, "months")).toBe("2026-03-27");
  });
  it("supports day and year tenure", () => {
    expect(planEndDate("2026-11-05", 1, "days")).toBe("2026-11-05");
    expect(planEndDate("2026-11-05", 1, "years")).toBe("2027-11-04");
  });
});
```

- [ ] **Step 2: Run the date test and watch it fail**

Run: `npm test -- dates.spec`
Expected: FAIL because `src/common/dates.js` does not exist.

- [ ] **Step 3: Implement the date and audit helpers**

Copy the arithmetic from `backend/src/lib/dates.js`. `writeAudit` creates one `auditLog` row with `detailsJson` defaulting to `{}`.

- [ ] **Step 4: Write the failing members API tests**

```ts
// api/test/members.e2e-spec.ts
describe("members", () => {
  it("creates an enquiry member with a generated code", async () => {
    const res = await owner.post("/api/v1/members").set("x-csrf-token", csrf).send({
      firstName: "Test", lastName: "Member", phone: "9876543210", email: "test@example.com"
    }).expect(201);
    expect(res.body.member.code).toMatch(/^YDL-\d+$/);
    expect(res.body.member.status).toBe("enquiry");
    expect(res.body.member.phone).toBe("9876543210");
  });

  it("rejects unknown fields and missing required values", async () => {
    await owner.post("/api/v1/members").set("x-csrf-token", csrf)
      .send({ firstName: "Test", phone: "9876543210", branchId: 2 }).expect(400);
    const missing = await owner.post("/api/v1/members").set("x-csrf-token", csrf)
      .send({ phone: "9876543211" }).expect(400);
    expect(missing.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("returns 409 DUPLICATE_PHONE with the existing member id", async () => {
    const first = await owner.post("/api/v1/members").set("x-csrf-token", csrf)
      .send({ firstName: "Test", phone: "9876543210" }).expect(201);
    const duplicate = await owner.post("/api/v1/members").set("x-csrf-token", csrf)
      .send({ firstName: "Again", phone: "9876543210" }).expect(409);
    expect(duplicate.body.error.code).toBe("DUPLICATE_PHONE");
    expect(duplicate.body.error.fields.existingId).toBe(String(first.body.member.id));
  });

  it("lists only the session branch and filters by search and status", async () => { /* assert total and rows */ });
  it("returns member detail with subscriptions and balances", async () => { /* assert plan_name, paid_paise, balance_paise */ });
  it("updates contact and emergency fields without clearing omitted values", async () => { /* PATCH email only; first_name stays */ });
  it("limits a trainer to assigned members", async () => {
    // assigned trainer gets 200 + total 1; another trainer gets 200 + total 0; detail of the other member is 404
  });
  it("returns 404 for another branch's member", async () => { /* branch B user reading branch A member */ });
  it("lists birthdays for the requested month", async () => { /* two DOBs, month=03 returns only March */ });
  it("returns active plans, services and trainers in lookups", async () => { /* inactive plan/service absent */ });
});
```

- [ ] **Step 5: Run the members tests and watch them fail**

Run: `npm test -- members.e2e-spec`
Expected: FAIL with 404 for `/api/v1/members` and `/api/v1/lookups`.

- [ ] **Step 6: Implement the members module**

Add `MembersModule` to `AppModule`. Implement the service with Prisma `findMany`/`findFirst` and a serializer. Use `dateOnly`/`isoDate` for `dob` and subscription dates. Use `$queryRaw` for birthdays:

```sql
SELECT id FROM clients
WHERE branch_id = $1 AND dob IS NOT NULL AND EXTRACT(MONTH FROM dob) = $2
ORDER BY EXTRACT(DAY FROM dob), first_name
```

- [ ] **Step 7: Run the members and date tests**

Run: `npm test -- members.e2e-spec dates.spec`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add api/src/common api/src/members api/src/app.module.ts api/src/auth/permissions.ts api/test/helpers/auth.ts api/test/members.e2e-spec.ts api/test/dates.spec.ts
git commit -m "feat(api): add the member directory, lookups and shared date helpers"
```

---

## Task 2: Member list, profile, create, edit, and birthdays screens

**Files:**
- Modify: `frontend/src/app/(app)/members/page.tsx`
- Modify: `frontend/src/app/(app)/members/new/page.tsx`
- Modify: `frontend/src/app/(app)/members/[id]/page.tsx`
- Create: `frontend/src/app/(app)/members/[id]/edit/page.tsx`
- Modify: `frontend/src/app/(app)/members/birthdays/page.tsx`
- Modify: `frontend/src/components/members/member-form.tsx`
- Modify: `frontend/src/lib/schemas.ts`
- Modify: `frontend/src/lib/types.ts` (only if a field used by the new pages is missing)

**Interfaces:**
- Consumes: `GET /lookups`, `GET /members`, `GET /members/:id`, `POST /members`, `PATCH /members/:id`, `GET /members/birthdays`.
- Produces: `MemberForm({ lookups, member }: { lookups: LookupsResponse; member?: Member })`. When `member` is present, the form PATCHes `/members/:id`; otherwise it POSTs `/members`.
- Produces: `/members` server page passing `initialData` to `MembersTable`; `/members/[id]` server page passing `MemberDetailResponse` to the existing layout; `/members/[id]/edit` server page; `/members/birthdays` server page with a month `<select>`.

- [ ] **Step 1: Write the page contracts**

`/members/page.tsx`:

```tsx
export default async function MembersPage() {
  const initialData = await apiGetServer<MembersResponse>("/members?page=1&limit=25");
  return <MembersTable initialData={initialData} />;
}
```

`/members/birthdays/page.tsx` receives `searchParams: Promise<{ month?: string }>`, defaults to the current Kolkata month, fetches `/members/birthdays?month=${month}`, renders a native `<form method="get">` month selector, a table of name/phone/DOB, and links to `/members/[id]`.

- [ ] **Step 2: Extend the member schema and form for edit**

Add to `frontend/src/lib/schemas.ts`: `altPhone`, `address1`, `address2`, `city`, `state`, `pincode`, `emergencyName`, `emergencyPhone`, `emergencyEmail`, `emergencyRelationship`, `referralName`, `referralClientId` (all optional strings). Keep the existing required rules for `firstName` and `phone`.

`MemberForm` default values come from `member` when editing; `gender`, `sourcePromo`, and `assignedTrainerId` map from the API shape. Add a second card "Contact and emergency" with the new fields. On success: invalidate `members` and `dashboard`, toast, then `router.push(`/members/${member.id}`)` and `router.refresh()`.

- [ ] **Step 3: Build the edit page**

```tsx
const { id } = await params;
const [{ member }, lookups] = await Promise.all([
  apiGetServer<MemberDetailResponse>(`/members/${id}`),
  apiGetServer<LookupsResponse>("/lookups")
]);
return <MemberForm lookups={lookups} member={member} />;
```

- [ ] **Step 4: Add an Edit button and fresh data to the profile page**

Add an `Edit` link to `/members/[id]/edit`. Keep the existing contact/membership/emergency cards and subscriptions table. Add a "New member" link and a "Back to members" link. Do not remove the existing fields the page already renders.

- [ ] **Step 5: Verify**

Run:
```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```
Expected: all pass.

- [ ] **Step 6: Manual smoke check**

Start Postgres/Redis, the API on `3002`, and Next on `3101`. Sign in as `admin@ydl.local` / `admin123`. Open `/members`, create a member, open the profile, edit the email, open `/members/birthdays`, and change the month. Expected: list refreshes, profile shows the saved email, birthdays filter changes.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/app/\(app\)/members frontend/src/components/members/member-form.tsx frontend/src/lib/schemas.ts frontend/src/lib/types.ts
git commit -m "feat(web): restore member list, profile, edit and birthday screens"
```

---

## Task 3: Member medical records, documents, and referrals

**Files:**
- Modify: `api/src/members/members.module.ts`
- Modify: `api/src/members/members.controller.ts`
- Modify: `api/src/members/members.service.ts`
- Modify: `api/src/config/env.ts` (add `UPLOAD_DIR`)
- Create: `api/test/member-records.e2e-spec.ts`
- Create: `frontend/src/components/members/medical-card.tsx`
- Create: `frontend/src/components/members/documents-card.tsx`
- Modify: `frontend/src/app/(app)/members/[id]/page.tsx`
- Modify: `frontend/src/lib/api.ts` (add `apiUpload`)
- Modify: `frontend/src/lib/types.ts`

**Interfaces:**
- Produces: `MembersService.medical(user, id): Promise<{ questions: Array<{ key: string; label: string }>; answers: Record<string, boolean>; notes: string | null }>`
- Produces: `MembersService.saveMedical(user, id, input: { answers: Record<string, boolean>; notes?: string | null }): Promise<same>`
- Produces: `MembersService.documents(user, id): Promise<{ rows: DocumentJson[] }>`
- Produces: `MembersService.addDocument(user, id, file: { originalname: string; mimetype: string; size: number; buffer: Buffer }, name?: string): Promise<DocumentJson>`
- Produces: `MembersService.documentFile(user, id, documentId): Promise<{ document: DocumentJson; absolutePath: string }>`
- Produces: `MembersService.deleteDocument(user, id, documentId): Promise<void>`
- Produces: `MembersService.referrals(user, query: { q?: string }): Promise<{ rows: MemberJson[] }>`
- Consumes: `UPLOAD_DIR` from `loadEnv()`; default `../uploads` when unset.
- Produces: `apiUpload<T>(path: string, { file, fields, csrfToken }: { file: File; fields?: Record<string, string>; csrfToken: string }): Promise<T>` in `frontend/src/lib/api.ts`.

**Routes:**
- `GET /api/v1/members/:id/medical` → `{ questions, answers, notes }`
- `PUT /api/v1/members/:id/medical` → same (CSRF)
- `GET /api/v1/members/:id/documents` → `{ rows }`
- `POST /api/v1/members/:id/documents` (multipart field `file`, optional `name`) → `{ document }` (201)
- `GET /api/v1/members/:id/documents/:documentId/download` → file stream
- `DELETE /api/v1/members/:id/documents/:documentId` → 204
- `GET /api/v1/members/referrals?q=` → `{ rows }`

All routes require `members:read`; upload/delete require `members:write` plus CSRF. Declare `referrals` before `:id`.

**Rules:**
- The 12 medical question keys and labels are fixed: `heart`, `diabetes`, `chest_pain`, `faintness`, `back_joint`, `asthma`, `medication`, `surgery`, `injury`, `pregnancy`, `allergies`, `none`. `saveMedical` upserts one row per supplied key and deletes rows for keys not supplied; unknown keys are rejected by Zod.
- Uploads: allow `image/jpeg`, `image/png`, `image/webp`, `application/pdf`; maximum 5 MB. Write to `UPLOAD_DIR/members/<clientId>/<uuid><ext>` with `fs.promises`. Store the relative key in `documents.storage_key`; leave `path` null. Missing files return 404.
- Download streams the stored file with `Content-Disposition: attachment` and the original name. Never serve `UPLOAD_DIR` through Next or a static route.
- Delete removes the row and the file; a missing file does not fail the delete.
- Referrals list returns members where `referralClientId`, `referralUserId`, or `referralName` is set, plus `referrer: { id, code, name } | null` in `MemberJson`.
- Audit `client.medical`, `client.document.add`, `client.document.delete`.

- [ ] **Step 1: Write the failing record tests**

```ts
it("saves the fixed medical questions and clears omitted answers", async () => { /* PUT heart+none, then PUT diabetes only; heart absent */ });
it("rejects unknown medical keys", async () => { /* expect 400 VALIDATION_FAILED */ });
it("uploads a PDF and downloads it with the original name", async () => {
  const res = await owner.post(`/api/v1/members/${memberId}/documents`)
    .set("x-csrf-token", csrf)
    .attach("file", Buffer.from("%PDF-1.4 test"), { filename: "scan.pdf", contentType: "application/pdf" })
    .expect(201);
  expect(res.body.document.storage_key).toMatch(/^members\/\d+\/[0-9a-f-]+\.pdf$/);
  const download = await owner.get(`/api/v1/members/${memberId}/documents/${res.body.document.id}/download`).expect(200);
  expect(download.headers["content-disposition"]).toContain("scan.pdf");
});
it("rejects an unsupported upload type and an oversize file", async () => { /* expect 400 */ });
it("does not let a trainer upload to an unassigned member", async () => { /* expect 404 */ });
it("lists referred members with the referrer", async () => { /* assert referrer.code */ });
```

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npm test -- member-records.e2e-spec`
Expected: FAIL with 404 for the new routes.

- [ ] **Step 3: Implement the API**

Add `UPLOAD_DIR: z.string().default("../uploads")` to `api/src/config/env.ts`. Use Nest's `FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 }, fileFilter })` with the buffer available on `@UploadedFile()`. Type the file as `{ originalname: string; mimetype: string; size: number; buffer: Buffer }`; do not add `@types/multer`.

- [ ] **Step 4: Build the profile cards**

`MedicalCard` receives `{ memberId, initial }`, renders labelled checkboxes for the 12 questions and a notes textarea, and PUTs the form. `DocumentsCard` receives `{ memberId, rows }`, renders a file input, calls `apiUpload`, lists name/date/download link, and deletes with confirmation. Add both to the profile page under the existing cards, plus a "Referred by" row on the membership card and a link to the referrals page.

- [ ] **Step 5: Add the referrals page**

Create `frontend/src/app/(app)/members/referrals/page.tsx` that server-fetches `/members/referrals` and renders a table (member, phone, referrer, referral name). Link it from `/members`.

- [ ] **Step 6: Run the tests and frontend checks**

```bash
npm test -- member-records.e2e-spec
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

- [ ] **Step 7: Commit**

```bash
git add api/src/members api/src/config/env.ts api/test/member-records.e2e-spec.ts frontend/src/components/members frontend/src/app/\(app\)/members frontend/src/lib/api.ts frontend/src/lib/types.ts
git commit -m "feat: add member medical records, documents and referrals"
```

---

## Task 4: Billing catalog, settings, numbering, and the permission matrix

**Files:**
- Create: `api/src/billing/billing.module.ts`
- Create: `api/src/billing/billing.serializer.ts`
- Create: `api/src/billing/catalog.controller.ts`
- Create: `api/src/billing/catalog.service.ts`
- Create: `api/src/billing/billing-settings.controller.ts`
- Create: `api/src/billing/billing-settings.service.ts`
- Create: `api/src/billing/numbering.service.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/auth/permissions.ts`
- Create: `api/test/permissions.spec.ts`
- Create: `api/test/billing-catalog.e2e-spec.ts`

**Interfaces:**
- Produces: `CatalogService`:
  - `listPlans(user): Promise<{ rows: PlanJson[] }>` (includes `subscriber_count`)
  - `createPlan(user, input: PlanInput): Promise<PlanJson>`
  - `updatePlan(user, id: number, input: PlanInput): Promise<PlanJson>`
  - `togglePlan(user, id: number): Promise<PlanJson>`
  - `listServices(user): Promise<{ rows: ServiceJson[] }>`
  - `createService(user, input: { name: string; category?: string | null }): Promise<ServiceJson>`
  - `updateService(user, id: number, input: { name: string; category?: string | null }): Promise<ServiceJson>`
  - `toggleService(user, id: number): Promise<ServiceJson>`
  - `listCoupons(user): Promise<{ rows: CouponJson[] }>`
  - `createCoupon(user, input: CouponInput): Promise<CouponJson>`
  - `updateCoupon(user, id: number, input: CouponInput): Promise<CouponJson>`
  - `toggleCoupon(user, id: number): Promise<CouponJson>`
  - `resolveCoupon(tx: Prisma.TransactionClient, branchId: number, code: string, billPaise: number, onDate: string): Promise<{ coupon: CouponJson | null; discountPaise: number }>` (no `user`; used by the ledger)
  - `listCombos(user): Promise<{ rows: ComboJson[] }>`
  - `createCombo(user, input: { name: string; pricePaise: number; validFrom?: string; validTo?: string; planIds: number[] }): Promise<ComboJson>`
- Produces: `BillingSettingsService`:
  - `get(user): Promise<{ cgst_rate: number; sgst_rate: number; expiring_days: number; freeze_max_days: number; receipt_prefix: string; invoice_prefix: string; next_receipt_no: string; next_invoice_no: string }>`
  - `update(user, input: { cgstRate: number; sgstRate: number; expiringDays: number; freezeMaxDays: number; receiptPrefix: string; invoicePrefix: string }): Promise<same>`
- Produces: `NumberingService`:
  - `nextReceiptNo(tx: Prisma.TransactionClient): Promise<string>`
  - `nextInvoiceNo(tx: Prisma.TransactionClient): Promise<string>`
  - `peek(branchId: number): Promise<{ next_receipt_no: string; next_invoice_no: string }>`
- Produces: `PlanJson`, `ServiceJson`, `CouponJson`, `ComboJson` from `billing.serializer.ts` using snake_case legacy field names. Plan JSON includes `trainer_ids`, `subscriber_count`, and every `MembershipPlan` scalar. Combo JSON includes `plan_names` and `plan_ids`.
- Produces: permission defaults in `api/src/auth/permissions.ts`:
  - Manager: keep `billing:*`; add `settings:write`, `payments:discount`, `payments:refund`, `payments:write-off`. Do not add `payments:edit`.
  - Front desk: keep `billing:*`, `members:*`, `enquiries:*`, `attendance:*`, `appointments:*`, `tasks:*`, `notifications:*`; remove `payments:*`.
  - Owner stays `*`. Trainer stays as is plus `members:read` from Task 1.

**Routes:**
- `GET /api/v1/plans`, `POST /api/v1/plans`, `PATCH /api/v1/plans/:id`, `POST /api/v1/plans/:id/toggle`
- `GET /api/v1/services`, `POST /api/v1/services`, `PATCH /api/v1/services/:id`, `POST /api/v1/services/:id/toggle`
- `GET /api/v1/coupons`, `POST /api/v1/coupons`, `PATCH /api/v1/coupons/:id`, `POST /api/v1/coupons/:id/toggle`
- `POST /api/v1/coupons/preview` → `{ code, discount_paise }`
- `GET /api/v1/combos`, `POST /api/v1/combos`
- `GET /api/v1/billing/settings`, `PATCH /api/v1/billing/settings`

Reads require `billing:read`; plan/service/coupon/combo/settings writes require `settings:write`; coupon preview requires `billing:read`. All mutations require CSRF.

**Rules:**
- Plan input: `name` required; `tenureValue >= 1`, `tenureUnit` in `days|months|years`; all prices integer paise ≥ 0; `discountPricePaise` defaults to `pricePaise`; `totalPricePaise = max(0, discountPricePaise - planDiscountPaise)`; `trainerIds` replaces `plan_trainers`; `sequence` orders the list. Toggling flips `active`.
- Services are branch records; reads return active and inactive for management, ordered by name.
- Coupon codes are uppercase, unique globally in the schema; for this branch, `createCoupon` catches a unique conflict and returns 409 `COUPON_EXISTS`. `resolveCoupon` matches uppercased code in the branch, checks `active`, `validFrom`, `validTo`, `minAmountPaise`, `usageLimit`, then computes percent (`Math.round(bill * value / 100)`) or amount, clamped to `[0, billPaise]`.
- Billing settings are stored in `settings` rows for the branch: `cgst_rate`, `sgst_rate`, `expiring_days`, `freeze_max_days`, `receipt_prefix`, `invoice_prefix`. Defaults: `0`, `0`, `7`, `30`, `RCPT`, `INV`. Prefixes are `[A-Za-z0-9_-]{1,12}`; strip a trailing `-` when composing numbers.
- Numbering: inside the caller's transaction, run `SELECT pg_advisory_xact_lock(hashtext('receipt_no'))` (and `invoice_no`), then `SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_no FROM '(\d+)$') AS BIGINT)), 0) FROM payments WHERE receipt_no LIKE $1`, where `$1 = '<prefix>-%'`. Compose `${prefix}-${String(max + 1).padStart(6, "0")}`. The advisory locks serialize concurrent allocation; the unique constraint on `receipt_no` is the backstop.
- Audit every write.

- [ ] **Step 1: Write the failing permission matrix test**

```ts
// api/test/permissions.spec.ts
describe("permission defaults", () => {
  it("lets front desk sell and adjust but not manage money or settings", () => {
    const desk = { role: "front_desk", permissionsJson: {} } as SessionUser;
    expect(can(desk, "billing:sell")).toBe(true);
    expect(can(desk, "billing:adjust")).toBe(true);
    expect(can(desk, "settings:write")).toBe(false);
    expect(can(desk, "payments:edit")).toBe(false);
    expect(can(desk, "payments:discount")).toBe(false);
    expect(can(desk, "payments:refund")).toBe(false);
    expect(can(desk, "payments:write-off")).toBe(false);
  });
  it("lets a manager refund and write off but not edit a recorded payment", () => {
    const manager = { role: "manager", permissionsJson: {} } as SessionUser;
    expect(can(manager, "settings:write")).toBe(true);
    expect(can(manager, "payments:refund")).toBe(true);
    expect(can(manager, "payments:write-off")).toBe(true);
    expect(can(manager, "payments:edit")).toBe(false);
  });
  it("scopes trainers to member reads", () => {
    const trainer = { role: "trainer", permissionsJson: {} } as SessionUser;
    expect(can(trainer, "members:read")).toBe(true);
    expect(can(trainer, "billing:read")).toBe(false);
  });
});
```

- [ ] **Step 2: Write the failing catalog and numbering tests**

```ts
it("creates a plan with trainers and updates it", async () => { /* POST /plans, assert trainer_ids, PATCH price, assert total_price_paise */ });
it("lets front desk read plans but not change prices", async () => { /* GET 200; PATCH 403 PERMISSION_DENIED */ });
it("updates prefixes and rates", async () => { /* PATCH settings, GET reflects values */ });
it("continues numbering from the highest existing suffix", async () => {
  await prisma.payment.create({ data: { branchId, receiptNo: "RCPT-000041", invoiceNo: "INV-000009", clientId, amountPaise: 100, totalPaise: 100, paidAt: new Date("2026-01-01") } });
  const peeked = await owner.get("/api/v1/billing/settings").expect(200);
  expect(peeked.body.next_receipt_no).toBe("RCPT-000042");
  expect(peeked.body.next_invoice_no).toBe("INV-000010");
});
it("resolves percent and amount coupons with validity and usage limits", async () => { /* preview 10% of 200000 = 20000; expired = 400 COUPON_INVALID; usage exhausted = 400 */ });
it("creates a combo with plan items", async () => { /* POST /combos, assert plan_names */ });
```

- [ ] **Step 3: Run the tests and watch them fail**

Run: `npm test -- permissions.spec billing-catalog.e2e-spec`
Expected: FAIL on missing permissions and 404 routes.

- [ ] **Step 4: Implement the catalog, settings, and numbering services**

Use `$transaction` for plan + trainers replacement and combo + items. Use `settings.upsert` on `{ branchId_key: { branchId, key } }`. `peek` opens its own transaction only to call the numbering methods and roll back; simpler: compute the max with a read outside a lock for display (the authoritative allocation happens inside the sale). Do not expose the advisory lock in `peek`.

- [ ] **Step 5: Run the tests**

Run: `npm test -- permissions.spec billing-catalog.e2e-spec`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add api/src/billing api/src/app.module.ts api/src/auth/permissions.ts api/test/permissions.spec.ts api/test/billing-catalog.e2e-spec.ts
git commit -m "feat(api): add billing catalog, settings, numbering and granular permissions"
```

---

## Task 5: Billing ledger and subscription lifecycle API

**Files:**
- Create: `api/src/billing/billing.service.ts`
- Create: `api/src/billing/subscriptions.controller.ts`
- Create: `api/src/billing/payments.controller.ts`
- Create: `api/src/billing/receipts.controller.ts`
- Modify: `api/src/billing/billing.module.ts`
- Modify: `api/src/billing/billing.serializer.ts`
- Create: `api/test/billing.e2e-spec.ts`

**Interfaces:**
- Produces: `BillingService`:
  - `sell(user, input: SaleInput): Promise<SaleJson>`
  - `addPayment(user, subscriptionId: number, input: PaymentInput): Promise<PaymentJson>`
  - `renew(user, subscriptionId: number, input: RenewInput): Promise<SaleJson>`
  - `freeze(user, subscriptionId: number, input: FreezeInput): Promise<SubscriptionJson>`
  - `extend(user, subscriptionId: number, input: ExtendInput): Promise<SubscriptionJson>`
  - `cancel(user, subscriptionId: number, input: CancelInput): Promise<SubscriptionJson>`
  - `transfer(user, subscriptionId: number, input: TransferInput): Promise<SubscriptionJson>`
  - `changePlan(user, subscriptionId: number, input: ChangePlanInput): Promise<SubscriptionJson>`
  - `listSubscriptions(user, query: { q?: string; status?: string; planId?: number; page: number; limit: number }): Promise<{ rows: SubscriptionJson[]; total: number; page: number; limit: number }>`
  - `listPayments(user, query: { q?: string; from?: string; to?: string; mode?: string; status?: string; planId?: number; page: number; limit: number }): Promise<{ rows: PaymentJson[]; total: number; page: number; limit: number; summary: { total_paise: number; paid_paise: number; cancelled_paise: number; balance_paise: number }; mode_totals: Array<{ mode: string; total_paise: number }> }>`
  - `dues(user, query: { q?: string; page: number; limit: number }): Promise<{ rows: SubscriptionJson[]; total: number; page: number; limit: number; total_paise: number }>`
  - `receipt(user, paymentId: number): Promise<{ payment: PaymentJson; subscription: SubscriptionJson; client: MemberJson; branch: BranchJson; payments: PaymentJson[] }>`
  - `editPayment(user, paymentId: number, input: { amountPaise: number; mode?: string; paidAt?: string; status?: "paid" | "cancelled"; notes?: string | null }): Promise<PaymentJson>`
  - `writeOff(user, input: { subscriptionId?: number; clientId?: number; amountPaise: number; reason?: string; date?: string }): Promise<WriteOffJson>`
- Produces: `SaleInput` (all `*Paise` fields are integer paise):

```ts
type SaleInput = {
  clientId: number; planId: number; trainerId?: number | null;
  startDate?: string; endDate?: string;
  basePricePaise?: number; sellingPricePaise?: number; discountPaise?: number;
  couponCode?: string; cgstPaise?: number; sgstPaise?: number;
  receivedAmountPaise?: number; paymentMode?: string;
  invoiceDate?: string; nextDueDate?: string | null; notes?: string | null;
  batchId?: number | null; previousSubscriptionId?: number | null;
};
type PaymentInput = { amountPaise: number; mode?: string; paidAt?: string; notes?: string | null; nextDueDate?: string | null };
type FreezeInput = { fromDate: string; toDate: string; feePaise?: number; reason?: string | null };
type ExtendInput = { days: number; amountPaise?: number; feePaise?: number; reason?: string | null };
type CancelInput = { fromDate?: string; refundPaise?: number; feePaise?: number; reason?: string | null };
type TransferInput = { toClientId: number; amountPaise?: number; feePaise?: number; reason?: string | null };
type ChangePlanInput = { newPlanId: number; type: "upgrade" | "downgrade"; amountPaise?: number; feePaise?: number; endDate?: string; reason?: string | null };
```

- Produces JSON shapes (legacy-compatible snake_case). `SubscriptionJson` includes every `Subscription` scalar plus `plan_name`, `trainer_name`, `coupon_code`, `paid_paise`, `written_off_paise`, `balance_paise`. `PaymentJson` includes every `Payment` scalar. `SaleJson` is `{ subscription, payment, client }`.

**Routes:**
- `GET /api/v1/subscriptions`, `POST /api/v1/subscriptions`
- `POST /api/v1/subscriptions/:id/payments`
- `POST /api/v1/subscriptions/:id/renew`
- `POST /api/v1/subscriptions/:id/freeze`
- `POST /api/v1/subscriptions/:id/extend`
- `POST /api/v1/subscriptions/:id/cancel`
- `POST /api/v1/subscriptions/:id/transfer`
- `POST /api/v1/subscriptions/:id/change-plan`
- `GET /api/v1/payments`, `PATCH /api/v1/payments/:id`
- `GET /api/v1/receipts/:id`
- `GET /api/v1/billing/dues`
- `POST /api/v1/billing/write-offs`

Reads require `billing:read`; sale/payment/renew require `billing:sell`; freeze/extend/cancel/transfer/change-plan require `billing:adjust`; payment edit requires `payments:edit`; write-off requires `payments:write-off`. All mutations require CSRF. Inside `sell`, `cancel`, `addPayment`, and `changePlan`, call `can(user, "payments:discount")` when a manual discount or coupon discount is applied, and `can(user, "payments:refund")` when `refundPaise > 0`; throw `ApiError(403, "PERMISSION_DENIED", ...)`.

**Ledger rules (exact):**
- `total = max(0, selling + cgst + sgst - discount - couponDiscount)`. `selling` defaults to `plan.discountPricePaise || plan.pricePaise`; `base` defaults to `plan.pricePaise`. If `cgstPaise`/`sgstPaise` are omitted, compute `Math.round(selling * cgst_rate / 100)` and `Math.round(selling * sgst_rate / 100)` from settings. If supplied, use them.
- `received` defaults to `total`; reject `< 0` or `> total` with `RECEIVED_AMOUNT_INVALID`.
- Subscription insert: status `active`, payment status `paid` when `received >= total` else `pending`, code `SUB-${100000000 + id}`, `endDate` from `planEndDate`. Payment insert: `receiptNo` and `invoiceNo` from `NumberingService`, `amountPaise = received`, `totalPaise = total`, `status = paid` when `received >= total` else `pending`, `paidAt = invoiceDate ?? startDate`, `nextDueDate = supplied ?? (received < total ? addDays(startDate, 7) : null)`.
- Coupon: increment `used_count` in the same transaction.
- Balance: `max(0, total - SUM(payments.amountPaise WHERE status != 'cancelled') - SUM(write_offs.amountPaise))`.
- `addPayment`: lock the subscription row with `SELECT id FROM subscriptions WHERE id = $1 FOR UPDATE` before reading the balance; reject `amount <= 0` and `amount > balance`. Insert a `paid` payment, set subscription `payment_status` to `paid` when the new balance is 0 else `partial`.
- `renew`: validate the previous subscription belongs to the same client and branch; call the sale path with `previousSubscriptionId`. The old subscription keeps its dates and status.
- `freeze`: only `active`; dates required; `days = daysBetween(from, to) + 1`; if `plan.freezeDays > 0` and `freezeDaysUsed + days > plan.freezeDays`, reject with `FREEZE_LIMIT_EXCEEDED`; set status `frozen` and `endDate = addDays(endDate, days)`; insert a `freeze` event with from/to/days/fee/reason.
- `extend`: reject cancelled; `days > 0`; set `endDate = addDays(endDate, days)`, status `active`; insert an `extend` event with the old and new date, amount, fee, reason.
- `cancel`: idempotent; set status `cancelled`; insert a `cancel` event with the refund and fee; do not create a ledger payment (refunds are manual in Phase 1).
- `transfer`: target must exist in the same branch and differ from the current client; move `clientId`; insert a `transfer` event with `newClientId`; recalculate both clients.
- `changePlan`: target plan in the same branch; `total_amount_paise += difference`; insert `upgrade`/`downgrade` event with `newPlanId`; keep the payment status derived from the new balance.
- After every write call `recalculateClientStatus(tx, clientId, today)`:
  - Mark `active` subscriptions with `end_date < today` as `expired`.
  - If any current `frozen` (end ≥ today), client status `frozen`; else if any current `active|trial`, `active`; else `inactive`.
  - Update `clients.status`.
- Audit every mutation: `subscription.create`, `payment.create`, `subscription.renew`, `subscription.freeze`, `subscription.extend`, `subscription.cancel`, `subscription.transfer`, `subscription.upgrade|downgrade`, `payment.edit`, `write_off.create`.

**Payment edit rules:** only `payments:edit`. Amount must be between 0 and `payment.totalPaise`. Allowed statuses `paid|cancelled`. Update the row, recalculate the subscription payment status and the client status, and audit. Do not allow changing `receipt_no`, `invoice_no`, or `subscription_id`.

**Receipt rules:** resolve the payment in the session branch; return the payment, its subscription (with plan name, terms, coupon code), the client, the branch (name/address/phone/email/gst_no), and all non-cancelled payments for the subscription ordered by id. `balance_paise` uses the balance formula above.

- [ ] **Step 1: Write the failing sale tests**

```ts
it("sells a plan and creates a receipt with the expected totals", async () => {
  const res = await desk.post("/api/v1/subscriptions").set("x-csrf-token", csrf).send({
    clientId, planId, startDate: "2026-11-05", sellingPricePaise: 200000,
    receivedAmountPaise: 100000, paymentMode: "Cash"
  }).expect(201);
  expect(res.body.subscription.status).toBe("active");
  expect(res.body.subscription.end_date).toBe("2026-12-04");
  expect(res.body.subscription.total_amount_paise).toBe(200000);
  expect(res.body.subscription.paid_paise).toBe(100000);
  expect(res.body.subscription.balance_paise).toBe(100000);
  expect(res.body.payment.receipt_no).toMatch(/^RCPT-\d{6}$/);
  expect(res.body.payment.status).toBe("pending");
  expect(res.body.client.status).toBe("active");
});
it("defaults tax from settings and accepts an explicit override", async () => { /* cgst_rate=9 => 18000; explicit cgstPaise=1 wins */ });
it("rejects received amounts outside the bill", async () => { /* over total and below zero => 400 RECEIVED_AMOUNT_INVALID */ });
it("applies a coupon and increments its used count", async () => { /* 10% off, used_count 1, total 180000 */ });
it("sells a zero-price trial and records a zero-rupee receipt", async () => { /* plan price 0, total 0, payment status paid */ });
```

- [ ] **Step 2: Write the failing lifecycle and concurrency tests**

```ts
it("records the remaining balance as a second payment", async () => { /* addPayment 100000 => balance 0, payment_status paid */ });
it("rejects a payment above the outstanding balance", async () => { /* 400 PAYMENT_EXCEEDS_BALANCE, count stays 1 */ });
it("serializes two concurrent full payments so one is rejected", async () => {
  const [a, b] = await Promise.all([
    desk.post(`/api/v1/subscriptions/${id}/payments`).set("x-csrf-token", csrf).send({ amountPaise: 100000 }),
    desk.post(`/api/v1/subscriptions/${id}/payments`).set("x-csrf-token", csrf).send({ amountPaise: 100000 })
  ]);
  expect([a.status, b.status].sort()).toEqual([201, 400]);
  expect(await prisma.payment.count({ where: { subscriptionId: id } })).toBe(2); // sale + one payment
});
it("allocates unique receipt and invoice numbers under concurrent sales", async () => { /* Promise.all two sales; assert distinct receipt_no and invoice_no */ });
it("freezes an active subscription and extends the end date", async () => { /* 7 days, end +7, status frozen, client frozen */ });
it("rejects a freeze over the plan limit", async () => { /* plan freezeDays 7, request 8 => 409 FREEZE_LIMIT_EXCEEDED */ });
it("extends a subscription and records the event", async () => { /* +10 days, event type extend */ });
it("cancels idempotently and recalculates the client", async () => { /* first 200, second 200, client inactive, one event */ });
it("transfers a subscription to another member", async () => { /* old client inactive, new client active */ });
it("changes the plan and adds the difference", async () => { /* total + 50000, event upgrade */ });
it("renews with previous_subscription_id and keeps the old subscription", async () => { /* new id, link, old status unchanged */ });
it("recalculates expired subscriptions by date", async () => { /* end date yesterday, next write => expired + inactive */ });
it("denies discounting to front desk without permission", async () => { /* discountPaise > 0 => 403 */ });
it("denies refunds and write-offs to front desk", async () => { /* cancel refund 403; POST write-offs 403 */ });
it("edits a payment only for the owner", async () => { /* desk 403, manager 403, owner 200; balance/status recalculated */ });
it("returns 404 for another branch's subscription", async () => { /* cross-branch GET/POST => 404 */ });
```

- [ ] **Step 3: Run the tests and watch them fail**

Run: `npm test -- billing.e2e-spec`
Expected: FAIL with 404 for the new routes.

- [ ] **Step 4: Implement the ledger**

Use one Prisma interactive transaction per mutation. For `sell`, `addPayment`, and `cancel`, take the subscription row lock (`SELECT ... FOR UPDATE`) before reading the balance. For numbering, take the advisory lock inside the same transaction. Use `writeAudit(tx, ...)` before the transaction commits.

- [ ] **Step 5: Run the ledger tests**

Run: `npm test -- billing.e2e-spec`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add api/src/billing api/test/billing.e2e-spec.ts
git commit -m "feat(api): add the billing ledger and subscription lifecycle"
```

---

## Task 6: Member billing actions and printable receipts

**Files:**
- Create: `frontend/src/components/ui/dialog.tsx`
- Create: `frontend/src/components/ui/money-input.tsx`
- Create: `frontend/src/components/billing/billing-action-dialog.tsx`
- Create: `frontend/src/components/billing/receipt-print.tsx`
- Modify: `frontend/src/app/(app)/members/[id]/page.tsx`
- Create: `frontend/src/app/(app)/billing/receipts/[id]/page.tsx`
- Modify: `frontend/src/components/app-shell.tsx`
- Modify: `frontend/src/app/globals.css`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/schemas.ts`

**Interfaces:**
- Consumes: all Task 5 routes and `GET /lookups`, `GET /billing/settings`.
- Produces: `BillingActionDialog({ member, subscriptions, lookups, settings })` with modes `sale`, `payment`, `renew`, `freeze`, `extend`, `cancel`, `transfer`, `change-plan`. Each form POSTs to its route and then invalidates `member`, `members`, `dashboard`, `subscriptions`, and `payments` queries.
- Produces: `Dialog` wrappers around `radix-ui`'s `Dialog` primitives (Root, Trigger, Portal, Overlay, Content, Title, Description, Close), matching the existing `sheet.tsx` style. Focus is trapped by radix; every dialog has a labelled title.
- Produces: `MoneyInput({ value, onChange, ... })` where `value` is paise, the visible input is rupees, and `onChange` receives integer paise.
- Produces: `/billing/receipts/[id]` server page fetching `/receipts/:id` and rendering the receipt sheet plus a `Print` button (`window.print()`).
- Consumes: `formatINR`, `formatDate`.

**UI rules:**
- The member profile gets a "Billing" card with the subscription table and a button per action: `Sell plan`, `Renew`, `Add payment`, `Freeze`, `Extend`, `Change plan`, `Cancel`, `Transfer`. Hide actions the role cannot use only as a convenience; the API remains authoritative.
- Sale form: plan select, trainer select, start date, selling price, manual discount, coupon code, CGST/SGST (pre-filled from the selected plan and settings rates), received amount, mode, notes. Default `received` to the computed total. On success, close and refresh.
- Payment form: amount, mode, paid date, notes. Freeze: from/to dates, fee, reason. Extend: days, amount, fee, reason. Cancel: from date, refund, fee, reason with a confirmation. Transfer: target member select loaded from `/members?limit=200`; change plan: new plan, upgrade/downgrade, difference amount, fee, end date, reason.
- Receipt page: branch header, receipt/invoice numbers, member details, plan period, selling price, discount, coupon, CGST/SGST, bill total, paid across receipts, balance, payment history, terms, and notes. Add `print:hidden` to the app sidebar/header and receipt actions, and `print:p-0`/`print:shadow-none` to the receipt sheet. The legacy `/static/uploads/*` path is never referenced.
- Link the receipt number on the profile to `/billing/receipts/[paymentId]`.

- [ ] **Step 1: Add the shared primitives**

Create `dialog.tsx` and `money-input.tsx`. `MoneyInput` displays `(value / 100).toFixed(2)` and parses with `Math.round(Number(raw) * 100)`; an empty field becomes 0. It must be controlled and labelled by the caller.

- [ ] **Step 2: Build the member billing panel**

Wire the dialog to the member page. Fetch `lookups` and `billing/settings` in parallel with the detail on the server. Show the current subscription balance and status in the table.

- [ ] **Step 3: Build the receipt page**

```tsx
const { id } = await params;
const receipt = await apiGetServer<ReceiptResponse>(`/receipts/${id}`);
return <ReceiptPrint receipt={receipt} />;
```

`ReceiptPrint` is a client component only because of the print button; the sheet itself can be server-rendered.

- [ ] **Step 4: Run a full manual flow**

Start the API on `3002` and Next on `3101`. As owner:
1. Open a member with no subscription, sell the Bronze plan for ₹2,000 with ₹1,000 received.
2. Open the receipt, print-preview it, and confirm the balance.
3. Add the remaining ₹1,000; confirm the balance is 0 and the member is active.
4. Renew for one month; confirm a new subscription row and a new receipt.
5. Freeze the renewed subscription for 7 days; confirm the end date moves and the member shows frozen.
6. Extend by 10 days; confirm the end date moves again.
7. Cancel the original subscription with no refund; confirm the member stays active because the renewed subscription is current.
8. Repeat as front desk: the discount field must fail with `PERMISSION_DENIED`, and the payment edit link must not be available.

- [ ] **Step 5: Verify**

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/ui/dialog.tsx frontend/src/components/ui/money-input.tsx frontend/src/components/billing frontend/src/app/\(app\)/members/\[id\]/page.tsx frontend/src/app/\(app\)/billing/receipts frontend/src/components/app-shell.tsx frontend/src/app/globals.css frontend/src/lib
git commit -m "feat(web): add member billing actions and printable receipts"
```

---

## Task 7: Memberships, payments register, dues, and billing settings screens

**Files:**
- Create: `frontend/src/app/(app)/memberships/page.tsx`
- Create: `frontend/src/app/(app)/billing/page.tsx`
- Create: `frontend/src/app/(app)/billing/dues/page.tsx`
- Create: `frontend/src/app/(app)/settings/billing/page.tsx`
- Create: `frontend/src/components/billing/plans-panel.tsx`
- Create: `frontend/src/components/billing/coupons-panel.tsx`
- Create: `frontend/src/components/billing/combos-panel.tsx`
- Create: `frontend/src/components/billing/payments-register.tsx`
- Create: `frontend/src/components/billing/dues-table.tsx`
- Create: `frontend/src/components/billing/billing-settings-form.tsx`
- Modify: `frontend/src/lib/types.ts`

**Interfaces:**
- Consumes: Task 4 catalog/settings routes and Task 5 list/dues routes.
- Produces: `/memberships` with tabs `Plans`, `Coupons`, `Combos`; `/billing` with the payments register; `/billing/dues` with outstanding balances; `/settings/billing` with tax rates, expiry/freeze days, prefixes, services, and next numbers.
- The payments register filters `q`, `from`, `to`, `mode`, `status`, and `plan`; its summary cards show total billed, collected, cancelled, and balance; each row links to the receipt.
- Dues rows show member, plan, end date, total, paid, written off, balance, and a "Collect" link to the member profile.
- Plan/coupon/combo forms are client components using `apiSend`; they refresh their query after save. Only users with `settings:write` see the save buttons.
- The settings form is a single PATCH to `/billing/settings`; services are managed in a small list with add and toggle.

- [ ] **Step 1: Add the page shells and data fetching**

Server pages fetch the initial lists with `apiGetServer` and pass them to client components, matching `MembersTable` and `DashboardClient`. Use `page/limit` query state in the client.

- [ ] **Step 2: Build the catalog panels**

Plans: list with name, tenure, price, subscribers, active toggle, edit, create. Coupons: list with code, type, value, validity, used/limit, active toggle, create. Combos: list with name, price, plans, create with plan multi-select.

- [ ] **Step 3: Build the registers**

Payments register: filter bar, summary cards, table, pagination, receipt links. Dues: filter bar, table, total outstanding, links. Keep the existing visual language (`Card`, `Table`, `Button`, `Input`, `Select`).

- [ ] **Step 4: Build the billing settings page**

Show the current prefixes and next numbers as read-only, edit rates/days/prefixes, and list services with add/toggle. Link it from `/memberships`.

- [ ] **Step 5: Verify**

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Manual: as owner, edit a plan price, create a coupon, create a combo, change `cgst_rate`, and confirm the next sale pre-fills the new tax. As front desk, confirm the save/toggle controls are unavailable and direct API calls fail.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/\(app\)/memberships frontend/src/app/\(app\)/billing frontend/src/app/\(app\)/settings frontend/src/components/billing frontend/src/lib/types.ts
git commit -m "feat(web): add memberships, payments, dues and billing settings screens"
```

---

## Task 8: Dashboard API and screen

**Files:**
- Create: `api/src/dashboard/dashboard.module.ts`
- Create: `api/src/dashboard/dashboard.controller.ts`
- Create: `api/src/dashboard/dashboard.service.ts`
- Modify: `api/src/app.module.ts`
- Create: `api/test/dashboard.e2e-spec.ts`
- Modify: `frontend/src/app/(app)/dashboard/page.tsx`

**Interfaces:**
- Produces: `DashboardService.getPage(user, query: { range?: "today" | "7" | "30" | "90" | "month" | "custom"; from?: string; to?: string }): Promise<DashboardResponse>` matching `frontend/src/lib/types.ts` exactly.
- Produces: `GET /api/v1/dashboard?range=today|7|30|90|month|custom&from=&to=`; requires `billing:read`, branch-scoped from the session.
- Consumes: `todayISO`, `addDays`, `dateOnly`, `isoDate`.

**Computation rules (exact):**
- Ranges: `today` = today..today; `7` = today−6..today; `30` = today−29..today; `90` = today−89..today; `month` = first of the Kolkata month..today; `custom` requires both `from` and `to` and `from <= to`.
- `stats.activeClients` = distinct clients with a current subscription (`status = 'active'`, `start_date <= today`, `end_date >= today`).
- `stats.frozenClients` = distinct clients with a current `frozen` subscription and no current active subscription.
- `stats.inactiveClients` = clients with no current active/frozen subscription and `status != 'enquiry'`.
- `stats.pendingPayments` = sum over current `active|frozen` subscriptions of `max(0, total_amount_paise - paid - written_off)`.
- `stats.collected` = non-cancelled payments with `paid_at` in range. `stats.checkins` = attendance in range. `stats.expiring` = current active subscriptions ending within `today..today+expiring_days`. `stats.openFollowups` = open follow-ups due on or before `to`. `stats.newClients` = clients created in range. Include the legacy keys the frontend does not use (`totalClients`, `totalEnquiries`, `openEnquiries`, `renewals`, `upgrades`, `appointments`, `classes`, `birthdays`, `anniversaries`, `liveInstalls`, `activePt`, `expiredPt`, `pendingRenewals`, `expiredSubscriptions`, `todaySale`) with the same names so the response stays stable.
- `series.revenue` and `series.checkins` are zero-filled for every date in the range, inclusive, using `{ date, amount_paise }` and `{ date, count }`.
- `expiring`: up to 8 current active subscriptions in the window, with `first_name`, `last_name`, `phone`, `plan_name`, `end_date`.
- `followups`: up to 8 open follow-ups ordered by due date, with `first_name`, `last_name`, `phone`, `due_date`, `notes`.
- `recentPayments`: up to 6 payments ordered by `paid_at desc, id desc`, with `first_name`, `last_name`, `amount_paise`, `paid_at`, `mode`.
- `classes`: up to 5 upcoming class sessions with `date`, `start_time`, `batch_name`, `trainer_name`. If the classes tables are empty, return `[]`.
- Return `from`, `to`, and `preset`.

- [ ] **Step 1: Write the failing dashboard tests**

```ts
it("requires authentication", async () => { /* GET /dashboard => 401 */ });
it("counts active members from subscriptions, not the client cache", async () => {
  await prisma.client.update({ where: { id: staleActiveId }, data: { status: "active" } });
  const res = await desk.get("/api/v1/dashboard?range=today").expect(200);
  expect(res.body.stats.activeClients).toBe(1); // only the client with a current subscription
});
it("zero-fills the revenue and check-in series", async () => { /* range=7 => 7 entries, missing days are 0 */ });
it("returns expiring members inside the settings window", async () => { /* end_date today+3 included; today+10 excluded */ });
it("returns the legacy stats keys the frontend renders", async () => { /* activeClients, collected, pendingPayments, checkins, expiring, openFollowups, totalClients, newClients, expiringDays */ });
it("scopes every list to the session branch", async () => { /* branch B sees no branch A payments/expiring */ });
```

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npm test -- dashboard.e2e-spec`
Expected: FAIL with 404 for `/api/v1/dashboard`.

- [ ] **Step 3: Implement the dashboard**

Use parameterized raw SQL for the subscription-derived counts and the zero-filled series. Use Prisma `findMany` for the four lists. Compute `expiringDays` from settings with default 7.

- [ ] **Step 4: Re-enable the dashboard page**

```tsx
export default async function DashboardPage() {
  const initialData = await apiGetServer<DashboardResponse>("/dashboard?range=today");
  return <DashboardClient initialData={initialData} />;
}
```

Keep the existing `DashboardClient`, `StatsCards`, `RevenueChart`, `CheckinsChart`, and `RecentLists` components unchanged unless the response shape requires a field fix.

- [ ] **Step 5: Run the tests and frontend checks**

```bash
npm test -- dashboard.e2e-spec
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

- [ ] **Step 6: Commit**

```bash
git add api/src/dashboard api/src/app.module.ts api/test/dashboard.e2e-spec.ts frontend/src/app/\(app\)/dashboard/page.tsx
git commit -m "feat: add the dashboard API and re-enable the dashboard screen"
```

---

## Task 9: Phase 1 exit scenario, full verification, and evidence

**Files:**
- Create: `api/test/phase1-exit.e2e-spec.ts`
- Create: `docs/superpowers/plans/2026-11-09-phase-1-evidence.md`
- Modify: `docs/superpowers/plans/2026-11-09-phase-1-members-billing.md` (check the boxes you complete)
- Modify: `docs/superpowers/plans/2026-11-09-phase-0-evidence.md` only if a measured Phase 0 statement changed

**Interfaces:**
- Consumes every route and service from Tasks 1–8.
- Produces a single deterministic exit test and an evidence document with command output, the manual walkthrough result, and the remaining blockers.

- [ ] **Step 1: Write the failing exit test**

```ts
it("runs the member, sale, payment, renewal, freeze and receipt flow", async () => {
  const member = await desk.post("/api/v1/members").set("x-csrf-token", csrf)
    .send({ firstName: "Exit", lastName: "Scenario", phone: "9000000001" }).expect(201);

  const sale = await desk.post("/api/v1/subscriptions").set("x-csrf-token", csrf).send({
    clientId: member.body.member.id, planId,
    startDate: "2026-11-05", sellingPricePaise: 200000, receivedAmountPaise: 100000
  }).expect(201);

  await desk.post(`/api/v1/subscriptions/${sale.body.subscription.id}/payments`)
    .set("x-csrf-token", csrf).send({ amountPaise: 100000, paidAt: "2026-11-06" }).expect(201);

  const renewed = await desk.post(`/api/v1/subscriptions/${sale.body.subscription.id}/renew`)
    .set("x-csrf-token", csrf).send({ planId, startDate: "2026-12-05", receivedAmountPaise: 200000 }).expect(201);
  expect(renewed.body.subscription.previous_subscription_id).toBe(sale.body.subscription.id);

  const frozen = await desk.post(`/api/v1/subscriptions/${renewed.body.subscription.id}/freeze`)
    .set("x-csrf-token", csrf).send({ fromDate: "2026-12-10", toDate: "2026-12-16", reason: "Travel" }).expect(201);
  expect(frozen.body.subscription.status).toBe("frozen");

  const receipt = await desk.get(`/api/v1/receipts/${renewed.body.payment.id}`).expect(200);
  expect(receipt.body.payment.receipt_no).toMatch(/^RCPT-\d{6}$/);
  expect(receipt.body.subscription.plan_name).toBeTruthy();
  expect(receipt.body.balance_paise).toBe(0);

  const detail = await desk.get(`/api/v1/members/${member.body.member.id}`).expect(200);
  expect(detail.body.subscriptions).toHaveLength(2);
  expect(detail.body.member.status).toBe("frozen");

  const dues = await desk.get("/api/v1/billing/dues").expect(200);
  expect(dues.body.total_paise).toBe(0);
});

it("enforces the front-desk money restrictions end to end", async () => {
  // discount 403, refund 403, write-off 403, payment edit 403
});
```

- [ ] **Step 2: Run the exit test and watch it fail**

Run: `npm test -- phase1-exit.e2e-spec`
Expected: FAIL until the API is complete.

- [ ] **Step 3: Run the full verification**

```bash
npm test                         # legacy, unchanged, 23/23
npm --prefix api run check:schema
npm --prefix api test            # all API tests
npm --prefix api run lint
npm --prefix api run build
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Expected: legacy 23/23, schema check `64 legacy tables checked`, all API tests pass, lint/build clean.

- [ ] **Step 4: Run the browser walkthrough and record it**

Start Postgres/Redis, the API on `3002` (the worktree `.env` points at the seeded dev database), and Next on `3101`. Sign in as owner and perform the Task 6 flow on `/members`, `/memberships`, `/billing`, `/billing/dues`, `/dashboard`, and a printed receipt. Then sign in as the imported front-desk user `sonam@ydl.local` (password `admin123` on the rehearsal data) and confirm the hidden controls and the 403 responses. Record the exact steps and results in the evidence document.

- [ ] **Step 5: Write the evidence document**

`docs/superpowers/plans/2026-11-09-phase-1-evidence.md` must contain:
- Branch and latest commit.
- A command/result table from Step 3.
- The exit scenario result (member id/code, plan, receipt numbers, renewal link, freeze dates, final balance).
- Permission denial results for front desk (discount, refund, write-off, payment edit, plan price change).
- The browser walkthrough result and any UI issues.
- Remaining blockers from Phase 0 and the explicit note that Phase 1 screens are not exposed to staff until those close.

- [ ] **Step 6: Commit**

```bash
git add api/test/phase1-exit.e2e-spec.ts docs/superpowers/plans/2026-11-09-phase-1-evidence.md docs/superpowers/plans/2026-11-09-phase-1-members-billing.md
git commit -m "test(api): cover the Phase 1 member-to-receipt exit scenario"
```

---

## Self-Review

**Spec coverage:**
- Members list/profile/create/edit, medical, documents, referrals, birthdays → Tasks 1–3.
- Plans, subscriptions, renewals, freeze/extend/cancel/transfer/upgrade, coupons, combos → Tasks 4–6.
- Receipts, invoices, payments, dues, write-offs, manual refunds, print views → Tasks 5–7.
- Tax rates, prefixes, numbering, services settings → Tasks 4 and 7.
- Dashboard stats, charts, expiring, follow-ups, recent payments → Task 8.
- Exit scenario → Task 9.
- Permission matrix and denials → Tasks 1, 4, 5, 9.
- Money/date/concurrency edge cases → Review Focus and Tasks 1 and 5.

**Open risks recorded, not hidden:**
- The write-off balance reduces dues; the Phase 0 migration report computes balances from payments only. The production snapshot has zero write-off rows, but if that changes, the report's balance total needs the same subtraction before cutover.
- Manual refunds are recorded on the subscription event and do not create a negative payment. This matches the legacy app; automated refund ledger entries remain out of scope.
- The imported `billing:*` front-desk override grants billing sale/adjust but not `settings:write` or the sensitive `payments:*` permissions, so the granular defaults do not over-grant on imported users.
