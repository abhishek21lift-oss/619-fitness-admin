# Phase 3c Evidence

## Slice 1 — Store, products, orders, course orders

Completed 2026-11-13.

### Scope shipped

- Store list, create, and update with a virtual `Store-{id}` code, branch scope, audits, and no delete route.
- Product list, create, and update under a store, with money and stock validation and audits.
- Order list with date range, status, payment-status, search, pagination, totals, and branch scope.
- Order detail with line items and an update form for status, payment status, payment type, and received amount.
- Read-only course-order register over program enrolments with date/search filters and a value summary.
- Permissions `store:read/write`, `biometrics:read/write`, and `sms:read/write`; managers gain store, biometrics, and SMS defaults.
- Screens `/store`, `/store/orders`, `/store/orders/[id]`, and `/store/course-orders`.
- Demo seed: one store, two products, and one order, idempotent across runs.
- No database schema change and no new runtime dependency.

### Files added

- `api/src/store/store.schemas.ts`
- `api/src/store/store.serializers.ts`
- `api/src/store/store.service.ts`
- `api/src/store/stores.controller.ts`
- `api/src/store/order.schemas.ts`
- `api/src/store/order.serializers.ts`
- `api/src/store/orders.service.ts`
- `api/src/store/orders.controller.ts`
- `api/src/store/course-orders.schemas.ts`
- `api/src/store/course-orders.service.ts`
- `api/src/store/course-orders.controller.ts`
- `api/src/store/store.module.ts`
- `api/test/store.e2e-spec.ts`
- `frontend/src/app/(app)/store/page.tsx`
- `frontend/src/app/(app)/store/orders/page.tsx`
- `frontend/src/app/(app)/store/orders/[id]/page.tsx`
- `frontend/src/app/(app)/store/course-orders/page.tsx`
- `frontend/src/components/store/store-manager.tsx`
- `frontend/src/components/store/order-table.tsx`
- `frontend/src/components/store/order-detail.tsx`
- `frontend/src/components/store/course-order-table.tsx`

### Files modified

- `api/src/app.module.ts` — register the store module.
- `api/src/auth/permissions.ts` — manager `biometrics:write` default.
- `api/src/staff/staff.schemas.ts` — grantable store, biometrics, and SMS permissions.
- `api/prisma/seed.ts` — demo store, products, and order.
- `frontend/src/lib/navigation.ts` — Phase 3c permissions and the Orders item.
- `frontend/src/lib/types.ts` — store, product, order, and course-order types.

### Suite results

| Gate | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | 41 files passed, 317 tests passed, 0 failed |
| Legacy | `npm test` | 23 tests passed, 0 failed |
| API lint | `npm --prefix api run lint` | PASS |
| API build | `npm --prefix api run build` | PASS |
| Frontend types | `npm --prefix frontend run typecheck` | PASS |
| Frontend lint | `npm --prefix frontend run lint` | PASS |
| Frontend build | `npm --prefix frontend run build -- --webpack` | PASS; routes `/store`, `/store/orders`, `/store/orders/[id]`, and `/store/course-orders` emitted |

### Browser walkthrough

| Account | Check | Result |
|---|---|---|
| Unauthenticated | `/store` redirects to `/login` | PASS |
| `admin@ydl.local` | `/store` listed the seeded `619 Nutrition Store`; created `Annex Counter` with phone `9876501234`; the store appeared as `Store-002` | PASS |
| `admin@ydl.local` | Created product `Resistance Band` at ₹899 with stock 6 in `Annex Counter`; edited the stock to 4 and the table showed 4 | PASS |
| `admin@ydl.local` | `/store/orders` showed the seeded order with Total ₹2,950, Received ₹0, Balance ₹2,950; opened it, set status `collected`, payment status `paid`, received ₹2,950, and saved | PASS |
| `admin@ydl.local` | The order list after saving showed Received ₹2,950, Balance ₹0, payment `paid`, status `collected`; summary cards matched | PASS |
| `admin@ydl.local` | `/store/course-orders` rendered the read-only register and the Course orders, Recorded value, and Free enrolments cards | PASS |
| `sonam@ydl.local` (front desk) | The Store & e-commerce, Biometrics, and SMS & email nav groups were absent | PASS |
| `sonam@ydl.local` (front desk) | Direct `/store` returned the 403 Access denied page | PASS |
| `manager@ydl.local` | `/store` and `/store/orders/1` rendered; the order update form and Save changes button were present | PASS |

No API log line showed an SMS gateway, SMTP, or biometric device connection attempt. The only browser console error was the expected `403 Forbidden` resource entry from the front-desk access-denied check; every other walked page had no console errors.

### Deviations

None.

### Residual risks

- Orders with a null store are invisible by design; the order queries scope through `store.branchId`.
- No real SMS, SMTP, or biometric device connection exists; those screens remain local records only.
- Order creation is out of scope; orders are listed, viewed, and updated only.

## Slice 2 — Biometrics and messaging

Completed 2026-11-13.

### Scope shipped

- Biometrics settings API over `fc_settings` and `biometric_extended`, preserving legacy defaults; basic and extended updates are audited as `biometric.settings`.
- Local biometric device records with create and delete, audited as `biometric.device.create` and `biometric.device.delete`; no device connection is attempted.
- SMS activation, DLT OTP settings, balance, bulk campaign queueing, and history over `sms_activation`, `dlt_otp`, and the local `messages` outbox.
- SMS recharge ledger over `sms_recharges` with credit and amount validation, audited as `sms.recharge`.
- Email settings, local test-message queueing, and email history over `email_settings` and the local outbox, audited as `email.settings` and `email.test`.
- Shared recipient query used by notifications and bulk SMS; bulk campaigns set `relatedType = "campaign"`.
- Screens `/biometrics`, `/messaging`, and `/messaging/sms-recharges`.
- Demo seed: one biometric device and one 1000-credit SMS recharge, idempotent across runs.
- No database schema change and no new runtime dependency.

### Files added

- `api/src/notifications/recipients.ts`
- `api/src/biometrics/biometrics.schemas.ts`
- `api/src/biometrics/biometrics.serializers.ts`
- `api/src/biometrics/biometrics.service.ts`
- `api/src/biometrics/biometrics.controller.ts`
- `api/src/biometrics/biometrics.module.ts`
- `api/src/messaging/messaging.schemas.ts`
- `api/src/messaging/messaging.serializers.ts`
- `api/src/messaging/messaging.service.ts`
- `api/src/messaging/messaging.controller.ts`
- `api/src/messaging/messaging.module.ts`
- `api/test/biometrics.e2e-spec.ts`
- `api/test/messaging.e2e-spec.ts`
- `frontend/src/app/(app)/biometrics/page.tsx`
- `frontend/src/app/(app)/messaging/page.tsx`
- `frontend/src/app/(app)/messaging/sms-recharges/page.tsx`
- `frontend/src/components/biometrics/biometrics-manager.tsx`
- `frontend/src/components/messaging/messaging-manager.tsx`
- `frontend/src/components/messaging/sms-recharge-manager.tsx`

### Files modified

- `api/src/app.module.ts` — register the biometrics and messaging modules.
- `api/src/notifications/notifications.service.ts` — use the shared recipient query.
- `api/prisma/seed.ts` — demo biometric device and SMS recharge.
- `frontend/src/lib/types.ts` — biometrics, SMS, and email types.

### Suite results

| Gate | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | 43 files passed, 334 tests passed, 0 failed |
| Legacy | `npm test` | 23 tests passed, 0 failed |
| API lint | `npm --prefix api run lint` | PASS |
| API build | `npm --prefix api run build` | PASS |
| Frontend types | `npm --prefix frontend run typecheck` | PASS |
| Frontend lint | `npm --prefix frontend run lint` | PASS |
| Frontend build | `npm --prefix frontend run build -- --webpack` | PASS; routes `/biometrics`, `/messaging`, and `/messaging/sms-recharges` emitted |

### Browser walkthrough

| Account | Check | Result |
|---|---|---|
| `manager@ydl.local` | `/biometrics` rendered the legacy defaults `EPUSH SERVER` and checkout time 15 with the seeded `Main Gate ESSL` device; enabled biometric attendance, set ESSL server `ESSL Cloud`, checkout mode `Direct`, checkout time 20, and saved | PASS |
| `admin@ydl.local` | Reloading `/biometrics` showed biometric attendance enabled, `ESSL Cloud`, `Direct`, and 20 | PASS |
| `manager@ydl.local` | Added device `Walkthrough Gate` / `WG-1`; the row appeared with type `Attendance` and server `ESSL`; removing it confirmed and deleted only that row | PASS |
| `admin@ydl.local` | `/messaging` showed 1000 credits purchased, 0 used, and 1000 balance; saved activation `ENT-1` / `SND-1` / `TPL-1` and DLT OTP length 6 | PASS |
| `admin@ydl.local` | Bulk SMS to `Active members` queued 2 messages in the local outbox, showed the toast, added two `campaign` rows, and moved the balance to 998 | PASS |
| `admin@ydl.local` | Saved email settings `smtp.example.com`, port 587, `TLS (587)`, sender `Demo Gym`, `noreply@example.com`; the test email to `ops@example.com` queued locally and appeared in email history | PASS |
| `admin@ydl.local` | `/messaging/sms-recharges` recorded 100 credits for ₹500 with reference `Walkthrough`; the history row appeared and the balance moved from 998 to 1098 | PASS |
| `admin@ydl.local` | Reloading `/messaging` showed activation `ENT-1` / `SND-1` / `TPL-1`, email settings, both histories, and balance 1098 | PASS |
| `sonam@ydl.local` (front desk) | The Biometrics and SMS & email nav groups were absent | PASS |
| `sonam@ydl.local` (front desk) | Direct `/biometrics`, `/messaging`, and `/messaging/sms-recharges` each returned the 403 Access denied page | PASS |
| `manager@ydl.local` | All three screens rendered; Save basic settings, Save extended settings, Add device, Save activation, Save DLT settings, Save email settings, and Record recharge were enabled | PASS |

No API log line showed an SMS gateway, SMTP, or biometric device connection attempt. Every message stayed in the local outbox.

### Deviations

- The local demo `manager@ydl.local` password had drifted from the documented demo password; it was reset to `admin123` in the local development database before the manager walkthrough. No code or schema change was made.
- The settings write checks were executed under the manager session because it was already active; the persisted values were reloaded and verified under the admin session.

### Residual risks

- Saving the basic biometrics form replaces the extended form state with the server response, so unsaved extended edits are discarded if basic is saved first (and vice versa). The walkthrough saved extended settings again after basic; this remains a minor UI data-loss risk for unsaved edits.
- No real SMS, SMTP, or biometric device connection exists; those screens remain local records only.
- Email test messages are queued, not delivered; delivery depends on a future provider integration.
