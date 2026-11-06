# Your Digital Lift — Site Inspection & Recreation Blueprint

**Target:** `https://www.yourdigitallift.com`
**Inspected tenant:** 619 Fitness Studio (Kalyanpur)
**Inspection date:** 5 November 2026
**Method:** authenticated Playwright session (user-supplied login) + same-origin HTML crawl
**Coverage:** 152/152 menu-accessible pages returned HTTP 200; 152 viewport screenshots; 20 full-page screenshots; 12 core forms archived with fields and options
**Status:** inspection complete — implementation not started

---

## 0. Evidence index

| Evidence | Location |
|---|---|
| Full navigation tree | `inspection/menu.json`, `inspection/pages.json` |
| Structured crawl of all 152 pages | `inspection/pages-full.json` |
| Page-by-page catalog (generated) | `inspection/PAGE-CATALOG.md` |
| Screenshot of every menu page | `inspection/screens/` (152 PNG, 1440×900) |
| Full-page screenshots of key screens | `inspection/full/` (20 PNG) |
| Raw HTML of core forms | `inspection/html-key-1.json`, `inspection/html-key-2.json` |
| Member profile HTML | `inspection/member-profile-source.html` |
| Dashboard HTML | `inspection/dashboard-source.html` |
| Theme CSS | `inspection/assets/custom.css`, `inspection/assets/owner_app.css` |
| Mobile screenshots | `inspection/full/mobile-*.png` |

The catalog lists every page's headings, forms/fields, tables, actions, and screen text. This document covers the parts a catalog cannot: design system, workflows, business rules, data model, and the build plan.

---

## 1. Product summary

Your Digital Lift is a multi-tenant gym-management SaaS. The inspected tenant is a single fitness centre with 1,130 clients, 247 active clients, 801 inactive clients, and 19 subscriptions close to expiry at inspection time.

The admin app covers:

- lead capture, enquiry pipelines, and follow-up scheduling;
- member records, memberships, subscriptions, and lifecycle operations;
- billing, receipts, dues, taxes, and 28 accounting registers;
- attendance, check-ins, batches, classes, programs, and appointments;
- trainers, staff, payroll, targets, and granular permissions;
- 20 analysis reports and a configurable dashboard;
- app content (plans, banners, galleries, workouts, diets, challenges, community);
- notification channels (in-app, email, WhatsApp, SMS) and biometric devices.

The public login is `https://www.yourdigitallift.com/fitness-center/login/`; the authenticated home is `/fitness-center/dashboard/`.

### What the app is not

- It is not a sidebar layout. Navigation is a **two-row top navbar** with dropdowns.
- It is not a single-page app. It is server-rendered HTML with full page loads, jQuery modals, and form posts.
- It is not responsive in the modern sense. At 390 px it works, but action-button rows overflow horizontally.

---

## 2. Observed stack

| Layer | Observation |
|---|---|
| Backend | Django-style server rendering (`csrfmiddlewaretoken`, `/merchant/...` URL tree, session auth) |
| Frontend | Bootstrap 3, jQuery, Font Awesome, iCheck, PNotify, bootstrap-daterangepicker, bootstrap-datetimepicker |
| CSS | Gentelella-derived theme (`custom.css`) + tenant overrides (`owner_app.css`) |
| Font | Poppins (Google Fonts) |
| Charts | Dashboard/report charts rendered client-side (canvas/SVG; no public chart API observed) |
| Tables | Server-rendered HTML tables with filter forms, pagination, CSV export; not a client-side DataTables grid |
| Modals | Bootstrap modals for follow-ups, notifications, WhatsApp, freeze/extend/transfer/upgrade, workouts, SMS |
| Files | Image upload for member/trainer/staff/batch/plan; webcam capture for member photos |
| Auth | Login form + session cookie + CSRF token; logout at `/fitness-center/logout/` |
| Currency | INR (`₹`); tax labels CGST/SGST; amounts displayed with two decimals |
| Dates | Display `dd-mm-yy`; form inputs `dd-mm-yyyy`; date range presets (Today, 7/15/30/90 days, Custom) |

The clone should preserve the **information architecture and interaction model**, not the legacy dependency stack. It will be a modern, dependency-light rebuild with the same screens and behavior.

---

## 3. Design system

### 3.1 Page shell

Desktop (≥1200 px):

1. **Utility header** (white, ~72 px): tenant logo left; centered global search ("Search for Name, Mobile number…" + Go); right side branch selector, notification bell, "Hi, 619 Fitness Studio" dropdown (reset password, log out).
2. **Primary navbar** (navy `#081549`, two rows): 17 top-level items with Font Awesome icons and dropdown carets. The second row starts at Trainers and continues through More Options.
3. **Content canvas**: `#F7F7F7` page background; white content shell with 20 px side gutters; page-specific title/actions; white panels with 1 px borders.
4. **Footer** (navy, four columns): brand, help/resources, support hours/status, remote-assistance downloads; legal links at the bottom.

Mobile (<992 px):

- Logo, user, branch, and search stack vertically.
- Navbar becomes a black `☰ MENU` bar that expands the menu list.
- Cards become one column; forms become one column; tables scroll horizontally.
- Observed defect: the dashboard quick-action grid overflows the viewport. The clone should wrap these buttons.

### 3.2 Color tokens

| Token | Value | Usage |
|---|---|---|
| `--navy` | `#081549` | Primary nav, footer, headings, strong text |
| `--navy-2` | `#152152` | Nav hover/dropdown |
| `--page` | `#F7F7F7` | Page background |
| `--surface` | `#FFFFFF` | Panels, cards, modals |
| `--border` | `#E6E9ED` | Card/table borders |
| `--text` | `#24324A` | Body text |
| `--muted` | `#7E7E7E` | Secondary labels |
| `--green` | `#1ABB9C` | Success, active badges, positive stats |
| `--red` | `#E74C3C` | Danger, expired badges |
| `--blue` | `#3498DB` | Links, info actions |
| `--orange` | `#F39C12` / gradient `#FF8A00 → #F05A00` | Warning / renewal actions |
| `--purple` | `#8E44AD` | Secondary marketing actions |
| `--pink` | `#E84393` | Irregular-member actions |

Action buttons use saturated gradients with a darker 1 px border and a soft drop shadow. Stat icons sit in tinted circles (green, blue, orange, pink, red).

### 3.3 Typography

- Family: **Poppins**, fallback `Arial, sans-serif`.
- Base: 13–14 px, line-height 1.5.
- Page/section title: 16–18 px, 600.
- Stat value: 26–30 px, 600, navy.
- Table header: 11–12 px, uppercase, letter-spaced, gray.
- Labels: 12–13 px, 600, navy.

### 3.4 Components

| Component | Behavior |
|---|---|
| Gradient action button | Raised, icon + label, wraps on mobile |
| Stat card | Uppercase label, large value, tinted icon circle, "View More" link |
| Summary panel | Label/value rows, linked counts |
| Filter modal/drawer | Checkbox groups, select ranges, Apply/Close; filter count shown on page |
| Date range bar | Preset chips + From/To pickers |
| Data table | Header row, avatar + name/phone, status badges, kebab/action icons, pagination |
| Multi-step form | Step indicator (Quick Billing, Add Member) or long sectioned form (plan/trainer/staff) |
| Modal | Header + close, body form, footer Close/Submit; stacked modals for SMS/WhatsApp |
| Toast | Top-right PNotify-style success/error |
| Badges | Active (green), Expired (red), Pending (orange), Frozen (blue), Transferred (purple) |
| Empty state | Minimal; tables show "Page 1" with zero rows. Clone should show a clear empty message |

### 3.5 Accessibility and UX defects to fix in the clone

- Icon-only buttons often lack accessible names; add `aria-label` and tooltips.
- Some inputs rely on placeholders; keep visible labels and `for`/`id` pairs.
- Muted gray text on white can fall below 4.5:1; darken to `#5B6675` where needed.
- Focus styles are subtle; add a visible 2 px focus ring.
- Action rows overflow at 390 px; use wrapping grids.
- Tables need `<th scope="col">`, caption or `aria-label`, and a scroll container.
- Status must not rely on color alone; keep text inside badges.
- Destructive actions need confirmation dialogs and, where possible, undo/soft delete.
- Date inputs should be native date pickers with clear format hints.

---

## 4. Information architecture

17 top-level groups (plus Log Out), 152 pages.

| Group | Pages | What it contains |
|---|---:|---|
| Dashboard | 1 | KPIs, quick actions, branch selector, summary, follow-ups/appointments/classes/expiry |
| Enquiry | 2 | Add Enquiry, Enquiry List |
| Follow Ups | 1 | Follow-up dashboard, transfer, filters, insights |
| Members | 7 | Add Member, Add Quick Member, My Members, Client DataBase, Client Referrals, Birthdays, Other Branch Members |
| Analysis | 20 | Traffic, members, enquiry/follow-up/conversion, collection, subscription, expense, P&L, billing, sales/PT leaderboards, revenue forecast, weight loss, lead source, branch |
| Memberships | 7 | Create/List Plans, Subscriptions, Create/List Coupons, Add/List Combo Offers |
| Batches & Classes | 16 | Add/List Batch, class bookings/calendar, programs, capacity, batch/class attendance, waiting list, cancellations, feedback, daily appointments |
| Accounts | 28 | Collection/receipt/subscription/cash/session/coupon/expiry/balance/tax/write-off/deleted/trial/cancel/transfer/freeze/upgrade/extension/downgrade/course/recurring/payroll/expense/vendor registers |
| Notification & WhatsApp | 11 | Notification composer, WhatsApp QR/settings/history, SMS balance/settings/bulk/history, email |
| Trainers | 4 | Add Trainer, My Trainers, Client Transformations, Leave Requests |
| Fitness Center | 13 | Branch list, app settings, invoice settings, biometric/DLT/email managers, holidays, equipment, notices, rules, currency, feedback |
| Staff | 4 | Add Staff, Staff List, Access Control, Staff/Trainer Targets |
| Attendance Reports | 3 | Staff & trainer attendance, client attendance, check-ins leaderboard |
| App Settings | 23 | Permissions, services, gallery, actions, quick actions, banners, social links, measurement, workouts/diets/recipes/exercises, community, challenges/teams |
| Tutorial & Help Videos | 2 | Tutorial videos, admin FAQ |
| Appointments | 1 | Calendar + schedule/edit/delete appointment |
| More Options | 9 | Wallet categories/activity plans/traffic/register; e-commerce stores/orders |

The **Accounts** group is the largest. All 28 are read-only filtered registers over the same billing/subscription/attendance data, often with CSV export and print. They should be implemented as report views, not 28 separate data models.

The **Analysis** group is likewise a set of 20 report views over the core data, with date/branch filters and charts.

The full page list, URLs, headings, form fields, table columns, and actions are in `PAGE-CATALOG.md`.

---

## 5. Roles, authentication, and permissions

Observed roles/types:

- Owner / Manager / General Manager / Floor Manager / Admin / Sales / Sales Manager / Sales Executive / Front Desk / Support / Helper / HR / Housekeeping / Security / Valet / Team Owner / Score Keeper.
- Trainer types: Head Trainer/Nutritionist, Personal Trainer, General Trainer, Doctor, Zumba Instructor, Coach, Nutritionist, various specialist coach types.
- Trainer coach-app permissions are toggles: workout, diet, follow-ups, appointments, assign/view subscription, view/create membership plan, view programs/create programs, view all/self batches, create self/all batches.
- Staff account fields: allowed fitness centres, allowed e-commerce stores, working days/shifts, profile photo, payroll (basic pay, per month/week/day, absent deduction, late penalty), address, discounting permission, "can see only his clients", auto-allocate leads.
- Staff Access Control page manages module-level access.

Clone requirements:

- Session-based login; passwords hashed with scrypt; HttpOnly, SameSite=Lax cookie; CSRF token on every mutating form.
- Role checks on the server for every route, not just hidden UI.
- Trainer/Staff scoping: a trainer sees assigned clients and allowed modules; front desk cannot change payroll/permissions; only owner/admin can manage staff.
- Tenant/branch isolation on every query.
- Audit log for deletions, refunds, permission changes, and subscription lifecycle actions.
- Soft-delete users/clients/plans; never hard-delete financial records.

---

## 6. Core workflows

### 6.1 Add member

**Entry:** Members → Add Member (`/fitness-center/customer/basic-information/`); Members → Add Quick Member (`/fitness-center/customer-basic/basic-information/`).

**Observed form sections**

1. Member Information: first/last name*, email, country code + mobile*, alternate mobile (opt-in), DOB, enquiry date*, client rep*, gender*, reference number, Aadhaar, PAN, GST number, company, assigned trainer, remarks.
2. Member Status: **"The Member will be added to your Enquiry unless you assign a membership to the member."** Status* = New Enquiry. This is the key rule: saving alone creates an enquiry, not an active member.
3. Referral: referral-by staff/trainer, existing member code lookup, enquiry code lookup, third-party referral name, source promotion, primary/secondary tags, employment status, occupation, interested services.
4. Address: street 1/2, city, state, country, pincode.
5. Emergency contact: first/last name, email, mobile, relationship.

**Actions:** Back, Save & Close, Save. Quick Member hides optional fields behind "Show Optional Fields".

**Clone behavior**

- Validate unique mobile (allow explicit alternate-number flow only when opted in).
- Create client with status `enquiry`; generate member code `YDL-<9 digits>`.
- If a membership is assigned during creation, create the subscription and first receipt atomically; status becomes `active`.
- Normalize phone numbers; store country code separately.
- Deduplicate by phone/email and offer a link to the existing profile.
- Audit creation and assignment.

### 6.2 Add enquiry and follow-up

**Entry:** Enquiry → Add Enquiry (`/merchant/fitness-center/customers/enquiry-form/`).

**Observed sections**

1. Enquiry Basic Information: customer name*, email, mobile*, alternate mobile, guardian mobile, DOB, enquiry date*, client rep*, gender*, address, company, GST, Aadhaar, PAN.
2. Add Follow up: follow-up stage (Tapped/Untapped), type* (Enquiry / Membership Renewal / Irregular Member / Balance due / Freeze / etc.), assign-to*, response* (Follow up Again, Successful, Not Interested variants), convertibility* (Hot/Warm/Maybe/Cold/Not interested/Expected/Successful/Unpitched), expected date/amount, next follow-up date*, contact type* (Phone/In Person/Email/WhatsApp/SMS), notes, quick-message templates.
3. Interested Gym Services & Referral: source promotion*, source enquiry*, tags, trainer, referral staff/member/third party, employment status, occupation, interested services (checkboxes: Weight Training, Personal Training/Nutrition).
4. Emergency contact: guardian name/email/relationship (mobile captured above).

**Actions:** Back, Save & Close, Save; lookup member/enquiry code.

**Business rules**

- Every enquiry has at least one follow-up; next date defaults to today when blank.
- Open follow-ups appear in Follow Ups and on the dashboard; overdue ones are "missed".
- "Successful follow up" can convert the enquiry into a member (assign plan/subscription).
- "Not interested" closes the enquiry with a reason.
- Follow-ups can be transferred in bulk between staff.
- Tapping an enquiry removes it from the untapped queue.

**Clone behavior**

- Create client (`status=enquiry`) + enquiry + first follow-up in one transaction.
- Follow-up list with filters: gender, convertibility, status, staff, type, date range, source, trial, stage, client/enquiry.
- Actions: add follow-up, mark tapped, send notification/WhatsApp, transfer, export CSV, delete (soft).
- Dashboard counts open/missed follow-ups from this table.

### 6.3 Create membership plan

**Entry:** Memberships → Create Membership Plan (`/fitness-center/membership-plan/basic-information/`).

**Observed sections**

1. Basic Information: plan name*, description, category* (services checkboxes), show in app, restrict buy-now in app, allow class booking in app, disable WhatsApp/follow-up.
2. Assign Trainer: trainer checkboxes, session count, unlimited sessions (for PT plans).
3. Terms & Condition: free text shown in app at payment.
4. Pricing & Duration: tenure* (number + Months/Years/Days), one-time flag, freeze days, weekly class limit, free trial, price, discounted price, total, app sequence, plan image, appointment type (daily/alternate/third day/weekly/one-time).
5. Optional content tabs: FAQs, guidelines, dos/don'ts, shopping list, snack list, activities, other text.

**Actions:** Back, Save & Close, Save; "Show Optional Fields".

**Business rules**

- Plan price = base price; discount price is the selling price; total is computed and tax is applied at subscription time.
- Only one plan can be default/free-trial at a time (inferred from "automatically assigned" copy).
- Archived/deleted plans must remain on historical subscriptions; soft-delete only.

### 6.4 Quick billing / sell a subscription

**Entry:** Dashboard → Quick Billing (`/fitness-center/customer/quick-add-customer-subscription/`) and member profile → Add/Renew Subscription.

**Two-step wizard**

- **Step 1 — Member Details / In Progress**
  - Select an existing client by name/mobile/email, **or** add a new member inline (name, email, mobile, gender, client rep, DOB, source, address, photo/webcam).
  - Assign Membership: plan*, start date*, end date*, base price, selling price*, discount, CGST, SGST, total, received amount, payment method, payment status (Paid/Pending), next balance due date, notes, trainer, total sessions, receipt number, invoice date*, receipt date, bill rep*, batch multi-select.
  - "Save & Continue".
- **Step 2 — Bill Summary / Pending**
  - Review member, plan, dates, totals, payment, batch; confirm and print receipt.

**Payment methods observed:** Cash, Online, UPI, Credit Card, Debit Card, Card, PayTM, Bajaj EMI, Cheque, NEFT/Bank Transfer, RazorPay, Google Pay, PhonePe, PayPal, Fitternity, FIT PASS, Paper Finance, App, IDFC, HDFC, Tabby, Postpay, Tamara, Draft, BharatPe, MPESA, EMI, Federal, Payment Link.

**Business rules**

- End date defaults from plan tenure; allow manual override but validate end > start.
- Total = selling price + CGST + SGST − discount.
- Received amount may be less than total → payment status Pending, balance due date required.
- Receipt number is unique per branch; invoice date defaults today.
- On save: create subscription, create receipt/payment, link trainer/sessions, add client to batches, update client status to active.
- If the client is an enquiry, conversion is recorded.
- Renewal creates a new subscription linked to the previous one; expiry date recalculates.

### 6.5 Member profile and subscription lifecycle

**Entry:** Members → My Members → member row (`/fitness-center/customer/Customer-<id>/`).

**Layout**

- Left rail: photo/webcam controls, membership badge, name, balance, contact details, member code, reference number, client rep, emergency contact, app-install badge, interested-in tags, assigned trainer, "BIOMETRIC NOT ADDED".
- Tabs: Information, Subscriptions, Attendance, Workout, Follow Up History, Client Document, Client Referrals.
- Main content: action toolbar; membership actions; biometric operations; member subscriptions; medical history; basic information; address; additional details; documents/referrals.

**Actions observed**

| Action | Purpose / observed fields |
|---|---|
| Edit | Edit member basic info |
| Check in | Manual attendance check-in |
| Send Notification | Title + body; in-app notification |
| Send WhatsApp Message | Message body; channel log |
| View Participated Challenges | Member challenge history |
| See Follow Up History | Follow-up timeline |
| Freeze | Select subscription, freeze fee, from/to dates; extends end date |
| Extension | Select subscription, extension fee, new end date |
| Downgrade | Select plan, price difference, effective date |
| Transfer | Transfer subscription to another member, joining date, fee |
| Upgrade | Select plan, price difference, effective date |
| Add Subscription | Sell another plan |
| Renew Subscription | Extend/renew current plan |
| Upgrade to Combo Offer / Assign Combo Offer | Bundle plans |
| Renew Personal Training / Assign Personal Training | PT session packs |
| Book a Free Trial | Trial subscription |
| Add User / Re-Add User / Block / Unblock | Biometric device operations |
| Make Payment | Record a balance payment |
| Edit/print receipt | From subscriptions/payments |

**Subscription table columns:** #, Membership name, Category, Start date, End date, Price, Membership status, Payment status, Action.

**Medical history:** 12 yes/no questions (heart condition, diabetes, chest pain, faintness, back/joint pain, asthma, medication, surgery, injury, pregnancy, allergies, no medical problem) + notes.

**Documents/referrals:** uploads and referral records.

**Clone behavior**

- Implement profile tabs as real views; no empty tabs.
- Lifecycle actions create `subscription_events` and update dates/status/prices atomically.
- Freeze: only active subscriptions, within allowed freeze days, extends end date by frozen days, records fee.
- Extension: extends end date and records fee; no plan change.
- Upgrade/downgrade: close old plan period, create prorated new subscription/event, record price difference.
- Transfer: move subscription to another client, preserve dates, record fee; source client status recalculated.
- Cancel: mark subscription cancelled, cancel/refund receipt per policy, recalculate client status.
- Payment: add payment; status paid/partial; balance changes.
- All actions auditable and permission-checked.

### 6.6 Payments and receipts

**Entry:** Dashboard → Receipts; Accounts → Receipt Register (`/merchant/fitness-center/customers/payments/`).

**Page structure**

- Filters: search by name/phone/invoice/email, date presets, membership plan, service, created by, payment mode, status, client rep, gender, subscription status, batch.
- Summary strip: total bill, paid, cancelled, balance; fetched receipts; online/cash/UPI totals.
- Table: invoice no, receipt no, receipt date, customer id/name/phone, receipt added by, plan, start/end, mode, total bill, paid, balance, action (edit, print receipt).
- Actions: Send SMS (bulk to filtered receipts), Export CSV, pagination.

**Clone behavior**

- Receipt numbers sequential per branch; immutable financial fields after posting except via audited adjustment.
- Print view with branch header, member, plan, dates, tax breakup, payment mode, balance, terms.
- CSV export reflects current filters.
- Deleting/cancelling a payment must create an audit record and recalculate the subscription payment status.

### 6.7 Attendance and traffic

**Entry:** Attendance Reports → Client Attendance; Dashboard → Check-ins; member profile → Check in.

**Traffic page**

- Filter modal: gender, current traffic, morning/afternoon/evening, age bands, levels, bounced (no visit 2 weeks), irregular by date, visit 2 weeks, balance due, subscription status (active/inactive/expired/about to expire), present check-in, category, plan, date range, search.
- KPI cards: traffic by gender, current traffic, check-ins by day/time/age/level, bounced, irregular, regular, balance due, subscription status.
- Listing: customer photo/name, fitness centre, check-in time, checkout time, check-in count, subscription status, plan, action.
- Export CSV.

**Clone behavior**

- Check-in validates an active subscription and prevents duplicate open check-ins.
- Checkout sets `checkout_at`; traffic counts open check-ins.
- Manual check-in from dashboard/profile; source recorded.
- Filters are server-side; all counts derive from the same query.
- Timezone: Asia/Kolkata; display 12-hour times.

### 6.8 Batches, classes, and programs

**Add Batch** (`/fitness-center/batch/add-batch/`): name*, info, capacity, room, banner, trainers, services*, start/end date, working days, one or more time slots (start*, end*, gender: unisex/men/women).

**Class flows:** class bookings, calendar, capacity info, batch-wise attendance, waiting list, class attendance register, cancelled/deleted class registers, class feedback, session requests/feedback, daily booking appointments.

**Programs:** Add Program, Program List, Program Attendance.

**Business rules**

- Capacity limits bookings; overflow goes to waiting list; cancellation promotes the first waiting member.
- Working days and slots define class sessions.
- Attendance can be marked per session; no-shows recorded.
- Batches are linked to services and trainers; class bookings require an eligible active subscription.
- Cancel/delete class keeps a register entry; feedback is per class/session.

### 6.9 Trainers and staff

**Add Trainer** (`/fitness-center/trainer/basic-information/`): name*, email*, password*, mobile*, emergency phone, DOB*, gender*, experience, client limit, show in app, service type, employee type*, working days with up to 3 shifts/day, services*, profile photo*, coach-app permissions*, address.

**Add Staff** (`/fitness-center/account/basic-information/`): name*, email*, password*, mobile*, emergency, DOB*, gender*, employee type*, designation*, discounting permission*, only-his-clients*, auto-allocate leads*, allowed fitness centres*, allowed stores*, working days/shifts, profile photo*, payroll (basic pay, period, absent deduction, late penalty), address.

**Lists:** My Trainers, Staff List, Access Control, Staff/Trainer Target, Trainer Leave Requests, Client Transformations.

**Clone behavior**

- Staff/trainer creation creates a login user with role and permissions.
- Password setup via scrypt; no plaintext storage.
- Trainer assignment powers plan/subscription/batch/member filters.
- Payroll is computed from salary settings + attendance/penalties per month; payroll register is derived.
- Targets are per staff/trainer per period with actual sales from receipts.
- Leave requests have approve/reject states.

### 6.10 Appointments

**Entry:** Appointments (`/book-appoinment/`).

- Calendar with month navigation and filters: status, purpose, staff.
- Create modal: status, purpose, comments*, date, start/end time*, customer code* (lookup member/enquiry), appointment with, room, notify client.
- Edit modal: same + rescheduled status; delete.
- Statuses: Open, No Action, Attended, No Show, Cancelled, Rescheduled; purposes include meeting, class, diet consultation, PT session, live video, telephonic, therapy, wellness counselling, fitness test/counselling, steam booking, BMI, foot reflexology, gym tour.

**Clone behavior**

- Calendar day/week/month views; conflict detection for staff/room; client notification queued.
- Appointment status changes audited; "attended" can optionally create a check-in.

### 6.11 Notifications, WhatsApp, SMS, email

- Notification composer: recipient selection, title, body.
- WhatsApp: QR manager (third-party connection), settings, message history; per-member send from profile/list.
- SMS: balance/recharge, DLT settings, bulk send, transactional history, campaign history, recharge history.
- Email: message listing.

**Clone approach:** implement a real local **outbox** with channel, recipient, body, status (`queued`, `sent`, `failed`, `simulated`), timestamps, and retry count. Provide provider adapters behind environment configuration. Without external credentials, the UI labels the channel "not configured", queues the message, and records a simulated delivery event — it never claims a real send. This satisfies "no dummy buttons" while being honest about third-party limits.

### 6.12 Settings and app content

**Fitness Center Settings** (`/fitness-center/app/settings/`) is a long tabbed settings page:

- operations permissions (SMS on enquiry/expiry/birthday, email on bill, live traffic, diet/workout/cardio plans, freeze limit);
- biometric device configuration (ESSL/ETIME, serials, alerts, Vital devices);
- dashboard design and search defaults;
- renewal and PT cancellation rules;
- class limiter and auto-approval for challenge/community posts;
- exercise display settings.

Other settings: invoice settings, currency, measurement settings, services list, permissions, social links/QR, gallery, banners, action items, notices/rules, holidays, equipment, feedback.

**App content:** workout plans, diet plans, recipes, diet foods, exercises, community, challenges/teams.

**Clone behavior**

- Settings stored as typed key/value JSON per branch, validated on save, with defaults.
- App content is CRUD with image upload, publish/unpublish, and ordering.
- Public/app-facing content is read-only from the admin clone unless an app frontend is added.

### 6.13 Dashboard and reports

**Dashboard**

- Branch selector; quick actions: Add Enquiry, Quick Billing, Receipts, Quick Follow Up, QR Codes & Links, Add Quick Member.
- Secondary actions: Irregular Members, Balance Due Register, Upcoming Renewals, Expired Membership Register, Pending Renewals (>7 days).
- Date presets.
- KPI cards: Today's Sale, Collected Payments, Pending Payments, New Clients, Renewals, Upgrade, Check-ins.
- Client counts: Total, Active, Inactive.
- Enquiry counts: Total, Open, Converted, Lost.
- Summary: Follow-ups, Appointments, Classes, Expired Subscriptions, Subscriptions About to Expire, Active/Expired PT, Pending Renewals, Live App Installs, Birthdays, Anniversaries.
- At inspection: 1,130 total clients, 247 active, 801 inactive, 19 about to expire.

**Reports (20)**

Traffic, Members, Enquiry Follow-up Stage, Collection, Subscriptions, Follow-up, Conversion, Enquiry, Enquiry Conversion (staff), Expense, Profit & Loss, Billing, Sales Leaderboard, Daily Collection, PT, Leaderboard, Revenue Forecast, Weight Loss, Lead Source, Branch Analysis.

All reports use date/branch filters and either tables, charts, or both; many support CSV export.

**Clone behavior**

- All counts computed from the same transactional tables (no hard-coded numbers).
- Date ranges inclusive; "today" in Asia/Kolkata.
- Active = subscription end date ≥ today and status active; inactive = no active subscription; expiring = end date within N days (default 7).
- Revenue = sum of non-cancelled payments in range; pending = total billed − paid.
- Report pages share a filter bar, summary strip, table, optional inline SVG chart, CSV export.

### 6.14 Follow-ups

**Follow Up Dashboard:** welcome header, transfer follow-ups, filters (gender, convertibility, status, staff, type, date range, comment author, client rep, enquiry/member, missed/due/done/expected), staff insights toggle, export CSV; list rows with phone, emergency contact, client rep, follow-up type, response, next date, notes, actions.

**Clone behavior:** follow-up queue with tabs (Due, Missed, Done, Expected), bulk transfer, inline reschedule, mark done, convert to member, WhatsApp/notification shortcuts. Overdue is computed, not stored.

### 6.15 Registers and reports semantics

The 28 Accounts pages are views, not entities:

| Register | Source of truth |
|---|---|
| Collection Report | payments received in range |
| Receipt Register | payments with receipt numbers |
| Subscriptions Register | subscriptions created in range |
| Cash Register | payments with mode = cash |
| Session Register / Recorded / Deleted | PT session usage/events |
| Coupon Code Register | subscriptions with coupon |
| Expired / Expiring Registers | subscriptions by end date |
| Balance Due | subscriptions/payments where balance > 0 |
| TAX Register | tax components of payments |
| Write Off Register | audited write-offs |
| Deleted / Cancelled / Transfer / Freeze / Upgrade / Extension / Downgrade | subscription events by type |
| Trial Register | subscriptions with plan.is_free_trial |
| Course Orders | e-commerce course orders |
| Receipt Register Log | audit history of receipt edits |
| Recurring Payments | subscriptions with recurring schedules |
| Payroll Calculator/Register | staff payroll |
| Expense/Vendor | expenses and vendors |

Implementation should expose a shared register engine: filters + columns + CSV + optional print.

---

## 7. Data model

Core entities and relationships. Field lists are the minimum needed to support observed workflows; timestamps and `created_by` are implied on all transactional tables.

### 7.1 Tenant and users

- **branches** — id, name, code, address, phone, email, logo, currency, timezone, settings_json.
- **users** — id, branch_id, role, employee_type, name, email (unique), password_hash, phone, emergency_phone, dob, gender, designation, photo, experience_years, client_limit, show_in_app, service_type, is_active, permissions_json, salary fields, address fields.
- **working_hours** — user_id, weekday, shift_no, start_time, end_time.
- **sessions** — id, user_id, token_hash, expires_at, created_at.
- **audit_log** — id, user_id, action, entity, entity_id, details_json, created_at.

### 7.2 Clients and leads

- **clients** — id, branch_id, code (unique), first_name, last_name, email, phone, alt_phone, dob, gender, address1/2, city, state, country, pincode, company, gst_no, aadhaar, pan, source_promo, source_enquiry, primary_tag, secondary_tag, employment_status, occupation, client_rep_id, assigned_trainer_id, referral_type, referral_user_id, referral_client_id, referral_name, notes, status, app_installed, photo, created_at, updated_at.
- **emergency_contacts** — client_id, name, phone, email, relationship.
- **enquiries** — id, client_id, code, date, handled_by, stage, status, source_promo, source_enquiry, interested_services, expected_value, notes.
- **followups** — id, client_id, enquiry_id, type, assigned_to, response, convertibility, expected_date, expected_amount, due_date, contact_type, notes, status, completed_at.

### 7.3 Membership and billing

- **services** — id, name, category, active.
- **membership_plans** — id, branch_id, name, description, show_in_app, restrict_buy, allow_class_booking, disable_msgs, tenure_value, tenure_unit, is_one_time, freeze_days, weekly_class_limit, is_free_trial, price, discount_price, total_price, sequence, image, appointment_type, terms, active.
- **plan_trainers** — plan_id, user_id, session_count, unlimited_sessions.
- **subscriptions** — id, code, client_id, plan_id, trainer_id, branch_id, start_date, end_date, base_price, selling_price, discount, cgst, sgst, total_amount, status, payment_status, sessions_total, sessions_used, freeze_days_used, previous_subscription_id, notes, created_at.
- **subscription_events** — id, subscription_id, type (freeze/unfreeze/extend/upgrade/downgrade/transfer/cancel/renew/trial), from_date, to_date, amount, fee, new_plan_id, new_client_id, reason, created_by, created_at.
- **payments** — id, receipt_no, invoice_no, client_id, subscription_id, amount, discount, cgst, sgst, total, mode, status, paid_at, next_due_date, notes, created_by, created_at.
- **coupons** — id, code, name, type, value, valid_from, valid_to, min_amount, usage_limit, used_count, active.
- **combo_offers** — id, name, price, valid_from, valid_to, active; combo_plan_items(combo_id, plan_id).

### 7.4 Attendance and classes

- **attendance** — id, client_id, branch_id, subscription_id, batch_id, checkin_at, checkout_at, source, created_by.
- **batches** — id, branch_id, name, info, capacity, room, trainer_id, service_id, start_date, end_date, gender, active.
- **batch_slots** — id, batch_id, weekday, start_time, end_time, gender.
- **batch_members** — batch_id, client_id, joined_at.
- **class_sessions** — id, batch_id, date, start_time, end_time, capacity, room, trainer_id, status.
- **class_bookings** — id, session_id, client_id, status (booked/waiting/attended/no_show/cancelled), booked_at.
- **programs** — id, branch_id, name, description, active; **program_attendance** — program_id, client_id, date, status.
- **appointments** — id, branch_id, client_id, purpose, comments, date, start_time, end_time, handled_by, room, status, notify_client.

### 7.5 Operations

- **expenses** — id, branch_id, category, vendor_id, amount, date, mode, notes, created_by.
- **vendors** — id, name, phone, email, address, gst_no.
- **payroll** — id, user_id, month, base_salary, incentives, deductions, net_pay, status, paid_at.
- **targets** — id, user_id, period, target_amount, achieved_amount.
- **leave_requests** — id, user_id, from_date, to_date, reason, status, decided_by.
- **transformation_records** — client_id, trainer_id, before_image, after_image, weight, notes.

### 7.6 Messaging and content

- **messages** — id, channel (push/sms/whatsapp/email), client_id, recipient, subject, body, status, provider, related_type, related_id, sent_at, error, created_by.
- **content_assets** — id, type (gallery/banner/action/quick_action/notice/rule/social_link/measurement/exercise/recipe/diet_item), title, body, image, metadata_json, active, sort_order.

### 7.7 Training content

- **workout_plans** — id, name, goal, level, days_json.
- **diet_plans** — id, name, calories, meals_json.
- **exercises** — id, name, muscle_group, equipment, media_url.
- **client_workouts** — client_id, workout_plan_id, assigned_at, assigned_by.
- **client_diets** — client_id, diet_plan_id, assigned_at, assigned_by.

### 7.8 Community, challenges, wallet, e-commerce

- **challenges** — id, title, description, start_date, end_date, rules, status.
- **challenge_teams** — id, challenge_id, name; **challenge_members** — team_id, client_id.
- **community_posts** — id, client_id, body, image, status, created_at, moderated_by.
- **wallet_categories** — id, name; **wallet_activities** — id, category_id, name, price, sessions; **wallet_transactions** — id, client_id, activity_id, amount, type, date.
- **stores** — id, branch_id, name; **products** — id, store_id, name, price, stock, image; **orders** — id, store_id, client_id, total, status, created_at; **order_items** — order_id, product_id, qty, price.

**Key relationships**

```
branches 1─* users, clients, membership_plans, batches, expenses
clients 1─* enquiries, followups, subscriptions, payments, attendance,
            appointments, class_bookings, messages, documents
membership_plans 1─* subscriptions
subscriptions 1─* subscription_events, payments
batches 1─* batch_slots, batch_members, class_sessions
class_sessions 1─* class_bookings
users 1─* attendance (created_by), subscriptions (trainer_id), messages
```

---

## 8. Business rules and edge cases

1. **Enquiry vs member:** no subscription = enquiry; an active subscription = member. Deleting the last subscription returns the client to inactive, not deleted.
2. **Status derivation:** active (subscription end ≥ today, status active), expiring (within 7 days by default), expired (end < today), frozen, cancelled, transferred. Client status is derived after every subscription event.
3. **Money:** store integer paise (or REAL with two-decimal rounding). Total = selling price − discount + CGST + SGST. Balance = total − sum(non-cancelled payments). Never allow negative payments; refunds are separate records.
4. **Dates:** start/end inclusive. Freeze extends end date by frozen days. Extension adds days. Upgrade/downgrade takes effect on a chosen date; prorate if the plan price differs.
5. **Renewal:** new subscription starts the day after the current end date unless explicitly backdated; warn on overlap.
6. **Duplicates:** unique phone + branch; unique email where provided; allow alternate mobile flag to bypass the phone requirement for dependants.
7. **Class capacity:** bookings never exceed capacity; waiting list FIFO; cancellation promotes the first waiting booking and notifies.
8. **Attendance:** one open check-in per client; checkout cannot precede check-in; check-in requires an active subscription unless a trial/guest flag is set.
9. **Follow-ups:** due today and overdue appear in the queue; "successful" closes the enquiry; "not interested" requires a reason; bulk transfer reassigns open follow-ups only.
10. **Deletion:** soft-delete clients, plans, coupons, staff, batches, content. Hard-delete only drafts with no references (or never).
11. **Receipts:** sequential per branch; immutable after posting except via audited void/adjustment.
12. **Permissions:** server-side checks; trainers cannot view unassigned clients; staff cannot edit payroll/roles; only owners can change branch settings.
13. **Time zone:** Asia/Kolkata for all "today"/date-range calculations.
14. **Tax:** configurable CGST/SGST rates per branch; display inclusive/exclusive consistently on receipts.
15. **Notifications:** queued messages are retried; failed messages are visible; no silent failures.
16. **Audit:** every lifecycle action, payment change, deletion, permission change, and login failure is logged.

---

## 9. Responsive behavior

| Breakpoint | Behavior |
|---|---|
| ≥1200 px | Two-row nav, 3–4 stat cards per row, two-column member profile |
| 992–1199 px | Nav may wrap; cards 2–3 per row; forms 2 columns |
| 768–991 px | Black `☰ MENU` bar; header stacks; cards 2 per row; profile rail moves above content |
| <768 px | Single column; full-width buttons; tables inside horizontal scroll containers; modals full-screen-ish |
| <480 px | Compact header; search full width; action buttons wrap into 2 columns; no horizontal page overflow |

Mobile captures confirm the current app stacks the header and shows `MENU`, but its quick-action buttons overflow. The clone must set `overflow-x: hidden` on the page shell and use `flex-wrap`/grid for action rows.

---

## 10. Recreation scope

### 10.1 Non-negotiables

- Every nav item rendered in the clone must lead to a working screen.
- Every button, filter, tab, dropdown, and form on a rendered screen must perform a real action or be omitted.
- No placeholder pages, no fake success messages, no inert buttons.
- Data persists in an independent database; totals, lists, and reports are computed from it.
- Responsive layout and accessible controls.
- No copying of the live tenant's personal data; seed the clone with synthetic demo data.

### 10.2 Delivery tiers

**Tier 1 — core operations (must ship first)**

Auth, dashboard, members, enquiries/follow-ups, membership plans, subscriptions, quick billing, payments/receipts, attendance/check-in, batches/classes, trainers, staff, appointments, settings, core reports/registers.

**Tier 2 — operational depth**

Coupons, combo offers, payroll, expenses/vendors, programs, class feedback/registers, targets, leave requests, transformations, invoice settings, holidays/equipment/notices/rules/feedback, measurement settings, app content (gallery/banners/actions/social links), workout/diet/exercise library, notification outbox.

**Tier 3 — extended modules**

Community moderation, challenges/teams, wallet, e-commerce stores/products/orders, tutorials/FAQ. These are real CRUD/local workflows, not integrations.

**Tier 4 — external adapters (honest simulation)**

WhatsApp QR/third-party API, DLT SMS, email delivery, biometric devices, payment gateways, push notifications. Provide provider interfaces + local outbox and device configuration. Without credentials/hardware, the clone labels the channel as not configured and records a simulated event. No button claims a real delivery.

### 10.3 Deliberate exclusions

- Actual WhatsApp/SMS/email delivery, payment capture, and biometric hardware control.
- The customer mobile app and coach app (admin clone only).
- Multi-tenant billing/merchant onboarding for other gyms.
- Importing live tenant data.
- Pixel-identical legacy widget behavior (date pickers/charts) — visual parity is targeted, not DOM parity.

### 10.4 Success criteria

- A new user can log in, add an enquiry, schedule follow-ups, convert to a member, sell a plan, take a part payment, print a receipt, check the member in, book a class, schedule an appointment, and see all counts update on the dashboard and registers.
- Freeze/extend/upgrade/downgrade/transfer/cancel each update subscription dates/status/balances correctly and write an audit event.
- All 152 routes return 200 for an authorized user; unauthorized routes are blocked.
- CSV exports match on-screen filters.
- Mobile 390 px has no horizontal page overflow; keyboard navigation and visible focus work.
- Automated smoke tests cover the critical flows and pass.

---

## 11. Technical architecture for the clone

**Stack decision:** Node.js 24 + Express 5 + EJS + SQLite (`node:sqlite`) + vanilla JS/CSS. No frontend build step. This matches the server-rendered interaction model, keeps the dependency surface small, and makes 152 routes maintainable with shared partials.

```
ydl/
├── server.js                 # bootstrap, port, graceful shutdown
├── src/
│   ├── app.js                # express app, middleware, routes mount
│   ├── db.js                 # connection, migrations, seed
│   ├── auth.js               # sessions, scrypt, CSRF, roles
│   ├── helpers.js            # money/date/status/format utilities
│   ├── validators.js         # server-side validation
│   └── routes/
│       ├── auth.js           # login/logout
│       ├── dashboard.js
│       ├── clients.js        # members, profile, documents
│       ├── enquiries.js      # enquiries, follow-ups
│       ├── plans.js          # membership plans, coupons, combos
│       ├── billing.js        # subscriptions, payments, receipts
│       ├── attendance.js     # check-in/out, traffic
│       ├── classes.js        # batches, sessions, bookings
│       ├── staff.js          # trainers, staff, payroll, targets
│       ├── appointments.js
│       ├── reports.js        # 20 reports + 28 registers via engine
│       ├── settings.js       # branch settings, content
│       ├── messages.js       # outbox, WhatsApp/SMS/email simulation
│       └── extended.js       # wallet, ecommerce, community, challenges
├── views/                    # EJS layout, partials, pages
├── public/                   # app.css, app.js, icons, uploads
├── db/
│   ├── schema.sql
│   └── seed.js
├── tests/                    # node:test smoke/integration tests
├── data/ydl.sqlite           # generated, gitignored
└── README.md
```

**Key implementation choices**

- Server-side rendering with one layout and reusable `table`, `filter`, `form-field`, `modal`, `stat-card`, and `pagination` partials.
- A generic register/report engine (filter schema → SQL → table + CSV) to cover 28 registers and 20 reports without 48 bespoke pages.
- All mutations are POST + redirect (PRG) with CSRF tokens; JSON endpoints only for typeahead, live totals, and calendar data.
- SQLite WAL mode, foreign keys on, prepared statements, transactions for money/lifecycle operations.
- Money stored as integer paise; dates as ISO `YYYY-MM-DD`; times as `HH:MM`.
- Sessions in SQLite; scrypt password hashes; rate-limited login.
- Uploads restricted by MIME/size, stored under `public/uploads/<branch>/`, served with random filenames.
- Print CSS for receipts; CSV generated server-side with formula-injection protection.
- Inline SVG for charts (no chart dependency).
- Seed: 619 Fitness Studio (Kalyanpur), 3 plans, 2 trainers, 2 staff, ~60 synthetic clients, subscriptions/payments/attendance/classes/appointments across the last 90 days, plus content. Credentials documented in README and overridable by env vars.

---

## 12. Build phases

1. **Foundation** — schema, migrations, seed, auth, layout, design tokens, nav, dashboard shell.
2. **People** — clients CRUD, profile tabs, enquiries, follow-ups, documents, medical history.
3. **Money** — plans, subscriptions, quick billing, payments, receipts, coupons, combos, lifecycle events.
4. **Operations** — attendance/traffic, batches, classes/bookings, programs, appointments.
5. **Workforce** — trainers, staff, permissions, payroll, targets, leave, transformations.
6. **Reporting** — dashboard aggregates, 20 analyses, 28 registers, CSV/print.
7. **Configuration & content** — settings, services, app content, workouts/diets/exercises, messaging outbox.
8. **Extended** — community, challenges, wallet, e-commerce, tutorials.
9. **Hardening** — responsive fixes, accessibility, validation, permission tests, smoke tests, README.

Each phase ends with runnable code and a smoke test; no phase is a mock.

---

## 13. Verification plan

- `npm test` — node:test integration tests against a temporary SQLite DB:
  - login/logout, CSRF rejection, role denial;
  - create enquiry → follow-up → convert → subscription → payment → receipt;
  - partial payment/balance; freeze/extend/upgrade/downgrade/transfer/cancel;
  - check-in/checkout and duplicate prevention;
  - class capacity/waiting list;
  - appointment create/edit/cancel;
  - report totals reconcile with seeded transactions;
  - CSV export filter parity.
- Route sweep: authenticated GET of all nav URLs → 200, no template errors.
- Link sweep: no `href="#"` or `javascript:;` for real actions; no empty form actions.
- Manual browser pass at 1440, 1024, 768, 390 px.
- Accessibility: keyboard-only flow, visible focus, labels, contrast, table headers.
- Data integrity: foreign keys, no orphaned payments/subscriptions, balanced receipts.

---

## 14. Known unknowns and decisions

1. **Branding:** the clone will use the "Your Digital Lift" layout and labels with a neutral demo tenant (619 Fitness Studio, Kalyanpur). Change the name/logo if this is for public distribution.
2. **External integrations:** no credentials for WhatsApp/SMS/email/payment/biometric. Tier 4 adapters + local outbox is the honest implementation.
3. **Live data:** not copied. Synthetic seed only.
4. **Hidden screens:** the crawl covers the 152 menu-accessible pages. Screens reachable only through conditional links (e.g., deactivated clients, one-off success pages) may not be in the catalog; they can be added when discovered in implementation.
5. **Payment gateway semantics:** the observed modes and fields are captured; real gateway callbacks are out of scope.
6. **Mobile/coach apps:** not recreated; only the admin web app.

---

## 15. Reproduction checklist (per screen)

When rebuilding a screen from the catalog:

- [ ] Match the page title, location, and nav highlight.
- [ ] Recreate the shell (header/nav/footer) and breadcrumb/title row.
- [ ] Recreate sections in the observed order.
- [ ] Every field has a visible label, correct type, required marker, and server validation.
- [ ] Selects are populated from the database, not hard-coded.
- [ ] Tables support the observed columns, sorting/pagination where needed, and empty states.
- [ ] Filters actually filter server-side and survive pagination.
- [ ] Primary/secondary/destructive actions are wired and permission-checked.
- [ ] Success/error feedback is visible and honest.
- [ ] Modals restore focus and close on Escape.
- [ ] Responsive at 390 px, no horizontal page scroll.
- [ ] Works with keyboard and screen reader labels.
- [ ] Money/date formatting matches the design system.
- [ ] Data changes are reflected in dashboard/reports immediately.
- [ ] Test added for the workflow.

---

*End of inspection documentation. The page catalog (`PAGE-CATALOG.md`) is the exhaustive screen reference; this document is the build contract.*
