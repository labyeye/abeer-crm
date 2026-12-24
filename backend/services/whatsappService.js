/**
 * WhatsApp Cloud API Service
 * Uses Meta WhatsApp Cloud API (no external npm dependencies)
 * Templates are created in Meta WhatsApp Manager.
 *
 * Required env vars:
 *   WA_PHONE_NUMBER_ID   — your WhatsApp Business phone number ID
 *   WA_ACCESS_TOKEN      — permanent or temporary access token
 *   WA_API_VERSION       — e.g. v18.0 (optional, defaults to v18.0)
 */

const https = require("https");
const WhatsAppLog = require("../models/WhatsAppLog");
const { getCategory, parseErrorCode } = require("./templateCategories");

class WhatsAppService {
  constructor() {
    this.phoneNumberId = process.env.WA_PHONE_NUMBER_ID;
    this.accessToken = process.env.WA_ACCESS_TOKEN;
    this.apiVersion = process.env.WA_API_VERSION || "v18.0";
    this.enabled = !!(this.phoneNumberId && this.accessToken);

    if (!this.enabled) {
      console.warn(
        "[WhatsApp] WA_PHONE_NUMBER_ID or WA_ACCESS_TOKEN not set — " +
          "messages will be logged but NOT sent to WhatsApp API.",
      );
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Internal HTTP helper (no axios needed)
  // ─────────────────────────────────────────────────────────────────────────────

  _request(payload) {
    return new Promise((resolve, reject) => {
      const body = JSON.stringify(payload);
      const options = {
        hostname: "graph.facebook.com",
        path: `/${this.apiVersion}/${this.phoneNumberId}/messages`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.accessToken}`,
          "Content-Length": Buffer.byteLength(body),
        },
      };

      console.log(
        "[WhatsApp] Sending payload:",
        JSON.stringify(payload, null, 2),
      );

      const req = https.request(options, (res) => {
        let raw = "";
        res.on("data", (chunk) => (raw += chunk));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(raw);
            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve(parsed);
            } else {
              console.error(
                "[WhatsApp] API error response:",
                JSON.stringify(parsed, null, 2),
              );
              const err = parsed?.error;
              const msg = err
                ? `(#${err.code}) ${err.message}${err.error_data ? " | " + JSON.stringify(err.error_data) : ""}`
                : `HTTP ${res.statusCode}`;
              reject(new Error(msg));
            }
          } catch {
            reject(new Error("Failed to parse WhatsApp API response"));
          }
        });
      });

      req.on("error", reject);
      req.write(body);
      req.end();
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Build components helper
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Build a body component from an array of text parameter values.
   * @param {string[]} params  — array of text strings for {{1}}, {{2}} … slots
   */
  static buildBodyComponent(params = []) {
    return {
      type: "body",
      parameters: params.map((p) => ({ type: "text", text: String(p) })),
    };
  }

  /**
   * Build a header component for document sending.
   * @param {string} documentUrl  — public URL of the PDF
   * @param {string} filename     — filename shown in WhatsApp
   */
  static buildDocumentHeaderComponent(documentUrl, filename = "document.pdf") {
    return {
      type: "header",
      parameters: [
        {
          type: "document",
          document: { link: documentUrl, filename },
        },
      ],
    };
  }

  /**
   * Build a quick-reply button component.
   * @param {number} index    — 0-based button index
   * @param {string} payload  — button payload string
   */
  static buildButtonComponent(index, payload) {
    return {
      type: "button",
      sub_type: "quick_reply",
      index: String(index),
      parameters: [{ type: "payload", payload }],
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Core send function — creates log + calls API
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Send a WhatsApp template message and log it.
   *
   * @param {object} opts
   * @param {string}  opts.to               — recipient phone (digits only, with country code, e.g. "919876543210")
   * @param {string}  opts.recipientName    — display name for logs
   * @param {string}  opts.recipientType    — 'client' | 'staff' | 'admin' | 'custom'
   * @param {string}  opts.entityType       — 'booking' | 'payment' | 'expense' | 'salary' | 'report' | 'photo_selection' | 'general'
   * @param {string}  [opts.entityId]       — MongoDB ObjectId string of the related entity
   * @param {string}  opts.templateName     — exact template name as approved in Meta
   * @param {string}  [opts.languageCode]   — default 'en'
   * @param {Array}   [opts.components]     — array of component objects (header/body/button)
   * @param {string}  [opts.messageType]    — default 'template'
   * @param {string}  [opts.sentBy]         — User ObjectId of sender
   * @param {string}  [opts.branch]         — Branch ObjectId
   * @param {object}  [opts.metadata]       — arbitrary extra data stored in log
   * @param {string}  [opts.automationType] — e.g. 'event_reminder' for dedup
   *
   * @returns {{ success: boolean, logId: string, waMessageId?: string }}
   */
  async sendTemplate(opts) {
    const {
      to,
      recipientName,
      recipientType,
      entityType,
      entityId,
      templateName,
      languageCode = "en",
      messageType = "template",
      sentBy,
      branch,
      metadata = {},
      automationType,
    } = opts;

    // Meta rejects empty text params and params with newlines/tabs/4+ spaces
    // (errors 132000/132012/132018) — normalise every text param up front.
    const cleanText = (v) => {
      const t = String(v ?? "")
        .replace(/[\r\n\t]+/g, " ")
        .replace(/ {2,}/g, " ")
        .trim();
      return !t || t === "undefined" || t === "null" ? "-" : t;
    };
    const components = (opts.components || []).map((c) =>
      Array.isArray(c?.parameters)
        ? {
            ...c,
            parameters: c.parameters.map((p) =>
              p?.type === "text" ? { ...p, text: cleanText(p.text) } : p,
            ),
          }
        : c,
    );

    const raw = String(to || "").replace(/[^0-9]/g, "");
    // Auto-prefix country code 91 for bare 10-digit Indian numbers
    const normalized = raw.length === 10 ? `91${raw}` : raw;
    // Meta requires E.164 format: +<country><number>, minimum 10 digits total
    const phone = `+${normalized}`;

    if (normalized.length < 10) {
      const shortLog = await WhatsAppLog.create({
        entityType,
        entityId: entityId || undefined,
        recipientType,
        recipientName,
        recipientPhone: String(to || ""),
        templateName,
        languageCode,
        messageType,
        status: "failed",
        sentBy: sentBy || undefined,
        branch: branch || undefined,
        metadata,
        automationType: automationType || undefined,
        category: getCategory(templateName),
        requestComponents: components,
        errorMessage: `Invalid phone number "${to}" — too short after normalizing (${normalized.length} digits). Must be at least 10 digits.`,
        failedAt: new Date(),
      });
      console.error(
        `[WhatsApp] Skipped — invalid phone number "${to}" for template "${templateName}"`,
      );
      return {
        success: false,
        logId: shortLog._id.toString(),
        error: "Invalid phone number",
      };
    }

    // 1. Create a pending log entry first
    const log = await WhatsAppLog.create({
      entityType,
      entityId: entityId || undefined,
      recipientType,
      recipientName,
      recipientPhone: phone,
      templateName,
      languageCode,
      messageType,
      status: "pending",
      sentBy: sentBy || undefined,
      branch: branch || undefined,
      metadata,
      automationType: automationType || undefined,
      category: getCategory(templateName),
      requestComponents: components,
    });

    // 2. If WhatsApp API is not configured, mark failed and return
    if (!this.enabled) {
      await WhatsAppLog.findByIdAndUpdate(log._id, {
        status: "failed",
        failedAt: new Date(),
        errorMessage: "WhatsApp API not configured (missing env vars)",
      });
      return {
        success: false,
        logId: log._id.toString(),
        error: "WhatsApp API not configured",
      };
    }

    // 3. Build request payload
    const payload = {
      messaging_product: "whatsapp",
      to: phone,
      type: "template",
      template: {
        name: templateName,
        language: { code: languageCode },
        components,
      },
    };

    try {
      const response = await this._request(payload);
      const waMessageId = response?.messages?.[0]?.id;

      await WhatsAppLog.findByIdAndUpdate(log._id, {
        status: "sent",
        sentAt: new Date(),
        waMessageId: waMessageId || undefined,
      });

      // Admin is notified only once Meta confirms delivery (webhook), never
      // on send or failure — see whatsappController webhook "delivered".

      return { success: true, logId: log._id.toString(), waMessageId };
    } catch (err) {
      const errorMessage = err?.message || "Unknown WhatsApp API error";
      console.error(
        `[WhatsApp] sendTemplate failed — template: "${templateName}", to: ${phone} — ${errorMessage}`,
      );
      await WhatsAppLog.findByIdAndUpdate(log._id, {
        status: "failed",
        failedAt: new Date(),
        errorMessage,
        errorCode: parseErrorCode(errorMessage),
      });

      // Don't throw — caller decides how to handle
      return { success: false, logId: log._id.toString(), error: errorMessage };
    }
  }

  /**
   * Admin visibility for outgoing messages. Called from the delivery webhook
   * only, so the admin hears about messages that were actually DELIVERED and
   * never about failed ones.
   * Skips 'admin' recipients themselves to avoid notifying admin about
   * admin notifications.
   */
  _notifyAdminOfSend({
    recipientType,
    recipientName,
    templateName,
    automationType,
    sentBy,
    branch,
    errorMessage,
  }) {
    if (recipientType === "admin") return;

    const source = automationType ? "Auto" : "Manual";
    const eventTitle = errorMessage
      ? `WhatsApp Send Failed (${source})`
      : `WhatsApp Sent (${source})`;
    const details = [
      `To: ${recipientName || "unknown"} (${recipientType || "unknown"})`,
      `Template: ${templateName}`,
      errorMessage ? `Error: ${errorMessage}` : null,
    ]
      .filter(Boolean)
      .join(" | ");

    this.notifyAdmin({ eventTitle, details, sentBy, branch }).catch(() => {});
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Upload media to WhatsApp and return media_id
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Upload a file buffer to WhatsApp Media API.
   * @param {Buffer} buffer
   * @param {string} mimeType  e.g. 'application/pdf'
   * @param {string} filename
   * @returns {Promise<string>}  the media_id
   */
  uploadMedia(buffer, mimeType, filename) {
    return new Promise((resolve, reject) => {
      const boundary = `----WA${Date.now()}`;
      const CRLF = "\r\n";
      const headerPart = Buffer.from(
        `--${boundary}${CRLF}` +
          `Content-Disposition: form-data; name="messaging_product"${CRLF}${CRLF}` +
          `whatsapp${CRLF}` +
          `--${boundary}${CRLF}` +
          `Content-Disposition: form-data; name="type"${CRLF}${CRLF}` +
          `${mimeType}${CRLF}` +
          `--${boundary}${CRLF}` +
          `Content-Disposition: form-data; name="file"; filename="${filename}"${CRLF}` +
          `Content-Type: ${mimeType}${CRLF}${CRLF}`,
        "utf8",
      );
      const footerPart = Buffer.from(`${CRLF}--${boundary}--${CRLF}`, "utf8");
      const body = Buffer.concat([headerPart, buffer, footerPart]);

      const options = {
        hostname: "graph.facebook.com",
        path: `/${this.apiVersion}/${this.phoneNumberId}/media`,
        method: "POST",
        headers: {
          "Content-Type": `multipart/form-data; boundary=${boundary}`,
          Authorization: `Bearer ${this.accessToken}`,
          "Content-Length": body.length,
        },
      };

      const req = https.request(options, (res) => {
        let raw = "";
        res.on("data", (chunk) => (raw += chunk));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(raw);
            if (parsed.id) {
              resolve(parsed.id);
            } else {
              const msg =
                parsed?.error?.message ||
                `Media upload failed: HTTP ${res.statusCode}`;
              console.error("[WhatsApp] Media upload error:", parsed);
              reject(new Error(msg));
            }
          } catch {
            reject(new Error("Failed to parse media upload response"));
          }
        });
      });

      req.on("error", reject);
      req.write(body);
      req.end();
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Plain text reply (used for button-click auto-responses)
  // ─────────────────────────────────────────────────────────────────────────────

  async sendInboxText(phone, text) {
    if (!this.enabled) throw new Error("WhatsApp is not configured");
    return this._request({
      messaging_product: "whatsapp", to: phone, type: "text", text: { body: text },
    });
  }

  async sendTextReply(to, text) {
    if (!this.enabled) return;
    const raw = String(to).replace(/[^0-9]/g, "");
    const phone = raw.length === 10 ? `91${raw}` : raw;
    const payload = {
      messaging_product: "whatsapp",
      to: phone,
      type: "text",
      text: { body: text },
    };
    try {
      const result = await this._request(payload);
      const messageId = result?.messages?.[0]?.id;
      if (messageId) {
        try {
          const InboxMessage = require("../models/WhatsAppInboxMessage");
          await InboxMessage.updateOne({ messageId }, { $setOnInsert: {
            phone, direction: "outgoing", type: "text", text, sentAt: new Date(),
          } }, { upsert: true });
        } catch (err) {
          console.error("Failed to save WhatsApp inbox reply:", err.message);
        }
      }
    } catch (err) {
      console.error("[WhatsApp] Failed to send text reply:", err.message);
    }
  }

  /**
   * Send a free-form interactive quick-reply button message (session message,
   * not a pre-approved template). WhatsApp caps interactive button messages
   * at 3 buttons — used for the feedback drill-down follow-up.
   * @param {string} to
   * @param {string} bodyText
   * @param {{id: string, title: string}[]} buttons  max 3
   */
  async sendInteractiveButtons(to, bodyText, buttons) {
    if (!this.enabled) return;
    const raw = String(to).replace(/[^0-9]/g, "");
    const phone = raw.length === 10 ? `91${raw}` : raw;
    const payload = {
      messaging_product: "whatsapp",
      to: phone,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: bodyText },
        action: {
          buttons: buttons.slice(0, 3).map((b) => ({
            type: "reply",
            reply: { id: b.id, title: b.title },
          })),
        },
      },
    };
    try {
      await this._request(payload);
    } catch (err) {
      console.error(
        "[WhatsApp] Failed to send interactive buttons:",
        err.message,
      );
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Convenience wrappers for common CRM actions
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Send booking quotation with Accept / Deny quick-reply buttons.
   * Template: booking_quotation
   * Params: {{1}} clientName  {{2}} bookingNumber  {{3}} totalAmount
   */
  async sendBookingQuotation({
    to,
    recipientName,
    clientName,
    bookingNumber,
    totalAmount,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [
      WhatsAppService.buildBodyComponent([
        clientName,
        bookingNumber,
        totalAmount,
      ]),
      WhatsAppService.buildButtonComponent(0, "ACCEPT_QUOTATION"),
      WhatsAppService.buildButtonComponent(1, "DENY_QUOTATION"),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "booking",
      entityId,
      templateName: "booking_quotation",
      components,
      sentBy,
      branch,
      metadata: { clientName, bookingNumber, totalAmount },
    });
  }

  /**
   * Send booking confirmation (with optional PDF URL in header).
   * Template: booking_confirmation
   * Params: {{1}} clientName  {{2}} bookingNumber  {{3}} eventDate
   *         {{4}} venue       {{5}} totalAmount     {{6}} dueAmount
   */
  async sendBookingConfirmation({
    to,
    recipientName,
    clientName,
    bookingNumber,
    eventDate,
    venue,
    totalAmount,
    dueAmount,
    pdfUrl,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [];
    if (pdfUrl) {
      components.push(
        WhatsAppService.buildDocumentHeaderComponent(
          pdfUrl,
          `Invoice-${bookingNumber}.pdf`,
        ),
      );
    }
    components.push(
      WhatsAppService.buildBodyComponent([
        clientName,
        bookingNumber,
        eventDate,
        venue,
        totalAmount,
        dueAmount,
      ]),
    );
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "booking",
      entityId,
      templateName: "booking_confirmation",
      components,
      sentBy,
      branch,
      metadata: {
        clientName,
        bookingNumber,
        eventDate,
        venue,
        totalAmount,
        dueAmount,
      },
    });
  }

  /**
   * Send staff assignment notification.
   * Template: staff_assignment
   * Params: {{1}} staffName  {{2}} bookingNumber  {{3}} eventDateTime  {{4}} service
   *         {{5}} venueAndAddress  {{6}} clientName  {{7}} inventory  {{8}} clientPhone
   */
  async sendStaffAssignment({
    to,
    recipientName,
    staffName,
    bookingNumber,
    eventDateTime,
    service,
    venueAndAddress,
    clientName,
    clientPhone,
    inventory,
    recipientType = "staff",
    sentBy,
    branch,
    entityId,
    automationType,
  }) {
    const components = [
      WhatsAppService.buildBodyComponent([
        staffName,
        bookingNumber,
        eventDateTime,
        service,
        venueAndAddress,
        clientName,
        inventory,
        clientPhone,
      ]),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType,
      entityType: "booking",
      entityId,
      templateName: "staff_assignment",
      components,
      sentBy,
      branch,
      automationType,
      metadata: {
        staffName,
        bookingNumber,
        eventDateTime,
        service,
        venueAndAddress,
        clientName,
        clientPhone,
        inventory,
      },
    });
  }

  /**
   * Tell the client their booking was cancelled.
   * Template: booking_cancelled  — Params: {{1}} clientName  {{2}} bookingNumber
   * If the template is not approved / fails, falls back to a plain text message
   * (delivered when the client messaged us in the last 24h, e.g. right after
   * tapping Accept by mistake).
   */
  async sendBookingCancelled({
    to,
    recipientName,
    clientName,
    bookingNumber,
    sentBy,
    branch,
    entityId,
  }) {
    const res = await this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "booking",
      entityId,
      templateName: "booking_cancelled",
      components: [
        WhatsAppService.buildBodyComponent([clientName, bookingNumber]),
      ],
      sentBy,
      branch,
      automationType: "booking_cancelled_client",
      metadata: { clientName, bookingNumber },
    });
    if (!res?.success) {
      await this.sendTextReply(
        to,
        `Hello ${clientName}, your booking ${bookingNumber} has been cancelled as requested. If this was a mistake or you have any questions, please contact us.`,
      );
    }
    return res;
  }

  /**
   * Tell assigned staff a booking they were told about is cancelled.
   * Template: staff_booking_cancelled — Params: {{1}} staffName  {{2}} bookingNumber
   */
  async sendStaffBookingCancelled({
    to,
    recipientName,
    staffName,
    bookingNumber,
    sentBy,
    branch,
    entityId,
    automationType,
  }) {
    const res = await this.sendTemplate({
      to,
      recipientName,
      recipientType: "staff",
      entityType: "booking",
      entityId,
      templateName: "staff_booking_cancelled",
      components: [
        WhatsAppService.buildBodyComponent([staffName, bookingNumber]),
      ],
      sentBy,
      branch,
      automationType,
      metadata: { staffName, bookingNumber },
    });
    if (!res?.success) {
      await this.sendTextReply(
        to,
        `Hello ${staffName}, booking ${bookingNumber} has been cancelled. You no longer need to attend it.`,
      );
    }
    return res;
  }

  /**
   * Tell a staff member they were removed from a booking, with the full
   * booking details so there is no doubt which one.
   * Template: staff_unassigned
   * Params: {{1}} staffName  {{2}} bookingNumber  {{3}} clientName
   *         {{4}} eventDateTime  {{5}} service  {{6}} venueAndAddress  {{7}} clientPhone
   * Falls back to plain text if the template fails.
   */
  async sendStaffUnassigned({
    to,
    recipientName,
    staffName,
    bookingNumber,
    clientName,
    eventDateTime,
    service,
    venueAndAddress,
    clientPhone,
    sentBy,
    branch,
    entityId,
    automationType,
  }) {
    const v = (x) => (x && String(x).trim() ? String(x) : "-");
    const params = [
      v(staffName),
      v(bookingNumber),
      v(clientName),
      v(eventDateTime),
      v(service),
      v(venueAndAddress),
      v(clientPhone),
    ];
    const res = await this.sendTemplate({
      to,
      recipientName,
      recipientType: "staff",
      entityType: "booking",
      entityId,
      templateName: "staff_unassigned",
      components: [WhatsAppService.buildBodyComponent(params)],
      sentBy,
      branch,
      automationType,
      metadata: {
        staffName,
        bookingNumber,
        clientName,
        eventDateTime,
        service,
        venueAndAddress,
        clientPhone,
      },
    });
    if (!res?.success) {
      await this.sendTextReply(
        to,
        `Hello ${params[0]}, you have been removed from booking ${params[1]}.\n\nClient: ${params[2]} (${params[6]})\nEvent: ${params[3]}\nService: ${params[4]}\nVenue: ${params[5]}\n\nYou no longer need to attend it.`,
      );
    }
    return res;
  }

  /**
   * Send event reminder 2 days before event (to client).
   * Template: event_reminder_client
   * Params: {{1}} clientName  {{2}} bookingNumber  {{3}} eventDate  {{4}} venue  {{5}} time
   */
  async sendEventReminderClient({
    to,
    recipientName,
    clientName,
    bookingNumber,
    eventDateTime,
    service,
    venueAndAddress,
    crewContacts,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [
      WhatsAppService.buildBodyComponent([
        clientName,
        bookingNumber,
        eventDateTime,
        service,
        venueAndAddress,
        crewContacts || "-",
      ]),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "booking",
      entityId,
      templateName: "event_reminder_client_v2",
      components,
      sentBy,
      branch,
      automationType: "event_reminder_client",
      metadata: {
        clientName,
        bookingNumber,
        eventDateTime,
        service,
        venueAndAddress,
        crewContacts,
      },
    });
  }

  /**
   * Send event reminder 2 days before event (to staff).
   * Template: event_reminder_staff
   * Params: {{1}} staffName  {{2}} clientName  {{3}} bookingNumber  {{4}} eventDate  {{5}} venue  {{6}} time
   */
  async sendEventReminderStaff({
    to,
    recipientName,
    staffName,
    clientName,
    bookingNumber,
    eventDate,
    venue,
    time,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [
      WhatsAppService.buildBodyComponent([
        staffName,
        clientName,
        bookingNumber,
        eventDate,
        venue,
        time,
      ]),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "staff",
      entityType: "booking",
      entityId,
      templateName: "event_reminder_staff_v2",
      components,
      sentBy,
      branch,
      automationType: "event_reminder_staff",
      metadata: {
        staffName,
        clientName,
        bookingNumber,
        eventDate,
        venue,
        time,
      },
    });
  }

  /**
   * Send quotation follow-up reminder.
   * Template: quotation_followup
   * Params: {{1}} clientName  {{2}} bookingNumber  {{3}} eventDate  {{4}} totalAmount
   */
  async sendQuotationFollowUp({
    to,
    recipientName,
    clientName,
    bookingNumber,
    eventDate,
    totalAmount,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [
      WhatsAppService.buildBodyComponent([
        clientName,
        bookingNumber,
        eventDate,
        totalAmount,
      ]),
      WhatsAppService.buildButtonComponent(0, "ACCEPT_QUOTATION"),
      WhatsAppService.buildButtonComponent(1, "DENY_QUOTATION"),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "booking",
      entityId,
      templateName: "quotation_followup",
      components,
      sentBy,
      branch,
      automationType: "quotation_followup",
      metadata: { clientName, bookingNumber, eventDate, totalAmount },
    });
  }

  /**
   * Send payment follow-up reminder with the dues-statement PDF as a document header.
   * Template: payment_followup
   * Header: {{1}} document (dues statement PDF, referenced by WhatsApp media id)
   * Body params: {{1}} clientName  {{2}} bookingNumber  {{3}} totalOutstanding  {{4}} dueDate  {{5}} breakdown
   */
  async sendPaymentFollowUp({
    to,
    recipientName,
    clientName,
    bookingNumber,
    dueAmount,
    dueDate,
    sentBy,
    branch,
    entityId,
    documentMediaId,
    documentFilename,
    breakdown,
  }) {
    const components = [
      {
        type: "header",
        parameters: [
          {
            type: "document",
            document: { id: documentMediaId, filename: documentFilename },
          },
        ],
      },
      WhatsAppService.buildBodyComponent([
        clientName,
        bookingNumber,
        String(dueAmount).replace(/^₹\s*/, ""),
        dueDate || "soon",
        breakdown ||
          `${bookingNumber} | ${dueDate || "soon"} | ${dueAmount} due`,
      ]),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "booking",
      entityId,
      templateName: "payment_followup",
      components,
      sentBy,
      branch,
      automationType: "payment_followup",
      metadata: { clientName, bookingNumber, dueAmount, dueDate },
    });
  }

  /**
   * Send payment confirmation.
   * Template: payment_confirmation
   * Params: {{1}} clientName  {{2}} receiptNumber  {{3}} paidAmount  {{4}} remainingAmount  {{5}} date
   */
  async sendPaymentConfirmation({
    to,
    recipientName,
    clientName,
    receiptNumber,
    paidAmount,
    remainingAmount,
    date,
    pdfUrl,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [];
    if (pdfUrl) {
      components.push(
        WhatsAppService.buildDocumentHeaderComponent(
          pdfUrl,
          `Receipt-${receiptNumber}.pdf`,
        ),
      );
    }
    components.push(
      WhatsAppService.buildBodyComponent([
        clientName,
        receiptNumber,
        paidAmount,
        remainingAmount,
        date,
      ]),
    );
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "payment",
      entityId,
      templateName: "payment_confirmation",
      components,
      sentBy,
      branch,
      metadata: {
        clientName,
        receiptNumber,
        paidAmount,
        remainingAmount,
        date,
      },
    });
  }

  /**
   * Send salary paid notification to staff.
   * Template: salary_paid
   * Params: {{1}} staffName  {{2}} period  {{3}} netSalary  {{4}} paymentMethod  {{5}} paymentType
   */
  async sendSalaryPaid({
    to,
    recipientName,
    staffName,
    period,
    netSalary,
    paymentMethod,
    paymentType,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [
      WhatsAppService.buildBodyComponent([
        staffName,
        period,
        netSalary,
        paymentMethod,
        paymentType,
      ]),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "staff",
      entityType: "salary",
      entityId,
      templateName: "salary_paid",
      components,
      sentBy,
      branch,
      metadata: { staffName, period, netSalary, paymentMethod, paymentType },
    });
  }

  /**
   * Send salary advance notification.
   * Template: salary_advance
   * Params: {{1}} staffName  {{2}} advanceAmount  {{3}} date  {{4}} status
   */
  async sendSalaryAdvance({
    to,
    recipientName,
    staffName,
    advanceAmount,
    date,
    status,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [
      WhatsAppService.buildBodyComponent([
        staffName,
        advanceAmount,
        date,
        status,
      ]),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "staff",
      entityType: "salary",
      entityId,
      templateName: "salary_advance",
      components,
      sentBy,
      branch,
      metadata: { staffName, advanceAmount, date, status },
    });
  }

  /**
   * Send expense confirmation.
   * Template: expense_confirmation
   * Params: {{1}} recipientName  {{2}} expenseTitle  {{3}} amount  {{4}} date  {{5}} status
   */
  async sendExpenseConfirmation({
    to,
    recipientName,
    expenseTitle,
    amount,
    date,
    status,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [
      WhatsAppService.buildBodyComponent([
        recipientName,
        expenseTitle,
        amount,
        date,
        status,
      ]),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "staff",
      entityType: "expense",
      entityId,
      templateName: "expense_confirmation",
      components,
      sentBy,
      branch,
      metadata: { recipientName, expenseTitle, amount, date, status },
    });
  }

  /**
   * Send photo selection gallery link.
   * Template: photo_selection
   * Params: {{1}} clientName  {{2}} galleryLink  {{3}} accessCode  {{4}} expiryDate
   */
  async sendPhotoSelection({
    to,
    recipientName,
    clientName,
    selectionDeadline,
    galleryLink,
    accessCode,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [
      WhatsAppService.buildBodyComponent([
        clientName,
        selectionDeadline || "As soon as possible",
        galleryLink,
        accessCode,
      ]),
    ];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "photo_selection",
      entityId,
      templateName: "photo_selection",
      components,
      sentBy,
      branch,
      metadata: { clientName, galleryLink, accessCode, selectionDeadline },
    });
  }

  /**
   * Send a document/report via WhatsApp.
   * Template: send_report
   * Params: {{1}} recipientName  {{2}} reportTitle  {{3}} period
   */
  async sendReport({
    to,
    recipientName,
    reportTitle,
    period,
    documentUrl,
    filename,
    sentBy,
    branch,
    entityId,
  }) {
    const components = [];
    if (documentUrl) {
      components.push(
        WhatsAppService.buildDocumentHeaderComponent(
          documentUrl,
          filename || "Report.pdf",
        ),
      );
    }
    components.push(
      WhatsAppService.buildBodyComponent([recipientName, reportTitle, period]),
    );
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "report",
      entityId,
      templateName: "send_report",
      components,
      sentBy,
      branch,
      metadata: { recipientName, reportTitle, period },
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Admin notification helper (text-style, uses a simple notify template)
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Notify admin about a system event.
   * Template: admin_notification
   * Params: {{1}} eventTitle  {{2}} details
   */
  async notifyAdmin({ eventTitle, details, sentBy, branch }) {
    // PAUSED for now — set to false to resume admin WhatsApp notifications.
    const ADMIN_NOTIFICATIONS_PAUSED = true;
    if (ADMIN_NOTIFICATIONS_PAUSED)
      return { success: false, error: "Admin notifications are paused" };

    const adminPhone = process.env.WA_ADMIN_PHONE;
    if (!adminPhone) return { success: false, error: "WA_ADMIN_PHONE not set" };

    const components = [
      WhatsAppService.buildBodyComponent([eventTitle, details]),
    ];
    return this.sendTemplate({
      to: adminPhone,
      recipientName: "Admin",
      recipientType: "admin",
      entityType: "general",
      templateName: "admin_notification",
      components,
      sentBy,
      branch,
      metadata: { eventTitle, details },
    });
  }

  /**
   * Send feedback request after delivery/completion messages.
   * Step 1 of a two-step 1-5 rating flow (WhatsApp templates cap quick-reply
   * buttons at 3, so the exact number is collected via a follow-up
   * sendInteractiveButtons() session message — see whatsappController.js).
   * Template: feedback_request
   * Params: {{1}} clientName
   * Buttons: "1-2 (Poor)" | "3 (Okay)" | "4-5 (Great)"
   */
  async sendFeedbackRequest({
    to,
    recipientName,
    bookingId,
    branch,
    entityId,
  }) {
    const components = [WhatsAppService.buildBodyComponent([recipientName])];
    return this.sendTemplate({
      to,
      recipientName,
      recipientType: "client",
      entityType: "booking",
      entityId: entityId || bookingId,
      templateName: "feedback_request",
      components,
      automationType: "feedback_request",
      metadata: { recipientName, bookingId },
    });
  }
}

// Export a singleton
const whatsappService = new WhatsAppService();
module.exports = whatsappService;
