import { forwardRef } from "react";
import logo from "../../images/logo.png";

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
  status: string; // This determines if it's "Quotation" or "Invoice"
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
  videoOutput?: string;
  photoOutput?: string;
  rawOutput?: string;
  audioOutput?: string;
  // flags to control whether the output lines should appear in the bill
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
}

interface BookingPDFTemplateProps {
  data: BookingData;
}

const BookingPDFTemplate = forwardRef<HTMLDivElement, BookingPDFTemplateProps>(
  ({ data }, ref) => {
    // Determine document type based on booking status
    const documentType = data.status === "enquiry" ? "QUOTATION" : "INVOICE";
    const documentLabel =
      data.status === "enquiry" ? "Quotation No" : "Invoice No";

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

    // Use GST information from booking data (not hardcoded)
    const applyGST = data.applyGST || false;
    const gstRate = data.gstRate || 0;
    const gstAmount = data.gstAmount || 0;

    // Use provided total or calculated total
    const finalTotal = data.total;
    const amountInWords = numberToWords(Math.floor(finalTotal)) + " Only";

    // Format date
    const formatDate = (dateStr?: string) => {
      if (!dateStr) return "-";
      const date = new Date(dateStr);
      const day = String(date.getDate()).padStart(2, "0");
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const year = date.getFullYear();
      return `${day}.${month}.${year}`;
    };

    return (
      <div
        ref={ref}
        className="bg-white p-8 font-sans text-black"
        style={{ width: "210mm", minHeight: "297mm", fontSize: "10px" }}
      >
        {/* Header Section */}
        <div className="mb-3">
          <div className="text-center mb-2">
            <h1 className="text-xl font-bold">{documentType}</h1>
          </div>

          <div className="border-2 border-black">
            <div className="flex">
              {/* Company Info */}
              <div className="flex items-start w-1/2 p-3 border-r-2 border-black">
                <img
                  src={logo}
                  alt="Company Logo"
                  className="w-16 h-16 mr-2 object-contain"
                />
                <div className="text-[9px] leading-tight">
                  <div className="font-bold text-[11px] mb-1">
                    {data.company?.name}
                  </div>
                  <div className="mb-0.5">
                    Address: DRB MALL, Mothijheel, Muzaffarpur, Bihar-842001,
                    INDIA
                  </div>
                  <div className="mb-0.5">
                    Mobile:+91 9835654377 +91 9939392175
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

              {/* Invoice Details */}
              <div className="w-1/2 p-3 text-[9px]">
                <div className="grid grid-cols-2 gap-y-0.5 gap-x-2">
                  <div className="font-semibold">Name:</div>
                  <div className="font-semibold">{data.client.name}</div>
                  {data.client.address && (
                    <>
                      <div>Address:</div>
                      <div>{data.client.address}</div>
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
                  <div>{documentLabel}:</div>
                  <div>{data.bookingNumber}</div>
                  {data.branch?.name && (
                    <>
                      <div>Branch:</div>
                      <div>{data.branch.name}</div>
                    </>
                  )}
                  <div>
                    {documentType === "INVOICE" ? "Invoice" : "Quotation"} Date:
                  </div>

                  <div>{formatDate(data.date)}</div>

                  {data.client.gstin && (
                    <>
                      <div>GSTIN:</div>
                      <div>{data.client.gstin}</div>
                    </>
                  )}

                  {data.event && (
                    <>
                      <div>Event:</div>
                      <div className="font-semibold">{data.event}</div>
                    </>
                  )}
                </div>

                {data.status !== "enquiry" && (
                  <div className="mt-2 pt-2 border-t-2 border-black">
                    <div className="grid grid-cols-2 gap-y-0.5 text-[8px]">
                      {data.backDues !== undefined && data.backDues > 0 && (
                        <>
                          <div>Back Invoice Dues:</div>
                          <div className="font-semibold text-red-600">
                            ₹{Number(data.backDues).toFixed(2)}
                          </div>
                        </>
                      )}

                      <div>Current Invoice Amount:</div>
                      <div className="font-semibold">
                        ₹{Number(finalTotal).toFixed(2)}
                      </div>

                      <div>Total Outstanding:</div>
                      <div className="font-semibold text-blue-600">
                        ₹{Number((data.backDues || 0) + finalTotal).toFixed(2)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Service Description Table */}
        <div className="border-2 border-black mb-3 ">
          <div className="bg-gray-100 border-b-2 border-black">
            <div className="grid grid-cols-12 font-bold text-[10px] py-1.5 px-2">
              <div className="col-span-10 border-r border-black px-2">
                SERVICE DESCRIPTION
              </div>
              <div className="col-span-1 border-r border-black px-2 text-center">
                RATE
              </div>
              <div className="col-span-1 px-2 text-center">AMOUNT</div>
            </div>
          </div>

          <div className="min-h-[630px]">
            {data.schedule && data.schedule.length > 0
              ? data.schedule.map((item, index) => {
                  const rate = item.price || 0;
                  const amount =
                    item.amount ||
                    (item.price && item.quantity
                      ? item.price * item.quantity
                      : 0);

                  return (
                    <div
                      key={index}
                      className="grid grid-cols-12 text-[9px] py-1.5 px-2 border-b border-gray-300"
                    >
                      <div className="col-span-10 border-r border-black px-1.5">
                        <div className="text-[8px] leading-relaxed">
                          <span className="font-semibold">
                            {formatDate(item.date)}
                          </span>
                          {/* Service and Type */}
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

                          {/* Event */}
                          {(item as any).event && (
                            <span className="italic ml-2">
                              {(item as any).event}
                            </span>
                          )}

                          {/* Date */}

                          {/* Start Time and End Time */}
                          {item.startTime && (
                            <span className="italic ml-2">
                              {item.startTime}
                            </span>
                          )}
                          {item.endTime && (
                            <span className="italic ml-2">{item.endTime}</span>
                          )}

                          {/* Venue */}
                          {(item.venue?.name || item.venue?.address) && (
                            <span className="italic ml-2">
                              {" "}
                              {[item.venue?.name, item.venue?.address]
                                .filter(Boolean)
                                .join(", ")}
                            </span>
                          )}

                          {/* Quantity */}
                          {item.quantity && item.quantity > 1 && (
                            <span className="italic ml-2">
                              Qty: {item.quantity}
                            </span>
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
                })
              : data.items &&
                data.items.map((item, index) => (
                  <div
                    key={index}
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
                ))}
          </div>

          {/* Totals Section */}
          <div className="border-t-2 border-black">
            {/* Special Discount Row - Only show if discount exists */}
            {data.discountAmount !== undefined && data.discountAmount > 0 && (
              <div className="grid grid-cols-12 text-[9px] py-1 px-2 border-b border-gray-300 bg-pink-50">
                <div className="col-span-6 border-r border-black px-1.5">
                  {/* Output Specifications in the discount row */}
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
                          {data.audioOutputEnabled && data.audioOutput
                            ? " | "
                            : ""}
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

            {/* GST Row - Only show if GST is applied */}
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

            {/* Grand Total Row */}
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
        </div>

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
          Terms & Conditions printed on the reverse are legally binding
        </div>
      </div>
    );
  },
);

BookingPDFTemplate.displayName = "BookingPDFTemplate";

export default BookingPDFTemplate;
