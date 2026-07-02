import { forwardRef } from "react";

interface DuesBookingRow {
  bookingNumber: string;
  eventDate?: string;
  totalAmount: number;
  remainingAmount: number;
  status: string;
}

interface ClientDuesStatementData {
  client: { name: string; phone?: string; email?: string };
  bookings: DuesBookingRow[];
  totalOutstanding: number;
}

interface ClientDuesStatementPDFProps {
  data: ClientDuesStatementData;
}

const formatDate = (dateStr?: string) => {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "-";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}.${month}.${year}`;
};

const formatAmount = (amount?: number) =>
  `₹ ${Number(amount || 0).toLocaleString("en-IN")}`;

const ClientDuesStatementPDF = forwardRef<
  HTMLDivElement,
  ClientDuesStatementPDFProps
>(({ data }, ref) => {
  const { client, bookings, totalOutstanding } = data;
  const generatedDate = formatDate(new Date().toISOString());

  return (
    <div
      ref={ref}
      className="bg-white font-sans text-black p-8"
      style={{ width: "210mm", minHeight: "297mm", fontSize: "10px" }}
    >
      <div className="text-center mb-2">
        <h1 className="text-sm font-bold">DUES STATEMENT</h1>
        <div className="text-[9px] text-gray-600">
          Abeer Motion Picture Pvt. Ltd.
        </div>
      </div>

      <div className="border-t-2 border-black pt-2 mb-2">
        <div className="grid grid-cols-2 text-[9px]">
          <div>
            <div>
              <span className="font-bold">Client: </span>
              {client?.name || "N/A"}
            </div>
            <div>
              <span className="font-bold">Contact: </span>
              {client?.phone || "-"}
            </div>
            <div>
              <span className="font-bold">Email: </span>
              {client?.email || "-"}
            </div>
          </div>
          <div className="text-right">
            <div>
              <span className="font-bold">Generated: </span>
              {generatedDate}
            </div>
            <div>
              <span className="font-bold">Total Dues: </span>
              {formatAmount(totalOutstanding)}
            </div>
          </div>
        </div>
      </div>

      <div className="border-t-2 border-black">
        <div className="grid grid-cols-12 font-bold text-[9px] py-1 border-b border-black">
          <div className="col-span-3">Invoice No.</div>
          <div className="col-span-2">Event Date</div>
          <div className="col-span-2 text-right">Total</div>
          <div className="col-span-2 text-right">Paid</div>
          <div className="col-span-2 text-right">Outstanding</div>
          <div className="col-span-1 text-center">Status</div>
        </div>
        {bookings.map((b, idx) => {
          const paid = (b.totalAmount || 0) - (b.remainingAmount || 0);
          return (
            <div
              key={idx}
              className="grid grid-cols-12 text-[9px] py-1 border-b border-gray-300"
            >
              <div className="col-span-3">{b.bookingNumber || "-"}</div>
              <div className="col-span-2">{formatDate(b.eventDate)}</div>
              <div className="col-span-2 text-right">
                {formatAmount(b.totalAmount)}
              </div>
              <div className="col-span-2 text-right">{formatAmount(paid)}</div>
              <div className="col-span-2 text-right font-bold">
                {formatAmount(b.remainingAmount)}
              </div>
              <div className="col-span-1 text-center">{b.status || "-"}</div>
            </div>
          );
        })}
      </div>

      <div className="border-t-2 border-black mt-1 pt-2 flex justify-between font-bold text-[10px]">
        <div>Total Outstanding Amount:</div>
        <div>{formatAmount(totalOutstanding)}</div>
      </div>

      <div className="text-center text-[8px] text-gray-600 mt-6">
        <div>
          Please clear outstanding dues at the earliest. Contact us for any
          queries.
        </div>
        <div>
          +91 9835654377 +91 9939392175 | reportabeermotionpicture@gmail.com
        </div>
      </div>
    </div>
  );
});

ClientDuesStatementPDF.displayName = "ClientDuesStatementPDF";

export default ClientDuesStatementPDF;
