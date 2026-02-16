import { forwardRef } from "react";

interface ExpenseData {
  _id: string;
  voucherNumber?: string;
  date: string;
  purpose: string;
  client?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string | object;
    gstin?: string;
  };
  paidBy?: {
    name?: string;
  };
  branch?: { name?: string; code?: string; companyName?: string } | string;
  company?: { name?: string; address?: string };
  amount: number;
  paymentMethod: string;
  transactionId?: string;
  chequeNumber?: string;
  notes?: string;
  items?: Array<{
    description: string;
    amount: number;
    notes?: string;
  }>;
}

interface ExpensePDFTemplateProps {
  data: ExpenseData;
}

const ExpensePDFTemplate = forwardRef<HTMLDivElement, ExpensePDFTemplateProps>(
  ({ data }, ref) => {
    // Pagination: 20 rows per page
    const ROWS_PER_PAGE = 20;
    const totalItems = data.items?.length || 1; // At least 1 for single expense
    const totalPages = Math.ceil(totalItems / ROWS_PER_PAGE);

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
        upi: "📱 UPI",
        bank_transfer: "🏦 Bank Transfer",
        cheque: "📝 Cheque",
        other: "📄 Other",
      };
      return methods[method] || method;
    };

    const getBranchName = (b: any) => {
      if (!b) return "";
      if (typeof b === "string") return b;
      return b.name || b.companyName || b.code || "";
    };

    // Header component (reusable for each page)
    const PageHeader = () => (
      <div className="mb-2">
        <div className="text-center">
          <h1 className="text-xl font-bold">PAYMENT VOUCHER</h1>
        </div>

        <div className="flex mt-5">
          {/* Company Info */}
          <div className="flex items-start w-1/2 pr-2">
            <div className="text-[9px] leading-tight ml-28">
              <div className="font-bold text-[11px] mb-0">
                {data.company?.name || "Abeer Motion Picture Pvt. Ltd."}
              </div>
              <div className="mb-0">
                Address: DRB MALL, Mothijheel, Muzaffarpur,<br></br> Bihar-842001,
                INDIA
              </div>
              <div className="mb-0">
                Mobile: +91 9835654377 +91 9939392175
              </div>
              <div className="mb-0">
                Email: reportabeermotionpicture@gmail.com
              </div>
              <div className="mb-0">CIN: U59111BR2024TTC070910</div>
              <div className="mb-0">GSTIN: 10ABBCA2108A1ZX</div>
            </div>
          </div>

          {/* Voucher Details */}
          <div className="w-1/2 pl-2 border-l-2 border-black text-[9px]">
            <div className="grid grid-cols-2 gap-y-0 gap-x-2">
              <div className="font-semibold">Voucher No:</div>
              <div>
                {data.voucherNumber ||
                  data._id?.slice(-8).toUpperCase() ||
                  "-"}
              </div>

              <div>Voucher Date:</div>
              <div>{formatDate(data.date)}</div>

              {data.branch && (
                <>
                  <div>Branch:</div>
                  <div>{getBranchName(data.branch)}</div>
                </>
              )}

              {data.paidBy && (
                <>
                  <div className="font-semibold">Issued By:</div>
                  <div>{data.paidBy.name}</div>
                </>
              )}

              <div className="font-semibold">Payment Method:</div>
              <div className="font-semibold">
                {getPaymentMethodDisplay(data.paymentMethod || "cash")}
              </div>

              {(data.paymentMethod === "upi" ||
                data.paymentMethod === "bank_transfer") &&
                data.transactionId && (
                  <>
                    <div>Transaction ID:</div>
                    <div>{data.transactionId}</div>
                  </>
                )}

              {data.paymentMethod === "cheque" && data.chequeNumber && (
                <>
                  <div>Cheque No:</div>
                  <div>{data.chequeNumber}</div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );

    // Footer component (reusable for each page)
    const PageFooter = () => (
      <>
        <div className="flex justify-between mt-8 mb-4 px-4">
          <div className="text-center">
            <div className="border-t border-black w-48 mb-1"></div>
            <div className="text-[9px] font-semibold">Receiver's Signature</div>
          </div>

          <div className="text-center">
            <div className="border-t border-black w-48 mb-1"></div>
            <div className="text-[9px] font-semibold">Authorized Signatory</div>
          </div>
        </div>

        <div className="text-center text-[9px] italic mb-2 text-gray-600">
          This is a computer generated voucher.
        </div>
      </>
    );

    // Table Header component
    const TableHeader = () => (
      <div className="bg-gray-100 border-b-2 border-black">
        <div className="grid grid-cols-12 font-bold text-[10px] py-1.5 px-2">
          <div className="col-span-10 border-r border-black px-2">
            EXPENSE DESCRIPTION
          </div>
          <div className="col-span-2 px-2 text-right">AMOUNT</div>
        </div>
      </div>
    );

    // Render items for a specific page
    const renderItemsForPage = (pageIndex: number) => {
      const startIndex = pageIndex * ROWS_PER_PAGE;
      const endIndex = Math.min(startIndex + ROWS_PER_PAGE, totalItems);

      if (data.items && data.items.length > 0) {
        return data.items.slice(startIndex, endIndex).map((item, index) => {
          const actualIndex = startIndex + index;
          return (
            <div
              key={actualIndex}
              className="grid grid-cols-12 text-[9px] py-1.5 px-2 border-b border-gray-300"
            >
              <div className="col-span-10 border-r border-black px-1.5">
                <div className="text-[8px] leading-relaxed">
                  <span className="font-semibold text-[10px]">
                    {item.description}
                  </span>

                  {item.notes && (
                    <div className="text-gray-600 mt-1 italic">
                      Note: {item.notes}
                    </div>
                  )}
                </div>
              </div>
              <div className="col-span-2 px-1.5 text-right font-medium">
                ₹{" "}
                {Number(item.amount || 0).toLocaleString("en-IN", {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}
              </div>
            </div>
          );
        });
      } else {
        // Single expense item
        return (
          <div className="grid grid-cols-12 text-[9px] py-1.5 px-2 border-b border-gray-300">
            <div className="col-span-10 border-r border-black px-1.5">
              <div className="text-[8px] leading-relaxed">
                <span className="font-semibold text-[10px]">
                  {data.purpose}
                </span>

                {data.client && (
                  <div className="mt-1">
                    <span className="font-semibold">Paid To:</span>{" "}
                    {data.client.name}
                    {data.client.email && <span> ({data.client.email})</span>}
                  </div>
                )}

                {data.notes && (
                  <div className="text-gray-600 mt-2 italic">
                    Note: {data.notes}
                  </div>
                )}
              </div>
            </div>
            <div className="col-span-2 px-1.5 text-right font-medium">
              ₹{" "}
              {Number(data.amount || 0).toLocaleString("en-IN", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 0,
              })}
            </div>
          </div>
        );
      }
    };

    // Totals Section Component (only shown on last page)
    const TotalsSection = () => (
      <div className="border-t-2 border-black">
        {/* Grand Total Row */}
        <div className="grid grid-cols-12 text-[10px] py-1 px-2 bg-gray-100 font-bold">
          <div className="col-span-10 border-r border-black px-1.5">
            {amountInWords}
          </div>
          <div className="col-span-2 px-1.5 text-right text-[11px]">
            ₹
            {Number(data.amount || 0).toLocaleString("en-IN", {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
            /-
          </div>
        </div>
      </div>
    );

    return (
      <div ref={ref} className="bg-white font-sans text-black">
        {/* Render pages */}
        {Array.from({ length: totalPages }, (_, pageIndex) => (
          <div
            key={pageIndex}
            className="p-8"
            style={{
              width: "210mm",
              minHeight: "297mm",
              fontSize: "10px",
              pageBreakAfter: pageIndex < totalPages - 1 ? "always" : "auto",
            }}
          >
            {/* Header on every page */}
            <PageHeader />

            {/* Voucher Body */}
            <div className="border-2 border-black mb-3 mt-10">
              {/* Table Header on every page */}
              <TableHeader />

              {/* Items for this page - reduced height */}
              <div className="min-h-[300px]">{renderItemsForPage(pageIndex)}</div>

              {/* Totals Section only on last page */}
              {pageIndex === totalPages - 1 && <TotalsSection />}
            </div>

            {/* Footer on every page */}
            <PageFooter />
          </div>
        ))}
      </div>
    );
  },
);

ExpensePDFTemplate.displayName = "ExpensePDFTemplate";

export default ExpensePDFTemplate;