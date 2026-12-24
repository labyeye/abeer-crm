import { forwardRef } from "react";
import DesignedDocument, { DocDesign } from "../designer/DesignedDocument";

interface BookingItem {
  description: string;
  rate: number;
  amount: number;
  dates?: string[];
  serviceType?: string;
}

interface BookingData {
  bookingNumber: string;
  date: string;
  status: string;
  client: {
    name: string;
    address: string;
    phone?: string;
    email?: string;
    contact?: string;
    gstin?: string;
  };
  branch?: { name?: string; code?: string };
  company?: { name?: string; address?: string };
  items: BookingItem[];
  total: number;
  advanceAmount?: number;
  balanceAmount?: number;
  discountAmount?: number;
  applyGST?: boolean;
  gstRate?: number;
  gstAmount?: number;
  termsAndConditions?: string[];
  validTill?: string;
  receivedAmount?: number;
  backDues?: number;
  currentDues?: number;
  totalDues?: number;
  event?: string;
  notes?: string;
  videoOutput?: string;
  photoOutput?: string;
  rawOutput?: string;
  audioOutput?: string;
  videoOutputEnabled?: boolean;
  photoOutputEnabled?: boolean;
  rawOutputEnabled?: boolean;
  audioOutputEnabled?: boolean;
  schedule?: {
    type?: string;
    serviceGiven?: string;
    serviceType?: string;
    quantity?: number;
    price?: number;
    amount?: number;
    date?: string;
    startTime?: string;
    endTime?: string;
    venue?: { name?: string; address?: string };
  }[];
  qrCodeDataUrl?: string;
  pdfPublicUrl?: string;
  /** Saved customisation; leave undefined to load it. */
  pdfDesign?: DocDesign | null;
}

interface BookingPDFTemplateProps {
  data: BookingData;
}

const BookingPDFTemplate = forwardRef<HTMLDivElement, BookingPDFTemplateProps>(
  ({ data }, ref) => {
    const documentType = data.status === "enquiry" ? "QUOTATION" : "INVOICE";
    const documentLabel =
      data.status === "enquiry" ? "Quotation No" : "Invoice No";
    const ROWS_PER_PAGE = 25;
    const totalItems =
      data.schedule && data.schedule.length > 0
        ? data.schedule.length
        : data.items.length;
    const totalPages = Math.ceil(totalItems / ROWS_PER_PAGE);
    const notes = (data.notes || "").trim();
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
    const applyGST = data.applyGST || false;
    const gstRate = data.gstRate || 0;
    const gstAmount = data.gstAmount || 0;
    const finalTotal = data.total;
    const amountInWords = numberToWords(Math.floor(finalTotal)) + " Only";
    const formatDate = (dateStr?: string) => {
      if (!dateStr) return "-";
      const date = new Date(dateStr);
      const day = String(date.getDate()).padStart(2, "0");
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const year = date.getFullYear();
      return `${day}.${month}.${year}`;
    };
    const PageHeader = () => (
      <div className="mb-2">
        <div className="text-center mb-1">
          <h1 data-edit="title" data-edit-label="Title" data-edit-text className="text-xs font-bold ml-20">{documentType}</h1>
        </div>

        <div className="">
          <div className="flex">
            <div className="flex items-start w-1/2 p-2 border-r-2 border-black ml-20">
              <div data-edit="company" data-edit-label="Company details (all)" className="text-[9px] leading-tight ml-10">
                <div data-edit="company-name" data-edit-label="Company name" className="font-bold text-[11px] mb-0.5">
                  {data.company?.name}
                </div>
                <div data-edit="address" data-edit-label="Address" data-edit-text className="mb-0">
                  Address: DRB MALL, Mothijheel, Muzaffarpur,<br></br>{" "}
                  Bihar-842001, INDIA
                </div>
                <div data-edit="mobile" data-edit-label="Mobile" data-edit-text className="mb-0">Mobile:+91 9835654377 +91 9939392175</div>
                <div data-edit="email" data-edit-label="Email" data-edit-text className="mb-0">
                  Email: reportabeermotionpicture@gmail.com
                </div>
                <div data-edit="cin" data-edit-label="CIN" data-edit-text className="mb-0">CIN: U59111BR2024TTC070910</div>
                <div data-edit="gstin" data-edit-label="Our GSTIN" data-edit-text className="mb-0">GSTIN: 10ABBCA2108A1ZX</div>

                <div data-edit="bank" data-edit-label="Bank" data-edit-text className="mb-0">Bank: HDFC Bank</div>
                <div data-edit="account" data-edit-label="Account number" data-edit-text className="mb-0">A/c No: 50200101348320</div>
                <div data-edit="ifsc" data-edit-label="IFSC" data-edit-text className="mb-0">IFSC: HDFC0003716</div>
              </div>
            </div>
            <div className="w-1/2 p-2 text-[9px]">
              <div data-edit="client" data-edit-label="Client details" className="grid grid-cols-2 ml-6 gap-x-2 gap-y-0">
                <div className="font-semibold">Name:</div>
                <div className="font-semibold">{data.client.name}</div>

                <div>Address:</div>
                <div>{data.client.address || "-"}</div>

                <div>Contact:</div>
                <div>{data.client.contact || "-"}</div>

                <div>Email:</div>
                <div>{data.client.email || "-"}</div>

                <div>GSTIN:</div>
                <div>{data.client.gstin || "-"}</div>

                <div>{documentLabel}:</div>
                <div>{data.bookingNumber}</div>

                <div>Date:</div>
                <div>{formatDate(data.date)}</div>

                {data.validTill && (
                  <>
                    <div>Valid Till:</div>
                    <div>{formatDate(data.validTill)}</div>
                  </>
                )}

                {data.event && (
                  <>
                    <div>Event:</div>
                    <div>{data.event}</div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
    const PageFooter = () => (
      <>
        <div className="flex justify-between mt-4 px-4">
          <div data-edit="qr" data-edit-label="QR code" className="flex flex-col items-center gap-2">
            {data.qrCodeDataUrl ? (
              <img
                src={data.qrCodeDataUrl}
                alt="Booking PDF QR"
                className="w-24 h-24 border border-black"
              />
            ) : (
              <div className="w-24 h-24 border border-black" />
            )}
          </div>
          <div data-edit="terms" data-edit-label="Terms line" data-edit-text className="text-center flex-1 mt-10">
            Terms & Conditions printed on the reverse are legally binding
          </div>
          <div className="text-center mt-10">
            <div className="border-t border-black w-48 mb-1"></div>
            <div data-edit="signature" data-edit-label="Signature text" data-edit-text className="text-[9px] font-semibold">Authorized Signatory</div>
          </div>
        </div>
        <div className="text-center text-[9px] italic mb-2 text-gray-600"></div>
      </>
    );
    const TableHeader = () => (
      <div data-edit="table-head" data-edit-label="Table heading" data-edit-style className="bg-gray-100 border-b-2 border-black">
        <div className="grid grid-cols-12 font-bold text-[10px] py-1.5 px-2">
          <div className="col-span-10 border-r border-black px-2 text-center">
            SERVICE DESCRIPTION
          </div>
          <div className="col-span-1 border-r border-black px-2 text-center">
            RATE
          </div>
          <div className="col-span-1 px-2 text-center">AMOUNT</div>
        </div>
      </div>
    );
    const renderItemsForPage = (pageIndex: number) => {
      const startIndex = pageIndex * ROWS_PER_PAGE;
      const endIndex = Math.min(startIndex + ROWS_PER_PAGE, totalItems);

      if (data.schedule && data.schedule.length > 0) {
        return data.schedule.slice(startIndex, endIndex).map((item, index) => {
          const actualIndex = startIndex + index;
          const rate = item.price || 0;
          const amount =
            item.amount ||
            (item.price && item.quantity ? item.price * item.quantity : 0);

          return (
            <div
              key={actualIndex}
              className="grid grid-cols-12 text-[9px] py-1.5 px-2 border-b border-gray-300"
            >
              <div className="col-span-10 border-r border-black px-1.5">
                <div className="text-[8px] leading-relaxed">
                  <span className="font-semibold">{formatDate(item.date)}</span>
                  <span className="font-semibold ml-2">
                    {item.serviceGiven || item.serviceType || "Service"}
                    {item.serviceType &&
                      item.serviceGiven !== item.serviceType && (
                        <span className="font-semibold">
                          {" "}
                          - {item.serviceType}
                        </span>
                      )}
                  </span>
                  {(item as any).event && (
                    <span className="italic ml-2">{(item as any).event}</span>
                  )}
                  {item.startTime && (
                    <span className="italic ml-2">{item.startTime}</span>
                  )}
                  {item.endTime && (
                    <span className="italic ml-2">{item.endTime}</span>
                  )}
                  {(item.venue?.name || item.venue?.address) && (
                    <span className="italic ml-2">
                      {" "}
                      {[item.venue?.name, item.venue?.address]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  )}
                  {item.quantity && item.quantity > 1 && (
                    <span className="italic ml-2">Qty: {item.quantity}</span>
                  )}
                </div>
              </div>

              <div className="col-span-1 border-r border-black px-1.5 text-center">
                ₹{" "}
                {rate > 0
                  ? `${rate.toLocaleString("en-IN", {
                      minimumFractionDigits: 0,
                      maximumFractionDigits: 0,
                    })}`
                  : "-"}
              </div>
              <div className="col-span-1 px-1.5 text-right">
                ₹{" "}
                {amount.toLocaleString("en-IN", {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}
              </div>
            </div>
          );
        });
      } else {
        return data.items.slice(startIndex, endIndex).map((item, index) => {
          const actualIndex = startIndex + index;
          return (
            <div
              key={actualIndex}
              className="grid grid-cols-12 text-[9px] py-1.5 px-2 border-b border-gray-300"
            >
              <div className="col-span-6 border-r border-black px-1.5">
                <div className="font-semibold text-[10px]">
                  {item.description}
                </div>
              </div>
              <div className="col-span-2 border-r border-black px-1.5 text-center">
                -
              </div>
              <div className="col-span-2 border-r border-black px-1.5 text-center">
                {item.rate > 0
                  ? `${item.rate.toLocaleString("en-IN", {
                      minimumFractionDigits: 0,
                      maximumFractionDigits: 0,
                    })}`
                  : "-"}
              </div>
              <div className="col-span-2 px-1.5 text-right">
                {item.amount.toLocaleString("en-IN", {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}
              </div>
            </div>
          );
        });
      }
    };
    const TotalsSection = () => (
      <div data-edit="totals" data-edit-label="Totals" data-edit-style className="border-t-2 border-black">
        {data.discountAmount !== undefined && data.discountAmount > 0 && (
          <div className="grid grid-cols-12 text-[9px] py-1 px-2 border-b border-gray-300 bg-pink-50">
            <div className="col-span-6 border-r border-black px-1.5">
              {((data.videoOutputEnabled && data.videoOutput) ||
                (data.photoOutputEnabled && data.photoOutput) ||
                (data.rawOutputEnabled && data.rawOutput) ||
                (data.audioOutputEnabled && data.audioOutput)) && (
                <div className="text-[8px] leading-relaxed">
                  {data.videoOutputEnabled && data.videoOutput && (
                    <span>
                      <strong>Video:</strong> {data.videoOutput}
                      {(data.photoOutputEnabled && data.photoOutput) ||
                      (data.rawOutputEnabled && data.rawOutput) ||
                      (data.audioOutputEnabled && data.audioOutput)
                        ? " | "
                        : ""}
                    </span>
                  )}
                  {data.photoOutputEnabled && data.photoOutput && (
                    <span>
                      <strong>Photo:</strong> {data.photoOutput}
                      {(data.rawOutputEnabled && data.rawOutput) ||
                      (data.audioOutputEnabled && data.audioOutput)
                        ? " | "
                        : ""}
                    </span>
                  )}
                  {data.rawOutputEnabled && data.rawOutput && (
                    <span>
                      <strong>Raw:</strong> {data.rawOutput}
                      {data.audioOutputEnabled && data.audioOutput ? " | " : ""}
                    </span>
                  )}
                  {data.audioOutputEnabled && data.audioOutput && (
                    <span>
                      <strong>Audio:</strong> {data.audioOutput}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="col-span-4 border-r border-black px-1.5 text-right font-semibold">
              Special Discount:
            </div>
            <div className="col-span-2 px-1.5 text-right font-semibold text-pink-600">
              (-)₹
              {Number(data.discountAmount || 0).toLocaleString("en-IN", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 0,
              })}
              /-
            </div>
          </div>
        )}
        {applyGST && (
          <div className="grid grid-cols-12 text-[9px] py-1 px-2 border-b border-gray-300">
            <div className="col-span-9 border-r border-black px-1.5">
              <div className="flex flex-row gap-2">
                {data.videoOutputEnabled && data.videoOutput && (
                  <div>
                    <strong>Video:</strong> {data.videoOutput}
                  </div>
                )}
                {data.photoOutputEnabled && data.photoOutput && (
                  <div>
                    <strong>Photo:</strong> {data.photoOutput}
                  </div>
                )}
                {data.rawOutputEnabled && data.rawOutput && (
                  <div>
                    <strong>Raw:</strong> {data.rawOutput}
                  </div>
                )}
                {data.audioOutputEnabled && data.audioOutput && (
                  <div>
                    <strong>Audio:</strong> {data.audioOutput}
                  </div>
                )}
              </div>
            </div>
            <div className="col-span-1 border-r border-black px-1.5 text-right font-semibold">
              GST {gstRate}%:
            </div>
            <div className="col-span-2 px-1.5 text-right">
              ₹
              {gstAmount.toLocaleString("en-IN", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 0,
              })}
              /-
            </div>
          </div>
        )}
        <div className="grid grid-cols-12 text-[10px] py-1 px-2 bg-gray-100 font-bold">
          <div className="col-span-9 border-r border-black px-1.5">
            {amountInWords}
          </div>
          <div className="col-span-1 border-r border-black px-1.5 text-right text-[11px]">
            TOTAL:
          </div>
          <div className="col-span-2 px-1.5 text-right text-[11px]">
            ₹
            {finalTotal.toLocaleString("en-IN", {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
            /-
          </div>
        </div>
      </div>
    );

    const money = (n?: number) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
    return (
      <DesignedDocument
        type={data.status === "enquiry" ? "quotation" : "invoice"}
        design={data.pdfDesign}
        fields={{
          clientName: data.client.name,
          bookingNumber: data.bookingNumber,
          bookingDate: formatDate(data.date),
          total: money(finalTotal),
          event: data.event || "",
        }}
      >
      <div ref={ref} className="bg-white font-sans text-black">
        {}
        {Array.from({ length: totalPages }, (_, pageIndex) => (
          <div
            key={pageIndex}
            className="invoice-pdf-page p-8"
            style={{
              width: "210mm",
              minHeight: "280mm",
              fontSize: "10px",
              pageBreakAfter: pageIndex < totalPages - 1 ? "always" : "auto",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <PageHeader />
            <TableHeader />

            {}
            <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <div data-edit="rows" data-edit-label="Service rows" data-edit-style style={{ flex: 1 }}>{renderItemsForPage(pageIndex)}</div>
            </div>

            {pageIndex === totalPages - 1 && notes && (
              <div
                data-edit="notes"
                data-edit-label="Booking notes"
                data-edit-style
                className="border-t border-gray-300 px-3 py-2 text-[9px] leading-relaxed"
                style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
              >
                <strong>Notes:</strong> {notes}
              </div>
            )}
            {pageIndex === totalPages - 1 && <TotalsSection />}
            <PageFooter />
          </div>
        ))}
      </div>
      </DesignedDocument>
    );
  },
);

BookingPDFTemplate.displayName = "BookingPDFTemplate";

export default BookingPDFTemplate;
