# WhatsApp Templates — Full Audit

Generated 2026-07-02. Covers every WhatsApp template send in the codebase: what triggers it, whether it's automatic or manual, whether a PDF is attached, and every parameter-shape/bug found. No code was changed as part of this audit (except the booking PDF fix delivered earlier the same day — see bottom).

---

## 1. Core sending service — `backend/services/whatsappService.js`

`sendTemplate({ to, recipientName, recipientType, entityType, entityId, templateName, components, sentBy, branch, automationType, metadata })` (lines 154-299) is the single low-level function that actually calls the Meta WhatsApp Cloud API. Every send in the app funnels through it. It:

- Normalizes phone numbers (adds `91` prefix only for exactly-10-digit numbers).
- Always logs to `WhatsAppLog` (`pending` → `sent`/`failed`).
- **Side effect / bug:** after any successful send to a `client` recipient whose `templateName` is not in the `NO_FEEDBACK_TEMPLATES` exemption list, it auto-schedules a `feedback_request` message 5 seconds later (deduped 24h). The exemption list is:
  `admin_notification, feedback_request, general_notice, salary_paid, salary_advance, staff_assignment, event_reminder_staff, send_report`
  → **`event_reminder_client` is missing from this list**, so a client gets asked "how was your event?" immediately after being sent a reminder that their event is _about to happen_. Likely unintended.

### Dead wrapper methods (defined but never called anywhere)

Of ~15 convenience methods on the service, only these are actually invoked somewhere in the codebase: `sendBookingQuotation`, `sendQuotationFollowUp`, `sendStaffAssignment`, `sendFeedbackRequest`, `notifyAdmin`. The rest are dead code — and several would throw or misbehave if anyone wired them up later:

- `sendEventReminderClient` (line 583) references undefined variables `eventDate`, `venue`, `time` → `ReferenceError` if called.
- `sendPhotoSelection` (line 924) references undefined `expiryDate` instead of its actual parameter `selectionDeadline` → `ReferenceError` if called.
- `sendStaffAssignment`'s own docstring (lines 492-496) says 5 params; the actual body array sends 7. Whichever is correct, the other is wrong.

---

## 2. Booking lifecycle — automatic sends (`backend/controller/bookingController.js`)

Dedup helper: `_wasAutoSentRecently(bookingId, automationType, withinMinutes=5)` (lines 534-547) — checks `WhatsAppLog` for a same-entity/same-`automationType` log within the window.

| Function                    | Lines   | Trigger                                   | Template                   | PDF?                          | Parameters (in order)                                                                                    |
| --------------------------- | ------- | ----------------------------------------- | -------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| `_autoSendQuotationWA`      | 549-620 | Booking created (fired at line 1541)      | `booking_quotation`        | ✅ `generateBookingPdfBuffer` | clientName, bookingNumber, totalAmount + Accept/Deny quick-reply buttons                                 |
| `_autoSendConfirmationWA`   | 622-700 | Status → `confirmed` (fired at line 1891) | `booking_confirmation`     | ✅                            | clientName, bookingNumber, totalAmount, dueAmount (aggregated across _all_ the client's active bookings) |
| `_autoSendDataCollectionWA` | 702-740 | fired at line 1899                        | `data_collection_reminder` | ❌                            | clientName, bookingNumber, deadline (hardcoded "today + 7 days")                                         |
| `_autoSendWorkCompleteWA`   | 742-790 | fired at line 1906                        | `work_complete`            | ✅                            | clientName, bookingNumber, outstanding (this booking only)                                               |
| `_autoSendWorkDeliverWA`    | 792-842 | fired at line 1915                        | `work_deliver`             | ✅                            | clientName, bookingNumber, deliveryDate                                                                  |

**Manual twins exist for all five** (`sendBookingWhatsAppQuotation`, `...Confirmation`, etc., lines 846-1198), triggered by "Send via WhatsApp" buttons in booking management.

⚠️ **Bug — double-send risk:** the manual HTTP handlers never call `_wasAutoSentRecently` and never tag an `automationType` on the log entry. So if a booking auto-fires (e.g. on creation) and staff then clicks "Send Quotation" manually a minute later, the client gets it twice with no protection.

---

## 3. Scheduled/cron-style sends — `backend/services/whatsappScheduler.js`

No `node-cron` — implemented as a 60-second warmup `setTimeout` then an hourly `setInterval`.

### `processEventReminders()` (lines 55-193)

- Window is actually **tomorrow-noon through day-after-23:59 (~1.5 days)**, despite an inline comment claiming "exactly 2 days." Worth checking if that's intentional.
- Sends `event_reminder_client` (6 params) to the client, and `event_reminder_staff` (6 params) individually to each assigned staff member (dedup key includes staff id, so multiple staff each get their own reminder correctly).

### `processQuotationFollowUps()` (lines 195-233)

- Targets enquiry/pending bookings, 2-day dedup window, calls the live wrapper `sendQuotationFollowUp`.
- ⚠️ **Suspected bug:** reads `booking.pricing.total`, but every other place in the codebase uses `booking.pricing.totalAmount`. If `pricing.total` doesn't exist on the schema, this will render as `₹undefined` in the sent message.

### `processPaymentFollowUps()` (lines 235-352)

- Aggregates all pending/partial bookings per client, then sends **two separate messages** under the same `automationType` (which collapses their dedup/audit tracking into one bucket):
  1. `payment_followup` directly — 5 params (clientName, pendingCount, totalOutstanding, dueDate, breakdown). This is a **third distinct parameter shape** for this template name (see the conflict table in §6).
  2. `send_report` with a dues-statement PDF attached.

---

## 4. Generic/manual endpoints — `backend/controller/whatsappController.js` + `backend/routes/whatsappRoutes.js`

Routes: `/webhook` (GET/POST — Meta verification + inbound events), `/send`, `/send-with-pdf`, `/general-notice`, `/logs`, `/logs/:id`, `/stats`, `/feedback`.

- **`sendMessage`** → generic passthrough behind `/send`; used by most simple manual "Send via WhatsApp" buttons.
- **`sendWithPdf`** → uploads a PDF then sends header+body; used by most PDF-attaching manual buttons (bookings, payments, expenses, special reports).
- **`sendGeneralNotice`** (`general_notice` template) — ⚠️ **no frontend caller found anywhere.** Appears to be a dead/orphaned endpoint — either unfinished feature or leftover.
- **`handleWebhook`** — processes delivery-status callbacks and inbound interactive replies: `ACCEPT_QUOTATION`, `DENY_QUOTATION`, `FEEDBACK_5/4/3` button clicks, plus free-text feedback replies.
  - ⚠️ Phone-number matching for quotation accept/deny only tries 3 normalization variants when looking up the original outbound log — could silently fail to match if the number was originally logged in an unexpected format, leaving the client's tap unprocessed.

### Domain-specific routes (outside `whatsappRoutes.js`)

| Route file               | Template               | Params | PDF               | Notes                                                                                                                                 |
| ------------------------ | ---------------------- | ------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `staffRoutes.js`         | `salary_paid`          | 6      | ❌                |                                                                                                                                       |
| `staffRoutes.js`         | `salary_advance`       | 7      | ❌                |                                                                                                                                       |
| `paymentRoutes.js`       | `payment_confirmation` | 8      | ✅ money receipt  | Manual endpoint **and** an auto-send on payment creation (~line 594) with **no dedup guard** — a retried/duplicate POST double-sends. |
| `dailyExpensesRoutes.js` | `expense_confirmation` | 6      | ✅ payout voucher |                                                                                                                                       |
| `advanceRoutes.js`       | `salary_advance`       | 7      | ❌                | Manual **and** auto-send on advance creation (~line 168), also **no dedup guard**.                                                    |

---

## 5. Frontend call sites

`frontend/src/services/api.ts` exposes `whatsappAPI` (`send`, `sendWithPdf`, `sendGeneralNotice` [orphaned — see §4], `getLogs`/`getLog`/`getStats`/`getFeedback`), plus domain wrappers: `bookingAPI.sendWhatsApp*`, `paymentAPI.sendWhatsAppConfirmation`, `staffAPI.sendWhatsAppSalary*`, `advanceAPI.sendWhatsAppAdvance`, `dailyExpensesAPI.sendWhatsAppPayout`.

- **`BookingManagement.tsx`** — `BookingWhatsAppMenu` builds quotation/confirmation params client-side and **regenerates its own PDF independently** (`captureBookingPdfBlobOffScreen`, html2canvas) instead of using the backend's PDF buffer. This is the same divergence pattern fixed for the auto-send path earlier today — this manual dropdown path is a **second, still-separate** PDF rendering route worth checking once the frontend redeploy lands. Also has a distinct manual `photo_selection` flow (Gallery Link / Access Code / Expiry) via `WhatsAppButton`.
- **`WhatsAppButton.tsx`** — `buildBookingOptions()` includes a template name `event_reminder_professional` that **does not appear anywhere else** in the backend (not in the service, not in the scheduler). Either a naming-drift artifact from a renamed/removed template, or an intentionally separate Meta-side template that was never wired server-side — needs confirming against the actual Meta Business Manager template list. Also builds its own 4th distinct shape for `payment_followup`.
- **`ReceivePayment.tsx`** — `payment_confirmation` via `sendWithPdf`.
- **`DailyExpenses.tsx`**, **`SalaryManagement.tsx`** — server-computed payout/salary/advance sends.
- **`SpecialReports.tsx`** — two `sendWithPdf` buttons (staff report, client report).

---

## 6. Template name → conflicting parameter shapes (the actual bugs to fix)

The same `templateName` string is built with different parameter counts/order in different places. WhatsApp templates are fixed by Meta once approved — only **one** shape per template name can be correct; every other call site sending that name is either silently misplacing text into the wrong template variable, or will get rejected by the Cloud API.

| Template                                         | Conflicting shapes found                                                                                                                              | Verdict                                                                    |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `payment_followup`                               | 3: wrapper method (4 params) / scheduler `processPaymentFollowUps` (5 params) / manual dropdown in `WhatsAppButton.tsx` (~4 params, different fields) | At most one is right. **Needs checking against Meta template.**            |
| `payment_confirmation`                           | 2: dead wrapper (5 params) vs. live `paymentRoutes.js` + frontend (8 params + PDF)                                                                    | Dead wrapper is stale — ignore it, but delete it to stop future confusion. |
| `salary_paid`                                    | 2: dead wrapper (5 params) vs. live `staffRoutes.js` (6 params, different order)                                                                      | Dead wrapper stale.                                                        |
| `salary_advance`                                 | 2: dead wrapper (4 params) vs. live routes (7 params)                                                                                                 | Dead wrapper stale.                                                        |
| `booking_confirmation`                           | 2: dead wrapper (6 params) vs. live `bookingController.js` (4 params)                                                                                 | Live sites are internally consistent; wrapper stale.                       |
| `event_reminder_client` / `event_reminder_staff` | Dead service wrappers (buggy, `ReferenceError`) vs. live inline versions in scheduler                                                                 | Wrappers are both dead **and** broken — safe to delete.                    |
| `event_reminder_professional`                    | Manual-only in `WhatsAppButton.tsx`, no backend automation counterpart at all                                                                         | Flag for confirmation — may be an orphaned/renamed template.               |
| `general_notice`                                 | Backend endpoint exists, zero frontend callers                                                                                                        | Orphaned endpoint.                                                         |

---

## 7. Duplicate-send / dedup inconsistencies

- Booking manual send endpoints bypass `_wasAutoSentRecently` entirely and don't tag `automationType` — auto-send + manual click can double-send.
- Payment-creation and advance-creation auto-sends have **no dedup guard at all** — any retried request duplicates the WhatsApp message.
- The scheduler's own dedup (`wasRecentlySent`, filters by `status in [sent, delivered, read]`) uses different matching semantics than `bookingController._wasAutoSentRecently` (which doesn't filter by status) — two different dedup implementations with different guarantees living side by side.

---

## 8. PDF generator ↔ WhatsApp linkage summary

| Generator                      | Used by                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bookingPdfGenerator.js`       | Booking quotation/confirmation/work-complete/work-deliver (auto + manual backend) — **fixed today** to render the real `BookingPDFTemplate.tsx` via headless browser instead of a hand-written PDFKit clone. The manual dropdown in `BookingManagement.tsx` (`captureBookingPdfBlobOffScreen`) still uses its own separate client-side capture — same divergence risk, not yet addressed. |
| `moneyReceiptPdfGenerator.js`  | Payment confirmation (auto + manual)                                                                                                                                                                                                                                                                                                                                                      |
| `expensePdfGenerator.js`       | Expense payout (manual only — no auto-send)                                                                                                                                                                                                                                                                                                                                               |
| `salaryPdfGenerator.js`        | **Not wired to WhatsApp at all** — salary_paid/salary_advance templates explicitly send no PDF (per inline code comments)                                                                                                                                                                                                                                                                 |
| `duesStatementPdfGenerator.js` | Only used by the scheduler's payment-followup `send_report` message — no manual UI trigger exists for it                                                                                                                                                                                                                                                                                  |

---

## 9. Recommended next steps (no action taken yet — flag for your decision)

1. **Get the real Meta Business Manager template definitions** for `payment_followup`, `payment_confirmation`, `salary_paid`, `salary_advance`, and `event_reminder_professional` — code alone can't tell us which of the conflicting shapes is the one Meta will actually accept.
2. Delete the dead/stale wrapper methods in `whatsappService.js` (`sendEventReminderClient`, `sendPhotoSelection`, and the stale-param versions of `sendPaymentConfirmation`, `sendSalaryPaid`, `sendSalaryAdvance`, `sendBookingConfirmation`) — they're landmines for the next person who wires them up.
3. Add `event_reminder_client` to the `NO_FEEDBACK_TEMPLATES` exemption list, or confirm the "send feedback survey right after a pre-event reminder" behavior is actually wanted.
4. Add a dedup guard to payment-creation and advance-creation auto-sends.
5. Make the manual booking WhatsApp dropdown (`BookingManagement.tsx` → `captureBookingPdfBlobOffScreen`) use the same backend-rendered PDF as the now-fixed automatic sends, instead of its own separate html2canvas capture.
6. Decide whether `sendGeneralNotice`/`general_notice` and `event_reminder_professional` are finished features that need a frontend/backend hookup, or dead code to remove.

---

## Full file list examined

`backend/services/whatsappService.js`, `backend/services/whatsappScheduler.js`, `backend/services/followUpScheduler.js`, `backend/services/automationScheduler.js`, `backend/services/taskAutoAssignment.js`, `backend/services/locationTrackingService.js`, `backend/controller/bookingController.js`, `backend/controller/whatsappController.js`, `backend/controller/quotationController.js`, `backend/controller/staffController.js`, `backend/controller/advanceController.js`, `backend/routes/whatsappRoutes.js`, `backend/routes/paymentRoutes.js`, `backend/routes/staffRoutes.js`, `backend/routes/dailyExpensesRoutes.js`, `backend/routes/advanceRoutes.js`, `backend/models/WhatsAppLog.js`, `backend/models/WhatsAppFeedback.js`, `backend/utils/duesStatementPdfGenerator.js`, `backend/utils/expensePdfGenerator.js`, `backend/utils/moneyReceiptPdfGenerator.js`, `backend/utils/paymentPdfGenerator.js`, `backend/utils/salaryPdfGenerator.js`, `backend/utils/bookingPdfGenerator.js`, `frontend/src/services/api.ts`, `frontend/src/components/bookings/BookingManagement.tsx`, `frontend/src/components/whatsapp/WhatsAppButton.tsx`, `frontend/src/components/whatsapp/WhatsAppLogs.tsx`, `frontend/src/components/whatsapp/WhatsAppFeedbackPage.tsx`, `frontend/src/components/finance/ReceivePayment.tsx`, `frontend/src/components/dailyExpenses/DailyExpenses.tsx`, `frontend/src/components/staff/SalaryManagement.tsx`, `frontend/src/pages/SpecialReports.tsx`, `frontend/src/components/layout/DashboardLayout.tsx`.
