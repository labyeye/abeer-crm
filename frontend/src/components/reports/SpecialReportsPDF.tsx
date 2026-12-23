import { forwardRef } from "react";
import logo from "../../../src/images/logo.png";
import { format } from "date-fns";

type Branch = { _id?: string; name?: string; code?: string } | null;

type Repayment = {
  _id?: string;
  amount?: number;
  date?: string;
  note?: string;
  createdBy?: any;
};

type Loan = {
  _id: string;
  type: string;
  bankName?: string;
  client?: { name?: string };
  amount: number;
  dateReceived?: string;
  interestRate?: number;
  tenure?: number;
  tenureUnit?: "years" | "months";
  remainingAmount?: number;
  repayments?: Repayment[];
};

type Task = any;

type PendingTask = any;

type StaffStatementProps = {
  data: any;
  branch?: Branch;
  startDate?: string;
  endDate?: string;
};

type LoanStatementProps = {
  loans: Loan[];
  branch?: Branch;
  startDate?: string;
  endDate?: string;
  loansPerPage?: number;
};

type TaskStatementProps = {
  tasks: Task[];
  branch?: Branch;
  startDate?: string;
  endDate?: string;
  orientation?: "portrait" | "landscape";
  rowsPerPage?: number;
};

type PendingWorkProps = {
  pendingTasks: PendingTask[];
  branch?: Branch;
  startDate?: string;
  endDate?: string;
};

type IncomeStatement = {
  date?: string;
  receiptNumber?: string;
  clientName?: string;
  clientPhone?: string;
  bookings?: string;
  method?: string;
  reference?: string;
  transactionId?: string;
  upiRef?: string;
  notes?: string;
  amount?: number;
};

type IncomeStatementPDFProps = {
  data: IncomeStatement[];
  branch?: Branch;
  startDate?: string;
  endDate?: string;
  rowsPerPage?: number;
};

type ExpenseData = {
  inventory: any[];
  salary: any[];
  daily: any[];
  loan: any[];
  outsource: any[];
  fixed: any[];
  reimbursements?: any[];
  total: number;
};

type ExpenseStatementPDFProps = {
  data: ExpenseData;
  branch?: Branch;
  startDate?: string;
  endDate?: string;
  rowsPerPage?: number;
};

type BalanceSheetData = {
  expense: {
    categories: {
      inventory: any[];
      salary: any[];
      daily: any[];
      loan: any[];
      outsource: any[];
      fixed: any[];
      reimbursements?: any[];
    };
    total: number;
  };
  income: {
    details: any[];
    total: number;
  };
  netProfitLoss: number;
};

type BalanceSheetPDFProps = {
  data: BalanceSheetData;
  branch?: Branch;
  startDate?: string;
  endDate?: string;
  rowsPerPage?: number;
};

type DuesStatement = {
  clientName: string;
  clientPhone: string;
  bookingCount: number;
  totalBookingAmount: number;
  totalRentAmount: number;
  totalPaidAmount: number;
  totalRentPaid: number;
  totalDuesAmount: number;
  ledger?: { date?: string }[];
  entryDates?: string[];
};

// First and last entry dates across the clients' whole history. Dues totals are
// lifetime figures, so the statement period must not follow the report filter.
export const getDuesPeriod = (
  data: { ledger?: { date?: string }[]; entryDates?: string[] }[],
) => {
  const times = data
    .flatMap((row) => [
      ...(row.entryDates || []),
      ...(row.ledger || []).map((entry) => entry.date),
    ])
    .map((d) => new Date(d || "").getTime())
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b);
  const toText = (t?: number) =>
    formatDate(t === undefined ? undefined : new Date(t).toISOString());
  return { from: toText(times[0]), to: toText(times[times.length - 1]) };
};

type DuesStatementPDFProps = {
  data: DuesStatement[];
  branch?: Branch;
  startDate?: string;
  endDate?: string;
  rowsPerPage?: number;
};

const formatDate = (dateStr?: string) => {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};
const pageStyles = `
/* GLOBAL FIX: All table cells top-aligned */
table {
  border-collapse: collapse !important;
}
td, th {
  vertical-align: top !important;
  padding-top: 6px !important;
  padding-bottom: 20px !important;
}
/* GLOBAL FIX: All text elements vertically aligned to top */
div, p, span, label {
  vertical-align: top !important;
}
/* Keep text alignment as defined in className (don't override) */
.text-left { text-align: left !important; }
.text-right { text-align: right !important; }
.text-center { text-align: center !important; }

@media print {
  @page { size: A4 landscape; margin: 5mm; }
  .pdf-page { 
    width: 100% !important; 
    max-width: 100% !important; 
    padding: 0 !important; 
    margin: 0 !important;
  }
  table { 
    width: 100% !important; 
    table-layout: auto !important;
    border-collapse: collapse !important;
  }
  td, th {
    vertical-align: top !important;
    padding-top: 6px !important;
    padding-bottom: 20px !important;
  }
  div, p, span {
    vertical-align: top !important;
  }
  // ... baaki styles
}
`;
const calculateEMI = (loan: Loan) => {
  const months =
    loan.tenureUnit === "years" ? (loan.tenure || 0) * 12 : loan.tenure || 0;
  if (!months || months <= 0) return 0;
  const r = (loan.interestRate || 0) / 100 / 12;
  const P = loan.amount || 0;
  if (r === 0) return P / months;
  const emi = (P * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  return emi;
};

// First page of every report carries the header + summary, so it only gets
// FIRST_PAGE_ROWS rows; the remaining pages use the normal rowsPerPage.
const FIRST_PAGE_ROWS = 5;
const paginate = <T,>(items: T[], perPage: number): T[][] => {
  const out: T[][] = [];
  const first = Math.min(FIRST_PAGE_ROWS, perPage);
  if (items.length) out.push(items.slice(0, first));
  for (let i = first; i < items.length; i += perPage)
    out.push(items.slice(i, i + perPage));
  return out;
};
// index of the first row of a page (for S.No / keys)
const pageStart = (pageIndex: number, perPage: number) =>
  pageIndex === 0
    ? 0
    : Math.min(FIRST_PAGE_ROWS, perPage) + (pageIndex - 1) * perPage;

export const LoanStatementPDF = forwardRef<HTMLDivElement, LoanStatementProps>(
  ({ loans = [], branch, startDate, endDate, loansPerPage = 2 }, ref) => {
    const totalLoanAmount = loans.reduce((s, l) => s + (l.amount || 0), 0);
    const totalInterest = loans.reduce(
      (s, l) => s + ((l.interestRate || 0) * (l.amount || 0)) / 100,
      0,
    );
    const totalOutstanding = loans.reduce(
      (s, l) => s + (l.remainingAmount || 0),
      0,
    );

    const isLandscape = false;
    const width = isLandscape ? "297mm" : "210mm";
    const height = isLandscape ? "210mm" : "297mm";
    const minHeight = isLandscape ? "210mm" : "297mm";
    const localPageStyles = `${pageStyles}\n@media print { @page { size: A4 ${isLandscape ? "landscape" : "portrait"}; margin: 6mm; } }\n.pdf-page table { table-layout: fixed !important; width: 100% !important; }\n.pdf-page td, .pdf-page th { overflow-wrap: break-word !important; word-break: break-word !important; }`;

    const pages: Loan[][] = [];
    let currentPage: Loan[] = [];
    const LARGE_REPAYMENT_THRESHOLD = 8;
    for (const loan of loans) {
      const repaymentsLen = Array.isArray(loan.repayments)
        ? loan.repayments.length
        : 0;
      if (repaymentsLen > LARGE_REPAYMENT_THRESHOLD) {
        if (currentPage.length > 0) {
          pages.push(currentPage);
          currentPage = [];
        }
        pages.push([loan]);
        continue;
      }

      currentPage.push(loan);
      if (currentPage.length >= loansPerPage) {
        pages.push(currentPage);
        currentPage = [];
      }
    }
    if (currentPage.length > 0) pages.push(currentPage);
    if (pages.length === 0) pages.push([]);

    return (
      <div ref={ref}>
        {pages.map((pageLoans, pageIndex) => (
          <div
            key={pageIndex}
            className="bg-white pdf-page loan-pdf-page"
            style={{
              width,
              height,
              minHeight,
              fontSize: "9px",
              boxSizing: "border-box",
              position: "relative",
              padding: "10mm",

              paddingBottom: "120px",
              backgroundColor: "white",
              overflow: "hidden",
              marginBottom: pageIndex < pages.length - 1 ? "12mm" : undefined,
              pageBreakAfter: pageIndex < pages.length - 1 ? "always" : "auto",
            }}
          >
            <style dangerouslySetInnerHTML={{ __html: localPageStyles }} />

            <div className="flex justify-between items-start mb-2 mt-5">
              <div className="flex items-start"></div>
              <div className="text-right text-[10px]">
                <div className="font-semibold">
                  Prepared On: {formatDate(new Date().toISOString())}
                </div>
                <div>
                  Statement Period: {formatDate(startDate || "")} to{" "}
                  {formatDate(endDate || "")}
                </div>
                {branch && <div>Branch: {branch.name}</div>}
              </div>
            </div>

            <h2 className="text-center text-lg font-bold mb-4">
              Loan Statement
            </h2>

            {pageIndex === 0 && (
              <>
                <table className="w-full border-collapse border border-gray-400 mt-2">
                  <tfoot>
                    <tr className="font-bold bg-gray-50">
                      <td
                        colSpan={2}
                        className="border border-gray-400 p-2 text-xs"
                      >
                        Total Loan Amount{" "}
                        {totalLoanAmount.toLocaleString("en-IN")}/-
                      </td>
                      <td
                        colSpan={3}
                        className="border border-gray-400 p-2 text-xs"
                      >
                        Total Interest Amount:{" "}
                        {totalInterest.toLocaleString("en-IN", {
                          maximumFractionDigits: 0,
                        })}
                        /-
                      </td>
                      <td
                        colSpan={2}
                        className="border border-gray-400 p-2 text-xs"
                      >
                        Total Paid Amount:{" "}
                        {loans
                          .reduce(
                            (sum, l) =>
                              sum +
                              ((l.amount || 0) - (l.remainingAmount || 0)),
                            0,
                          )
                          .toLocaleString("en-IN", {
                            maximumFractionDigits: 0,
                          })}
                        /-
                      </td>
                      <td
                        colSpan={2}
                        className="border border-gray-400 p-2 text-xs"
                      >
                        Total Outstanding Amount:{" "}
                        {totalOutstanding.toLocaleString("en-IN")}/-
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </>
            )}

            <div className="w-full">
              {pageLoans.map((loan) => {
                const emi = calculateEMI(loan);
                const totalMonths =
                  loan.tenureUnit === "years"
                    ? (loan.tenure || 0) * 12
                    : loan.tenure || 0;
                const paidAmount =
                  (loan.amount || 0) - (loan.remainingAmount || 0);
                const loanName =
                  loan.type === "bank" ? loan.bankName : loan.client?.name;
                const repayments = Array.isArray(loan.repayments)
                  ? loan.repayments
                  : [];

                return (
                  <div
                    key={loan._id}
                    className="avoid-break border border-gray-300 mb-4 p-2"
                  >
                    <table
                      className="w-full mb-3"
                      style={{ tableLayout: "fixed" }}
                    >
                      <tbody>
                        <tr>
                          <td
                            className="text-xs font-semibold"
                            style={{ width: "13%", whiteSpace: "nowrap" }}
                          >
                            Name:
                          </td>
                          <td
                            className="text-xs"
                            style={{
                              width: "27%",
                              whiteSpace: "normal",
                              wordBreak: "break-word",
                            }}
                          >
                            {loanName}
                          </td>
                          <td
                            className="text-xs font-semibold"
                            style={{ width: "12%", whiteSpace: "nowrap" }}
                          >
                            Amount:
                          </td>
                          <td
                            className="text-xs"
                            style={{ width: "10%", whiteSpace: "nowrap" }}
                          >
                            {(loan.amount || 0).toLocaleString("en-IN") +
                              "\u00A0/-"}
                          </td>
                          <td
                            className="text-xs font-semibold"
                            style={{ width: "12%", whiteSpace: "nowrap" }}
                          >
                            Date Received:
                          </td>
                          <td
                            className="text-xs"
                            style={{ width: "10%", whiteSpace: "nowrap" }}
                          >
                            {formatDate(loan.dateReceived)}
                          </td>
                        </tr>
                        <tr>
                          <td
                            className="text-xs font-semibold"
                            style={{ whiteSpace: "nowrap" }}
                          >
                            Interest Rate:
                          </td>
                          <td
                            className="text-xs"
                            style={{ whiteSpace: "nowrap" }}
                          >
                            {loan.interestRate || 0}%
                          </td>
                          <td
                            className="text-xs font-semibold"
                            style={{ whiteSpace: "nowrap" }}
                          >
                            Tenure:
                          </td>
                          <td
                            className="text-xs"
                            style={{ whiteSpace: "nowrap" }}
                          >
                            {totalMonths} months
                          </td>
                          <td
                            className="text-xs font-semibold"
                            style={{ whiteSpace: "nowrap" }}
                          >
                            EMI:
                          </td>
                          <td
                            className="text-xs"
                            style={{ whiteSpace: "nowrap" }}
                          >
                            {emi.toLocaleString("en-IN", {
                              maximumFractionDigits: 2,
                            }) + "\u00A0/-"}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <table className="w-full border-collapse border border-gray-300 text-xs mb-2">
                      <thead>
                        <tr className="bg-gray-100">
                          <th className="border border-gray-300 p-1 align-middle">
                            Date
                          </th>
                          <th className="border border-gray-300 p-1 text-right align-middle">
                            Amount Paid
                          </th>
                          <th className="border border-gray-300 p-1 text-right align-middle">
                            Paid So Far
                          </th>
                          <th className="border border-gray-300 p-1 text-right align-middle">
                            Remaining
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {repayments.length > 0 ? (
                          repayments.map((payment: any, idx: number) => {
                            const amountPaid = payment.amount || 0;
                            const totalPaidSoFar = repayments
                              .slice(0, idx + 1)
                              .reduce(
                                (sum: number, p: any) => sum + (p.amount || 0),
                                0,
                              );
                            const remainingAfterPayment =
                              (loan.amount || 0) - totalPaidSoFar;

                            if (startDate && payment.date) {
                              const s = new Date(startDate);
                              s.setHours(0, 0, 0, 0);
                              if (new Date(payment.date) < s) return null;
                            }
                            if (endDate && payment.date) {
                              const e = new Date(endDate);
                              e.setHours(23, 59, 59, 999);
                              if (new Date(payment.date) > e) return null;
                            }

                            return (
                              <tr key={idx}>
                                <td
                                  className="border border-gray-400 p-2 align-middle"
                                  style={{ verticalAlign: "middle" }}
                                >
                                  {payment.date
                                    ? formatDate(payment.date)
                                    : "-"}
                                </td>
                                <td
                                  className="border border-gray-400 p-2 text-right align-middle"
                                  style={{ verticalAlign: "middle" }}
                                >
                                  {amountPaid
                                    ? `${amountPaid.toLocaleString("en-IN")}/-`
                                    : "-"}
                                </td>
                                <td
                                  className="border border-gray-300 p-1 text-right align-middle"
                                  style={{ verticalAlign: "middle" }}
                                >
                                  {totalPaidSoFar.toLocaleString("en-IN")}/-
                                </td>
                                <td
                                  className="border border-gray-300 p-1 text-right align-middle"
                                  style={{ verticalAlign: "middle" }}
                                >
                                  {remainingAfterPayment.toLocaleString(
                                    "en-IN",
                                  )}
                                  /-
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td
                              colSpan={4}
                              className="border border-gray-300 p-2 text-center text-gray-500 align-middle"
                            >
                              No payment history
                            </td>
                          </tr>
                        )}
                        <tr className="font-bold bg-gray-50">
                          <td
                            colSpan={2}
                            className="border border-gray-300 p-1 align-middle"
                          >
                            Total Paid:
                          </td>
                          <td className="border border-gray-300 p-1 text-right align-middle">
                            {paidAmount.toLocaleString("en-IN")}/-
                          </td>
                          <td className="border border-gray-300 p-1 text-right font-semibold text-red-600 align-middle">
                            {(loan.remainingAmount || 0).toLocaleString(
                              "en-IN",
                            )}
                            /-
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>

            {}
            <div
              style={{
                position: "absolute",
                bottom: "28px",
                right: "40px",
                textAlign: "right",
                width: "260px",
              }}
            >
              <div
                style={{
                  borderTop: "1px solid #9ca3af",
                  paddingTop: "12px",
                  display: "flex",
                  justifyContent: "flex-end",
                }}
              >
                <p style={{ margin: 0, fontSize: "12px", fontStyle: "italic" }}>
                  Authorized Signature
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  },
);

LoanStatementPDF.displayName = "LoanStatementPDF";

export const TaskStatementPDF = forwardRef<HTMLDivElement, TaskStatementProps>(
  ({ tasks = [], branch, startDate, endDate, rowsPerPage = 7 }, ref) => {
    const pageStyle: React.CSSProperties = {
      width: "297mm",
      minHeight: "210mm",
      height: "210mm",
      padding: "15px 15px 15px 15px",
      backgroundColor: "white",
      fontFamily: "Arial, sans-serif",
      boxSizing: "border-box",
      color: "#000",
      position: "relative",
      overflow: "hidden",
    };

    const headerRowStyle: React.CSSProperties = {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start",
      marginBottom: "15px",
      borderBottom: "2px solid #9ca3af",
      paddingBottom: "10px",
    };

    const thStyle: React.CSSProperties = {
      backgroundColor: "#f3f4f6",
      border: "1px solid #9ca3af",
      padding: "0px",
      fontSize: "9px",
      fontWeight: "bold",
      textAlign: "center",
      verticalAlign: "middle",
      width: "auto",
    };

    const tdStyle: React.CSSProperties = {
      border: "1px solid #9ca3af",
      padding: "0",
      margin: "0",
      verticalAlign: "middle",
      fontSize: "9px",
    };
    const contentDivStyle: React.CSSProperties = {
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      minHeight: "28px",
      padding: "4px",
      lineHeight: "1.4",
    };

    const formatDate = (date: string) => {
      if (!date) return "-";
      try {
        return format(new Date(date), "dd MMM yyyy");
      } catch (e) {
        return date;
      }
    };

    const pages: Task[][] = paginate(tasks, rowsPerPage);
    if (pages.length === 0) pages.push([]);

    return (
      <div ref={ref}>
        {pages.map((pageTasks, pageIndex) => (
          <div
            key={pageIndex}
            className="task-pdf"
            style={{
              ...pageStyle,
              marginBottom: pageIndex < pages.length - 1 ? "12mm" : undefined,
              pageBreakAfter: pageIndex < pages.length - 1 ? "always" : "auto",
            }}
          >
            <style
              dangerouslySetInnerHTML={{
                __html: `
            @media print { 
              @page { size: A4 landscape; margin: 5mm; } 
              body { margin: 0; padding: 0; }
            }
            .task-pdf table { border-collapse: collapse; width: 100%; }
            .task-pdf thead { display: table-header-group; }
            .task-pdf tr, .task-pdf td, .task-pdf th { page-break-inside: avoid; break-inside: avoid; }
            .task-pdf td, .task-pdf th { vertical-align: top !important; padding-top: 6px !important; padding-bottom: 20px !important; }
            .task-pdf div, .task-pdf p, .task-pdf span { vertical-align: top !important; }
            .task-pdf * { box-sizing: border-box; }
          `,
              }}
            />

            <div style={headerRowStyle}>
              <div style={{ display: "flex", alignItems: "center" }}>
                <img
                  src={logo}
                  alt="Logo"
                  crossOrigin="anonymous"
                  style={{
                    height: "50px",
                    width: "auto",
                    objectFit: "contain",
                    marginRight: "10px",
                  }}
                />
              </div>
              <div
                style={{
                  textAlign: "right",
                  fontSize: "10px",
                  lineHeight: "1.4",
                }}
              >
                <p style={{ margin: 0, fontWeight: "bold", fontSize: "11px" }}>
                  Prepared On: {format(new Date(), "dd MMM yyyy")}
                </p>
                <p style={{ margin: 0, fontSize: "11px" }}>
                  Statement Period: {formatDate(startDate || "")} to{" "}
                  {formatDate(endDate || "")}
                </p>
                {branch && (
                  <p style={{ margin: 0, fontSize: "11px" }}>
                    Branch: {branch.name}
                  </p>
                )}
              </div>
            </div>

            <h2
              style={{
                textAlign: "center",
                fontSize: "14px",
                fontWeight: "bold",
                margin: "0 0 10px 0",
                verticalAlign: "middle",
              }}
            >
              Task Statement
            </h2>

            {pageIndex === 0 && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "8px",
                  marginBottom: "8px",
                }}
              >
                {[
                  { label: "TOTAL TASKS", value: tasks.length },
                  {
                    label: "BOOKINGS",
                    value: new Set(
                      tasks.map(
                        (t: any) => t.bookingNumber || t.booking?.bookingId,
                      ),
                    ).size,
                  },
                  {
                    label: "CLIENTS",
                    value: new Set(tasks.map((t: any) => t.client?.name)).size,
                  },
                ].map((c) => (
                  <div
                    key={c.label}
                    style={{
                      border: "1px solid #9ca3af",
                      backgroundColor: "#f9fafb",
                      padding: "6px 10px",
                      textAlign: "center",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "9px",
                        fontWeight: "bold",
                        borderBottom: "1px solid #9ca3af",
                        paddingBottom: "3px",
                        marginBottom: "4px",
                      }}
                    >
                      {c.label}
                    </div>
                    <div style={{ fontSize: "16px", fontWeight: "bold" }}>
                      {c.value}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Date
                    </div>
                  </th>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Booking No
                    </div>
                  </th>

                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Client
                    </div>
                  </th>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Service & Type
                    </div>
                  </th>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Event
                    </div>
                  </th>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Venue & Address
                    </div>
                  </th>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Time
                    </div>
                  </th>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Internal Staff
                    </div>
                  </th>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Internal Inventory
                    </div>
                  </th>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Professional Staff
                    </div>
                  </th>
                  <th style={thStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: "28px",
                        padding: "4px",
                        lineHeight: "1.4",
                      }}
                    >
                      Rent Inventory
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageTasks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      style={{
                        ...tdStyle,
                        textAlign: "center",
                        padding: "8px",
                      }}
                    >
                      No tasks available
                    </td>
                  </tr>
                ) : (
                  pageTasks.map((task, index) => {
                    const venue =
                      task.venue || task.functionDetails?.venue || {};
                    const timeStart =
                      task.time?.start ||
                      task.functionDetails?.time?.start ||
                      "-";
                    const timeEnd =
                      task.time?.end || task.functionDetails?.time?.end || "-";
                    const serviceType = Array.isArray(task.serviceType)
                      ? task.serviceType.join(", ")
                      : "-";
                    const eventName =
                      task.event ||
                      task.functionDetails?.event ||
                      task.booking?.functionDetails?.event ||
                      "-";

                    const internalStaff =
                      task.assignedStaff?.map((s: any) => s.name).join(", ") ||
                      "-";
                    const outsourceStaff =
                      task.outsourceStaff?.map((s: any) => s.name).join(", ") ||
                      "-";
                    const internalInventory =
                      task.inventorySelection
                        ?.map((i: any) => i.name)
                        .join(", ") || "-";
                    const outsourceInventory =
                      task.outsourceEquipment
                        ?.map((e: any) => e.name)
                        .join(", ") || "-";

                    const Cell = ({
                      children,
                      bold = false,
                      sub = null,
                    }: any) => (
                      <td style={tdStyle}>
                        <div style={contentDivStyle}>
                          <div
                            style={{
                              fontWeight: bold ? "bold" : "normal",
                              textAlign: "center",
                            }}
                          >
                            {children}
                          </div>
                          {sub && (
                            <div
                              style={{
                                color: "#555",
                                marginTop: "2px",
                                textAlign: "center",
                              }}
                            >
                              {sub}
                            </div>
                          )}
                        </div>
                      </td>
                    );

                    return (
                      <tr key={index} style={{ pageBreakInside: "avoid" }}>
                        <Cell>
                          {formatDate(
                            task.date ||
                              task.workStartDate ||
                              task.scheduledDate,
                          )}
                        </Cell>
                        <Cell>
                          {task.bookingNumber || task.booking?.bookingId || "-"}
                        </Cell>
                        <Cell>{task.client?.name || "-"}</Cell>
                        <Cell
                          bold
                          sub={serviceType !== "-" ? serviceType : null}
                        >
                          {task.bookingService || "-"}
                        </Cell>
                        <Cell>{eventName}</Cell>
                        <Cell bold sub={venue.address}>
                          {venue.name || "-"}
                        </Cell>
                        <td style={tdStyle}>
                          <div
                            style={{ ...contentDivStyle, whiteSpace: "nowrap" }}
                          >
                            {timeStart} - {timeEnd}
                          </div>
                        </td>
                        <Cell>{internalStaff}</Cell>
                        <Cell>{internalInventory}</Cell>
                        <Cell>{outsourceStaff}</Cell>
                        <Cell>{outsourceInventory}</Cell>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            <div style={{ marginTop: "20px", textAlign: "right" }}>
              <p
                style={{
                  position: "absolute",
                  right: "20px",
                  bottom: "50px",
                  fontSize: "10px",
                  fontStyle: "italic",
                  borderTop: "1px solid #9ca3af",
                }}
              >
                Authorized Signatory
              </p>
            </div>
          </div>
        ))}
      </div>
    );
  },
);

TaskStatementPDF.displayName = "TaskStatementPDF";

export const PendingWorkPDF = forwardRef<HTMLDivElement, PendingWorkProps>(
  ({ pendingTasks = [], branch, startDate, endDate }, ref) => {
    return (
      <div
        ref={ref}
        className="bg-white p-6 pdf-page"
        style={{ width: "297mm", minHeight: "210mm" }}
      >
        <style dangerouslySetInnerHTML={{ __html: pageStyles }} />
        <div className="flex justify-between items-start mb-4 border-b pb-3">
          <div className="flex items-center">
            <img
              src={logo}
              alt="Company Logo"
              crossOrigin="anonymous"
              className="h-12 w-12 mr-3 object-contain"
            />
          </div>
          <div className="text-right text-xs">
            <p className="font-semibold">
              Prepared On: {formatDate(new Date().toISOString())}
            </p>
            <p>
              Statement Period: {formatDate(startDate || "")} to{" "}
              {formatDate(endDate || "")}
            </p>
            {branch && <p>Branch: {branch.name}</p>}
          </div>
        </div>

        <h2 className="text-lg font-bold text-center mb-4">Pending Work</h2>

        <div className="mb-3 flex justify-between border border-gray-400 bg-gray-50 p-2 text-xs font-bold">
          <span>Total Pending Tasks: {pendingTasks.length}</span>
          <span>
            Bookings:{" "}
            {
              new Set(
                pendingTasks.map(
                  (t: any) => t.bookingNumber || t.booking?.bookingId,
                ),
              ).size
            }
          </span>
          <span>
            Clients:{" "}
            {new Set(pendingTasks.map((t: any) => t.client?.name)).size}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-gray-400 text-xs">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-gray-400 p-1.5">Date</th>
                <th className="border border-gray-400 p-1.5">Booking No</th>
                <th className="border border-gray-400 p-1.5">Client</th>
                <th className="border border-gray-400 p-1.5">Service & Type</th>
                <th className="border border-gray-400 p-1.5">Venue</th>
                <th className="border border-gray-400 p-1.5">Staff</th>
                <th className="border border-gray-400 p-1.5">Inventory</th>
                <th className="border border-gray-400 p-1.5">Remark</th>
              </tr>
            </thead>
            <tbody>
              {pendingTasks.map((task: any) => {
                const venue = task.venue || task.functionDetails?.venue || {};
                const serviceType = Array.isArray(task.serviceType)
                  ? task.serviceType.join(", ")
                  : "–";

                const staffNames =
                  task.assignedTo
                    ?.filter(
                      (a: any) =>
                        a && typeof a === "object" && (a.staff?.name || a.name),
                    )
                    .map((a: any) => a.staff?.name || a.name)
                    .join(", ") ||
                  task.assignedStaff
                    ?.filter((s: any) => s && typeof s === "object" && s.name)
                    .map((s: any) => s.name)
                    .join(", ") ||
                  "–";

                const inventoryNames =
                  task.requirements?.equipment
                    ?.map((eq: any) => eq.equipment?.name || eq.name)
                    .filter(Boolean)
                    .join(", ") ||
                  task.inventorySelection
                    ?.filter((i: any) => i && typeof i === "object" && i.name)
                    .map((i: any) => i.name)
                    .join(", ") ||
                  "–";

                return (
                  <tr key={task._id}>
                    <td className="border border-gray-400 p-1.5">
                      {formatDate(
                        task.date || task.workStartDate || task.scheduledDate,
                      )}
                    </td>
                    <td className="border border-gray-400 p-1.5">
                      {task.bookingNumber ||
                        task.booking?.bookingId ||
                        task.booking?._id ||
                        "–"}
                    </td>
                    <td className="border border-gray-400 p-1.5">
                      {task.client?.name || task.booking?.client?.name || "–"}
                    </td>
                    <td className="border border-gray-400 p-1.5">
                      <div className="font-medium">
                        {task.bookingService || task.service || "–"}
                      </div>
                      {serviceType !== "–" && (
                        <div className="text-gray-600">{serviceType}</div>
                      )}
                    </td>
                    <td className="border border-gray-400 p-1.5">
                      {venue.name || "–"}
                    </td>
                    <td className="border border-gray-400 p-1.5">
                      {staffNames}
                    </td>
                    <td className="border border-gray-400 p-1.5">
                      {inventoryNames}
                    </td>
                    <td className="border border-gray-400 p-1.5">
                      {task.notes || task.completionNotes || ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="absolute bottom-8 right-8 text-right">
          <p className="text-sm italic">Authorized Signature</p>
        </div>
      </div>
    );
  },
);

PendingWorkPDF.displayName = "PendingWorkPDF";

export const StaffStatementPDF = forwardRef<
  HTMLDivElement,
  StaffStatementProps & { orientation?: "portrait" | "landscape" }
>(({ data, startDate, endDate, orientation = "portrait" }, ref) => {
  const isLandscape = orientation === "landscape";
  const width = isLandscape ? "297mm" : "210mm";
  const minHeight = isLandscape ? "210mm" : "297mm";
  const localPageStyles = `${pageStyles}\n@media print { @page { size: A4 ${
    isLandscape ? "landscape" : "portrait"
  }; margin: 6mm 8mm 8mm 8mm; } }`;

  const salaryType =
    data?.staff?.staffType || data?.staff?.salaryType || "Per Day";
  const isPerTask = salaryType.toLowerCase().includes("task");

  const ledgerTransactions: any[] = [];
  let openingBalance = 0;
  const advances = Array.isArray(data?.advances) ? data.advances : [];
  advances.forEach((adv: any) => {
    const advanceDate = adv.date || adv.createdAt;
    ledgerTransactions.push({
      date: advanceDate,
      particulars: `Advance Taken${adv.purpose ? ` - ${adv.purpose}` : ""}`,
      voucherType: "Advance",
      voucherNo: adv._id?.slice(-6) || "-",
      debit: 0,
      credit: Number(adv.amount) || 0,
      type: "advance",
    });

    if (adv.repayments && Array.isArray(adv.repayments)) {
      adv.repayments.forEach((rep: any) => {
        ledgerTransactions.push({
          date: rep.date || rep.createdAt,
          particulars: `Advance Repayment${rep.note ? ` - ${rep.note}` : ""}`,
          voucherType: "Payment",
          voucherNo: rep._id?.slice(-6) || "-",
          debit: Number(rep.amount) || 0,
          credit: 0,
          type: "repayment",
        });
      });
    }

    if (adv.status === "returned") {
      let returnDate = adv.updatedAt || adv.date;
      if (Array.isArray(adv.history)) {
        const returnedEntry = adv.history.find(
          (h: any) => h.status === "returned",
        );
        if (returnedEntry && returnedEntry.date) {
          returnDate = returnedEntry.date;
        }
      }

      ledgerTransactions.push({
        date: returnDate,
        particulars: `Advance Returned (Not Used)`,
        voucherType: "Receipt",
        voucherNo: "-",
        debit: Number(adv.amount) || 0,
        credit: 0,
        type: "advance_return",
      });
    }
  });

  if (isPerTask && Array.isArray(data?.tasks)) {
    const staffSalaryPerTask =
      data?.staff?.salary ||
      data?.staff?.perTaskSalary ||
      data?.staff?.salaryPerTask ||
      0;

    const salaryPaidByDay: Map<
      string,
      {
        dateRaw: string;
        credit: number;
        paymentMethods: Set<string>;
        transactionIds: Set<string>;
      }
    > = new Map();

    data.tasks.forEach((task: any) => {
      const taskDate = task.scheduledDate || task.date;
      const grossSalary =
        task.grossSalary ||
        task.taskRate ||
        task.salaryPaid ||
        staffSalaryPerTask;
      const netPaid = Number(task.salaryPaid || 0);

      let deduction = 0;
      if (task.paymentStatus === "paid") {
        deduction = Math.max(0, Number(grossSalary || 0) - netPaid);
      }

      ledgerTransactions.push({
        date: taskDate,
        particulars: `${task.title || task.bookingService || "Service"} - ${
          Array.isArray(task.serviceType)
            ? task.serviceType.join(", ")
            : task.serviceType || ""
        }`,
        voucherType: "Salary",
        voucherNo: task.booking?.bookingId || task.bookingNumber || "-",
        debit: Number(grossSalary) || 0,
        credit: 0,
        type: "salary_earned",
        paymentStatus: task.paymentStatus || "unpaid",
        eventName: task.eventName || "-",
        venueName: task.venueName || task.venue?.name || task.venue?.venueName,
        venueAddress:
          task.venueAddress || (task.venue && (task.venue.address || "")),
      });

      if (task.paymentStatus === "paid" && task.paymentDate) {
        const raw = String(task.paymentDate);
        const d = new Date(raw);
        const dayKey = !isNaN(d.getTime())
          ? d.toISOString().split("T")[0]
          : raw.split("T")[0];

        const existing = salaryPaidByDay.get(dayKey) || {
          dateRaw: raw,
          credit: 0,
          paymentMethods: new Set<string>(),
          transactionIds: new Set<string>(),
        };

        existing.credit += netPaid;

        const method = task.paymentMethod || task.paymentMethodName || "-";
        if (method) existing.paymentMethods.add(String(method));

        const txId = task.transactionId || task.paymentId || task.paymentRef;
        if (txId) existing.transactionIds.add(String(txId));

        salaryPaidByDay.set(dayKey, existing);

        if (deduction > 0) {
          ledgerTransactions.push({
            date: task.paymentDate,
            particulars: `Advance Repayment (Salary Deduction)`,
            voucherType: "Adjustment",
            voucherNo: "-",
            debit: 0,
            credit: 0,
            deduction: deduction,
            type: "repayment_auto",
          });
        }
      }
    });

    salaryPaidByDay.forEach((item) => {
      ledgerTransactions.push({
        date: item.dateRaw || undefined,
        particulars: `Salary Payment`,
        voucherType: "Payment",
        voucherNo: "-",
        debit: 0,
        credit: item.credit,
        type: "salary_paid",
        transactionId:
          item.transactionIds.size > 0
            ? Array.from(item.transactionIds).join(", ")
            : "-",
        paymentMethod:
          item.paymentMethods.size > 0
            ? Array.from(item.paymentMethods).join(", ")
            : "-",
      });
    });
  }

  // In-house (non per-task) staff: pay entered per booking service is owed on top of salary
  if (!isPerTask && Array.isArray((data as any)?.bookingPay)) {
    (data as any).bookingPay.forEach((bp: any) => {
      ledgerTransactions.push({
        date: bp.date,
        particulars: `${bp.title || "Service"} - ${
          Array.isArray(bp.serviceType)
            ? bp.serviceType.join(", ")
            : bp.serviceType || ""
        }`,
        voucherType: "Booking Pay",
        voucherNo: bp.bookingNumber || "-",
        debit: Number(bp.amount) || 0,
        credit: 0,
        type: "salary_earned",
        paymentStatus: "unpaid",
        eventName: bp.eventName || "-",
        venueName: bp.venueName,
        venueAddress: bp.venueAddress,
      });
    });
  }

  ledgerTransactions.sort((a, b) => {
    const dateA = new Date(a.date || "1900-01-01").getTime();
    const dateB = new Date(b.date || "1900-01-01").getTime();
    return dateA - dateB;
  });

  let runningBalance = openingBalance;
  const ledgerWithBalance = ledgerTransactions.map((txn) => {
    runningBalance += txn.debit - txn.credit;
    return { ...txn, balance: runningBalance };
  });

  const closingBalance = runningBalance;
  const totalDebit = ledgerTransactions.reduce(
    (sum, txn) => sum + txn.debit,
    openingBalance,
  );
  const totalCredit = ledgerTransactions.reduce(
    (sum, txn) => sum + txn.credit,
    0,
  );

  const rowsPerPage = 8;
  const ledgerRows = [...ledgerWithBalance].reverse();
  const pages: any[] = [];

  let idx = 0;

  if (ledgerRows.length === 0) {
    pages.push([]);
  } else {
    while (idx < ledgerRows.length) {
      if (pages.length === 0) {
        const take = FIRST_PAGE_ROWS;
        pages.push(ledgerRows.slice(idx, idx + take));
        idx += take;
      } else {
        pages.push(ledgerRows.slice(idx, idx + rowsPerPage));
        idx += rowsPerPage;
      }
    }
  }

  if (pages.length === 0) pages.push([]);

  return (
    <div ref={ref} className={`staff-pdf-wrapper`}>
      {pages.map((pageRows, pageIndex) => (
        <div
          key={pageIndex}
          className="staff-pdf-page bg-white p-4 relative"
          style={{
            width,
            minHeight,
            fontSize: "10px",
            boxSizing: "border-box",
            marginBottom: pageIndex < pages.length - 1 ? "12mm" : undefined,
            paddingBottom: "64px",
          }}
        >
          <style
            dangerouslySetInnerHTML={{
              __html:
                localPageStyles +
                `
            .staff-pdf-page table { border-collapse: collapse; width: 100%; }
            .staff-pdf-page thead { display: table-header-group; }
            .staff-pdf-page tr, .staff-pdf-page td, .staff-pdf-page th { page-break-inside: avoid; break-inside: avoid; }
            .staff-pdf-page td, .staff-pdf-page th { vertical-align: top !important; padding-top: 6px !important; padding-bottom: 20px !important; }
            .staff-pdf-page div, .staff-pdf-page p, .staff-pdf-page span { vertical-align: top !important; }
          `,
            }}
          />
          <div className="flex items-center justify-between w-full">
            <div></div>
            <div className="text-right text-xs leading-tight">
              <div className="font-semibold">
                Prepared: {formatDate(new Date().toISOString())}
              </div>
              <div>
                Statement Period: {formatDate(startDate || "")} to{" "}
                {formatDate(endDate || "")}
              </div>
              {data?.branch && <div>Branch: {data.branch.name}</div>}
            </div>
          </div>
          <div className="flex justify-center items-start mt-10 mb-4 pb-3">
            <div className="flex items-start">
              <div>
                <h1 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  Crew Member
                </h1>
                <div
                  style={{
                    fontSize: 11,
                    color: "#4B5563",
                    textAlign: "center",
                  }}
                >
                  Salary Statement
                </div>
              </div>
            </div>
          </div>

          <div className="mb-3 bg-gray-50 border border-gray-300 p-2 mt-12">
            <div className="grid grid-cols-3 gap-4 text-[12px]">
              <div>
                <span className="text-gray-600">Employee ID</span>
                <span className="font-semibold ml-4">
                  {data?.staff?.employeeId || data?.staff?._id?.slice(-6)}
                </span>
              </div>
              <div>
                <span className="text-gray-600">Name</span>
                <span className="font-semibold ml-4">{data?.staff?.name}</span>
              </div>
              <div>
                <span className="text-gray-600">Department</span>
                <span className="font-semibold ml-4">
                  {data?.staff?.department || "Camera"}
                </span>
              </div>
            </div>
          </div>
          {pageIndex === 0 && ledgerWithBalance.length > 0 && (
            <>
              <div className="mb-4 grid grid-cols-2 gap-4 mt-4">
                <div className="border border-gray-400 p-3 bg-gray-50">
                  <h4 className="text-xs font-bold mb-2 border-b border-gray-400 pb-1">
                    ACCOUNT SUMMARY
                  </h4>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Total Salary Earned:</span>
                      <span className="font-semibold">
                        ₹
                        {ledgerTransactions
                          .filter((t) => t.type === "salary_earned")
                          .reduce((s, t) => s + t.debit, 0)
                          .toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Salary Paid:</span>
                      <span className="font-semibold text-green-700">
                        ₹
                        {ledgerTransactions
                          .filter((t) => t.type === "salary_paid")
                          .reduce((s, t) => s + t.credit, 0)
                          .toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Salary Pending:</span>
                      <span className="font-semibold text-orange-700">
                        ₹
                        {(
                          ledgerTransactions
                            .filter((t) => t.type === "salary_earned")
                            .reduce((s, t) => s + t.debit, 0) -
                          ledgerTransactions
                            .filter((t) => t.type === "salary_paid")
                            .reduce((s, t) => s + t.credit, 0)
                        ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="border border-gray-400 p-3 bg-gray-50">
                  <h4 className="text-xs font-bold mb-2 border-b border-gray-400 pb-1">
                    ADVANCE SUMMARY
                  </h4>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Total Advance Taken:</span>
                      <span className="font-semibold text-red-700">
                        ₹
                        {ledgerTransactions
                          .filter((t) => t.type === "advance")
                          .reduce((s, t) => s + t.credit, 0)
                          .toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Advance Repaid:</span>
                      <span className="font-semibold text-green-700">
                        ₹
                        {(
                          ledgerTransactions
                            .filter((t) => t.type === "repayment")
                            .reduce((s, t) => s + t.debit, 0) +
                          ledgerTransactions
                            .filter((t) => t.type === "repayment_auto")
                            .reduce((s, t) => s + (t.deduction || 0), 0)
                        ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Advance Balance:</span>
                      <span className="font-semibold text-orange-700">
                        ₹
                        {(
                          ledgerTransactions
                            .filter((t) => t.type === "advance")
                            .reduce((s, t) => s + t.credit, 0) -
                          (ledgerTransactions
                            .filter((t) => t.type === "repayment")
                            .reduce((s, t) => s + t.debit, 0) +
                            ledgerTransactions
                              .filter((t) => t.type === "repayment_auto")
                              .reduce((s, t) => s + (t.deduction || 0), 0))
                        ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mb-4 border border-blue-600 bg-blue-50 p-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold">
                    NET AMOUNT {closingBalance >= 0 ? "RECEIVABLE" : "PAYABLE"}:
                  </span>
                  <span
                    className={`text-lg font-bold ${closingBalance >= 0 ? "text-green-700" : "text-red-700"}`}
                  >
                    ₹
                    {Math.abs(closingBalance).toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>
            </>
          )}
          <table className="w-full border-collapse border border-gray-600 text-xs">
            <thead>
              <tr className="bg-gray-300">
                <th className="border border-gray-600 p-2 text-left w-20">
                  Date
                </th>
                <th className="border border-gray-600 p-2 text-left">
                  Particulars
                </th>
                <th className="border border-gray-600 p-2 text-center w-20">
                  Vch Type
                </th>
                <th className="border border-gray-600 p-2 text-center w-20">
                  Vch No.
                </th>
                <th className="border border-gray-600 p-2 text-right w-24">
                  Debit (₹)
                </th>
                <th className="border border-gray-600 p-2 text-right w-24">
                  Credit (₹)
                </th>
                <th className="border border-gray-600 p-2 text-right w-28">
                  Balance (₹)
                </th>
              </tr>
            </thead>
            <tbody>
              {}
              {pageIndex === 0 && ledgerWithBalance.length > 0 && (
                <tr className="bg-blue-100 font-bold text-sm">
                  <td className="border border-gray-600 p-2" colSpan={4}>
                    Closing Balance
                  </td>
                  <td className="border border-gray-600 p-2 text-right">
                    {closingBalance > 0
                      ? closingBalance.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })
                      : "-"}
                  </td>
                  <td className="border border-gray-600 p-2 text-right">
                    {closingBalance < 0
                      ? Math.abs(closingBalance).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })
                      : "-"}
                  </td>
                  <td
                    className={`border border-gray-600 p-2 text-right ${closingBalance < 0 ? "text-red-700" : "text-green-700"}`}
                  >
                    {closingBalance.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              )}

              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="border border-gray-600 p-4 text-center text-gray-500"
                  >
                    No transactions found for the selected period
                  </td>
                </tr>
              ) : (
                pageRows.map((txn: any, idx2: number) => (
                  <tr
                    key={idx2}
                    className={
                      txn.type === "advance"
                        ? "bg-red-50"
                        : txn.type === "salary_paid" ||
                            txn.type === "repayment" ||
                            (txn.type === "salary_earned" &&
                              String(txn.paymentStatus || "").toLowerCase() ===
                                "paid")
                          ? "bg-green-50"
                          : txn.type === "salary_earned"
                            ? "bg-yellow-50"
                            : txn.type === "repayment"
                              ? "bg-green-50"
                              : ""
                    }
                  >
                    <td className="border border-gray-600 p-2">
                      {formatDate(txn.date)}
                    </td>
                    <td className="border border-gray-600 p-2">
                      {txn.particulars}
                      {txn.deduction ? ` [₹${txn.deduction}]` : ""}
                      {txn.eventName && (
                        <div className="text-[10px] text-gray-600 mt-0.5">
                          [{txn.eventName}]
                        </div>
                      )}
                      {(txn.venueName || txn.venueAddress) && (
                        <div className="text-[10px] text-gray-500 mt-0.5 italic">
                          {txn.venueName || "Venue"}
                          {txn.venueAddress ? ` - ${txn.venueAddress}` : ""}
                        </div>
                      )}
                      {txn.type === "salary_paid" && (
                        <div className="text-[9px] text-gray-500 mt-1 border-t border-gray-300 pt-1 space-y-0.5">
                          {txn.transactionId && txn.transactionId !== "-" && (
                            <div>Transaction ID: {txn.transactionId}</div>
                          )}
                          {txn.paymentMethod && txn.paymentMethod !== "-" && (
                            <div>Payment Method: {txn.paymentMethod}</div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="border border-gray-600 p-2 text-center text-[10px]">
                      {txn.voucherType}
                    </td>
                    <td className="border border-gray-600 p-2 text-center text-[10px]">
                      {txn.voucherNo}
                    </td>
                    <td className="border border-gray-600 p-2 text-right">
                      {txn.debit > 0
                        ? txn.debit.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })
                        : txn.deduction
                          ? `(₹${txn.deduction})`
                          : "-"}
                    </td>
                    <td className="border border-gray-600 p-2 text-right">
                      {txn.credit > 0
                        ? txn.credit.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })
                        : "-"}
                    </td>
                    <td
                      className={`border border-gray-600 p-2 text-right font-semibold ${txn.balance < 0 ? "text-red-700" : "text-green-700"}`}
                    >
                      {txn.balance.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              )}

              {}
              {pageIndex === pages.length - 1 &&
                ledgerWithBalance.length > 0 && (
                  <>
                    <tr className="bg-blue-50 font-semibold">
                      <td className="border border-gray-600 p-2" colSpan={4}>
                        Opening Balance
                      </td>
                      <td className="border border-gray-600 p-2 text-right">
                        {openingBalance > 0
                          ? openingBalance.toLocaleString("en-IN", {
                              minimumFractionDigits: 2,
                            })
                          : "-"}
                      </td>
                      <td className="border border-gray-600 p-2 text-right">
                        {openingBalance < 0
                          ? Math.abs(openingBalance).toLocaleString("en-IN", {
                              minimumFractionDigits: 2,
                            })
                          : "-"}
                      </td>
                      <td className="border border-gray-600 p-2 text-right font-bold">
                        {openingBalance.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                    </tr>

                    <tr className="bg-gray-700 text-white font-bold">
                      <td className="border border-gray-600 p-2" colSpan={4}>
                        TOTAL
                      </td>
                      <td className="border border-gray-600 p-2 text-right">
                        {totalDebit.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td className="border border-gray-600 p-2 text-right">
                        {totalCredit.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td className="border border-gray-600 p-2 text-right">
                        -
                      </td>
                    </tr>
                  </>
                )}
            </tbody>
          </table>

          {}
          <div className="absolute bottom-[10px] left-0 right-0 px-4">
            <div className="flex justify-between items-end">
              <div
                className="text-center flex-col flex"
                style={{ width: "45%" }}
              >
                <div
                  className="border-t border-gray-600 mb-1"
                  style={{ height: 1 }}
                />
                <span className="text-[10px] font-semibold mt-2">
                  {data?.staff?.name || "Crew Member"}
                </span>
                <span className="text-[10px] text-gray-600">
                  Crew Signature
                </span>
              </div>
              <div
                className="text-center flex-col flex"
                style={{ width: "45%" }}
              >
                <div
                  className="border-t border-gray-600 mb-1"
                  style={{ height: 1 }}
                />
                <span className="text-[10px] font-semibold mt-2">
                  Authorized Signatory
                </span>
                <span className="text-[10px] text-gray-600">
                  Abeer Motion Picture Pvt. Ltd.
                </span>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
});

StaffStatementPDF.displayName = "StaffStatementPDF";

type ClientReportRow = {
  type: string;
  bookingNumber: string;
  bookingDate: string;
  serviceNeeded: string;
  serviceName: string;
  serviceType: string[];
  amountForService: number | null;
  totalBookingAmount?: number;
  assignedBooking?: string;
  professionalPaidAmount?: number;
  inventoryName?: string;
  inventoryRentAmount?: number;
  paymentStatus?: string;
  venueName?: string;
  venueAddress?: string;
  startTime?: string;
  endTime?: string;
  venue?: any;
  booking?: any;
  time?: any;
  eventName?: string;
};

type ClientReportPDFProps = {
  bookingRows?: ClientReportRow[];
  rows: ClientReportRow[];
  client?: any;
  branch?: Branch;
  startDate?: string;
  endDate?: string;
  payments?: any[];
  loans?: any[];
  trueTotals?: {
    totalAmount: number;
    totalReceived: number;
    totalRemaining: number;
  } | null;
};

export const ClientReportPDF = forwardRef<HTMLDivElement, ClientReportPDFProps>(
  (
    {
      bookingRows,
      rows,
      client,
      branch,
      startDate,
      endDate,
      payments = [],
      loans = [],
      trueTotals,
    },
    ref,
  ) => {
    const isLandscape = true;
    const width = isLandscape ? "297mm" : "210mm";
    const minHeight = isLandscape ? "210mm" : "297mm";

    const localPageStyles = `${pageStyles}\n@media print { @page { size: A4 landscape; margin: 6mm 8mm 8mm 8mm; } }`;

    const ledgerTransactions: any[] = [];
    let openingBalance = 0;

    (bookingRows || []).forEach((row: any) => {
      // A booking saved without any price still belongs in the ledger.
      const unpriced = !(Number(row.totalBookingAmount) > 0);
      if (row.amountForService > 0 || unpriced) {
        ledgerTransactions.push({
          date: row.bookingDate,
          particulars: `Service - ${row.serviceName || row.serviceNeeded || "Service"}${row.serviceType ? ` ${row.serviceType}` : ""}${row.amountForService > 0 ? "" : " (amount not entered)"}`,
          voucherType: "Sales",
          voucherNo: row.bookingNumber || "-",
          debit: Number(row.amountForService) || 0,
          credit: 0,
          type: "service_sale",
          details: {
            eventName: Array.isArray(row.eventName)
              ? row.eventName.join(", ")
              : row.eventName || "",
            venue: row.venueName
              ? `${row.venueName}${row.venueAddress ? `, ${row.venueAddress}` : ""}`
              : row.venueAddress || "",
          },
        });
      }
    });
    (rows || []).forEach((row: any) => {
      if (row.type === "professional") {
        if (row.professionalPaidAmount && row.professionalPaidAmount > 0) {
          ledgerTransactions.push({
            date: row.bookingDate,
            particulars: `CREW Member - ${row.serviceName}${row.serviceType ? ` ${row.serviceType}` : ""}`,
            voucherType: "Purchase",
            voucherNo: row.bookingNumber || "-",
            debit: 0,
            credit: Number(row.professionalPaidAmount) || 0,
            type: "professional_service",
            details: {
              eventName: Array.isArray(row.eventName)
                ? row.eventName.join(", ")
                : row.eventName || "",
              venue: row.venueName
                ? `${row.venueName}${row.venueAddress ? `, ${row.venueAddress}` : ""}`
                : row.venueAddress || "",
            },
          });
        }
        if (row.inventoryRentAmount && row.inventoryRentAmount > 0) {
          ledgerTransactions.push({
            date: row.bookingDate,
            particulars: `Inventory Rent - ${row.inventoryName || "Equipment"}${row.serviceType ? ` ${row.serviceType}` : ""} `,
            voucherType: "Purchase",
            voucherNo: row.bookingNumber || "-",
            debit: 0,
            credit: Number(row.inventoryRentAmount) || 0,
            type: "inventory_rent",
            details: {
              eventName: Array.isArray(row.eventName)
                ? row.eventName.join(", ")
                : row.eventName || "",
              venue: row.venueName
                ? `${row.venueName}${row.venueAddress ? `, ${row.venueAddress}` : ""}`
                : row.venueAddress || "",
            },
          });
        }
      }
    });
    (payments || []).forEach((payment: any) => {
      // Use appliedAmount from allocations (not raw payment.amount) so unapplied
      // advance credit isn't shown as a credit against booking sales in this ledger.
      const paymentAmount =
        Array.isArray(payment.allocations) && payment.allocations.length > 0
          ? payment.allocations.reduce(
              (sum: number, a: any) =>
                sum + Number(a.appliedAmount || a.amount || 0),
              0,
            )
          : Number(payment.amount || 0);
      if (paymentAmount > 0) {
        const bookingRef =
          payment.bookingNumber ||
          payment.booking?.bookingId ||
          payment.booking?.bookingNumber ||
          (payment.booking?._id
            ? payment.booking._id.toString().slice(-6)
            : "");

        const isExpense = payment.isExpense || payment.vchType === "Payment";

        ledgerTransactions.push({
          date: payment.date || payment.paymentDate || payment.createdAt,
          particulars: isExpense
            ? `Payment to ${client?.name || "Client"}${payment.notes || payment.note ? ` - ${payment.notes || payment.note}` : ""}`
            : `Payment Received${bookingRef ? ` - ${bookingRef}` : ""}${payment.note || payment.notes ? ` (${payment.note || payment.notes})` : ""}`,
          voucherType: isExpense ? "Payment" : "Receipt",
          voucherNo: payment.receiptNumber || payment._id?.slice(-6) || "-",
          debit: isExpense ? paymentAmount : 0,
          credit: isExpense ? 0 : paymentAmount,
          type: isExpense ? "payment_to_client" : "payment_received",
          details: {
            method: payment.method || payment.paymentMethod || "",
            notes: payment.notes || payment.note || "",
          },
        });
      }
    });

    ledgerTransactions.sort((a, b) => {
      const dateA = new Date(a.date || "1900-01-01").getTime();
      const dateB = new Date(b.date || "1900-01-01").getTime();
      return dateA - dateB;
    });

    let runningBalance = openingBalance;
    const ledgerWithBalance = ledgerTransactions.map((txn) => {
      runningBalance += txn.debit - txn.credit;
      return { ...txn, balance: runningBalance };
    });

    const closingBalance = runningBalance;
    const totalDebit = ledgerTransactions.reduce(
      (sum, txn) => sum + txn.debit,
      openingBalance,
    );
    const totalCredit = ledgerTransactions.reduce(
      (sum, txn) => sum + txn.credit,
      0,
    );

    // Booking-level totals (deduplicated) — used for Sales Summary.
    // When `trueTotals` is supplied (summed from ALL of the client's bookings,
    // independent of the report's date range), it takes priority — a booking
    // dated outside the selected period must not make its due amount vanish
    // from this summary, even though the ledger table below stays period-scoped.
    const uniqueBookingMap = new Map<string, any>();
    (bookingRows || []).forEach((row) => {
      if (row.booking?._id) {
        uniqueBookingMap.set(String(row.booking._id), row.booking);
      }
    });
    const uniqueBookings = [...uniqueBookingMap.values()];
    const periodBookingTotalAmount = uniqueBookings.reduce(
      (s, b) => s + Number(b.pricing?.totalAmount || 0),
      0,
    );

    // Payments Received = sum of all payment_received ledger rows (same source as the table)
    // This ensures Summary always matches what is visible in the ledger table.
    const periodBookingTotalReceived = ledgerTransactions
      .filter((t) => t.type === "payment_received")
      .reduce((s, t) => s + (t.credit || 0), 0);

    const bookingTotalAmount = trueTotals
      ? trueTotals.totalAmount
      : periodBookingTotalAmount;
    const bookingTotalReceived = trueTotals
      ? trueTotals.totalReceived
      : periodBookingTotalReceived;
    const bookingTotalRemaining = trueTotals
      ? Math.max(0, trueTotals.totalRemaining)
      : Math.max(0, bookingTotalAmount - bookingTotalReceived);

    const rowsPerPage = 6;
    const ledgerDisplayRows = [...ledgerWithBalance].reverse();
    const pages: any[][] = paginate(ledgerDisplayRows, rowsPerPage);
    if (pages.length === 0) pages.push([]);

    // Loans get their own page and stay out of the sales balance above.
    const periodStart = startDate ? new Date(startDate) : null;
    periodStart?.setHours(0, 0, 0, 0);
    const periodEnd = endDate ? new Date(endDate) : null;
    periodEnd?.setHours(23, 59, 59, 999);
    const loanRows: any[] = (loans || []).flatMap((loan: any) => {
      // Repayments are counted up to the end of the period, so the balance is
      // right even when earlier ones are not listed.
      let paid = 0;
      const amount = Number(loan.amount || 0);
      const repayments = [...(loan.repayments || [])]
        .filter((p: any) => !periodEnd || new Date(p.date) <= periodEnd)
        .sort(
          (a: any, c: any) =>
            new Date(a.date).getTime() - new Date(c.date).getTime(),
        )
        .map((p: any) => {
          paid += Number(p.amount || 0);
          return {
            kind: "repayment",
            date: p.date,
            text: "Repayment",
            transactionId: p.transactionId,
            paid: Number(p.amount || 0),
          };
        })
        .filter((p: any) => !periodStart || new Date(p.date) >= periodStart);
      return [
        {
          kind: "loan",
          date: loan.dateReceived,
          text: `Loan received${loan.purpose ? ` - ${loan.purpose}` : ""} (${Number(loan.interestRate || 0)}% ${loan.interestPeriodUnit || ""})`,
          amount,
        },
        ...repayments,
        { kind: "total", text: "Total repaid to date", paid },
      ];
    });
    const loanPages: any[][] = loanRows.length ? paginate(loanRows, 10) : [];

    const headerBlock = () => (
      <>
        <div className="flex justify-between items-start mb-2 border-b border-gray-600 pb-1">
          <div className="flex items-center">
            <img
              src={logo}
              alt="Company Logo"
              crossOrigin="anonymous"
              className="h-10 w-10 mr-2"
            />
            <div>
              <h1 className="font-bold text-[10px]">Client Ledger</h1>
              <p className="text-[10px] text-gray-600">Account Statement</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-semibold text-[10px]">
              Printed: {formatDate(new Date().toISOString())}
            </p>
            <p className="text-[10px] mt-1">
              Period: {formatDate(startDate || "")} to{" "}
              {formatDate(endDate || "")}
            </p>
            {branch && <p className="text-[10px]">Branch: {branch.name}</p>}
          </div>
        </div>

        <div className="mb-1 bg-gray-50 border border-gray-300 p-1">
          <div className="grid grid-cols-4 gap-x-4 text-[6px]">
            <div>
              <p className="text-gray-600 text-[10px]">Client ID</p>
              <p className="font-semibold text-[10px]">
                {client?.clientCode || client?._id?.slice(-6) || "-"}
              </p>
            </div>
            <div>
              <p className="text-gray-600 text-[10px]">Name</p>
              <p className="font-semibold text-[10px]">{client?.name || "-"}</p>
            </div>
            <div>
              <p className="text-gray-600 text-[10px]">Phone</p>
              <p className="font-semibold text-[10px]">
                {client?.phone || "-"}
              </p>
            </div>
            <div>
              <p className="text-gray-600 text-[10px]">Category</p>
              <p className="font-semibold text-[10px] capitalize">
                {client?.category || "-"}
              </p>
            </div>
          </div>
        </div>
      </>
    );

    return (
      <div ref={ref} className="bg-white client-pdf">
        <style>{localPageStyles}</style>
        <style>{`
          .client-pdf table { border-collapse: collapse; width: 100%; }
          .client-pdf td, .client-pdf th { 
            vertical-align: top !important; 
            padding-top: 6px !important; 
            padding-bottom: 20px !important; 
          }
          .client-pdf div, .client-pdf p, .client-pdf span { 
            vertical-align: top !important; 
          }
        `}</style>

        {pages.map((pageRows, pageIndex) => (
          <div
            key={pageIndex}
            className="client-pdf-page"
            style={{
              width,
              minHeight,
              fontSize: "9px",
              padding: "12px",
              boxSizing: "border-box",
              backgroundColor: "white",
              marginBottom:
                pageIndex < pages.length - 1 || loanPages.length
                  ? "12mm"
                  : undefined,
              pageBreakAfter:
                pageIndex < pages.length - 1 || loanPages.length
                  ? "always"
                  : "auto",
            }}
          >
            {}
            {headerBlock()}

            {}
            {}
            {pageIndex === 0 && ledgerWithBalance.length > 0 && (
              <div className="mb-2 grid grid-cols-3 gap-2">
                <div className="border border-gray-400 p-2 bg-gray-50">
                  <h4 className="text-[10px] font-bold mb-1 border-b border-gray-400 pb-1">
                    SALES SUMMARY
                  </h4>
                  <div className="space-y-0.5 text-[10px]">
                    <div className="flex justify-between">
                      <span>Total Service Sales:</span>
                      <span className="font-semibold">
                        ₹
                        {bookingTotalAmount.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Payments Received:</span>
                      <span className="font-semibold text-green-700">
                        ₹
                        {bookingTotalReceived.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Outstanding from Client:</span>
                      <span className="font-semibold text-orange-700">
                        ₹
                        {bookingTotalRemaining.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="border border-gray-400 p-2 bg-gray-50">
                  <h4 className="text-[10px] font-bold mb-1 border-b border-gray-400 pb-1">
                    PURCHASE SUMMARY
                  </h4>
                  <div className="space-y-0.5 text-[10px]">
                    <div className="flex justify-between">
                      <span>Professional Services:</span>
                      <span className="font-semibold text-red-700">
                        ₹
                        {ledgerTransactions
                          .filter((t) => t.type === "professional_service")
                          .reduce((s, t) => s + t.credit, 0)
                          .toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Inventory Rent:</span>
                      <span className="font-semibold text-red-700">
                        ₹
                        {ledgerTransactions
                          .filter((t) => t.type === "inventory_rent")
                          .reduce((s, t) => s + t.credit, 0)
                          .toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Purchase:</span>
                      <span className="font-semibold text-red-700">
                        ₹
                        {(
                          ledgerTransactions
                            .filter((t) => t.type === "professional_service")
                            .reduce((s, t) => s + t.credit, 0) +
                          ledgerTransactions
                            .filter((t) => t.type === "inventory_rent")
                            .reduce((s, t) => s + t.credit, 0)
                        ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="border border-gray-400 p-2 bg-gray-50">
                  <h4 className="text-[10px] font-bold mb-1 border-b border-gray-400 pb-1">
                    PAYMENT TO CLIENT
                  </h4>
                  <div className="space-y-0.5 text-[10px]">
                    <div className="flex justify-between">
                      <span>Amount Payable:</span>
                      <span className="font-semibold text-red-700">
                        ₹
                        {(
                          ledgerTransactions
                            .filter((t) => t.type === "professional_service")
                            .reduce((s, t) => s + t.credit, 0) +
                          ledgerTransactions
                            .filter((t) => t.type === "inventory_rent")
                            .reduce((s, t) => s + t.credit, 0)
                        ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Amount Paid:</span>
                      <span className="font-semibold text-green-700">
                        ₹
                        {ledgerTransactions
                          .filter((t) => t.type === "payment_to_client")
                          .reduce((s, t) => s + t.debit, 0)
                          .toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Balance Payable:</span>
                      <span className="font-semibold text-orange-700">
                        ₹
                        {(
                          ledgerTransactions
                            .filter((t) => t.type === "professional_service")
                            .reduce((s, t) => s + t.credit, 0) +
                          ledgerTransactions
                            .filter((t) => t.type === "inventory_rent")
                            .reduce((s, t) => s + t.credit, 0) -
                          ledgerTransactions
                            .filter((t) => t.type === "payment_to_client")
                            .reduce((s, t) => s + t.debit, 0)
                        ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {}
            {pageIndex === 0 &&
              ledgerWithBalance.length > 0 &&
              (() => {
                const totalPurchase =
                  ledgerTransactions
                    .filter((t) => t.type === "professional_service")
                    .reduce((s, t) => s + t.credit, 0) +
                  ledgerTransactions
                    .filter((t) => t.type === "inventory_rent")
                    .reduce((s, t) => s + t.credit, 0);
                const amountPaidToClient = ledgerTransactions
                  .filter((t) => t.type === "payment_to_client")
                  .reduce((s, t) => s + t.debit, 0);
                const balancePayable = totalPurchase - amountPaidToClient;
                const netClosing = bookingTotalRemaining - balancePayable;
                return (
                  <div className="mb-2 border border-blue-600 bg-blue-50 p-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold">
                        NET CLOSING BALANCE:
                      </span>
                      <span
                        className={`text-sm font-bold ${netClosing < 0 ? "text-red-700" : "text-green-700"}`}
                      >
                        ₹
                        {Math.abs(netClosing).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="text-[10px] text-gray-500 mt-1 flex gap-4">
                      <span>
                        Outstanding from Client: ₹
                        {bookingTotalRemaining.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                      {balancePayable > 0 && (
                        <span>
                          Balance Payable: ₹
                          {balancePayable.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-600 mt-1">
                      {netClosing > 0
                        ? `Amount receivable from ${client?.name || "Client"} (client owes to company)`
                        : netClosing < 0
                          ? `Amount payable to ${client?.name || "Client"} (company owes to client)`
                          : `All dues cleared — no outstanding balance`}
                    </p>
                  </div>
                );
              })()}
            <div className="mb-2">
              <h3 className="text-xs font-bold mb-1 text-center bg-gray-200 p-1 border border-gray-600">
                LEDGER ACCOUNT
              </h3>

              <table className="w-full border-collapse border border-gray-600 text-[10px]">
                <thead>
                  <tr className="bg-gray-300">
                    <th className="border border-gray-600 p-1 text-left w-20">
                      Date
                    </th>
                    <th className="border border-gray-600 p-1 text-left">
                      Particulars
                    </th>
                    <th className="border border-gray-600 p-1 text-center w-20">
                      Vch Type
                    </th>
                    <th className="border border-gray-600 p-1 text-center w-20">
                      Vch No.
                    </th>
                    <th className="border border-gray-600 p-1 text-right w-24">
                      Debit (₹)
                    </th>
                    <th className="border border-gray-600 p-1 text-right w-24">
                      Credit (₹)
                    </th>
                    <th className="border border-gray-600 p-1 text-right w-28">
                      Balance (₹)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {}
                  {pageIndex === 0 && ledgerWithBalance.length > 0 && (
                    <tr className="bg-blue-100 font-bold text-xs">
                      <td className="border border-gray-600 p-1" colSpan={4}>
                        Closing Balance
                      </td>
                      <td className="border border-gray-600 p-1 text-right">
                        {closingBalance > 0
                          ? closingBalance.toLocaleString("en-IN", {
                              minimumFractionDigits: 2,
                            })
                          : "-"}
                      </td>
                      <td className="border border-gray-600 p-1 text-right">
                        {closingBalance < 0
                          ? Math.abs(closingBalance).toLocaleString("en-IN", {
                              minimumFractionDigits: 2,
                            })
                          : "-"}
                      </td>
                      <td
                        className={`border border-gray-600 p-1 text-right ${closingBalance < 0 ? "text-red-700" : "text-green-700"}`}
                      >
                        {closingBalance.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  )}

                  {}
                  {pageRows.length > 0
                    ? pageRows.map((txn, idx) => (
                        <tr
                          key={pageStart(pageIndex, rowsPerPage) + idx}
                          className={
                            txn.type === "service_sale"
                              ? "bg-green-50"
                              : txn.type === "payment_received"
                                ? "bg-blue-50"
                                : txn.type === "professional_service" ||
                                    txn.type === "inventory_rent"
                                  ? "bg-yellow-50"
                                  : txn.type === "payment_to_client"
                                    ? "bg-purple-50"
                                    : ""
                          }
                        >
                          <td className="border border-gray-600 p-1">
                            {formatDate(txn.date)}
                          </td>
                          <td className="border border-gray-600 p-1">
                            {txn.particulars}
                            {txn.details?.serviceType && (
                              <div className="text-[10px] text-gray-600">
                                {txn.details.serviceType}
                              </div>
                            )}
                            {txn.details?.eventName && (
                              <div className="text-[10px] text-gray-600">
                                {txn.details.eventName} - {txn.details.venue}
                              </div>
                            )}
                            {txn.details?.method && (
                              <div className="text-[10px] text-gray-600">
                                Method: {txn.details.method}
                              </div>
                            )}
                          </td>
                          <td className="border border-gray-600 p-1 text-center text-[10px]">
                            {txn.voucherType}
                          </td>
                          <td className="border border-gray-600 p-1 text-center text-[10px]">
                            {txn.voucherNo}
                          </td>
                          <td className="border border-gray-600 p-1 text-right">
                            {txn.debit > 0
                              ? txn.debit.toLocaleString("en-IN", {
                                  minimumFractionDigits: 2,
                                })
                              : "-"}
                          </td>
                          <td className="border border-gray-600 p-1 text-right">
                            {txn.credit > 0
                              ? txn.credit.toLocaleString("en-IN", {
                                  minimumFractionDigits: 2,
                                })
                              : "-"}
                          </td>
                          <td
                            className={`border border-gray-600 p-1 text-right font-semibold ${txn.balance < 0 ? "text-red-700" : "text-green-700"}`}
                          >
                            {txn.balance.toLocaleString("en-IN", {
                              minimumFractionDigits: 2,
                            })}
                          </td>
                        </tr>
                      ))
                    : pageIndex === 0 && (
                        <tr>
                          <td
                            colSpan={7}
                            className="border border-gray-600 p-4 text-center text-gray-500"
                          >
                            No transactions found for the selected period
                          </td>
                        </tr>
                      )}

                  {}
                  {pageIndex === pages.length - 1 &&
                    ledgerWithBalance.length > 0 && (
                      <tr className="bg-blue-50 font-semibold">
                        <td className="border border-gray-600 p-1" colSpan={4}>
                          Opening Balance
                        </td>
                        <td className="border border-gray-600 p-1 text-right">
                          {openingBalance > 0
                            ? openingBalance.toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                              })
                            : "-"}
                        </td>
                        <td className="border border-gray-600 p-1 text-right">
                          {openingBalance < 0
                            ? Math.abs(openingBalance).toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                              })
                            : "-"}
                        </td>
                        <td className="border border-gray-600 p-1 text-right font-bold">
                          {openingBalance.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    )}

                  {}
                  {pageIndex === pages.length - 1 &&
                    ledgerWithBalance.length > 0 && (
                      <tr className="bg-gray-700 text-white font-bold">
                        <td className="border border-gray-600 p-1" colSpan={4}>
                          TOTAL
                        </td>
                        <td className="border border-gray-600 p-1 text-right">
                          {totalDebit.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                        <td className="border border-gray-600 p-1 text-right">
                          {totalCredit.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                        <td className="border border-gray-600 p-1 text-right">
                          -
                        </td>
                      </tr>
                    )}
                </tbody>
              </table>
            </div>

            <div
              className={`border-gray-400 ${pageIndex === pages.length - 1 ? "mt-6 pt-6" : "mt-4 pt-4"}`}
            >
              <div className="flex justify-between items-end mt-3">
                <div className="text-center" style={{ width: "45%" }}>
                  <div
                    className="border-t border-gray-600 mb-1"
                    style={{ height: "1px" }}
                  ></div>
                  <p className="text-xs font-semibold mt-1">Signature</p>
                  <p className="text-[10px] text-gray-600">
                    {client?.name || "Client"}
                  </p>
                </div>
                <div className="text-center" style={{ width: "45%" }}>
                  <div
                    className="border-t border-gray-600 mb-1"
                    style={{ height: "1px" }}
                  ></div>
                  <p className="text-xs font-semibold mt-1">
                    Authorized Signatory
                  </p>
                  <p className="text-[10px] text-gray-600">
                    Abeer Motion Picture Pvt. Ltd.
                  </p>
                </div>
              </div>
            </div>
          </div>
        ))}

        {loanPages.map((rowsOnPage, pageIndex) => (
          <div
            key={`loan-${pageIndex}`}
            className="client-pdf-page"
            style={{
              width,
              minHeight,
              fontSize: "9px",
              padding: "12px",
              boxSizing: "border-box",
              backgroundColor: "white",
              marginBottom:
                pageIndex < loanPages.length - 1 ? "12mm" : undefined,
              pageBreakAfter:
                pageIndex < loanPages.length - 1 ? "always" : "auto",
            }}
          >
            {headerBlock()}
            <h3 className="text-xs font-bold mb-1 text-center bg-gray-200 p-1 border border-gray-600">
              LOAN ACCOUNT
            </h3>
            <table className="w-full border-collapse border border-gray-600 text-[10px]">
              <thead>
                <tr className="bg-gray-300">
                  <th className="border border-gray-600 p-1 text-left w-20">
                    Date
                  </th>
                  <th className="border border-gray-600 p-1 text-left">
                    Particulars
                  </th>
                  <th className="border border-gray-600 p-1 text-left w-40">
                    Transaction ID
                  </th>
                  <th className="border border-gray-600 p-1 text-right w-28">
                    Loan Amount (₹)
                  </th>
                  <th className="border border-gray-600 p-1 text-right w-28">
                    Repaid (₹)
                  </th>
                </tr>
              </thead>
              <tbody>
                {rowsOnPage.map((row, idx) => (
                  <tr
                    key={idx}
                    className={
                      row.kind === "loan"
                        ? "bg-blue-50 font-semibold"
                        : row.kind === "total"
                          ? "bg-gray-100 font-semibold"
                          : ""
                    }
                  >
                    <td className="border border-gray-600 p-1">
                      {row.date ? formatDate(row.date) : ""}
                    </td>
                    <td className="border border-gray-600 p-1">{row.text}</td>
                    <td
                      className="border border-gray-600 p-1"
                      style={{ wordBreak: "break-all" }}
                    >
                      {row.transactionId || (row.kind === "repayment" ? "-" : "")}
                    </td>
                    <td className="border border-gray-600 p-1 text-right">
                      {row.amount != null
                        ? row.amount.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })
                        : ""}
                    </td>
                    <td className="border border-gray-600 p-1 text-right">
                      {row.paid != null
                        ? row.paid.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })
                        : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    );
  },
);

ClientReportPDF.displayName = "ClientReportPDF";

export const IncomeStatementPDF = forwardRef<
  HTMLDivElement,
  IncomeStatementPDFProps
>(({ data = [], branch, startDate, endDate, rowsPerPage = 10 }, ref) => {
  const totalIncome = data.reduce((sum, row) => sum + (row.amount || 0), 0);
  const uniqueClients = new Set(data.map((r) => r.clientName)).size;
  const averageReceiptAmount = data.length > 0 ? totalIncome / data.length : 0;

  const methodSummary = Array.from(
    new Set(data.map((r) => r.method).filter(Boolean)),
  ).map((method) => {
    const total = data
      .filter((r) => r.method === method)
      .reduce((s, r) => s + (r.amount || 0), 0);
    return {
      method,
      total,
      count: data.filter((r) => r.method === method).length,
    };
  });

  const pages: (typeof data)[] = [];
  pages.push(...paginate(data, rowsPerPage));
  const totalPages = pages.length || 1;

  return (
    <div ref={ref}>
      <style>{pageStyles}</style>
      {pages.map((pageData, pageIndex) => (
        <div
          key={pageIndex}
          className="income-pdf-page bg-white pdf-page pdf-landscape"
          style={{
            width: "297mm",
            minHeight: "210mm",
            padding: "12px",
            fontSize: "8px",
            fontFamily: "Arial, sans-serif",
            pageBreakAfter: pageIndex < pages.length - 1 ? "always" : "auto",
          }}
        >
          {}
          <div className="border-b-2 border-gray-800 mb-3 pb-2">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-2">
                <img
                  src={logo}
                  alt="Company Logo"
                  crossOrigin="anonymous"
                  className="h-12 w-12 object-contain"
                />
                <div>
                  <h1 className="font-bold text-[11px] leading-tight">
                    Abeer Motion Picture Pvt. Ltd.
                  </h1>
                  <p className="text-[10px] font-semibold text-gray-700">
                    Income Receipt Vouchers
                  </p>
                </div>
              </div>
              <div className="text-right text-[10px] leading-tight">
                <div className="font-semibold">
                  Prepared: {formatDate(new Date().toISOString())}
                </div>
                <div className="text-[10px]">
                  Period: {formatDate(startDate)} to {formatDate(endDate)}
                </div>
                {branch && (
                  <div className="text-[10px] font-medium">
                    Branch: {branch.name}
                  </div>
                )}
                <div className="text-[10px] text-gray-600 mt-1">
                  Page {pageIndex + 1} of {totalPages}
                </div>
              </div>
            </div>
          </div>

          {pageIndex === 0 && (
            <div className="mt-2 mb-2">
              <div className="mt-3 mb-3 border border-gray-600 bg-blue-50 p-2">
                <table className="w-full text-[10px]">
                  <tbody>
                    <tr>
                      <td className="font-semibold border-r border-gray-300 pr-2 py-1">
                        TOTAL RECEIPTS:
                      </td>
                      <td className="text-right font-bold pr-3">
                        ₹
                        {totalIncome.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="font-semibold border-l border-r border-gray-300 px-2 py-1">
                        NO. OF RECEIPTS:
                      </td>
                      <td className="text-right font-bold pr-3">
                        {data.length}
                      </td>
                      <td className="font-semibold border-l border-r border-gray-300 px-2 py-1">
                        AVG RECEIPT:
                      </td>
                      <td className="text-right font-bold">
                        ₹
                        {averageReceiptAmount.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="font-semibold border-l border-r border-gray-300 px-2 py-1">
                        UNIQUE CLIENTS:
                      </td>
                      <td className="text-right font-bold">{uniqueClients}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="mb-2">
                <div>
                  <div className="font-semibold mb-1 text-[10px]">
                    PAYMENT METHODS:
                  </div>
                  <div
                    style={{ display: "flex", gap: "8px", flexWrap: "nowrap" }}
                  >
                    {methodSummary.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          flex: "1 1 0",
                          minWidth: 0,
                          border: "1px solid #9ca3af",
                          backgroundColor: "#f9fafb",
                          padding: "6px 8px",
                          textAlign: "center",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "9px",
                            fontWeight: "bold",
                            textTransform: "uppercase",
                            borderBottom: "1px solid #9ca3af",
                            paddingBottom: "3px",
                            marginBottom: "4px",
                            wordBreak: "break-word",
                          }}
                        >
                          {String(item.method).replace(/_/g, " ")}
                        </div>
                        <div style={{ fontSize: "12px", fontWeight: "bold" }}>
                          ₹
                          {item.total.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                        <div style={{ fontSize: "9px", color: "#4b5563" }}>
                          ({item.count})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {}
          <table
            className="w-full border-collapse text-[10px]"
            style={{ tableLayout: "fixed" }}
          >
            <colgroup>
              {[7, 8, 12, 8, 9, 6, 9, 10, 10, 11, 10].map((w, i) => (
                <col key={i} style={{ width: `${w}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr
                className="bg-gray-300"
                style={{
                  borderTop: "2px solid #000",
                  borderBottom: "2px solid #000",
                }}
              >
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  Date
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  Rcpt#
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  Client Name
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  Phone
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  Booking Ref
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  Method
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  Chq/Ref No
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  Txn No
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  UPI Ref
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]">
                  Remarks
                </th>
                <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[10px]">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {pageData.map((row, idx) => (
                <tr
                  key={idx}
                  style={{
                    backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                  }}
                >
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.date || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.receiptNumber || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.clientName || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-center text-[10px] break-words">
                    {row.clientPhone || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.bookings || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.method || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.reference || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.transactionId || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.upiRef || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.notes || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[10px]">
                    {(row.amount || 0).toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {}
          {pageIndex === pages.length - 1 && (
            <>
              {}
              <table
                className="w-full border-collapse text-[10px] mt-0"
                style={{ tableLayout: "fixed" }}
              >
                <tfoot>
                  <tr
                    style={{
                      backgroundColor: "#e5e5e5",
                      borderTop: "2px solid #000",
                      borderBottom: "2px solid #000",
                      fontWeight: "bold",
                    }}
                  >
                    <td
                      colSpan={10}
                      className="border border-gray-600 px-1 py-1 text-right text-[10px]"
                    >
                      TOTAL INCOME:
                    </td>
                    <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[10px]">
                      ₹
                      {totalIncome.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                </tfoot>
              </table>

              {}
              <div className="border-t-2 border-gray-800 pt-2 text-[10px]">
                <div className="grid grid-cols-1 gap-4">
                  {}

                  {}
                  <div>
                    <div className="mt-auto pt-4 border-t-2 border-gray-800 text-[10px]">
                      <div className="text-right">
                        <div className="mt-6 inline-block">
                          <div className="border-t border-gray-800 pt-1 text-[10px]">
                            Authorized Signatory
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {}
          {pageIndex < pages.length - 1 && (
            <div className="mt-auto pt-4 border-t-2 border-gray-800 text-[10px]">
              <div className="text-right">
                <div className="mt-8 inline-block">
                  <div className="border-t border-gray-800 pt-1 text-[10px]">
                    Authorized Signatory
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
});

IncomeStatementPDF.displayName = "IncomeStatementPDF";

export const ExpenseStatementPDF = forwardRef<
  HTMLDivElement,
  ExpenseStatementPDFProps
>(({ data, branch, startDate, endDate, rowsPerPage = 9 }, ref) => {
  const categoryTotals = {
    inventory: data.inventory.reduce(
      (sum, i) => sum + (Number(i.total) || 0),
      0,
    ),
    salary: data.salary.reduce((sum, i) => sum + (Number(i.amount) || 0), 0),
    daily: data.daily.reduce((sum, i) => sum + (Number(i.amount) || 0), 0),
    loan: data.loan.reduce((sum, i) => sum + (Number(i.amount) || 0), 0),
    outsource: data.outsource.reduce(
      (sum, i) => sum + (Number(i.amount) || 0),
      0,
    ),
    fixed: data.fixed.reduce((sum, i) => sum + (Number(i.amount) || 0), 0),
    reimbursements: (data.reimbursements || []).reduce(
      (sum, i) => sum + (Number(i.amount) || 0),
      0,
    ),
  };
  const grandTotal = Object.values(categoryTotals).reduce((a, b) => a + b, 0);
  type FlatExpense = {
    category: string;
    date: string;
    description: string;
    details: string;
    transactionId?: string;
    amount: number;
  };

  const mergedSalaryRows = Array.from(
    (data.salary || [])
      .reduce((acc: Map<string, any>, item: any) => {
        const rawDate = item.paymentDate || item.taskDate || "";
        const parsedDate = rawDate ? new Date(rawDate) : null;
        const groupDate =
          parsedDate && !isNaN(parsedDate.getTime())
            ? parsedDate.toISOString().split("T")[0]
            : "";
        const groupKey = `${item.staffName || "-"}__${groupDate}`;

        if (!acc.has(groupKey)) {
          acc.set(groupKey, {
            staffName: item.staffName || "-",
            staffType: item.staffType || "",
            taskDate: rawDate,
            amount: 0,
            taskCount: 0,
            bookingNumbers: new Set<string>(),
            services: new Set<string>(),
            transactionIds: new Set<string>(),
          });
        }

        const group = acc.get(groupKey);
        group.amount += Number(item.amount) || 0;
        group.taskCount += 1;
        if (item.transactionId)
          group.transactionIds.add(String(item.transactionId));

        if (item.bookingNumber && item.bookingNumber !== "-") {
          group.bookingNumbers.add(item.bookingNumber);
        }
        if (item.service && item.service !== "-") {
          group.services.add(item.service);
        }

        return acc;
      }, new Map<string, any>())
      .values(),
  ).map((group: any) => ({
    category: "SALARY",
    date: group.taskDate ? formatDate(group.taskDate) : "-",
    description: group.staffName || "-",
    details: [
      group.staffType || "",
      `Tasks: ${group.taskCount || 0}`,
      group.bookingNumbers.size > 0
        ? `Bookings: ${Array.from(group.bookingNumbers).join(", ")}`
        : "",
      group.services.size > 0
        ? `Services: ${Array.from(group.services).join(", ")}`
        : "",
    ]
      .filter(Boolean)
      .join(" | "),
    transactionId: Array.from(group.transactionIds).join(", "),
    amount: Number(group.amount) || 0,
  }));

  const allExpenses: FlatExpense[] = [
    ...data.inventory.map((item: any) => ({
      category: "INVENTORY",
      date: item.date || "-",
      description: item.name || "-",
      details: `${item.category || ""} | ${item.buyingMethod || ""} | ${(item.supplier && (item.supplier.name || item.supplierName)) || ""} | Qty: ${item.quantity || ""}`,
      amount: Number(item.total) || 0,
    })),
    ...mergedSalaryRows,
    ...data.daily.map((item: any) => ({
      category: "DAILY",
      date: item.date ? formatDate(item.date) : "-",
      description: item.purpose || "-",
      details: item.notes || "-",
      transactionId: item.transactionId || "",
      amount: Number(item.amount) || 0,
    })),
    ...data.loan.map((item: any) => ({
      category: "LOAN",
      date: item.date ? formatDate(item.date) : "-",
      description: item.loanName || "-",
      details: "Loan Repayment",
      amount: Number(item.amount) || 0,
    })),
    ...data.outsource.map((item: any) => ({
      category: "OUTSOURCE",
      date: item.date ? formatDate(item.date) : "-",
      description: item.name || item.vendor || "-",
      details: `${item.type || ""} | ${item.booking || ""}`,
      amount: Number(item.amount) || 0,
    })),
    ...data.fixed.map((item: any) => ({
      category: "FIXED",
      date: item.paymentDates?.[0] ? formatDate(item.paymentDates[0]) : "-",
      description: item.name || "-",
      details: `${item.category || ""} | ${item.frequency || ""}`,
      transactionId: item.transactionId || "",
      amount: Number(item.amount) || 0,
    })),
    ...(data.reimbursements || []).map((item: any) => ({
      category: "REIMBURSEMENT",
      date: item.date ? formatDate(item.date) : "-",
      description: item.staffName || "-",
      details: `${item.bookingNumber || ""} | ${item.purpose || ""}`,
      amount: Number(item.amount) || 0,
    })),
  ];
  allExpenses.sort((a, b) => {
    const parseDate = (d: string) => {
      if (!d || d === "-") return 0;
      const parsed = new Date(d);
      return isNaN(parsed.getTime()) ? 0 : parsed.getTime();
    };
    return parseDate(b.date) - parseDate(a.date);
  });
  const pages: FlatExpense[][] = [];
  pages.push(...paginate(allExpenses, rowsPerPage));
  const totalPages = pages.length || 1;

  return (
    <div ref={ref}>
      <style>{pageStyles}</style>
      {pages.map((pageData, pageIndex) => (
        <div
          key={pageIndex}
          className="expense-pdf-page bg-white pdf-page pdf-landscape"
          style={{
            width: "297mm",
            minHeight: "210mm",
            padding: "12px",
            fontSize: "8px",
            fontFamily: "Arial, sans-serif",
            pageBreakAfter: pageIndex < pages.length - 1 ? "always" : "auto",
          }}
        >
          {}
          <div className="border-b-2 border-gray-800 mb-3 pb-2">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-2">
                <img
                  src={logo}
                  alt="Company Logo"
                  crossOrigin="anonymous"
                  className="h-12 w-12 object-contain"
                />
                <div>
                  <h1 className="font-bold text-[11px] leading-tight">
                    Abeer Motion Picture Pvt. Ltd.
                  </h1>
                  <p className="text-[10px] font-semibold text-gray-700">
                    Expense Payment Vouchers
                  </p>
                </div>
              </div>
              <div className="text-right text-[10px] leading-tight">
                <div className="font-semibold">
                  Prepared: {formatDate(new Date().toISOString())}
                </div>
                <div className="text-[10px]">
                  Period: {formatDate(startDate)} to {formatDate(endDate)}
                </div>
                {branch && (
                  <div className="text-[10px] font-medium">
                    Branch: {branch.name}
                  </div>
                )}
                <div className="text-[10px] text-gray-600 mt-1">
                  Page {pageIndex + 1} of {totalPages}
                </div>
              </div>
            </div>
          </div>

          {pageIndex === 0 && (
            <div className="mb-2">
              <div className="text-[10px]">
                <div className="font-semibold mb-1 text-[10px]">
                  EXPENSE CATEGORIES:
                </div>
                <div className="flex justify-between items-center border border-gray-400 bg-gray-50 p-2">
                  {[
                    { label: "Inventory", value: categoryTotals.inventory },
                    { label: "Salary", value: categoryTotals.salary },
                    { label: "Daily", value: categoryTotals.daily },
                    { label: "Loan", value: categoryTotals.loan },
                    { label: "Outsource", value: categoryTotals.outsource },
                    { label: "Fixed", value: categoryTotals.fixed },
                    {
                      label: "Reimbursements",
                      value: categoryTotals.reimbursements,
                    },
                  ].map((item, idx) => (
                    <div key={idx} className="text-center">
                      <div className="text-[9px] text-gray-600">
                        {item.label}
                      </div>
                      <div className="font-semibold text-[10px]">
                        ₹
                        {item.value.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {}
              </div>
            </div>
          )}

          {}
          <table
            className="w-full border-collapse text-[10px]"
            style={{ tableLayout: "fixed" }}
          >
            <thead>
              <tr
                className="bg-gray-300"
                style={{
                  borderTop: "2px solid #000",
                  borderBottom: "2px solid #000",
                }}
              >
                <th
                  className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]"
                  style={{ width: "10%" }}
                >
                  Category
                </th>
                <th
                  className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]"
                  style={{ width: "10%" }}
                >
                  Date
                </th>
                <th
                  className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]"
                  style={{ width: "20%" }}
                >
                  Description
                </th>
                <th
                  className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]"
                  style={{ width: "33%" }}
                >
                  Details
                </th>
                <th
                  className="border border-gray-600 px-1 py-1 text-left font-bold text-[10px]"
                  style={{ width: "12%" }}
                >
                  Transaction ID
                </th>
                <th
                  className="border border-gray-600 px-1 py-1 text-right font-bold text-[10px]"
                  style={{ width: "15%" }}
                >
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {pageData.map((row, idx) => (
                <tr
                  key={idx}
                  style={{
                    backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                  }}
                >
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] font-semibold">
                    {row.category}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.date}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.description}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.details}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[10px] break-words">
                    {row.transactionId || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[10px]">
                    {row.amount.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {}
          {pageIndex === pages.length - 1 && (
            <>
              {}
              <table
                className="w-full border-collapse text-[10px] mt-0"
                style={{ tableLayout: "fixed" }}
              >
                <tfoot>
                  <tr
                    style={{
                      backgroundColor: "#e5e5e5",
                      borderTop: "2px solid #000",
                      borderBottom: "2px solid #000",
                      fontWeight: "bold",
                    }}
                  >
                    <td
                      colSpan={5}
                      className="border border-gray-600 px-1 py-1 text-right text-[10px]"
                    >
                      GRAND TOTAL EXPENSES:
                    </td>
                    <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[10px]">
                      ₹
                      {grandTotal.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div
                className={`border-gray-400 ${pageIndex === pages.length - 1 ? "mt-6 pt-6" : "mt-4 pt-4"}`}
              >
                <div className="flex justify-between items-end mt-3">
                  <div className="text-center" style={{ width: "45%" }}>
                    <div
                      className="border-gray-600 mb-1"
                      style={{ height: "1px" }}
                    ></div>
                  </div>
                  <div className="text-center" style={{ width: "45%" }}>
                    <div
                      className="border-t border-gray-600 mb-1"
                      style={{ height: "1px" }}
                    ></div>
                    <p className="text-xs font-semibold mt-1">
                      Authorized Signatory
                    </p>
                    <p className="text-[10px] text-gray-600">
                      Abeer Motion Picture Pvt. Ltd.
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}

          {}
          {pageIndex < pages.length - 1 && (
            <div
              className={`border-gray-400 ${pageIndex === pages.length - 1 ? "mt-6 pt-6" : "mt-4 pt-4"}`}
            >
              <div className="flex justify-between items-end mt-3">
                <div className="text-center" style={{ width: "45%" }}>
                  <div
                    className="border-gray-600 mb-1"
                    style={{ height: "1px" }}
                  ></div>
                </div>
                <div className="text-center" style={{ width: "45%" }}>
                  <div
                    className="border-t border-gray-600 mb-1"
                    style={{ height: "1px" }}
                  ></div>
                  <p className="text-xs font-semibold mt-1">
                    Authorized Signatory
                  </p>
                  <p className="text-[10px] text-gray-600">
                    Abeer Motion Picture Pvt. Ltd.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
});

ExpenseStatementPDF.displayName = "ExpenseStatementPDF";

export const BalanceSheetPDF = forwardRef<HTMLDivElement, BalanceSheetPDFProps>(
  ({ data, branch, startDate, endDate, rowsPerPage = 13 }, ref) => {
    const renderAmount = (amount?: number) => {
      if (!amount) return "₹0.00";
      return `₹${amount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    };

    type FlatTransaction = {
      type: "expense" | "income";
      category: string;
      description: string;
      amount: number;
      date?: string;
      transactionId?: string;
    };

    const allTransactions: FlatTransaction[] = [
      ...data.expense.categories.inventory.map((item: any) => ({
        type: "expense" as const,
        category: "Inventory",
        description: item.name || "Item",
        amount: Number(item.total) || 0,
        date: item.purchaseDate || item.date || item.createdAt,
      })),
      ...(() => {
        const items = data.expense.categories.salary || [];
        const map = new Map<
          string,
          {
            dateRaw?: string;
            amount: number;
            staffNames: Set<string>;
            transactionIds: Set<string>;
          }
        >();
        items.forEach((item: any) => {
          const raw =
            item.paymentDate ||
            item.paidDate ||
            item.date ||
            item.taskDate ||
            item.createdAt ||
            "";
          let dayKey = "";
          try {
            const d = new Date(raw);
            if (!isNaN(d.getTime())) dayKey = d.toISOString().split("T")[0];
            else dayKey = String(raw).split("T")[0] || String(raw);
          } catch (e) {
            dayKey = String(raw || "");
          }
          const existing = map.get(dayKey) || {
            dateRaw: raw,
            amount: 0,
            staffNames: new Set<string>(),
            transactionIds: new Set<string>(),
          };
          if (item.transactionId)
            existing.transactionIds.add(String(item.transactionId));
          existing.amount += Number(item.amount) || 0;
          if (item.staffName) existing.staffNames.add(String(item.staffName));
          map.set(dayKey, existing);
        });

        return Array.from(map.entries()).map(([dayKey, value]) => ({
          type: "expense" as const,
          category: "Salary",
          description:
            value.staffNames.size > 0
              ? Array.from(value.staffNames).slice(0, 3).join(", ") +
                (value.staffNames.size > 3 ? ", ..." : "")
              : "Salary",
          transactionId: Array.from(value.transactionIds).join(", "),
          amount: Number(value.amount) || 0,
          date: value.dateRaw || dayKey || undefined,
        }));
      })(),
      ...data.expense.categories.daily.map((item: any) => ({
        type: "expense" as const,
        category: "Daily",
        description: item.purpose || "Expense",
        transactionId: item.transactionId || "",
        amount: Number(item.amount) || 0,
        date: item.date || item.createdAt,
      })),
      ...data.expense.categories.loan.map((item: any) => ({
        type: "expense" as const,
        category: "Loan",
        description: item.loanName || "Loan",
        amount: Number(item.amount) || 0,
        date: item.date || item.repaymentDate || item.createdAt,
      })),
      ...data.expense.categories.outsource.map((item: any) => ({
        type: "expense" as const,
        category: "Outsource",
        description: `${item.type || ""} - ${item.name || "Vendor"}`,
        amount: Number(item.amount) || 0,
        date: item.date || item.serviceDate || item.createdAt,
      })),
      ...data.expense.categories.fixed.map((item: any) => ({
        type: "expense" as const,
        category: "Fixed",
        description: item.name || "Fixed Expense",
        transactionId: item.transactionId || "",
        amount: Number(item.amount) || 0,
        date:
          item.paidAt ||
          item.month ||
          item.startDate ||
          item.date ||
          item.createdAt,
      })),
      ...(data.expense.categories.reimbursements || []).map((item: any) => ({
        type: "expense" as const,
        category: "Reimbursement",
        description: item.staffName || "Staff",
        amount: Number(item.amount) || 0,
        date: item.date || item.createdAt,
      })),
      ...data.income.details.map((item: any) => ({
        type: "income" as const,
        category: "",
        description: item.clientName || item.description || "Receipt",
        transactionId: item.transactionId || "",
        amount: Number(item.amount) || 0,
        date: item.date || item.receiptDate || item.createdAt,
      })),
    ];
    allTransactions.sort((a, b) => {
      const da = a.date ? new Date(a.date).getTime() : 0;
      const db = b.date ? new Date(b.date).getTime() : 0;
      return db - da;
    });

    const pages: FlatTransaction[][] = [];
    pages.push(...paginate(allTransactions, rowsPerPage));
    return (
      <div ref={ref}>
        <style>{pageStyles}</style>
        {pages.map((pageData, pageIndex) => (
          <div
            key={pageIndex}
            className="balance-sheet-pdf-page pdf-landscape bg-white p-6"
            style={{
              width: "297mm",
              minHeight: "210mm",
              boxSizing: "border-box",
              pageBreakAfter: pageIndex < pages.length - 1 ? "always" : "auto",
            }}
          >
            {}
            <div className="flex justify-between items-start mb-4  border-gray-800">
              <div className="flex items-start">
                <img
                  src={logo}
                  alt="Logo"
                  crossOrigin="anonymous"
                  className="h-10 w-10 mr-4 object-contain"
                />
                <div>
                  <div className="font-bold text-md">
                    Abeer Motion Picture Pvt. Ltd.
                  </div>
                  <div className="text-sm text-gray-600">
                    DRB MALL, Mothijheel, Muzaffarpur, Bihar
                  </div>
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="font-semibold">
                  Printed On: {new Date().toLocaleDateString("en-IN")}
                </div>
                <div className="mt-1">
                  Period: {formatDate(startDate)} to {formatDate(endDate)}
                </div>
                {branch && <div className="mt-1">Branch: {branch.name}</div>}
              </div>
            </div>

            <h2 className="text-center text-[10px] font-bold mb-4 bg-gray-100 px-2 py-2 border-2 border-gray-400">
              PROFIT & LOSS STATEMENT
            </h2>

            {pageIndex === 0 && (
              <div className="mb-2">
                <div className="flex gap-2">
                  <div className="flex-1 border-2 border-red-600 bg-red-50 p-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-[10px] text-red-800">
                        TOTAL EXPENSES:
                      </span>
                      <span className="font-bold text-[10px] text-red-800">
                        {renderAmount(data.expense.total)}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 border-2 border-green-600 bg-green-50 p-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-[10px] text-green-800">
                        TOTAL INCOME:
                      </span>
                      <span className="font-bold text-[10px] text-green-800">
                        {renderAmount(data.income.total)}
                      </span>
                    </div>
                  </div>

                  <div
                    className={`flex-1 border-2 p-2 ${
                      data.netProfitLoss >= 0
                        ? "bg-green-100 border-green-600"
                        : "bg-red-100 border-red-600"
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-[10px]">
                        {data.netProfitLoss >= 0 ? "NET PROFIT:" : "NET LOSS:"}
                      </span>
                      <span
                        className={`font-bold text-[10px] ${
                          data.netProfitLoss >= 0
                            ? "text-green-700"
                            : "text-red-700"
                        }`}
                      >
                        {renderAmount(Math.abs(data.netProfitLoss))}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {}
            <table
              className="w-full border-collapse"
              style={{ tableLayout: "fixed", lineHeight: "1.1" }}
            >
              <thead>
                <tr
                  className="bg-gray-300"
                  style={{
                    borderTop: "2px solid #000",
                    borderBottom: "2px solid #000",
                  }}
                >
                  <th
                    className="border border-gray-600 px-1 text-left font-bold text-[10px]"
                    style={{ width: "12%", padding: "3px 4px" }}
                  >
                    Type
                  </th>
                  <th
                    className="border border-gray-600 px-1 text-left font-bold text-[10px]"
                    style={{ width: "15%", padding: "3px 4px" }}
                  >
                    Date
                  </th>
                  <th
                    className="border border-gray-600 px-1 text-left font-bold text-[10px]"
                    style={{ width: "15%", padding: "3px 4px" }}
                  >
                    Category
                  </th>
                  <th
                    className="border border-gray-600 px-1 text-left font-bold text-[10px]"
                    style={{ width: "28%", padding: "3px 4px" }}
                  >
                    Description
                  </th>
                  <th
                    className="border border-gray-600 px-1 text-left font-bold text-[10px]"
                    style={{ width: "12%", padding: "3px 4px" }}
                  >
                    Transaction ID
                  </th>
                  <th
                    className="border border-gray-600 px-1 text-right font-bold text-[10px]"
                    style={{ width: "18%", padding: "3px 4px" }}
                  >
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageData.map((row, idx) => (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                      lineHeight: "1",
                    }}
                  >
                    <td
                      className={`border border-gray-300 px-1 font-semibold text-[9px] ${
                        row.type === "expense"
                          ? "text-red-700"
                          : "text-green-700"
                      }`}
                      style={{ padding: "2px 4px" }}
                    >
                      {row.type === "expense" ? "EXPENSE" : "INCOME"}
                    </td>
                    <td
                      className="border border-gray-300 px-1 text-[9px]"
                      style={{ padding: "2px 4px" }}
                    >
                      {row.date ? formatDate(row.date) : "-"}
                    </td>
                    {row.type === "expense" ? (
                      <td
                        className="border border-gray-300 px-1 text-[9px] font-semibold"
                        style={{ padding: "2px 4px" }}
                      >
                        {row.category}
                      </td>
                    ) : (
                      <td
                        className="border border-gray-300 px-1 text-[9px] font-semibold"
                        style={{ padding: "2px 4px" }}
                      ></td>
                    )}
                    <td
                      className="border border-gray-300 px-1 text-[9px]"
                      style={{ padding: "2px 4px" }}
                    >
                      {row.description}
                    </td>
                    <td
                      className="border border-gray-300 px-1 text-[9px] break-words"
                      style={{ padding: "2px 4px" }}
                    >
                      {row.transactionId || "-"}
                    </td>
                    <td
                      className="border border-gray-300 px-1 text-right font-semibold text-[9px]"
                      style={{ padding: "2px 4px" }}
                    >
                      {renderAmount(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {}
            {pageIndex === pages.length - 1 && (
              <>
                {}
                <div className="mt-12 text-right">
                  <div className="inline-block">
                    <div className="border-t-2 border-gray-800 pt-2 px-8">
                      <p className="text-sm font-semibold">
                        Authorized Signatory
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}

            {}
            {pageIndex < pages.length - 1 && (
              <div className="mt-12 text-right">
                <div className="inline-block">
                  <div className="border-t-2 border-gray-800 pt-2 px-8">
                    <p className="text-sm font-semibold">
                      Authorized Signatory
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  },
);

BalanceSheetPDF.displayName = "BalanceSheetPDF";

export const DuesStatementPDF = forwardRef<
  HTMLDivElement,
  DuesStatementPDFProps
>(({ data, branch, rowsPerPage = 8 }, ref) => {
  const period = getDuesPeriod(data);
  const renderAmount = (amount?: number) => {
    if (!amount) return "₹0.00";
    return `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };
  const pages: DuesStatement[][] = [];
  pages.push(...paginate(data, rowsPerPage));
  if (pages.length === 0) pages.push([]);

  const isLandscape = false;
  const width = isLandscape ? "297mm" : "210mm";
  const minHeight = isLandscape ? "210mm" : "297mm";

  return (
    <div ref={ref}>
      {pages.map((pageRows, pageIndex) => (
        <div
          key={pageIndex}
          className="bg-white pdf-page dues-pdf-page"
          style={{
            width,
            minHeight,
            fontSize: "9px",
            padding: "12px",
            boxSizing: "border-box",
            marginBottom: pageIndex < pages.length - 1 ? "12mm" : undefined,
            pageBreakAfter: pageIndex < pages.length - 1 ? "always" : "auto",
            backgroundColor: "white",
          }}
        >
          <style dangerouslySetInnerHTML={{ __html: pageStyles }} />
          <div className="flex justify-between items-start mb-6  border-gray-800 pb-4">
            <div className="flex items-start"></div>
            <div className="text-right text-xs">
              <div className="font-semibold">
                Printed: {formatDate(new Date().toISOString())}
              </div>
              <div className="mt-1">
                Statement Period: {period.from} to {period.to}
              </div>
              {branch && <div className="mt-1">Branch: {branch.name}</div>}
            </div>
          </div>

          <h2 className="text-center text-lg font-bold mb-4 mt-10">
            Dues Statement
          </h2>

          <div className="overflow-x-auto">
            {pageIndex === 0 && data.length > 0 && (
              <div className="mb-2">
                <div className="mb-2 p-4 border-2 bg-red-50 border-red-500">
                  <div className="text-center">
                    <div className="text-xs font-semibold mb-2">
                      TOTAL OUTSTANDING DUES
                    </div>
                    <div className="text-xl font-bold text-red-700">
                      ₹
                      {data
                        .reduce(
                          (sum, row) => sum + (row.totalDuesAmount || 0),
                          0,
                        )
                        .toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                    </div>
                    <div className="text-xs text-gray-600 mt-2">
                      Total Clients with Dues: {data.length}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <table className="w-full border-2 border-gray-600 text-[10px]">
              <thead>
                <tr className="bg-gray-200 border-b-2 border-gray-600">
                  <th className="border border-gray-400 px-3 py-2 text-left">
                    S.No
                  </th>
                  <th className="border border-gray-400 px-3 py-2 text-left">
                    Client Name
                  </th>
                  <th className="border border-gray-400 px-3 py-2 text-left">
                    Phone
                  </th>
                  <th className="border border-gray-400 px-3 py-2 text-center">
                    No. of Bookings
                  </th>
                  <th className="border border-gray-400 px-3 py-2 text-right">
                    Total Booking Amount
                  </th>
                  <th className="border border-gray-400 px-3 py-2 text-right">
                    Total Rent Amount
                  </th>
                  <th className="border border-gray-400 px-3 py-2 text-right">
                    Total Booking Paid
                  </th>
                  <th className="border border-gray-400 px-3 py-2 text-right">
                    Total Rent Paid
                  </th>
                  <th className="border border-gray-400 px-3 py-2 text-right bg-red-50">
                    Outstanding Dues
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length > 0 ? (
                  pageRows.map((row: any, idx: number) => {
                    const globalIndex = pageStart(pageIndex, rowsPerPage) + idx;
                    return (
                      <tr
                        key={globalIndex}
                        className="border-b border-gray-300"
                      >
                        <td className="border border-gray-300 px-3 py-2">
                          {globalIndex + 1}
                        </td>
                        <td className="border border-gray-300 px-3 py-2 font-medium">
                          {row.clientName}
                        </td>
                        <td className="border border-gray-300 px-3 py-2">
                          {row.clientPhone}
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-center">
                          {row.bookingCount}
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-right">
                          {renderAmount(row.totalBookingAmount)}
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-right text-orange-700">
                          {renderAmount(row.totalRentAmount)}
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-right text-green-700">
                          {renderAmount(row.totalPaidAmount)}
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-right text-blue-700">
                          {renderAmount(row.totalRentPaid)}
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-right font-semibold text-red-700 bg-red-50">
                          {renderAmount(row.totalDuesAmount)}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={9}
                      className="border border-gray-300 px-3 py-8 text-center text-gray-500"
                    >
                      No outstanding dues found for the selected period
                    </td>
                  </tr>
                )}
              </tbody>

              {}
              {pageIndex === pages.length - 1 && data.length > 0 && (
                <tfoot>
                  <tr className="bg-red-100 border-t-2 border-gray-600 font-bold">
                    <td
                      colSpan={4}
                      className="border border-gray-400 px-3 py-3 text-right"
                    >
                      TOTAL:
                    </td>
                    <td className="border border-gray-400 px-3 py-3 text-right">
                      {renderAmount(
                        data.reduce(
                          (sum, row) => sum + (row.totalBookingAmount || 0),
                          0,
                        ),
                      )}
                    </td>
                    <td className="border border-gray-400 px-3 py-3 text-right text-orange-800">
                      {renderAmount(
                        data.reduce(
                          (sum, row) => sum + (row.totalRentAmount || 0),
                          0,
                        ),
                      )}
                    </td>
                    <td className="border border-gray-400 px-3 py-3 text-right text-green-700">
                      {renderAmount(
                        data.reduce(
                          (sum, row) => sum + (row.totalPaidAmount || 0),
                          0,
                        ),
                      )}
                    </td>
                    <td className="border border-gray-400 px-3 py-3 text-right text-blue-800">
                      {renderAmount(
                        data.reduce(
                          (sum, row) => sum + (row.totalRentPaid || 0),
                          0,
                        ),
                      )}
                    </td>
                    <td className="border border-gray-400 px-3 py-3 text-right text-red-800 bg-red-200">
                      {renderAmount(
                        data.reduce(
                          (sum, row) => sum + (row.totalDuesAmount || 0),
                          0,
                        ),
                      )}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {}
          {data.length > 0 && (
            <div
              className={
                pageIndex === pages.length - 1
                  ? "mt-20 text-right"
                  : "mt-20 text-right"
              }
            >
              <div className="inline-block">
                <div className="border-t-2 border-gray-800 pt-2 px-8">
                  <p className="text-xs font-semibold">Authorized Signatory</p>
                </div>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
});

DuesStatementPDF.displayName = "DuesStatementPDF";

type LifetimeLedgerRow = {
  date?: string;
  particulars: string;
  reference?: string;
  transactionId?: string;
  debit: number;
  credit: number;
  balance: number;
};

const LEDGER_ROWS_PER_PAGE = 24;

/**
 * Lifetime account statement for one client: every booking, payment and rent
 * entry since the beginning, with a running balance. Sent after the dues
 * summary page in payment-reminder PDFs.
 */
export const ClientLifetimeLedgerPDF = forwardRef<
  HTMLDivElement,
  { clientName: string; ledger: LifetimeLedgerRow[] }
>(({ clientName, ledger }, ref) => {
  const money = (n: number) =>
    n
      ? n.toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "-";
  const pages: LifetimeLedgerRow[][] = [];
  for (let i = 0; i < ledger.length; i += LEDGER_ROWS_PER_PAGE)
    pages.push(ledger.slice(i, i + LEDGER_ROWS_PER_PAGE));
  if (pages.length === 0) return <div ref={ref} />;

  const totalDebit = ledger.reduce((s, r) => s + (r.debit || 0), 0);
  const totalCredit = ledger.reduce((s, r) => s + (r.credit || 0), 0);
  const closing = ledger[ledger.length - 1]?.balance || 0;

  return (
    <div ref={ref}>
      {pages.map((rows, pageIndex) => (
        <div
          key={pageIndex}
          className="bg-white pdf-page"
          style={{
            width: "210mm",
            minHeight: "297mm",
            fontSize: "9px",
            padding: "12px",
            boxSizing: "border-box",
            pageBreakBefore: "always",
            backgroundColor: "white",
          }}
        >
          <h2 className="text-center text-lg font-bold mb-1 mt-4">
            Account Statement (Lifetime)
          </h2>
          <div className="text-center text-xs mb-4">
            {clientName} · Page {pageIndex + 1} of {pages.length}
          </div>
          <table className="w-full border-2 border-gray-600 text-[10px]">
            <thead>
              <tr className="bg-gray-200 border-b-2 border-gray-600">
                <th className="border border-gray-400 px-2 py-1 text-left">
                  Date
                </th>
                <th className="border border-gray-400 px-2 py-1 text-left">
                  Particulars
                </th>
                <th className="border border-gray-400 px-2 py-1 text-left">
                  Ref / Txn ID
                </th>
                <th className="border border-gray-400 px-2 py-1 text-right">
                  Charges
                </th>
                <th className="border border-gray-400 px-2 py-1 text-right">
                  Received
                </th>
                <th className="border border-gray-400 px-2 py-1 text-right">
                  Balance
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-gray-300">
                  <td className="border border-gray-300 px-2 py-1 whitespace-nowrap">
                    {r.date ? formatDate(r.date) : "-"}
                  </td>
                  <td className="border border-gray-300 px-2 py-1">
                    {r.particulars}
                  </td>
                  <td className="border border-gray-300 px-2 py-1 break-words">
                    {[r.reference, r.transactionId]
                      .filter(Boolean)
                      .join(" / ") || "-"}
                  </td>
                  <td className="border border-gray-300 px-2 py-1 text-right">
                    {money(r.debit)}
                  </td>
                  <td className="border border-gray-300 px-2 py-1 text-right text-green-700">
                    {money(r.credit)}
                  </td>
                  <td className="border border-gray-300 px-2 py-1 text-right font-semibold">
                    {r.balance.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
            {pageIndex === pages.length - 1 && (
              <tfoot>
                <tr className="bg-red-100 border-t-2 border-gray-600 font-bold">
                  <td
                    colSpan={3}
                    className="border border-gray-400 px-2 py-2 text-right"
                  >
                    TOTAL / CLOSING BALANCE
                  </td>
                  <td className="border border-gray-400 px-2 py-2 text-right">
                    {money(totalDebit)}
                  </td>
                  <td className="border border-gray-400 px-2 py-2 text-right text-green-700">
                    {money(totalCredit)}
                  </td>
                  <td className="border border-gray-400 px-2 py-2 text-right text-red-800">
                    {closing.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      ))}
    </div>
  );
});

ClientLifetimeLedgerPDF.displayName = "ClientLifetimeLedgerPDF";
