# WhatsApp Integration — Setup & Template Guide

This document covers everything you need to set up and activate the WhatsApp integration inside Abeer CRM.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Meta Developer Setup](#meta-developer-setup)
3. [Environment Variables](#environment-variables)
4. [Webhook Configuration](#webhook-configuration)
5. [Template Designs](#template-designs)
   - [booking_quotation](#1-booking_quotation)
   - [booking_confirmation](#2-booking_confirmation)
   - [staff_assignment](#3-staff_assignment)
   - [event_reminder_client](#4-event_reminder_client)
   - [event_reminder_staff](#5-event_reminder_staff)
   - [quotation_followup](#6-quotation_followup)
   - [payment_followup](#7-payment_followup)
   - [payment_confirmation](#8-payment_confirmation)
   - [expense_confirmation](#9-expense_confirmation)
   - [salary_paid](#10-salary_paid)
   - [salary_advance](#11-salary_advance)
   - [photo_selection](#12-photo_selection)
   - [send_report](#13-send_report)
   - [admin_notification](#14-admin_notification)
6. [Using WhatsApp Buttons in the CRM](#using-whatsapp-buttons-in-the-crm)
7. [Automated Reminders](#automated-reminders)
8. [WhatsApp Logs Page](#whatsapp-logs-page)
9. [Troubleshooting](#troubleshooting)

---

## Architecture Overview

```
CRM Module (frontend)
    │
    │  clicks "WhatsApp" button → opens confirmation modal
    ▼
POST /api/whatsapp/send          ← Express route (protected)
    │
    ├─ Creates WhatsAppLog (status: pending)
    ├─ Calls Meta Cloud API
    │      graph.facebook.com/v18.0/{PHONE_NUMBER_ID}/messages
    └─ Updates log (status: sent / failed)

Meta Cloud API
    │
    │  Delivery webhook events (delivered / read / failed)
    ▼
POST /api/whatsapp/webhook        ← Express route (public, no auth)
    │
    └─ Updates WhatsAppLog status

WhatsApp Logs Page (/whatsapp-logs)
    │
    └─ Reads WhatsAppLog collection with filters & pagination

Automated Scheduler (setInterval, hourly)
    ├─ Event reminders (2 days before event)
    ├─ Quotation follow-ups (every 2 days while pending)
    └─ Payment follow-ups (every 2 days while overdue)
```

**New files added:**

```
backend/
  models/WhatsAppLog.js
  services/whatsappService.js
  services/whatsappScheduler.js
  controller/whatsappController.js
  routes/whatsappRoutes.js

frontend/src/components/whatsapp/
  WhatsAppButton.tsx     ← drop anywhere in existing modules
  WhatsAppLogs.tsx       ← /whatsapp-logs page
```

---

## Meta Developer Setup

### Step 1 — Create a Meta App

1. Go to [developers.facebook.com](https://developers.facebook.com) → **My Apps** → **Create App**
2. Select **Business** as the app type
3. Connect to your Meta Business Account

### Step 2 — Add WhatsApp Product

1. In your app dashboard, click **Add Product** → **WhatsApp** → **Set Up**
2. Under **WhatsApp → Getting Started**, you will see:
   - **Phone Number ID** (copy this → `WA_PHONE_NUMBER_ID`)
   - **WhatsApp Business Account ID**
   - **Temporary Access Token** (for testing only)

### Step 3 — Get a Permanent Token

For production use you need a **System User Access Token** (doesn't expire):

1. Go to [business.facebook.com](https://business.facebook.com) → **Settings** → **System Users**
2. Create a System User with **Admin** role
3. Assign the WhatsApp app to it
4. Generate a token with these permissions:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
5. Copy the token → `WA_ACCESS_TOKEN`

### Step 4 — Add a Phone Number

1. In your Meta App → **WhatsApp → Phone Numbers** → **Add phone number**
2. Verify the number via OTP
3. After verification you will see the **Phone Number ID** — use this as `WA_PHONE_NUMBER_ID`

---

## Environment Variables

Add these to **`backend/.env`**:

```env
# ── WhatsApp Cloud API ──────────────────────────────────────────────────────
WA_PHONE_NUMBER_ID=1234567890123456       # From Meta App > WhatsApp > Getting Started
WA_ACCESS_TOKEN=EAAxxxxxxxxxxxxxxxxxxxxxxx # Permanent System User token
WA_API_VERSION=v18.0                       # Optional, defaults to v18.0
WA_WEBHOOK_VERIFY_TOKEN=my_secret_token    # Any string you choose; set same in Meta webhook config
WA_ADMIN_PHONE=919876543210                # Owner/admin WhatsApp number (with country code, no +)
```

> **Phone number format:** Always include the country code with no `+` or spaces.
> India example: `919876543210` (91 + 10-digit number)

---

## Webhook Configuration

### Step 1 — Set Webhook URL in Meta

1. In your Meta App → **WhatsApp → Configuration** → **Webhooks**
2. Click **Edit** and set:
   - **Callback URL:** `https://backend.abeerobserver.in/api/whatsapp/webhook`
   - **Verify Token:** whatever you set as `WA_WEBHOOK_VERIFY_TOKEN`
3. Click **Verify and Save**
4. Subscribe to these fields:
   - `messages` ✓
   - `message_status_updates` ✓ (for delivered/read/failed)

### Step 2 — Test Verification

Your backend will respond to the GET request Meta sends with the challenge string. Check your server logs for:

```
[WhatsApp Webhook] Verified successfully
```

---

## Template Designs

All templates must be created in **Meta WhatsApp Manager → Message Templates**. Each template needs to be submitted and **approved** (usually 1–24 hours) before it can be sent.

**Common settings for all templates:**

- **Language:** English (`en`) — create Hindi variants separately if needed
- **Category:** Choose the right one (see each template below)
- **Header:** Optional document header for PDF-sending templates

---

### 1. `booking_quotation`

**Category:** Marketing  
**Purpose:** Send booking quotation to client with Accept/Deny buttons.

**Template body:**

```
Dear {{1}},

We have prepared a booking quotation for you! 📸

📋 Booking No: {{2}}
📅 Event Date: {{3}}
📍 Venue: {{4}}
💰 Total Amount: {{5}}

Please review the details and let us know your decision.
We look forward to capturing your special moments!

— Abeer Motion
```

**Buttons (Quick Reply):**
| Index | Button Text | Payload |
|-------|-------------|---------|
| 0 | ✅ Accept | `ACCEPT_QUOTATION` |
| 1 | ❌ Deny | `DENY_QUOTATION` |

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Client name | `Rahul Sharma` |
| `{{2}}` | Booking number | `BK/AMP/2024/001` |
| `{{3}}` | Event date | `15 Dec 2024` |
| `{{4}}` | Venue name | `Hotel Grand Palace` |
| `{{5}}` | Total amount | `₹45,000` |

---

### 2. `booking_confirmation`

**Category:** Utility  
**Purpose:** Confirm booking with invoice PDF attachment.

**Header:** Document (PDF)

**Template body:**

```
Dear {{1}},

Your booking has been confirmed! 🎉

📋 Booking No: {{2}}
📅 Event Date: {{3}}
📍 Venue: {{4}}
💰 Total Amount: {{5}}
💳 Amount Due: {{6}}

Your invoice is attached above. Please make the payment before the event date.

Thank you for choosing Abeer Motion!
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Client name | `Rahul Sharma` |
| `{{2}}` | Booking number | `BK/AMP/2024/001` |
| `{{3}}` | Event date | `15 Dec 2024` |
| `{{4}}` | Venue | `Hotel Grand Palace` |
| `{{5}}` | Total amount | `₹45,000` |
| `{{6}}` | Due amount | `₹22,500` |

---

### 3. `staff_assignment`

**Category:** Utility  
**Purpose:** Notify photographer/videographer about assignment.

**Template body:**

```
Hi {{1}},

You have been assigned to a booking! 📷

👤 Client: {{2}}
📅 Date: {{3}}
📍 Venue: {{4}}
🎯 Your Role: {{5}}

Please confirm your availability and be on time.
Contact the office if you have any questions.

— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Staff name | `Amir Khan` |
| `{{2}}` | Client name | `Rahul Sharma` |
| `{{3}}` | Event date | `15 Dec 2024` |
| `{{4}}` | Venue | `Hotel Grand Palace` |
| `{{5}}` | Role | `Photographer` |

---

### 4. `event_reminder_client`

**Category:** Utility  
**Purpose:** Remind the **booking client** (customer) 2 days before their event. Sent automatically by the scheduler — NOT shown as a manual button.

**Template body:**

```
Dear {{1}},

This is a friendly reminder that your event is in 2 days! ⏰

📋 Booking No: {{2}}
📅 Date: {{3}}
📍 Venue: {{4}}
🕐 Time: {{5}}

Our team will be there on time.
Please ensure the venue is accessible and the balance payment is cleared.

See you soon! 📸
— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Client name | `Rahul Sharma` |
| `{{2}}` | Booking number | `QUT/AMP/2026-2027/0001` |
| `{{3}}` | Event date | `15 Dec 2024` |
| `{{4}}` | Venue | `Hotel Grand Palace` |
| `{{5}}` | Event time | `10:00 AM` |

---

### 4b. `event_reminder_professional`

**Category:** Utility  
**Purpose:** Remind a **professional client** (contracted photographer, videographer etc. who works FOR Abeer and is registered as a client in the system) about an upcoming assignment. Sent manually from the booking row dropdown.

**Template body:**

```
Hi {{1}},

Reminder: You have an assignment coming up! 📸

📋 Booking No: {{2}}
📅 Date: {{3}}
📍 Venue: {{4}}
🕐 Reporting Time: {{5}}

Please ensure your equipment is ready and reach the venue 30 minutes early.
Contact us if you have any questions.

— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Professional's name | `Amir Khan` |
| `{{2}}` | Booking number | `QUT/AMP/2026-2027/0001` |
| `{{3}}` | Event date | `15 Dec 2024` |
| `{{4}}` | Venue | `Hotel Grand Palace` |
| `{{5}}` | Reporting time | `09:30 AM` |

---

### 5. `event_reminder_staff`

**Category:** Utility  
**Purpose:** Remind staff 2 days before the event (automated).

**Template body:**

```
Hi {{1}},

Reminder: You have an assignment in 2 days! 📸

👤 Client: {{2}}
📋 Booking No: {{3}}
📅 Date: {{4}}
📍 Venue: {{5}}
🕐 Time: {{6}}

Please prepare your equipment and reach the venue 30 minutes early.

— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Staff name | `Amir Khan` |
| `{{2}}` | Client name | `Rahul Sharma` |
| `{{3}}` | Booking number | `BK/AMP/2024/001` |
| `{{4}}` | Event date | `15 Dec 2024` |
| `{{5}}` | Venue | `Hotel Grand Palace` |
| `{{6}}` | Event time | `10:00 AM` |

---

### 6. `quotation_followup`

**Category:** Marketing  
**Purpose:** Follow up every 2 days if quotation is pending (automated).

**Template body:**

```
Dear {{1}},

We noticed you haven't responded to our quotation yet. 📋

📋 Booking No: {{2}}
📅 Event Date: {{3}}
💰 Total Amount: {{4}}

We would love to serve you! Please confirm at the earliest to secure your booking date.

Tap below to respond:
```

**Buttons (Quick Reply):**
| Index | Button Text | Payload |
|-------|-------------|---------|
| 0 | ✅ Accept | `ACCEPT_QUOTATION` |
| 1 | ❌ Not Interested | `DENY_QUOTATION` |

**Variables:** Same as `booking_quotation` ({{1}}–{{4}})

---

### 7. `payment_followup`

**Category:** Utility  
**Purpose:** Remind about pending payment every 2 days (automated).

**Template body:**

```
Dear {{1}},

Friendly reminder about your pending payment 💳

📋 Booking No: {{2}}
💰 Amount Due: {{3}}
📅 Due By: {{4}}

Please complete the payment at your earliest convenience to avoid any inconvenience on your event day.

Contact us for payment assistance.
— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Client name | `Rahul Sharma` |
| `{{2}}` | Booking number | `BK/AMP/2024/001` |
| `{{3}}` | Due amount | `₹22,500` |
| `{{4}}` | Due by date | `10 Dec 2024` |

---

### 8. `payment_confirmation`

**Category:** Utility  
**Purpose:** Confirm payment received with receipt PDF.

**Header:** Document (PDF)

**Template body:**

```
Dear {{1}},

Payment received successfully! ✅

🧾 Receipt No: {{2}}
💰 Amount Paid: {{3}}
💳 Remaining Balance: {{4}}
📅 Payment Date: {{5}}

Your receipt is attached above. Thank you for your payment!

— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Client name | `Rahul Sharma` |
| `{{2}}` | Receipt number | `RCP/AMP/2024-2025/0042` |
| `{{3}}` | Paid amount | `₹22,500` |
| `{{4}}` | Remaining | `₹0` |
| `{{5}}` | Payment date | `10 Dec 2024` |

---

### 9. `expense_confirmation`

**Category:** Utility  
**Purpose:** Send payout voucher (PDF) to a **professional client** who worked for Abeer Motion. Confirms their service payment with attached payout slip.

**Header:** Document (PDF) — payout voucher generated by backend

**Template body:**

```
Hi {{1}},

Your payout has been processed! 💰

📝 Service: {{2}}
💵 Amount: {{3}}
📅 Date: {{4}}
✅ Status: {{5}}

Your payout voucher is attached above.
Contact us if you have any questions.

— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Professional client name | `Amir Khan` |
| `{{2}}` | Service / purpose | `Photography - Wedding` |
| `{{3}}` | Amount paid | `₹5,000` |
| `{{4}}` | Date | `10 Dec 2024` |
| `{{5}}` | Status | `Confirmed` |

---

### 10. `salary_paid`

**Category:** Utility  
**Purpose:** Notify staff that salary has been credited.

**Template body:**

```
Hi {{1}},

Your salary has been credited! 💰

📅 Period: {{2}}
💵 Net Salary: {{3}}
🏦 Payment Method: {{4}}
📋 Payment Type: {{5}}

Please check your account and acknowledge receipt.
— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Staff name | `Amir Khan` |
| `{{2}}` | Period | `November 2024` |
| `{{3}}` | Net salary | `₹25,000` |
| `{{4}}` | Payment method | `Bank Transfer` |
| `{{5}}` | Payment type | `Monthly / Per Day / Per Task` |

---

### 11. `salary_advance`

**Category:** Utility  
**Purpose:** Notify advance taken / repayment / settlement.

**Template body:**

```
Hi {{1}},

Salary advance update! 📋

💵 Amount: {{2}}
📅 Date: {{3}}
📊 Status: {{4}}

Please acknowledge this message. Contact admin for any queries.
— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Staff name | `Amir Khan` |
| `{{2}}` | Advance amount | `₹5,000` |
| `{{3}}` | Date | `05 Dec 2024` |
| `{{4}}` | Status | `Advance Taken / Repaid / Settled` |

---

### 12. `photo_selection`

**Category:** Utility  
**Purpose:** Send photo gallery link with access code.

**Template body:**

```
Dear {{1}},

Your photos are ready for selection! 📸🎉

🔗 Gallery Link: {{2}}
🔑 Access Code: {{3}}
⏰ Link Expires: {{4}}

Click the link above, enter the access code, and select your favorite photos. Reply here if you need help.

— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Client name | `Rahul Sharma` |
| `{{2}}` | Gallery link | `https://select.abeerobserver.in/abc123` |
| `{{3}}` | Access code | `XY7K29` |
| `{{4}}` | Expiry date | `31 Dec 2024` or `No expiry` |

---

### 13. `send_report`

**Category:** Utility  
**Purpose:** Send monthly reports to clients or staff.

**Header:** Document (PDF)

**Template body:**

```
Dear {{1}},

Your report is ready! 📊

📋 Report: {{2}}
📅 Period: {{3}}

The report is attached above. Please review and reach out if you have any questions.

— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Recipient name | `Rahul Sharma` |
| `{{2}}` | Report title | `Monthly Booking Summary` |
| `{{3}}` | Period | `November 2024` |

---

### 14. `admin_notification`

**Category:** Utility  
**Purpose:** Notify admin/owner about payments, expenses, and system events.

**Template body:**

```
🔔 Admin Alert — Abeer CRM

📋 Event: {{1}}

{{2}}

— Abeer CRM System
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Event title | `Payment Received` |
| `{{2}}` | Details | `₹22,500 received from Rahul Sharma for BK/AMP/2024/001` |

---

## Using WhatsApp Buttons in the CRM

The `WhatsAppButton` component is ready to drop into any existing page. Import it and use the factory functions for common scenarios.

### Bookings Module

```tsx
import WhatsAppButton, {
  bookingQuotationProps,
  bookingConfirmationProps,
} from '../whatsapp/WhatsAppButton';

// Inside your booking row/card:

// Send quotation
<WhatsAppButton {...bookingQuotationProps(booking)} label="Send Quotation" />

// Send confirmation (pass pdfUrl if you have it)
<WhatsAppButton {...bookingConfirmationProps({ ...booking, pdfUrl })} label="Send Confirmation" />

// Staff assignment — build props inline
<WhatsAppButton
  entityType="booking"
  entityId={booking._id}
  templateName="staff_assignment"
  templateDisplayName="Staff Assignment"
  recipientPhone={staff.whatsapp || staff.phone}
  recipientName={staff.name}
  recipientType="staff"
  variablePreview={[
    { label: 'Staff', value: staff.name },
    { label: 'Client', value: booking.client.name },
    { label: 'Date', value: eventDate },
    { label: 'Venue', value: venue },
    { label: 'Role', value: assignment.role },
  ]}
  components={[{
    type: 'body',
    parameters: [
      { type: 'text', text: staff.name },
      { type: 'text', text: booking.client.name },
      { type: 'text', text: eventDate },
      { type: 'text', text: venue },
      { type: 'text', text: assignment.role },
    ],
  }]}
/>
```

### Payments Module

```tsx
import WhatsAppButton, {
  paymentConfirmationProps,
} from "../whatsapp/WhatsAppButton";

<WhatsAppButton
  {...paymentConfirmationProps({
    ...payment,
    client: payment.client,
    remainingAmount: booking.pricing?.remaining,
    pdfUrl, // optional — PDF share link
  })}
  label="Send Receipt"
/>;
```

### Salary Module

```tsx
import WhatsAppButton, { salaryPaidProps } from "../whatsapp/WhatsAppButton";

<WhatsAppButton
  {...salaryPaidProps({
    _id: salary._id,
    period: `${salary.month} ${salary.year}`,
    netSalary: salary.netSalary,
    paymentMethod: salary.paymentMethod,
    paymentType: "Monthly",
    staff: salary.staff,
  })}
  label="Send Salary Slip"
/>;
```

### Photo Selection Module

```tsx
import WhatsAppButton, {
  photoSelectionProps,
} from "../whatsapp/WhatsAppButton";

<WhatsAppButton
  {...photoSelectionProps({
    bookingId: booking._id,
    clientName: client.name,
    clientPhone: client.whatsapp || client.phone,
    galleryLink: "https://select.abeerobserver.in/abc123",
    accessCode: "XY7K29",
    expiryDate: "31 Dec 2024",
  })}
  label="Send Gallery Link"
/>;
```

### Reports Module

```tsx
<WhatsAppButton
  entityType="report"
  templateName="send_report"
  templateDisplayName="Monthly Report"
  recipientPhone={client.whatsapp || client.phone}
  recipientName={client.name}
  recipientType="client"
  variablePreview={[
    { label: "Recipient", value: client.name },
    { label: "Report", value: "Monthly Booking Summary" },
    { label: "Period", value: "November 2024" },
  ]}
  components={[
    {
      type: "header",
      parameters: [
        {
          type: "document",
          document: { link: pdfUrl, filename: "Report-Nov-2024.pdf" },
        },
      ],
    },
    {
      type: "body",
      parameters: [
        { type: "text", text: client.name },
        { type: "text", text: "Monthly Booking Summary" },
        { type: "text", text: "November 2024" },
      ],
    },
  ]}
/>
```

---

## Automated Reminders

The scheduler runs automatically when the server starts (hourly checks). No manual intervention needed.

| Job                     | Trigger             | Condition                                                                         |
| ----------------------- | ------------------- | --------------------------------------------------------------------------------- |
| Event Reminder — Client | 2 days before event | Booking not completed/cancelled, reminder not yet sent                            |
| Event Reminder — Staff  | 2 days before event | Staff assigned to booking, reminder not yet sent                                  |
| Quotation Follow-up     | Hourly check        | Booking status is `enquiry` or `pending`, no follow-up in last 2 days             |
| Payment Follow-up       | Hourly check        | Booking confirmed but payment `pending` or `partial`, no follow-up in last 2 days |

To disable any specific automation, comment out the relevant call in `backend/services/whatsappScheduler.js`.

---

## WhatsApp Logs Page

Navigate to **WhatsApp Logs** in the sidebar (visible to Chairman and Admin roles).

**Features:**

- Summary stats cards (click to filter by status)
- Search by recipient name, phone, or template name
- Filter by status: Pending / Sent / Delivered / Read / Failed
- Filter by entity type: Booking / Payment / Expense / Salary / Report / Photo Selection
- Date range filter
- Paginated table (50 per page)
- Detail drawer — click "Details" to see full log including error messages, timestamps, and metadata

---

## Troubleshooting

### Messages not sending

- Check `WA_PHONE_NUMBER_ID` and `WA_ACCESS_TOKEN` are set correctly in `.env`
- Verify the phone number has been approved in Meta
- Ensure templates are **approved** — templates under review will fail
- Check server logs: `[WhatsApp] WA_PHONE_NUMBER_ID or WA_ACCESS_TOKEN not set` means env vars are missing

### Webhook not receiving updates

- The webhook URL must be publicly accessible (not localhost)
- Verify the `WA_WEBHOOK_VERIFY_TOKEN` matches what you set in Meta's webhook configuration
- In Meta App → WhatsApp → Configuration → Webhooks, confirm subscription to `messages` and `message_status_updates`
- Check firewall / nginx rules allow POST to `/api/whatsapp/webhook`

### Templates failing with "template not found"

- Template names are **case-sensitive** — must match exactly
- Template must be **approved** (not just submitted)
- Template language must match — if you created it as `en_US`, use `en_US` not `en`

### Automated reminders not firing

- Check server logs for `[WA Scheduler] Started — running hourly`
- Reminders fire after a 60-second delay on startup, then every hour
- Client/staff must have a phone number stored in the `whatsapp` or `phone` field
- If a reminder was already sent within the dedup window, it won't re-send

### "Number not in format" error from Meta

- Phone numbers must include the country code with no `+` or spaces
- India: `919876543210` (not `+91 98765 43210`)

---

## Quick Reference — Template Variables Summary

| Template                      | {{1}}             | {{2}}         | {{3}}        | {{4}}        | {{5}}          | {{6}}      |
| ----------------------------- | ----------------- | ------------- | ------------ | ------------ | -------------- | ---------- |
| `booking_quotation`           | Client name       | Booking no.   | Event date   | Venue        | Total amount   | —          |
| `booking_confirmation`        | Client name       | Booking no.   | Event date   | Venue        | Total amount   | Due amount |
| `staff_assignment`            | Staff name        | Client name   | Event date   | Venue        | Role           | —          |
| `event_reminder_client`       | Client name       | Booking no.   | Event date   | Venue        | Time           | —          |
| `event_reminder_professional` | Professional name | Booking no.   | Event date   | Venue        | Reporting time | —          |
| `event_reminder_staff`        | Staff name        | Client name   | Booking no.  | Event date   | Venue          | Time       |
| `quotation_followup`          | Client name       | Booking no.   | Event date   | Total amount | —              | —          |
| `payment_followup`            | Client name       | Booking no.   | Due amount   | Due date     | —              | —          |
| `payment_confirmation`        | Client name       | Receipt no.   | Paid amount  | Remaining    | Date           | —          |
| `expense_confirmation`        | Recipient name    | Service/Purpose | Amount     | Date         | Payment method | —          |
| `salary_paid`                 | Staff name        | Period        | Net salary   | Method       | Payment type   | —          |
| `salary_advance`              | Staff name        | Amount        | Date         | Status       | —              | —          |
| `photo_selection`             | Client name       | Gallery link  | Access code  | Expiry date  | —              | —          |
| `data_collection_reminder`    | Client name       | Booking no.   | Deadline     | —            | —              | —          |
| `work_complete`               | Client name       | Booking no.   | Outstanding  | —            | —              | —          |
| `work_deliver`                | Client name       | Booking no.   | Delivery date| —            | —              | —          |
| `send_report`                 | Recipient name    | Report title  | Period       | —            | —              | —          |
| `admin_notification`          | Event title       | Details       | —            | —            | —              | —          |

---

## Missing Template Designs

These three templates are used by the code but were not in the original setup guide. Create them in Meta WhatsApp Manager → Message Templates.

### 15. `data_collection_reminder`

**Category:** Utility  
**Purpose:** Ask client to submit pending data (photos, event details) for their booking.

**Template body:**
```
Dear {{1}},

We need a few more details to complete your booking. 📋

📋 Booking No: {{2}}
⏰ Please submit your details/photos by: {{3}}

Kindly share the required information at the earliest to avoid delays.

Thank you!
— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Client name | `Rahul Sharma` |
| `{{2}}` | Booking number | `INV/AMP/2025-2026/0001` |
| `{{3}}` | Deadline date | `15 Jun 2025` |

---

### 16. `work_complete`

**Category:** Utility  
**Purpose:** Notify client that editing/post-production work is complete and payment is pending.

**Header:** Document (PDF — final invoice)

**Template body:**
```
Dear {{1}},

Your work is complete! 🎉✨

📋 Booking No: {{2}}
💳 Outstanding Amount: {{3}}

Your edited photos/videos are ready. Please clear the outstanding amount to receive your final delivery.

Thank you for choosing Abeer Motion!
— Abeer Motion
```

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Client name | `Rahul Sharma` |
| `{{2}}` | Booking number | `INV/AMP/2025-2026/0001` |
| `{{3}}` | Outstanding amount | `₹10,000` |

---

### 17. `work_deliver`

**Category:** Utility  
**Purpose:** Confirm final delivery of work to client. Add a Review button to collect Google Reviews.

**Header:** Document (PDF — final invoice)

**Template body:**
```
Dear {{1}},

Your work has been delivered! 🎊📸

📋 Booking No: {{2}}
📅 Delivery Date: {{3}}

Your photos/videos have been shared with you. We hope you love them!
If you have any corrections, please let us know within 7 days.

Thank you for trusting Abeer Motion. We'd love your feedback! 🙏
— Abeer Motion
```

**Button (Call to Action — URL):**
| Type | Button Text | URL |
|------|-------------|-----|
| URL  | ⭐ Leave a Review | `https://g.page/r/YOUR_GOOGLE_REVIEW_LINK` |

> Replace `YOUR_GOOGLE_REVIEW_LINK` with your actual Google Business review link.
> This button is **static** — no extra component needed from the API side.

**Variables:**
| Variable | Description | Example |
|----------|-------------|---------|
| `{{1}}` | Client name | `Rahul Sharma` |
| `{{2}}` | Booking number | `INV/AMP/2025-2026/0001` |
| `{{3}}` | Delivery date | `02 Jun 2025` |
