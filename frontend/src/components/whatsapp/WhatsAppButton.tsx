import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Send, Loader2, CheckCircle, AlertCircle } from "lucide-react";
import { whatsappAPI, bookingAPI } from "../../services/api";
import { ACTION_BTN } from "../ui/ActionButton";

// ─── Official WhatsApp SVG Icon ───────────────────────────────────────────────
export const WhatsAppIcon: React.FC<{ className?: string }> = ({
  className = "w-4 h-4",
}) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="currentColor"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface VariablePreviewItem {
  label: string;
  value: string;
}

export interface WhatsAppButtonProps {
  entityType:
    | "booking"
    | "payment"
    | "expense"
    | "salary"
    | "report"
    | "photo_selection"
    | "general";
  entityId?: string;
  templateName: string;
  templateDisplayName?: string;
  recipientPhone: string;
  recipientName: string;
  recipientType?: "client" | "staff" | "admin" | "custom";
  languageCode?: string;
  variablePreview?: VariablePreviewItem[];
  components?: Array<Record<string, unknown>>;
  className?: string;
  size?: "sm" | "md";
  label?: string;
  iconOnly?: boolean;
  disabled?: boolean;
  onSuccess?: (logId: string) => void;
  /** When provided, replaces the default whatsappAPI.send() call entirely. */
  sendFn?: () => Promise<{
    success: boolean;
    data?: { logId?: string; error?: string };
  }>;
  /** When true, clicking the button sends immediately without a confirmation dialog. */
  directSend?: boolean;
}

// ─── Send Modal (shared) ──────────────────────────────────────────────────────

interface SendModalProps {
  open: boolean;
  onClose: () => void;
  templateName: string;
  templateDisplayName: string;
  recipientName: string;
  recipientPhone: string;
  variablePreview: VariablePreviewItem[];
  onSend: () => Promise<void>;
  sending: boolean;
  result: { success: boolean; message: string } | null;
}

export const WhatsAppSendModal: React.FC<SendModalProps> = ({
  open,
  onClose,
  templateName,
  templateDisplayName,
  recipientName,
  recipientPhone,
  variablePreview,
  onSend,
  sending,
  result,
}) => {
  if (!open) return null;
  // Portal to <body>: inside a transformed table/page wrapper `fixed` would be
  // positioned relative to that wrapper and the modal would need scrolling.
  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center px-4 bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#25D366] flex items-center justify-center shadow-sm">
              <WhatsAppIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">
                Send via WhatsApp
              </p>
              <p className="text-xs text-gray-500">{templateDisplayName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4">
          {/* Recipient */}
          <div className="flex items-center gap-3 bg-gray-50 rounded-xl p-3">
            <div className="w-8 h-8 rounded-full bg-[#25D366]/10 flex items-center justify-center shrink-0">
              <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">
                {recipientName}
              </p>
              <p className="text-xs text-gray-400 font-mono">
                {recipientPhone}
              </p>
            </div>
          </div>

          {/* Template */}
          <div>
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5">
              Template
            </p>
            <code className="text-xs bg-gray-100 text-gray-600 px-2.5 py-1 rounded-md">
              {templateName}
            </code>
          </div>

          {/* Variables */}
          {variablePreview.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                Message Content
              </p>
              <div className="bg-gray-50 rounded-xl p-3 space-y-2">
                {variablePreview.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs">
                    <span className="text-gray-400 min-w-[100px] shrink-0">
                      {item.label}
                    </span>
                    <span className="text-gray-800 font-medium break-all">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Result */}
          {result && (
            <div
              className={`flex items-center gap-2 p-3 rounded-xl text-sm font-medium ${
                result.success
                  ? "bg-green-50 text-green-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {result.success ? (
                <CheckCircle className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              {result.message}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t bg-gray-50 rounded-b-2xl">
          <button
            onClick={onClose}
            disabled={sending}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 disabled:opacity-50 rounded-lg hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            onClick={onSend}
            disabled={sending || !!result?.success}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#25D366] text-white text-sm font-semibold rounded-xl hover:bg-[#20b858] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            {sending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Sending…
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Send Message
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

// ─── WhatsAppButton ───────────────────────────────────────────────────────────

const WhatsAppButton: React.FC<WhatsAppButtonProps> = ({
  entityType,
  entityId,
  templateName,
  templateDisplayName,
  recipientPhone,
  recipientName,
  recipientType = "custom",
  languageCode = "en",
  variablePreview = [],
  components = [],
  className = "",
  size = "sm",
  label,
  iconOnly = false,
  disabled = false,
  onSuccess,
  sendFn,
  directSend = false,
}) => {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const displayName =
    templateDisplayName ||
    templateName.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const handleSend = async () => {
    setSending(true);
    setResult(null);
    try {
      const res = sendFn
        ? await sendFn()
        : await whatsappAPI.send({
            to: recipientPhone,
            recipientName,
            recipientType,
            entityType,
            entityId,
            templateName,
            languageCode,
            components,
          });
      if (res.success) {
        setResult({ success: true, message: "Sent!" });
        onSuccess?.(res.data?.logId || "");
        setTimeout(() => {
          setOpen(false);
          setResult(null);
        }, 1800);
      } else {
        setResult({
          success: false,
          message:
            res.data?.error || "Failed to send. Check WhatsApp API config.",
        });
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err as { response?: { data?: { message?: string } } })?.response
              ?.data?.message || "Network error";
      setResult({ success: false, message: msg });
    } finally {
      setSending(false);
    }
  };

  const isIconOnly = iconOnly || label === "";

  // directSend mode: clicking sends immediately, no modal
  if (directSend) {
    return (
      <button
        onClick={() => {
          if (!sending) handleSend();
        }}
        disabled={disabled || !recipientPhone || sending}
        title={
          !recipientPhone
            ? "No phone number"
            : `Send ${displayName} via WhatsApp`
        }
        className={
          isIconOnly
            ? `${ACTION_BTN.whatsapp} ${className}`
            : `inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                result?.success
                  ? "bg-green-100 text-green-700"
                  : result
                    ? "bg-red-100 text-red-700"
                    : "bg-[#25D366]/10 text-[#25D366] hover:bg-[#25D366]/20"
              } ${size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-sm"} ${className}`
        }
      >
        {sending ? (
          <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v8H4z"
            />
          </svg>
        ) : (
          <WhatsAppIcon
            className={
              isIconOnly ? "w-4 h-4" : size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"
            }
          />
        )}
        {!isIconOnly &&
          (result?.success
            ? "Sent!"
            : result
              ? "Failed"
              : sending
                ? "Sending…"
                : label !== undefined
                  ? label
                  : "Send via WhatsApp")}
      </button>
    );
  }

  return (
    <>
      <button
        onClick={() => {
          setResult(null);
          setOpen(true);
        }}
        disabled={disabled || !recipientPhone}
        title={
          !recipientPhone
            ? "No phone number"
            : `Send ${displayName} via WhatsApp`
        }
        className={
          isIconOnly
            ? `${ACTION_BTN.whatsapp} ${className}`
            : `inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors bg-[#25D366]/10 text-[#25D366] hover:bg-[#25D366]/20 disabled:opacity-40 disabled:cursor-not-allowed ${size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-sm"} ${className}`
        }
      >
        <WhatsAppIcon
          className={
            isIconOnly ? "w-4 h-4" : size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"
          }
        />
        {!isIconOnly && (label !== undefined ? label : "WhatsApp")}
      </button>

      <WhatsAppSendModal
        open={open}
        onClose={() => !sending && setOpen(false)}
        templateName={templateName}
        templateDisplayName={displayName}
        recipientName={recipientName}
        recipientPhone={recipientPhone}
        variablePreview={variablePreview}
        onSend={handleSend}
        sending={sending}
        result={result}
      />
    </>
  );
};

export default WhatsAppButton;

// ─── BookingWhatsAppMenu ──────────────────────────────────────────────────────
// Dropdown button that shows all relevant WhatsApp templates for a booking row.
// Shows the WhatsApp icon; on click shows a small popover with template options.

export interface BookingOption {
  label: string;
  templateName: string;
  templateDisplayName: string;
  variablePreview: VariablePreviewItem[];
  components: Array<Record<string, unknown>>;
}

interface BookingWhatsAppMenuProps {
  recipientPhone: string;
  recipientName: string;
  entityId: string;
  options: BookingOption[];
  /**
   * When provided, quotation/confirmation templates capture the styled PDF
   * off-screen and send directly — no modal shown.
   * Returns { success, error? }
   */
  captureSendFn?: (
    templateName: string,
  ) => Promise<{ success: boolean; data?: { error?: string } }>;
}

export const BookingWhatsAppMenu: React.FC<BookingWhatsAppMenuProps> = ({
  recipientPhone,
  recipientName,
  entityId,
  options,
  captureSendFn,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<BookingOption | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // The picker is portaled to <body> with its own backdrop (click closes it),
  // so no document-level outside-click handler: it fired on mousedown for
  // clicks inside the portal, unmounted the picker before the option's click
  // registered, and the template modal never opened.

  const handleSend = async () => {
    if (!selected) return;

    // For PDF-document templates, capture the styled PDF off-screen and send directly
    if (
      captureSendFn &&
      (selected.templateName === "booking_quotation" ||
        selected.templateName === "booking_confirmation")
    ) {
      setSending(true);
      setResult(null);
      try {
        const res = await captureSendFn(selected.templateName);
        if (res.success) {
          setResult({ success: true, message: "Sent!" });
          setTimeout(() => {
            setSelected(null);
            setResult(null);
          }, 2000);
        } else {
          setResult({
            success: false,
            message: res.data?.error || "Failed to send.",
          });
        }
      } catch (err: any) {
        setResult({ success: false, message: err?.message || "Send failed." });
      } finally {
        setSending(false);
      }
      return;
    }

    setSending(true);
    setResult(null);
    try {
      // Booking templates that go through dedicated backend endpoints
      const bookingEndpointTemplates: Record<string, () => Promise<unknown>> = {
        booking_quotation: () => bookingAPI.sendWhatsAppQuotation(entityId!),
        booking_confirmation: () =>
          bookingAPI.sendWhatsAppConfirmation(entityId!),
        data_collection_reminder: () =>
          bookingAPI.sendWhatsAppDataCollection(entityId!),
        work_complete: () => bookingAPI.sendWhatsAppWorkComplete(entityId!),
        work_deliver: () => bookingAPI.sendWhatsAppWorkDeliver(entityId!),
        payment_followup: () =>
          bookingAPI.sendWhatsAppPaymentReminder(entityId!),
      };

      if (entityId && bookingEndpointTemplates[selected.templateName]) {
        const res = (await bookingEndpointTemplates[
          selected.templateName
        ]()) as { success: boolean; data?: { error?: string } };
        if (res.success) {
          setResult({ success: true, message: "Message sent successfully!" });
          setTimeout(() => {
            setSelected(null);
            setResult(null);
          }, 1800);
        } else {
          setResult({
            success: false,
            message:
              res.data?.error || "Failed to send. Check WhatsApp API config.",
          });
        }
        return;
      }

      const res = await whatsappAPI.send({
        to: recipientPhone,
        recipientName,
        recipientType: "client",
        entityType: "booking",
        entityId,
        templateName: selected.templateName,
        components: selected.components,
      });
      if (res.success) {
        setResult({ success: true, message: "Message sent successfully!" });
        setTimeout(() => {
          setSelected(null);
          setResult(null);
        }, 1800);
      } else {
        setResult({
          success: false,
          message:
            res.data?.error || "Failed to send. Check WhatsApp API config.",
        });
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err as { response?: { data?: { message?: string } } })?.response
              ?.data?.message || "Network error";
      setResult({ success: false, message: msg });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="relative inline-block" ref={ref}>
      {/* WhatsApp icon trigger */}
      <button
        onClick={() => setMenuOpen((v) => !v)}
        disabled={!recipientPhone}
        title={!recipientPhone ? "No phone number" : "Send via WhatsApp"}
        className={ACTION_BTN.whatsapp}
      >
        <WhatsAppIcon className="w-4 h-4" />
      </button>

      {/* Template picker modal */}
      {menuOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
            onClick={() => setMenuOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-4 bg-[#25D366]/10 border-b border-gray-100">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0">
                    <WhatsAppIcon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-gray-900">
                      Send via WhatsApp
                    </h3>
                    <p className="text-xs text-gray-500 truncate">
                      {recipientName || "Client"}
                      {recipientPhone ? ` · ${recipientPhone}` : ""}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setMenuOpen(false)}
                  className="text-gray-400 hover:text-gray-700 text-2xl leading-none px-1"
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
              <div className="p-3 max-h-[70vh] overflow-y-auto space-y-1.5">
                {options.map((opt) => (
                  <button
                    key={opt.templateName}
                    onClick={() => {
                      setSelected(opt);
                      setMenuOpen(false);
                      // Reminder sends the client's total dues, not this
                      // booking's balance — preview the same figure.
                      if (opt.templateName === "payment_followup" && entityId) {
                        bookingAPI
                          .getClientNetDues(entityId)
                          .then((r: any) => {
                            const amt = Math.max(
                              0,
                              Math.round(r?.data?.totalDuesAmount || 0),
                            );
                            setSelected((cur) =>
                              cur?.templateName === "payment_followup"
                                ? {
                                    ...cur,
                                    variablePreview: cur.variablePreview.map(
                                      (v) =>
                                        v.label === "Outstanding"
                                          ? {
                                              ...v,
                                              value: `₹${amt.toLocaleString("en-IN")}`,
                                            }
                                          : v,
                                    ),
                                  }
                                : cur,
                            );
                          })
                          .catch(() => {});
                      }
                    }}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-gray-100 text-left hover:border-[#25D366] hover:bg-[#25D366]/5 transition-colors"
                  >
                    <WhatsAppIcon className="w-4 h-4 text-[#25D366] shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-gray-800">
                        {opt.label}
                      </span>
                      <span className="block text-xs text-gray-400 truncate">
                        {opt.templateDisplayName}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Send modal */}
      {selected && (
        <WhatsAppSendModal
          open={!!selected}
          onClose={() => !sending && (setSelected(null), setResult(null))}
          templateName={selected.templateName}
          templateDisplayName={selected.templateDisplayName}
          recipientName={recipientName}
          recipientPhone={recipientPhone}
          variablePreview={selected.variablePreview}
          onSend={handleSend}
          sending={sending}
          result={result}
        />
      )}
    </div>
  );
};

// ─── Factory helpers (used by parent pages to build props) ───────────────────

export function buildBookingOptions(booking: {
  _id: string;
  bookingNumber: string;
  status?: string;
  functionDetails?: {
    date?: string;
    time?: { start?: string };
    venue?: { name?: string };
  };
  functionDetailsList?: Array<{
    date?: string;
    time?: { start?: string };
    venue?: { name?: string; address?: string };
    service?: string;
    event?: string;
    serviceType?: string | string[];
  }>;
  pricing?: { totalAmount?: number; remainingAmount?: number };
  client?: { name?: string; phone?: string; whatsapp?: string };
  staffAssignment?: Array<{ staff?: { name?: string; phone?: string } }>;
  inventorySelection?: Array<{ name?: string }>;
}): BookingOption[] {
  const clientName = booking.client?.name || "";
  const fd = (booking.functionDetails ||
    booking.functionDetailsList?.[0] ||
    {}) as {
    date?: string;
    time?: { start?: string };
    venue?: { name?: string; address?: string };
    service?: string;
    event?: string;
    serviceType?: string | string[];
  };
  const date = fd.date
    ? new Date(fd.date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "TBD";
  const venue = fd.venue?.name || "TBD";
  const venueAndAddress = fd.venue?.address
    ? `${fd.venue.name}, ${fd.venue.address}`
    : venue;
  const time = fd.time?.start || "TBD";
  const eventDateTime = `${date}, ${time}`;
  const serviceTypeRaw = fd.serviceType;
  const serviceTypes = Array.isArray(serviceTypeRaw)
    ? serviceTypeRaw.join(", ")
    : serviceTypeRaw || "";
  const service =
    [fd.service || fd.event || "", serviceTypes].filter(Boolean).join(" - ") ||
    "Photography";
  // Inventory is chosen per event (functionDetailsList[].inventorySelection).
  const inventory =
    (
      (booking.functionDetailsList?.[0] as any)?.inventorySelection ||
      booking.inventorySelection ||
      []
    )
      .map((i: any) => i?.name)
      .filter(Boolean)
      .join(", ") || "-";
  const clientPhone = booking.client?.phone || booking.client?.whatsapp || "";
  const clientContact = `${clientName}${clientPhone ? " - " + clientPhone : ""}`;
  const total = `₹${(booking.pricing?.totalAmount || 0).toLocaleString("en-IN")}`;
  const due = `₹${(booking.pricing?.remainingAmount || 0).toLocaleString("en-IN")}`;
  const bn = booking.bookingNumber || "";

  const options: BookingOption[] = [
    {
      label: "Send Quotation",
      templateName: "booking_quotation",
      templateDisplayName: "Booking Quotation",
      variablePreview: [
        { label: "Client", value: clientName },
        { label: "Booking No.", value: bn },
        { label: "Total Amount", value: total },
      ],
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: clientName },
            { type: "text", text: bn },
            { type: "text", text: total },
          ],
        },
        {
          type: "button",
          sub_type: "quick_reply",
          index: "0",
          parameters: [{ type: "payload", payload: "ACCEPT_QUOTATION" }],
        },
        {
          type: "button",
          sub_type: "quick_reply",
          index: "1",
          parameters: [{ type: "payload", payload: "DENY_QUOTATION" }],
        },
      ],
    },
    {
      label: "Send Invoice",
      templateName: "booking_confirmation",
      templateDisplayName: "Invoice",
      variablePreview: [
        { label: "Client", value: clientName },
        { label: "Invoice No.", value: bn },
        { label: "Total Amount", value: total },
        { label: "Outstanding", value: due },
      ],
      components: [],
    },
    {
      label: "Send Event Reminder (Professional)",
      templateName: "event_reminder_professional",
      templateDisplayName: "Event Reminder — Professional",
      variablePreview: [
        { label: "Name", value: clientName },
        { label: "Booking No.", value: bn },
        { label: "Date & Time", value: eventDateTime },
        { label: "Service", value: service },
        { label: "Venue", value: venueAndAddress },
        { label: "Client Contact", value: clientContact },
        { label: "Inventory", value: inventory },
        { label: "Event", value: fd.event || "Event" },
      ],
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: clientName },
            { type: "text", text: bn },
            { type: "text", text: eventDateTime },
            { type: "text", text: service },
            { type: "text", text: venueAndAddress },
            { type: "text", text: clientContact },
            { type: "text", text: inventory },
            { type: "text", text: fd.event || "Event" },
          ],
        },
      ],
    },
    {
      label: "Send Payment Reminder",
      templateName: "payment_followup",
      templateDisplayName: "Payment Reminder (Dues Statement)",
      variablePreview: [
        { label: "Client", value: clientName },
        { label: "Report", value: "Dues Statement PDF" },
        { label: "Outstanding", value: "Calculating…" },
      ],
      components: [],
    },
    {
      label: "Data Collection Reminder",
      templateName: "data_collection_reminder",
      templateDisplayName: "Data Collection Reminder",
      variablePreview: [
        { label: "Client", value: clientName },
        { label: "Booking No.", value: bn },
        { label: "Deadline", value: "1 week from today" },
      ],
      components: [],
    },
    {
      label: "Work Complete",
      templateName: "work_complete",
      templateDisplayName: "Work Complete",
      variablePreview: [
        { label: "Client", value: clientName },
        { label: "Booking No.", value: bn },
        { label: "Outstanding", value: due },
      ],
      components: [],
    },
    {
      label: "Work Delivered",
      templateName: "work_deliver",
      templateDisplayName: "Work Delivered",
      variablePreview: [
        { label: "Client", value: clientName },
        { label: "Booking No.", value: bn },
        { label: "Delivery Date", value: "Today" },
      ],
      components: [],
    },
  ];

  return options;
}

// Keep old factory functions for backward compatibility with other modules
export function paymentConfirmationProps(payment: {
  _id: string;
  receiptNumber?: string;
  amount?: number;
  date?: string;
  client?: { name?: string; phone?: string; whatsapp?: string };
  remainingAmount?: number;
  pdfUrl?: string;
}) {
  const client = payment.client;
  const date = payment.date
    ? new Date(payment.date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : new Date().toLocaleDateString("en-IN");

  const bodyParams = [
    { type: "text", text: client?.name || "" },
    { type: "text", text: payment.receiptNumber || "" },
    { type: "text", text: `₹${payment.amount || 0}` },
    { type: "text", text: `₹${payment.remainingAmount || 0}` },
    { type: "text", text: date },
  ];

  const components: Record<string, unknown>[] = [];
  if (payment.pdfUrl) {
    components.push({
      type: "header",
      parameters: [
        {
          type: "document",
          document: {
            link: payment.pdfUrl,
            filename: `Receipt-${payment.receiptNumber}.pdf`,
          },
        },
      ],
    });
  }
  components.push({ type: "body", parameters: bodyParams });

  return {
    entityType: "payment" as const,
    entityId: payment._id,
    templateName: "payment_confirmation",
    templateDisplayName: "Payment Confirmation",
    recipientPhone: client?.whatsapp || client?.phone || "",
    recipientName: client?.name || "Client",
    recipientType: "client" as const,
    variablePreview: [
      { label: "Client Name", value: client?.name || "" },
      { label: "Receipt No.", value: payment.receiptNumber || "" },
      { label: "Paid Amount", value: `₹${payment.amount || 0}` },
      { label: "Remaining Due", value: `₹${payment.remainingAmount || 0}` },
      { label: "Date", value: date },
    ],
    components,
  };
}

export function salaryPaidProps(salary: {
  _id: string;
  period: string;
  netSalary: number;
  paymentMethod?: string;
  paymentType?: string;
  staff?: { name?: string; phone?: string; whatsapp?: string };
}) {
  const staff = salary.staff;
  return {
    entityType: "salary" as const,
    entityId: salary._id,
    templateName: "salary_paid",
    templateDisplayName: "Salary Paid",
    recipientPhone: staff?.whatsapp || staff?.phone || "",
    recipientName: staff?.name || "Staff",
    recipientType: "staff" as const,
    variablePreview: [
      { label: "Staff Name", value: staff?.name || "" },
      { label: "Period", value: salary.period },
      { label: "Net Salary", value: `₹${salary.netSalary}` },
      {
        label: "Payment Method",
        value: salary.paymentMethod || "Bank Transfer",
      },
      { label: "Payment Type", value: salary.paymentType || "Monthly" },
    ],
    components: [
      {
        type: "body",
        parameters: [
          { type: "text", text: staff?.name || "" },
          { type: "text", text: salary.period },
          { type: "text", text: `₹${salary.netSalary}` },
          { type: "text", text: salary.paymentMethod || "Bank Transfer" },
          { type: "text", text: salary.paymentType || "Monthly" },
        ],
      },
    ],
  };
}

export function photoSelectionProps(data: {
  bookingId?: string;
  clientName: string;
  clientPhone: string;
  galleryLink: string;
  accessCode: string;
  selectionDeadline?: string;
}) {
  return {
    entityType: "photo_selection" as const,
    entityId: data.bookingId,
    templateName: "photo_selection",
    templateDisplayName: "Photo Selection Link",
    recipientPhone: data.clientPhone,
    recipientName: data.clientName,
    recipientType: "client" as const,
    variablePreview: [
      { label: "Client Name", value: data.clientName },
      {
        label: "Selection Deadline",
        value: data.selectionDeadline || "As soon as possible",
      },
      { label: "Gallery Link", value: data.galleryLink },
      { label: "Access Code", value: data.accessCode },
    ],
    components: [
      {
        type: "body",
        parameters: [
          { type: "text", text: data.clientName },
          {
            type: "text",
            text: data.selectionDeadline || "As soon as possible",
          },
          { type: "text", text: data.galleryLink },
          { type: "text", text: data.accessCode },
        ],
      },
    ],
  };
}
