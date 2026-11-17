import { forwardRef } from "react";
import logo from "../../images/logo.png";

interface BankAccountDetails {
  holderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
}

interface ReimbursementItem {
  _id?: string;
  purpose: string;
  qty: number;
  amount: number;
  reimbursementType: "bank transfer" | "upi" | "cash";
  status: "pending" | "approved" | "rejected";
  bankAccountDetails?: BankAccountDetails;
  upiId?: string;
  date: string;
}

interface ReimbursementData {
  _id: string;
  staff?: {
    _id: string;
    name: string;
    employeeId?: string;
    designation?: string;
    phone?: string;
    email?: string;
  };
  client?: {
    _id: string;
    name: string;
    phone?: string;
    email?: string;
  };
  booking?: {
    _id: string;
    bookingNumber: string;
  };
  items: ReimbursementItem[];
  totalQty: number;
  totalAmount: number;
  notes?: string;
  branch?: {
    _id: string;
    name: string;
    code: string;
  };
  createdAt: string;
  updatedAt: string;
}

interface ReimbursementPDFTemplateProps {
  data: ReimbursementData;
}

const ReimbursementPDFTemplate = forwardRef<
  HTMLDivElement,
  ReimbursementPDFTemplateProps
>(({ data }, ref) => {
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

  const amountInWords = numberToWords(Math.floor(data.totalAmount)) + " Only";

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "-";
    const date = new Date(dateStr);
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    return `${day}.${month}.${year}`;
  };

  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return "-";
    const date = new Date(dateStr);
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${day}.${month}.${year} ${hours}:${minutes}`;
  };

  const getPaymentMethodDisplay = (method: string) => {
    const methods: Record<string, string> = {
      cash: "💵 Cash",
      upi: "📱 UPI",
      "bank transfer": "🏦 Bank Transfer",
    };
    return methods[method] || method;
  };

  const getStatusDisplay = (status: string) => {
    const statuses: Record<string, string> = {
      pending: "⏳ Pending",
      approved: "✅ Approved",
      rejected: "❌ Rejected",
    };
    return statuses[status] || status;
  };

  const approvedAmount = data.items
    .filter((item) => item.status === "approved")
    .reduce((sum, item) => sum + item.amount, 0);

  const pendingAmount = data.items
    .filter((item) => item.status === "pending")
    .reduce((sum, item) => sum + item.amount, 0);

  return (
    <div ref={ref} className="bg-white font-sans text-black">
      <div
        className="p-8"
        style={{
          width: "210mm",
          minHeight: "280mm",
          fontSize: "10px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        }}
      >
        {}
        <div className="mb-3">
          <div className="text-center">
            <h1 className="text-xl font-bold">REIMBURSEMENT VOUCHER</h1>
          </div>

          <div className="flex">
            {}
            <div className="flex items-start w-1/2 pr-3">
              <img
                src={logo}
                alt="Company Logo"
                className="w-16 h-16 mr-0 object-contain"
              />
              <div className="text-[9px] leading-tight">
                <div className="font-bold text-[11px] mb-1">
                  Abeer Motion Picture Pvt. Ltd.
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
              </div>
            </div>

            {}
            <div className="w-1/2 pl-3 border-l-2 border-black text-[9px]">
              <div className="grid grid-cols-2 gap-y-0.5 gap-x-2">
                <div className="font-semibold">
                  {data.staff ? "Staff Name:" : "Client Name:"}
                </div>
                <div className="font-semibold">
                  {data.staff?.name || data.client?.name || "N/A"}
                </div>

                {data.staff?.employeeId && (
                  <>
                    <div>Employee ID:</div>
                    <div>{data.staff.employeeId}</div>
                  </>
                )}

                {data.staff?.designation && (
                  <>
                    <div>Designation:</div>
                    <div>{data.staff.designation}</div>
                  </>
                )}

                {(data.staff?.phone || data.client?.phone) && (
                  <>
                    <div>Phone:</div>
                    <div>{data.staff?.phone || data.client?.phone}</div>
                  </>
                )}

                {(data.staff?.email || data.client?.email) && (
                  <>
                    <div>Email:</div>
                    <div>{data.staff?.email || data.client?.email}</div>
                  </>
                )}

                <div>Voucher No:</div>
                <div>{data._id?.slice(-8) || "-"}</div>

                {data.branch?.name && (
                  <>
                    <div>Branch:</div>
                    <div>{data.branch.name}</div>
                  </>
                )}

                {data.booking?.bookingNumber && (
                  <>
                    <div>Booking Ref:</div>
                    <div>{data.booking.bookingNumber}</div>
                  </>
                )}

                <div>Date:</div>
                <div>{formatDate(data.createdAt)}</div>
              </div>

              {}
              <div className="mt-2 pt-2 border-t border-gray-300">
                <div className="grid grid-cols-2 gap-y-0.5 text-[8px]">
                  <div>Total Items:</div>
                  <div className="font-semibold">{data.items.length}</div>

                  <div>Total Quantity:</div>
                  <div className="font-semibold">{data.totalQty}</div>

                  <div>Total Amount:</div>
                  <div className="font-semibold text-blue-600">
                    ₹{Number(data.totalAmount).toFixed(2)}
                  </div>

                  {approvedAmount > 0 && (
                    <>
                      <div>Approved Amount:</div>
                      <div className="font-semibold text-green-600">
                        ₹{Number(approvedAmount).toFixed(2)}
                      </div>
                    </>
                  )}

                  {pendingAmount > 0 && (
                    <>
                      <div>Pending Approval:</div>
                      <div className="font-semibold text-yellow-600">
                        ₹{Number(pendingAmount).toFixed(2)}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {}
        <div className="border-2 border-black mb-3">
          <div className="bg-gray-100 border-b-2 border-black">
            <div className="grid grid-cols-12 font-bold text-[10px] py-1.5 px-2">
              <div className="col-span-1 border-r border-black px-2">#</div>
              <div className="col-span-3 border-r border-black px-2">
                PURPOSE
              </div>
              <div className="col-span-1 border-r border-black px-2 text-center">
                QTY
              </div>
              <div className="col-span-2 border-r border-black px-2 text-right">
                AMOUNT
              </div>
              <div className="col-span-2 border-r border-black px-2">TYPE</div>
              <div className="col-span-1 border-r border-black px-2">
                STATUS
              </div>
              <div className="col-span-2 px-2">DATE</div>
            </div>
          </div>

          <div className="min-h-[120px]" style={{ flex: 1 }}>
            {data.items.map((item, index) => (
              <div
                key={item._id || index}
                style={{ pageBreakInside: "avoid", breakInside: "avoid" }}
              >
                <div className="grid grid-cols-12 text-[9px] py-1.5 px-2 border-b border-gray-300">
                  <div className="col-span-1 border-r border-black px-2">
                    {index + 1}
                  </div>
                  <div className="col-span-3 border-r border-black px-2">
                    <div className="font-semibold">{item.purpose}</div>
                  </div>
                  <div className="col-span-1 border-r border-black px-2 text-center">
                    {item.qty}
                  </div>
                  <div className="col-span-2 border-r border-black px-2 text-right">
                    ₹{" "}
                    {item.amount.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </div>
                  <div className="col-span-2 border-r border-black px-2">
                    {getPaymentMethodDisplay(item.reimbursementType)}
                  </div>
                  <div className="col-span-1 border-r border-black px-2 text-[8px]">
                    {getStatusDisplay(item.status)}
                  </div>
                  <div className="col-span-2 px-2 text-[8px]">
                    {formatDateTime(item.date)}
                  </div>
                </div>

                {}
                {item.reimbursementType === "bank transfer" &&
                  item.bankAccountDetails && (
                    <div className="grid grid-cols-12 text-[8px] py-1 px-2 bg-blue-50 border-b border-gray-200">
                      <div className="col-span-1"></div>
                      <div className="col-span-11 px-2">
                        <span className="font-semibold text-blue-900">
                          Bank Details:
                        </span>{" "}
                        {item.bankAccountDetails.holderName} |{" "}
                        {item.bankAccountDetails.bankName} | A/c:{" "}
                        {item.bankAccountDetails.accountNumber} | IFSC:{" "}
                        {item.bankAccountDetails.ifscCode}
                      </div>
                    </div>
                  )}

                {}
                {item.reimbursementType === "upi" && item.upiId && (
                  <div className="grid grid-cols-12 text-[8px] py-1 px-2 bg-purple-50 border-b border-gray-200">
                    <div className="col-span-1"></div>
                    <div className="col-span-11 px-2">
                      <span className="font-semibold text-purple-900">
                        UPI ID:
                      </span>{" "}
                      {item.upiId}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {}
          <div className="border-t-2 border-black">
            {}
            <div className="grid grid-cols-12 text-[10px] py-1 px-2 bg-gray-100 font-bold">
              <div className="col-span-5 border-r border-black px-2">
                Total (in words): {amountInWords}
              </div>
              <div className="col-span-2 border-r border-black px-2 text-right">
                Total Qty: {data.totalQty}
              </div>
              <div className="col-span-5 px-2 text-right text-[11px]">
                Grand Total: ₹
                {data.totalAmount.toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                /-
              </div>
            </div>
          </div>
        </div>

        {}
        {data.notes && (
          <div className="mb-3 p-3 border border-gray-300 rounded">
            <div className="text-[10px] font-bold mb-2">Notes:</div>
            <div className="text-[9px] text-gray-700">{data.notes}</div>
          </div>
        )}

        {}
        <div className="mb-3 p-3 border border-gray-300 rounded bg-gray-50">
          <div className="text-[10px] font-bold mb-2">Status Summary:</div>
          <div className="grid grid-cols-3 gap-2 text-[9px]">
            <div>
              <div className="text-gray-600">Approved Items:</div>
              <div className="font-semibold text-green-600">
                {data.items.filter((i) => i.status === "approved").length} items
                | ₹{Number(approvedAmount).toLocaleString("en-IN")}
              </div>
            </div>
            <div>
              <div className="text-gray-600">Pending Items:</div>
              <div className="font-semibold text-yellow-600">
                {data.items.filter((i) => i.status === "pending").length} items
                | ₹{Number(pendingAmount).toLocaleString("en-IN")}
              </div>
            </div>
            <div>
              <div className="text-gray-600">Rejected Items:</div>
              <div className="font-semibold text-red-600">
                {data.items.filter((i) => i.status === "rejected").length} items
                | ₹
                {data.items
                  .filter((i) => i.status === "rejected")
                  .reduce((s, i) => s + i.amount, 0)
                  .toLocaleString("en-IN")}
              </div>
            </div>
          </div>
        </div>

        {}
        <div
          className="flex justify-between mt-auto pt-10 mb-4 px-4"
          style={{ pageBreakInside: "avoid", breakInside: "avoid" }}
        >
          <div className="text-center">
            <div className="border-t border-black w-48 mb-1"></div>
            <div className="text-[9px] font-semibold">
              {data.staff ? "Employee Signature" : "Client Signature"}
            </div>
            <div className="text-[8px] text-gray-600">
              {data.staff?.name || data.client?.name}
            </div>
          </div>
          <div className="text-center">
            <div className="border-t border-black w-48 mb-1"></div>
            <div className="text-[9px] font-semibold">Approved By</div>
            <div className="text-[8px] text-gray-600">Manager/Admin</div>
          </div>
          <div className="text-center">
            <div className="border-t border-black w-48 mb-1"></div>
            <div className="text-[9px] font-semibold">Accounts Department</div>
            <div className="text-[8px] text-gray-600">Authorized Signatory</div>
          </div>
        </div>

        <div className="text-center text-[9px] italic mb-2 text-gray-600">
          This is a computer generated reimbursement voucher.
        </div>

        <div className="text-center text-[8px] text-gray-500 border-t pt-2">
          Generated on: {formatDateTime(data.createdAt)} | Last Updated:{" "}
          {formatDateTime(data.updatedAt)}
        </div>
      </div>
    </div>
  );
});

ReimbursementPDFTemplate.displayName = "ReimbursementPDFTemplate";

export default ReimbursementPDFTemplate;
