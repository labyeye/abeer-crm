---
name: whatsapp-template-fixes
description: All WhatsApp template parameter count mismatches fixed June 2026 — canonical param counts per template
metadata:
  type: project
---

Root cause of all "NOT WORKING" WhatsApp messages: code was sending wrong number of parameters vs Meta-approved templates.

**Canonical param counts (after fixes):**
- `booking_quotation`: 5 — clientName, bookingNo, eventDate, venue, totalAmount + 2 buttons
- `booking_confirmation`: 6 — clientName, bookingNo, eventDate, venue, totalAmount, dueAmount + PDF header
- `staff_assignment`: 5 — staffName, clientName, eventDate, venue, role
- `event_reminder_client`: 5 — clientName, bookingNo, eventDate, venue, time
- `event_reminder_professional`: 5 — name, bookingNo, eventDate, venue, reportingTime
- `event_reminder_staff`: 6 — staffName, clientName, bookingNo, eventDate, venue, time
- `quotation_followup`: 4 + 2 buttons
- `payment_followup`: 4
- `payment_confirmation`: 5 — clientName, receiptNo, paidAmount, remaining, date + PDF header
- `expense_confirmation`: 5 — recipientName, purpose, amount, date, paymentMethod + PDF header
- `salary_paid`: 5 — staffName, period, netSalary, method, paymentType + PDF header
- `salary_advance`: 4 — staffName, amount, date, status + PDF header
- `photo_selection`: 4 — clientName, galleryLink, accessCode, expiry (ORDER MATTERS — link before code)
- `data_collection_reminder`: 3 — clientName, bookingNo, deadline
- `work_complete`: 3 — clientName, bookingNo, outstanding + PDF header
- `work_deliver`: 3 — clientName, bookingNo, deliveryDate + PDF header + optional Review URL button
- `send_report`: 3 — recipientName, reportTitle, period + PDF header
- `admin_notification`: 2 — eventTitle, details

**Why:** Template param count must match exactly what's approved in Meta WhatsApp Manager. Extra params = API error 400.

**Admin notification:** Requires WA_ADMIN_PHONE env var. Now called on: new booking created, payment received.

**Missing templates added to WHATSAPP_SETUP.md:** data_collection_reminder (#15), work_complete (#16), work_deliver (#17).

**work_deliver review button:** Static URL CTA button, no API component needed — user must add it in Meta template manager pointing to Google Reviews URL.
