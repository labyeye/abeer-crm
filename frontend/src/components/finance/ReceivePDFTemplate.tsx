import { forwardRef } from "react";
import logo from "../../images/logo.png";

interface PaymentData {
  _id: string;
  receiptNumber?: string;
  date: string;
  client: {
    name?: string;
    displayName?: string;
    address?: string;
    phone?: string;
    email?: string;
    gstin?: string;
  };
  booking?: {
    _id?: string;
    bookingNumber?: string;
    title?: string;
    functionDetails?: {
      date?: string;
      venue?: string;
    };
    pricing?: {
      totalAmount?: number;
      advanceAmount?: number;
      remainingAmount?: number;
    };
  };
  bookings?: any[];
  allocations?: {
    booking: string;
    amount: number;
  }[];
  amount: number;
  method: string;
  notes?: string;
  branch?: { name?: string; code?: string };
  company?: { name?: string; address?: string };
  advanceCredit?: number;
  useAdvance?: boolean;
  advanceAmount?: number;
}

interface ReceivePDFTemplateProps {
  data: PaymentData;
}

const ReceivePDFTemplate = forwardRef<HTMLDivElement, ReceivePDFTemplateProps>(
  ({ data }, ref) => {
    // Helper function to convert number to words
    const numberToWords = (num: number): string => {
      if (num === 0) return "Zero";

      const ones = [
        "",
        "One",
        "Two",
        "Three",
        "Four",
        "Five",
        "Six",
        "Seven",
        "Eight",
        "Nine",
      ];
      const tens = [
        "",
        "",
        "Twenty",
        "Thirty",
        "Forty",
        "Fifty",
        "Sixty",
        "Seventy",
        "Eighty",
        "Ninety",
      ];
      const teens = [
        "Ten",
        "Eleven",
        "Twelve",
        "Thirteen",
        "Fourteen",
        "Fifteen",
        "Sixteen",
        "Seventeen",
        "Eighteen",
        "Nineteen",
      ];

      const convertLessThanThousand = (n: number): string => {
        if (n === 0) return "";
        if (n < 10) return ones[n];
        if (n < 20) return teens[n - 10];
        if (n < 100)
          return (
            tens[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + ones[n % 10] : "")
          );
        return (
          ones[Math.floor(n / 100)] +
          " Hundred" +
          (n % 100 !== 0 ? " " + convertLessThanThousand(n % 100) : "")
        );
      };

      if (num < 1000) return convertLessThanThousand(num);
      if (num < 100000) {
        const thousands = Math.floor(num / 1000);
        const remainder = num % 1000;
        return (
          convertLessThanThousand(thousands) +
          " Thousand" +
          (remainder !== 0 ? " " + convertLessThanThousand(remainder) : "")
        );
      }
      if (num < 10000000) {
        const lakhs = Math.floor(num / 100000);
        const remainder = num % 100000;
        return (
          convertLessThanThousand(lakhs) +
          " Lakh" +
          (remainder !== 0 ? " " + numberToWords(remainder) : "")
        );
      }

      const crores = Math.floor(num / 10000000);
      const remainder = num % 10000000;
      return (
        convertLessThanThousand(crores) +
        " Crore" +
        (remainder !== 0 ? " " + numberToWords(remainder) : "")
      );
    };

    const amountInWords = numberToWords(Math.floor(data.amount)) + " Only";

    // Format date
    const formatDate = (dateStr?: string) => {
      if (!dateStr) return "-";
      const date = new Date(dateStr);
      const day = String(date.getDate()).padStart(2, "0");
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const year = date.getFullYear();
      return `${day}.${month}.${year}`;
    };

    // Get payment method display
    const getPaymentMethodDisplay = (method: string) => {
      const methods: Record<string, string> = {
        cash: "💵 Cash",
        card: "💳 Card",
        upi: "📱 UPI",
        bank_transfer: "🏦 Bank Transfer",
        cheque: "📝 Cheque",
        other: "🔄 Other",
      };
      return methods[method] || method;
    };

    return (
      <div
        ref={ref}
        className="bg-white p-8 font-sans text-black"
        style={{ width: "210mm", minHeight: "297mm", fontSize: "10px" }}
      >
        {/* Header Section */}
        <div className="mb-3">
          <div className="text-center">
            <h1 className="text-xl font-bold">PAYMENT RECEIPT</h1>
          </div>

          <div className="flex">
            {/* Company Info */}
            <div className="flex items-start w-1/2 pr-3">
              <img
                src={logo}
                alt="Company Logo"
                className="w-16 h-16 mr-0 object-contain"
              />
              <div className="text-[9px] leading-tight">
                <div className="font-bold text-[11px] mb-1">
                  {data.company?.name || "Abeer Motion Picture Pvt. Ltd."}
                </div>
                <div className="mb-0.5">
                  Address: DRB MALL, Mothijheel, Muzaffarpur, Bihar-842001,
                  INDIA
                </div>
                <div className="mb-0.5">
                  Mobile: +91 9835654377 +91 9939392175
                </div>
                <div className="mb-0.5">
                  Email: reportabeermotionpicture@gmail.com
                </div>
                <div className="mb-0.5">CIN: U59111BR2024TTC070910</div>
                <div className="mb-0.5">GSTIN: 10ABBCA2108A1ZX</div>

                <div className="mb-0.5">Bank: HDFC Bank</div>
                <div className="mb-0.5">A/c No: 50200101348320</div>
                <div className="mb-0.5">IFSC: HDFC0003716</div>
              </div>
            </div>

            {/* Receipt Details */}
            <div className="w-1/2 pl-3 border-l-2 border-black text-[9px]">
              <div className="grid grid-cols-2 gap-y-0.5 gap-x-2">
                <div className="font-semibold">Client Name:</div>
                <div className="font-semibold">
                  {data.client.name || data.client.displayName || "-"}
                </div>

                {data.client.address && (
                  <>
                    <div>Address:</div>
                    <div>
                      {typeof data.client.address === "string"
                        ? data.client.address
                        : typeof data.client.address === "object" &&
                          data.client.address !== null
                        ? Object.values(data.client.address)
                            .filter(Boolean)
                            .join(", ")
                        : "-"}
                    </div>
                  </>
                )}

                {data.client.phone && (
                  <>
                    <div>Phone:</div>
                    <div>{data.client.phone}</div>
                  </>
                )}

                {data.client.email && (
                  <>
                    <div>Email:</div>
                    <div>{data.client.email}</div>
                  </>
                )}

                <div>Receipt No:</div>
                <div>{data.receiptNumber || data._id?.slice(-8) || "-"}</div>

                {data.branch?.name && (
                  <>
                    <div>Branch:</div>
                    <div>{data.branch.name}</div>
                  </>
                )}

                <div>Receipt Date:</div>
                <div>{formatDate(data.date)}</div>

                {data.client.gstin && (
                  <>
                    <div>GSTIN:</div>
                    <div>{data.client.gstin}</div>
                  </>
                )}

                <div>Payment Method:</div>
                <div className="font-semibold">
                  {getPaymentMethodDisplay(data.method)}
                </div>
              </div>

              {/* Payment Summary */}
              <div className="mt-2 pt-2 border-t border-gray-300">
                <div className="grid grid-cols-2 gap-y-0.5 text-[8px]">
                  <div>Amount Received:</div>
                  <div className="font-semibold text-green-600">
                    ₹{Number(data.amount).toFixed(2)}
                  </div>

                  {data.useAdvance && data.advanceAmount && (
                    <>
                      <div>Advance Used:</div>
                      <div className="font-semibold text-purple-600">
                        ₹{Number(data.advanceAmount).toFixed(2)}
                      </div>
                    </>
                  )}

                  {data.advanceCredit && data.advanceCredit > 0 && (
                    <>
                      <div>Advance Credit:</div>
                      <div className="font-semibold text-blue-600">
                        ₹{Number(data.advanceCredit).toFixed(2)}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Payment Details Table */}
        <div className="border-2 border-black mb-3">
          <div className="bg-gray-100 border-b-2 border-black">
            <div className="grid grid-cols-12 font-bold text-[10px] py-1.5 px-2">
              <div className="col-span-10 border-r border-black px-2">
                PAYMENT DESCRIPTION
              </div>
              <div className="col-span-2 px-2 text-right">AMOUNT</div>
            </div>
          </div>

          <div className="min-h-[600px]">
            {/* Multi-booking payments */}
            {data.allocations && data.allocations.length > 0 ? (
              data.allocations.map((allocation, index) => {
                const booking = data.bookings?.find(
                  (b) => b._id === allocation.booking
                );
                return (
                  <div
                    key={index}
                    className="grid grid-cols-12 text-[9px] py-1.5 px-2 border-b border-gray-300"
                  >
                    <div className="col-span-10 border-r border-black px-1.5">
                      <div className="text-[8px] leading-relaxed">
                        <span className="font-semibold">
                          Payment for Booking:{" "}
                          {booking?.bookingNumber ||
                            booking?.title ||
                            allocation.booking}
                        </span>
                        {booking?.functionDetails?.date && (
                          <span className="italic ml-2">
                            • Date: {formatDate(booking.functionDetails.date)}
                          </span>
                        )}
                        {booking?.functionDetails?.venue && (
                          <span className="italic ml-2">
                            • Venue:{" "}
                            {typeof booking.functionDetails.venue === "string"
                              ? booking.functionDetails.venue
                              : typeof booking.functionDetails.venue ===
                                  "object" &&
                                booking.functionDetails.venue !== null
                              ? (booking.functionDetails.venue as any).name ||
                                Object.values(booking.functionDetails.venue)
                                  .filter(Boolean)
                                  .join(", ")
                              : "-"}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="col-span-2 px-1.5 text-right">
                      ₹{" "}
                      {allocation.amount.toLocaleString("en-IN", {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 0,
                      })}
                    </div>
                  </div>
                );
              })
            ) : (
              /* Single booking payment */
              <div className="grid grid-cols-12 text-[9px] py-1.5 px-2 border-b border-gray-300">
                <div className="col-span-10 border-r border-black px-1.5">
                  <div className="text-[8px] leading-relaxed">
                    <span className="font-semibold">
                      {data.booking
                        ? `Payment for Booking: ${
                            data.booking.bookingNumber ||
                            data.booking.title ||
                            "N/A"
                          }`
                        : "Advance Payment / General Payment"}
                    </span>
                    {data.booking?.functionDetails?.date && (
                      <span className="italic ml-2">
                        • Date: {formatDate(data.booking.functionDetails.date)}
                      </span>
                    )}
                    {data.booking?.functionDetails?.venue && (
                      <span className="italic ml-2">
                        • Venue:{" "}
                        {typeof data.booking.functionDetails.venue === "string"
                          ? data.booking.functionDetails.venue
                          : typeof data.booking.functionDetails.venue ===
                              "object" &&
                            data.booking.functionDetails.venue !== null
                          ? (data.booking.functionDetails.venue as any).name ||
                            Object.values(data.booking.functionDetails.venue)
                              .filter(Boolean)
                              .join(", ")
                          : "-"}
                      </span>
                    )}
                    {data.notes && (
                      <div className="text-gray-600 mt-1 italic">
                        Note: {data.notes}
                      </div>
                    )}
                  </div>
                </div>
                <div className="col-span-2 px-1.5 text-right">
                  ₹{" "}
                  {data.amount.toLocaleString("en-IN", {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 0,
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Totals Section */}
          <div className="border-t-2 border-black">
            {/* Payment Method Row */}
            <div className="grid grid-cols-12 text-[9px] py-1 px-2 border-b border-gray-300">
              <div className="col-span-10 border-r border-black px-1.5">
                <span className="font-semibold">Payment Method:</span>{" "}
                {getPaymentMethodDisplay(data.method)}
              </div>
              <div className="col-span-2 px-1.5"></div>
            </div>

            {/* Advance Used Row */}
            {data.useAdvance &&
              data.advanceAmount &&
              data.advanceAmount > 0 && (
                <div className="grid grid-cols-12 text-[9px] py-1 px-2 border-b border-gray-300 bg-purple-50">
                  <div className="col-span-10 border-r border-black px-1.5 text-right font-semibold">
                    Advance Balance Used:
                  </div>
                  <div className="col-span-2 px-1.5 text-right font-semibold text-purple-600">
                    ₹
                    {Number(data.advanceAmount).toLocaleString("en-IN", {
                      minimumFractionDigits: 0,
                      maximumFractionDigits: 0,
                    })}
                    /-
                  </div>
                </div>
              )}

            {/* Grand Total Row */}
            <div className="grid grid-cols-12 text-[10px] py-1 px-2 bg-gray-100 font-bold">
              <div className="col-span-10 border-r border-black px-1.5">
                {amountInWords}
              </div>
              <div className="col-span-2 px-1.5 text-right text-[11px]">
                ₹
                {data.amount.toLocaleString("en-IN", {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}
                /-
              </div>
            </div>
          </div>
        </div>

        {/* Booking Summary (if single booking) */}

        {/* Signatory Section */}
        <div className="flex justify-between mt-16 mb-8 px-4">
          <div className="text-center">
            <div className="border-t border-black w-48 mb-1"></div>
            <div className="text-[9px] font-semibold">Client Signature</div>
          </div>
          <div className="text-center">
            <div className="border-t border-black w-48 mb-1"></div>
            <div className="text-[9px] font-semibold">Authorized Signatory</div>
          </div>
        </div>

        <div className="text-center text-[9px] italic mb-2 text-gray-600">
          This is a computer generated receipt. No signature required.
        </div>
      </div>
    );
  }
);

ReceivePDFTemplate.displayName = "ReceivePDFTemplate";

export default ReceivePDFTemplate;
