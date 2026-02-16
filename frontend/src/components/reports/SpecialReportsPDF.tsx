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
  notes?: string;
  amount?: number;
};

type IncomeStatementPDFProps = {
  data: IncomeStatement[];
  branch?: Branch;
  startDate?: string;
  endDate?: string;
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

    // portrait layout for loan statement
    const isLandscape = false;
    const width = isLandscape ? "297mm" : "210mm";
    const height = isLandscape ? "210mm" : "297mm"; // ✅ FIX 1: Added fixed height
    const minHeight = isLandscape ? "210mm" : "297mm";
    const localPageStyles = `${pageStyles}\n@media print { @page { size: A4 ${isLandscape ? "landscape" : "portrait"}; margin: 6mm; } }\n.pdf-page table { table-layout: fixed !important; width: 100% !important; }\n.pdf-page td, .pdf-page th { overflow-wrap: break-word !important; word-break: break-word !important; }`;

    // split loans into pages each containing `loansPerPage` loan tables
    // If a loan has many repayments, force it to its own page so data isn't truncated.
    const pages: Loan[][] = [];
    let currentPage: Loan[] = [];
    const LARGE_REPAYMENT_THRESHOLD = 8; // if repayments > threshold, put loan on its own page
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
              height, // ✅ FIX 2: Use fixed height instead of just minHeight
              minHeight,
              fontSize: "9px",
              boxSizing: "border-box",
              position: "relative",
              padding: "10mm",
              paddingBottom: "72px",
              backgroundColor: "white", // ✅ FIX 3: Explicit background
              overflow: "hidden", // ✅ FIX 4: Prevent overflow
              marginBottom: pageIndex < pages.length - 1 ? "12mm" : undefined,
              pageBreakAfter: pageIndex < pages.length - 1 ? "always" : "auto", // ✅ FIX 5: Force page breaks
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
                    <table className="w-full mb-3">
                      <tbody>
                        <tr>
                          <td className="text-xs font-semibold">Name:</td>
                          <td className="text-xs">{loanName}</td>
                          <td className="text-xs font-semibold">Amount:</td>
                          <td className="text-xs text-right">
                            {(loan.amount || 0).toLocaleString("en-IN")}/-
                          </td>
                          <td className="text-xs font-semibold">
                            Date Received:
                          </td>
                          <td className="text-xs text-right">
                            {formatDate(loan.dateReceived)}
                          </td>
                        </tr>
                        <tr>
                          <td className="text-xs font-semibold">
                            Interest Rate:
                          </td>
                          <td className="text-xs">{loan.interestRate || 0}%</td>
                          <td className="text-xs font-semibold">Tenure:</td>
                          <td className="text-xs">{totalMonths} months</td>
                          <td className="text-xs font-semibold">EMI:</td>
                          <td className="text-xs text-right">
                            {emi.toLocaleString("en-IN", {
                              maximumFractionDigits: 2,
                            })}
                            /-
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

            {pageIndex === pages.length - 1 && (
              <>
                <table className="w-full border-collapse border border-gray-400 mt-2">
                  <tfoot>
                    <tr className="font-bold bg-gray-50">
                      <td
                        colSpan={2}
                        className="border border-gray-400 p-2 text-sm"
                      >
                        Total Loan Amount{" "}
                        {totalLoanAmount.toLocaleString("en-IN")}/-
                      </td>
                      <td
                        colSpan={3}
                        className="border border-gray-400 p-2 text-sm"
                      >
                        Total Interest Amount:{" "}
                        {totalInterest.toLocaleString("en-IN", {
                          maximumFractionDigits: 0,
                        })}
                        /-
                      </td>
                      <td
                        colSpan={2}
                        className="border border-gray-400 p-2 text-sm"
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
                        className="border border-gray-400 p-2 text-sm"
                      >
                        Total Outstanding Amount:{" "}
                        {totalOutstanding.toLocaleString("en-IN")}/-
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </>
            )}

            {/* Authorized signature on every page (fixed at bottom) */}
            <div className="absolute bottom-28 right-8 text-right border-t border-gray-300 pt-2">
              <p className="text-sm italic">Authorized Signature</p>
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
      justifyContent: "center", // ✅ THIS IS THE KEY FIX
      minHeight: "28px", // ✅ REQUIRED for canvas height calc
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

    const pages: Task[][] = [];
    for (let i = 0; i < tasks.length; i += rowsPerPage) {
      pages.push(tasks.slice(i, i + rowsPerPage));
    }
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
                      Venuw & Address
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
                      colSpan={10}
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
>(({ data,startDate,endDate, orientation = "portrait" }, ref) => {
  const isLandscape = orientation === "landscape";
  const width = isLandscape ? "297mm" : "210mm";
  const minHeight = isLandscape ? "210mm" : "297mm";
  const localPageStyles = `${pageStyles}\n@media print { @page { size: A4 ${
    isLandscape ? "landscape" : "portrait"
  }; margin: 6mm 8mm 8mm 8mm; } }`;

  const salaryType =
    data?.staff?.staffType || data?.staff?.salaryType || "Per Day";
  const isPerTask = salaryType.toLowerCase().includes("task");
  const isPerDay = salaryType.toLowerCase().includes("day");
  const isMonthly = salaryType.toLowerCase().includes("month");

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

    // Handle 'returned' status - treat as full repayment/reversal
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

    data.tasks.forEach((task: any) => {
      const taskDate = task.scheduledDate || task.date;
      const grossSalary =
        task.grossSalary ||
        task.taskRate ||
        task.salaryPaid ||
        staffSalaryPerTask;
      const netPaid = task.salaryPaid || 0;

      let deduction = 0;
      if (task.paymentStatus === "paid") {
        deduction = Math.max(0, grossSalary - netPaid);
      }
      ledgerTransactions.push({
        date: taskDate,
        particulars: `${task.title || task.bookingService || "Service"} - ${task.serviceType}`,
        voucherType: "Salary",
        voucherNo: task.booking?.bookingId || task.bookingNumber || "-",
        debit: grossSalary,
        credit: 0,
        type: "salary_earned",
        eventName: task.eventName || "-",
        venueName: task.venueName,
        venueAddress: task.venueAddress,
      });

      if (task.paymentStatus === "paid" && task.paymentDate) {
        ledgerTransactions.push({
          date: task.paymentDate,
          particulars: `Salary Payment`,
          voucherType: "Payment",
          voucherNo: task.booking?.bookingId || task.bookingNumber || "-",
          debit: 0,
          credit: netPaid,
          type: "salary_paid",
        });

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
  } else if ((isPerDay || isMonthly) && Array.isArray(data?.attendance)) {
    data.attendance.forEach((att: any) => {
      const attDate = att.date;
      const salaryAmount = att.salaryPaid || data?.staff?.salary || 0;

      if (salaryAmount > 0) {
        ledgerTransactions.push({
          date: attDate,
          particulars: `Attendance - ${
            att.tasks
              ?.map(
                (t: any) => t.task?.booking?.bookingId || t.booking?.bookingId,
              )
              .filter(Boolean)
              .join(", ") || "Present"
          }`,
          voucherType: "Salary",
          voucherNo: attDate
            ? new Date(attDate).toISOString().split("T")[0].replace(/-/g, "")
            : "-",
          debit: salaryAmount,
          credit: 0,
          type: "salary_earned",
        });

        if (att.paymentDate) {
          ledgerTransactions.push({
            date: att.paymentDate,
            particulars: `Salary Payment for ${formatDate(attDate)}`,
            voucherType: "Payment",
            voucherNo: att.paymentDate
              ? new Date(att.paymentDate)
                  .toISOString()
                  .split("T")[0]
                  .replace(/-/g, "")
              : "-",
            debit: 0,
            credit: salaryAmount,
            type: "salary_paid",
          });
        }
      }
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
  // Pagination: fixed rows per page (excluding header rows like Opening row)
  const rowsPerPage = 8;
  const ledgerRows = ledgerWithBalance;
  const pages: any[] = [];

  let idx = 0;
  // first page reserves one slot for Opening Balance
  if (ledgerRows.length === 0) {
    pages.push([]);
  } else {
    while (idx < ledgerRows.length) {
      if (pages.length === 0) {
        const take = Math.max(0, rowsPerPage - 1);
        pages.push(ledgerRows.slice(idx, idx + take));
        idx += take;
      } else {
        pages.push(ledgerRows.slice(idx, idx + rowsPerPage));
        idx += rowsPerPage;
      }
    }
  }

  // Ensure we have at least one page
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
              {/* Opening Balance only on first page */}
              {pageIndex === 0 && (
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

              {/* Closing / Total rows: only on last page */}
              {pageIndex === pages.length - 1 &&
                ledgerWithBalance.length > 0 && (
                  <>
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

          {/* On last page show summaries and net amount */}
          {pageIndex === pages.length - 1 && ledgerWithBalance.length > 0 && (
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

          {/* Footer / Signature repeated on every page */}
          <div className="absolute bottom-[120px] left-0 right-0 px-4">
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
                  Authorized Signatory
                </span>
                <span className="text-[10px] text-gray-600">
                  Abeer Motion Picture Pvt. Ltd.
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
                  {data?.staff?.name || "Staff Member"}
                </span>
                <span className="text-[10px] text-gray-600">
                  Crew Signature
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
};

export const ClientReportPDF = forwardRef<HTMLDivElement, ClientReportPDFProps>(
  (
    { bookingRows, rows, client, branch, startDate, endDate, payments = [] },
    ref,
  ) => {
    // Removed internal clientExpenses state and fetch as it is redundant (passed via payments prop)
    // and was missing amount data.

    const isLandscape = true;
    const width = isLandscape ? "297mm" : "210mm";
    const minHeight = isLandscape ? "210mm" : "297mm";

    const localPageStyles = `${pageStyles}\n@media print { @page { size: A4 landscape; margin: 6mm 8mm 8mm 8mm; } }`;

    const ledgerTransactions: any[] = [];
    let openingBalance = 0;

    (bookingRows || []).forEach((row: any) => {
      if (row.amountForService && row.amountForService > 0) {
        ledgerTransactions.push({
          date: row.bookingDate,
          particulars: `Service - ${row.serviceName || row.serviceNeeded || "Service"}${row.serviceType ? ` ${row.serviceType}` : ""}`,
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
      const paymentAmount = Number(payment.amount || 0);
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

    return (
      <div
        ref={ref}
        className="bg-white pdf-page pdf-landscape client-pdf"
        style={{ width, minHeight, fontSize: "9px", padding: "20px" }}
      >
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

        {/* Header */}
        <div className="flex justify-between items-start mb-2 border-b border-gray-600 pb-1">
          <div className="flex items-center">
            <img src={logo} alt="Company Logo" className="h-10 w-10 mr-2" />
            <div>
              <h1 className="font-bold text-[10px]">Client Ledger</h1>
              <p className="text-[9px] text-gray-600">Account Statement</p>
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

        {/* Client Info */}
        <div className="mb-1 bg-gray-50 border border-gray-300 p-1">
          <div className="grid grid-cols-4 gap-x-4 text-[6px]">
            <div>
              <p className="text-gray-600 text-[10px]">Client ID</p>
              <p className="font-semibold text-[10px]">
                {client?._id?.slice(-6) || "-"}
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

        {/* Tally-Style Ledger Table */}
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
              {/* Opening Balance Row */}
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

              {/* Transaction Rows */}
              {ledgerWithBalance.length > 0 ? (
                ledgerWithBalance.map((txn, idx) => (
                  <tr
                    key={idx}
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
                        <div className="text-[8px] text-gray-600">
                          {txn.details.serviceType}
                        </div>
                      )}
                      {txn.details?.eventName && (
                        <div className="text-[8px] text-gray-600">
                          {txn.details.eventName} - {txn.details.venue}
                        </div>
                      )}
                      {txn.details?.method && (
                        <div className="text-[8px] text-gray-600">
                          Method: {txn.details.method}
                        </div>
                      )}
                    </td>
                    <td className="border border-gray-600 p-1 text-center text-[9px]">
                      {txn.voucherType}
                    </td>
                    <td className="border border-gray-600 p-1 text-center text-[9px]">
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
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="border border-gray-600 p-4 text-center text-gray-500"
                  >
                    No transactions found for the selected period
                  </td>
                </tr>
              )}

              {/* Closing Balance Row */}
              {ledgerWithBalance.length > 0 && (
                <tr className="bg-blue-100 font-bold text-sm">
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

              {/* Total Row */}
              {ledgerWithBalance.length > 0 && (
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
                  <td className="border border-gray-600 p-1 text-right">-</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Summary Section */}
        {ledgerWithBalance.length > 0 && (
          <div className="mb-2 grid grid-cols-3 gap-2">
            <div className="border border-gray-400 p-2 bg-gray-50">
              <h4 className="text-[9px] font-bold mb-1 border-b border-gray-400 pb-1">
                SALES SUMMARY
              </h4>
              <div className="space-y-0.5 text-[9px]">
                <div className="flex justify-between">
                  <span>Total Service Sales:</span>
                  <span className="font-semibold">
                    ₹
                    {ledgerTransactions
                      .filter((t) => t.type === "service_sale")
                      .reduce((s, t) => s + t.debit, 0)
                      .toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Payments Received:</span>
                  <span className="font-semibold text-green-700">
                    ₹
                    {ledgerTransactions
                      .filter((t) => t.type === "payment_received")
                      .reduce((s, t) => s + t.credit, 0)
                      .toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Outstanding from Client:</span>
                  <span className="font-semibold text-orange-700">
                    ₹
                    {(
                      ledgerTransactions
                        .filter((t) => t.type === "service_sale")
                        .reduce((s, t) => s + t.debit, 0) -
                      ledgerTransactions
                        .filter((t) => t.type === "payment_received")
                        .reduce((s, t) => s + t.credit, 0)
                    ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            <div className="border border-gray-400 p-2 bg-gray-50">
              <h4 className="text-[9px] font-bold mb-1 border-b border-gray-400 pb-1">
                PURCHASE SUMMARY
              </h4>
              <div className="space-y-0.5 text-[9px]">
                <div className="flex justify-between">
                  <span>Professional Services:</span>
                  <span className="font-semibold text-red-700">
                    ₹
                    {ledgerTransactions
                      .filter((t) => t.type === "professional_service")
                      .reduce((s, t) => s + t.credit, 0)
                      .toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Inventory Rent:</span>
                  <span className="font-semibold text-red-700">
                    ₹
                    {ledgerTransactions
                      .filter((t) => t.type === "inventory_rent")
                      .reduce((s, t) => s + t.credit, 0)
                      .toLocaleString("en-IN", { minimumFractionDigits: 2 })}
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
              <h4 className="text-[9px] font-bold mb-1 border-b border-gray-400 pb-1">
                PAYMENT TO CLIENT
              </h4>
              <div className="space-y-0.5 text-[9px]">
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
                      .toLocaleString("en-IN", { minimumFractionDigits: 2 })}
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

        {/* Net Closing Balance */}
        {ledgerWithBalance.length > 0 && (
          <div className="mb-2 border border-blue-600 bg-blue-50 p-4">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold">NET CLOSING BALANCE:</span>
              <span
                className={`text-sm font-bold ${closingBalance < 0 ? "text-red-700" : "text-green-700"}`}
              >
                ₹
                {Math.abs(closingBalance).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
            <p className="text-xs text-gray-600 mt-2">
              {closingBalance >= 0
                ? `Amount receivable from ${client?.name || "Client"} (client owes to company)`
                : `Amount payable to ${client?.name || "Client"} (company owes to client)`}
            </p>
          </div>
        )}

        {/* Legend */}
        <div className="mb-14 text-[10px] bg-gray-100 p-2 border border-gray-300">
          <p className="font-semibold mb-1">Legend:</p>
          <div className="grid grid-cols-4 gap-2">
            <div>
              <span className="font-semibold">Debit:</span> Sales, Payments to
              client
            </div>
            <div>
              <span className="font-semibold">Credit:</span> Purchases from
              client, Payments received
            </div>
            <div>
              <span className="bg-green-50 px-1">Sales</span> |{" "}
              <span className="bg-blue-50 px-1">Receipt</span>
            </div>
            <div>
              <span className="bg-yellow-50 px-1">Purchase</span> |{" "}
              <span className="bg-purple-50 px-1">Payment</span>
            </div>
          </div>
        </div>

        {/* Signature Section */}
        <div className="mt-4 border-gray-400 pt-6">
          <div className="flex justify-between items-end">
            <div className="text-center" style={{ width: "45%" }}>
              <div
                className="border-t border-gray-600 mb-1"
                style={{ height: "1px" }}
              ></div>
              <p className="text-xs font-semibold mt-1">Authorized Signatory</p>
              <p className="text-[10px] text-gray-600">
                Abeer Motion Picture Pvt. Ltd.
              </p>
            </div>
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
          </div>
        </div>
      </div>
    );
  },
);

ClientReportPDF.displayName = "ClientReportPDF";

export const IncomeStatementPDF = forwardRef<
  HTMLDivElement,
  IncomeStatementPDFProps
>(({ data = [], branch, startDate, endDate }, ref) => {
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

  return (
    <div
      ref={ref}
      className="bg-white pdf-page pdf-landscape"
      style={{
        width: "297mm",
        minHeight: "210mm",
        padding: "12px",
        fontSize: "8px",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <style>{pageStyles}</style>

      {/* Header Section - Tally Style */}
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
          <div className="text-right text-[8px] leading-tight">
            <div className="font-semibold">
              Prepared: {formatDate(new Date().toISOString())}
            </div>
            <div className="text-[8px]">
              Period: {formatDate(startDate)} to {formatDate(endDate)}
            </div>
            {branch && (
              <div className="text-[8px] font-medium">
                Branch: {branch.name}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Summary Box - Tally Style */}
      <div className="mb-3 border border-gray-600 bg-blue-50 p-2">
        <table className="w-full text-[8px]">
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
              <td className="text-right font-bold pr-3">{data.length}</td>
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

      {/* Main Receipt Table - Tally Style */}
      <table
        className="w-full border-collapse text-[8px]"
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
            <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
              Date
            </th>
            <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
              Rcpt#
            </th>
            <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
              Client Name
            </th>
            <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
              Phone
            </th>
            <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
              Booking Ref
            </th>
            <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
              Method
            </th>
            <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
              Chq/Ref No
            </th>
            <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
              Remarks
            </th>
            <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[7px]">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx) => (
            <tr
              key={idx}
              style={{
                backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
              }}
            >
              <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                {row.date || "-"}
              </td>
              <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                {row.receiptNumber || "-"}
              </td>
              <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                {row.clientName || "-"}
              </td>
              <td className="border border-gray-300 px-1 py-0.5 text-center text-[7px]">
                {row.clientPhone || "-"}
              </td>
              <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                {row.bookings || "-"}
              </td>
              <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                {row.method || "-"}
              </td>
              <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                {row.reference || "-"}
              </td>
              <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                {row.notes || "-"}
              </td>
              <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[7px]">
                {(row.amount || 0).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </td>
            </tr>
          ))}
        </tbody>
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
              colSpan={8}
              className="border border-gray-600 px-1 py-1 text-right text-[8px]"
            >
              TOTAL INCOME:
            </td>
            <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[8px]">
              ₹
              {totalIncome.toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </td>
          </tr>
        </tfoot>
      </table>

      {/* Footer Section - Tally Style */}
      <div className="mt-3 border-t-2 border-gray-800 pt-2 text-[8px]">
        <div className="grid grid-cols-2 gap-4">
          {/* Payment Method Summary */}
          <div>
            <div className="font-semibold mb-1 text-[8px]">
              PAYMENT METHODS:
            </div>
            <table className="w-full border border-gray-400 text-[7px]">
              <tbody>
                {methodSummary.map((item, idx) => (
                  <tr
                    key={idx}
                    className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}
                  >
                    <td className="border border-gray-300 px-1 py-0.5">
                      {item.method}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold">
                      ₹
                      {item.total.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-center text-[7px]">
                      ({item.count})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Signature Section */}
          <div>
            <div className="mt-8 text-center">
              <div className="border-t border-gray-800 pt-1 text-[7px]">
                Authorized By
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

IncomeStatementPDF.displayName = "IncomeStatementPDF";

export const ExpenseStatementPDF = forwardRef<
  HTMLDivElement,
  ExpenseStatementPDFProps
>(({ data, branch, startDate, endDate }, ref) => {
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

  return (
    <div
      ref={ref}
      className="bg-white pdf-page pdf-landscape"
      style={{
        width: "297mm",
        minHeight: "210mm",
        padding: "12px",
        fontSize: "8px",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <style>{pageStyles}</style>

      {/* Header Section - Tally Style */}
      <div className="border-b-2 border-gray-800 mb-3 pb-2">
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-2">
            <img
              src={logo}
              alt="Company Logo"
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
          <div className="text-right text-[8px] leading-tight">
            <div className="font-semibold">
              Prepared: {formatDate(new Date().toISOString())}
            </div>
            <div className="text-[8px]">
              Period: {formatDate(startDate)} to {formatDate(endDate)}
            </div>
            {branch && (
              <div className="text-[8px] font-medium">
                Branch: {branch.name}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Summary Box - Tally Style */}
      <div className="mb-3 border border-gray-600 bg-orange-50 p-2">
        <table className="w-full text-[7px]">
          <tbody>
            <tr>
              <td className="font-semibold border-r border-gray-300 pr-2 py-1">
                TOTAL EXPENSES:
              </td>
              <td className="text-right font-bold pr-3">
                ₹
                {grandTotal.toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </td>
              <td className="font-semibold border-l border-r border-gray-300 px-2 py-1">
                INVENTORY:
              </td>
              <td className="text-right font-bold pr-3">
                ₹
                {categoryTotals.inventory.toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </td>
              <td className="font-semibold border-l border-r border-gray-300 px-2 py-1">
                SALARY:
              </td>
              <td className="text-right font-bold pr-3">
                ₹
                {categoryTotals.salary.toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </td>
              <td className="font-semibold border-l border-r border-gray-300 px-2 py-1">
                DAILY:
              </td>
              <td className="text-right font-bold">
                ₹
                {categoryTotals.daily.toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </td>
              <td className="font-semibold border-l border-r border-gray-300 px-2 py-1">
                REIMBURSEMENTS:
              </td>
              <td className="text-right font-bold">
                ₹
                {(categoryTotals.reimbursements || 0).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Unified Expense Category Tables */}
      <div>
        {/* Inventory */}
        <div className="mb-4">
          <div className="mb-2 font-bold text-[8px] bg-gray-200 px-2 py-1 border border-gray-600">
            INVENTORY EXPENSES
          </div>
          <table
            className="w-full border-collapse text-[7px] mb-3"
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
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Item Name
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Category
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Buying Method
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Supplier
                </th>
                <th className="border border-gray-600 px-1 py-1 text-center font-bold text-[7px]">
                  Qty
                </th>
                <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[7px]">
                  Price
                </th>
                <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[7px]">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {data.inventory && data.inventory.length > 0 ? (
                data.inventory.map((row: any, idx: number) => (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                    }}
                  >
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.name || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.category || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.buyingMethod || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {(row.supplier &&
                        (row.supplier.name || row.supplierName)) ||
                        "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-center text-[7px]">
                      {row.quantity || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-right text-[7px]">
                      {(row.purchasePrice || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[7px]">
                      {(row.total || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    className="border border-gray-300 px-1 py-0.5 text-gray-500 italic"
                    colSpan={7}
                  >
                    No inventory purchases
                  </td>
                </tr>
              )}
              <tr
                style={{
                  backgroundColor: "#e5e5e5",
                  borderTop: "2px solid #000",
                  borderBottom: "2px solid #000",
                  fontWeight: "bold",
                }}
              >
                <td
                  colSpan={6}
                  className="border border-gray-600 px-1 py-1 text-right text-[8px]"
                >
                  INVENTORY SUBTOTAL:
                </td>
                <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[8px]">
                  ₹
                  {(categoryTotals.inventory || 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Salary */}
        <div className="mb-4">
          <div className="mb-2 font-bold text-[8px] bg-gray-200 px-2 py-1 border border-gray-600">
            SALARY EXPENSES
          </div>
          <table
            className="w-full border-collapse text-[7px] mb-3"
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
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Staff Name
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Staff Type
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Booking
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Service
                </th>
                <th className="border border-gray-600 px-1 py-1 text-center font-bold text-[7px]">
                  Task Date
                </th>
                <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[7px]">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {data.salary && data.salary.length > 0 ? (
                data.salary.map((row: any, idx: number) => (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                    }}
                  >
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.staffName || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px] uppercase">
                      {row.staffType || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.bookingNumber || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.service || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-center text-[7px]">
                      {row.taskDate ? formatDate(row.taskDate) : "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[7px]">
                      {(row.amount || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    className="border border-gray-300 px-1 py-0.5 text-gray-500 italic text-center"
                    colSpan={6}
                  >
                    No salary expenses
                  </td>
                </tr>
              )}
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
                  className="border border-gray-600 px-1 py-1 text-right text-[8px]"
                >
                  SALARY SUBTOTAL:
                </td>
                <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[8px]">
                  ₹
                  {(categoryTotals.salary || 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Daily */}
        <div className="mb-4">
          <div className="mb-2 font-bold text-[8px] bg-gray-200 px-2 py-1 border border-gray-600">
            DAILY EXPENSES
          </div>
          <table
            className="w-full border-collapse text-[7px] mb-3"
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
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Date
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Purpose
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Category
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Paid By
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Branch
                </th>
                <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[7px]">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {data.daily && data.daily.length > 0 ? (
                data.daily.map((row: any, idx: number) => (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                    }}
                  >
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.date ? formatDate(row.date) : "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.purpose || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px] capitalize">
                      {row.category || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {typeof row.paidBy === "object"
                        ? row.paidBy?.name || "-"
                        : row.paidBy || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {typeof row.branch === "object"
                        ? row.branch?.name || "-"
                        : row.branch || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[7px]">
                      {(row.amount || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    className="border border-gray-300 px-1 py-0.5 text-gray-500 italic text-center"
                    colSpan={6}
                  >
                    No daily expenses
                  </td>
                </tr>
              )}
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
                  className="border border-gray-600 px-1 py-1 text-right text-[8px]"
                >
                  DAILY SUBTOTAL:
                </td>
                <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[8px]">
                  ₹
                  {(categoryTotals.daily || 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Loan */}
        <div className="mb-4">
          <div className="mb-2 font-bold text-[8px] bg-gray-200 px-2 py-1 border border-gray-600">
            LOAN REPAYMENT EXPENSES
          </div>
          <table
            className="w-full border-collapse text-[7px] mb-3"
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
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Date
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Loan Source/Name
                </th>
                <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[7px]">
                  Repayment Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {data.loan && data.loan.length > 0 ? (
                data.loan.map((row: any, idx: number) => (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                    }}
                  >
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.date ? formatDate(row.date) : "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.loanName || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[7px]">
                      {(row.amount || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    className="border border-gray-300 px-1 py-0.5 text-gray-500 italic text-center"
                    colSpan={3}
                  >
                    No loan repayments
                  </td>
                </tr>
              )}
              <tr
                style={{
                  backgroundColor: "#e5e5e5",
                  borderTop: "2px solid #000",
                  borderBottom: "2px solid #000",
                  fontWeight: "bold",
                }}
              >
                <td
                  colSpan={2}
                  className="border border-gray-600 px-1 py-1 text-right text-[8px]"
                >
                  LOAN SUBTOTAL:
                </td>
                <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[8px]">
                  ₹
                  {(categoryTotals.loan || 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Outsource */}
        <div className="mb-4">
          <div className="mb-2 font-bold text-[8px] bg-gray-200 px-2 py-1 border border-gray-600">
            OUTSOURCE EXPENSES
          </div>
          <table
            className="w-full border-collapse text-[7px] mb-3"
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
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Date
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Type
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Name/Vendor
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Booking
                </th>
                <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[7px]">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {data.outsource && data.outsource.length > 0 ? (
                data.outsource.map((row: any, idx: number) => (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                    }}
                  >
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.date ? formatDate(row.date) : "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.type || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.name || row.vendor || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.booking || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[7px]">
                      {(row.amount || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    className="border border-gray-300 px-1 py-0.5 text-gray-500 italic text-center"
                    colSpan={5}
                  >
                    No outsource expenses
                  </td>
                </tr>
              )}
              <tr
                style={{
                  backgroundColor: "#e5e5e5",
                  borderTop: "2px solid #000",
                  borderBottom: "2px solid #000",
                  fontWeight: "bold",
                }}
              >
                <td
                  colSpan={4}
                  className="border border-gray-600 px-1 py-1 text-right text-[8px]"
                >
                  OUTSOURCE SUBTOTAL:
                </td>
                <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[8px]">
                  ₹
                  {(categoryTotals.outsource || 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Reimbursements */}
        <div className="mb-4">
          <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
            6. Reimbursements (Approved)
          </div>
          <table className="w-full text-xs mb-3">
            <tbody>
              {data.reimbursements && data.reimbursements.length > 0 ? (
                data.reimbursements.map((item: any, idx: number) => (
                  <tr key={idx} className="border-b border-gray-200">
                    <td className="py-1 px-2">{item.staffName || "Staff"}</td>
                    <td className="py-1 px-2">{item.bookingNumber || "-"}</td>
                    <td className="py-1 px-2 text-right">
                      {(item.amount || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="py-1 px-2 text-gray-500 italic" colSpan={3}>
                    No reimbursements
                  </td>
                </tr>
              )}
              <tr className="font-semibold bg-gray-50">
                <td colSpan={2} className="py-1 px-2">
                  Subtotal:
                </td>
                <td className="py-1 px-2 text-right">
                  {(categoryTotals.reimbursements || 0).toLocaleString(
                    "en-IN",
                    { minimumFractionDigits: 2, maximumFractionDigits: 2 },
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Fixed */}
        <div className="mb-4">
          <div className="mb-2 font-bold text-[8px] bg-gray-200 px-2 py-1 border border-gray-600">
            FIXED EXPENSES
          </div>
          <table
            className="w-full border-collapse text-[7px] mb-3"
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
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Expense Name
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Category
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Frequency
                </th>
                <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[7px]">
                  Paid Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {data.fixed && data.fixed.length > 0 ? (
                data.fixed.map((row: any, idx: number) => (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                    }}
                  >
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                      {row.name || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px] capitalize">
                      {row.category || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-[7px] capitalize">
                      {row.frequency || "-"}
                    </td>
                    <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[7px]">
                      {(row.amount || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    className="border border-gray-300 px-1 py-0.5 text-gray-500 italic text-center"
                    colSpan={4}
                  >
                    No fixed expenses
                  </td>
                </tr>
              )}
              <tr
                style={{
                  backgroundColor: "#e5e5e5",
                  borderTop: "2px solid #000",
                  borderBottom: "2px solid #000",
                  fontWeight: "bold",
                }}
              >
                <td
                  colSpan={3}
                  className="border border-gray-600 px-1 py-1 text-right text-[8px]"
                >
                  FIXED SUBTOTAL:
                </td>
                <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[8px]">
                  ₹
                  {(categoryTotals.fixed || 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Reimbursements Section (Approved only) */}
      {data.reimbursements && data.reimbursements.length > 0 && (
        <>
          <div className="mb-2 font-bold text-[8px] bg-gray-200 px-2 py-1 border border-gray-600">
            REIMBURSEMENTS (APPROVED)
          </div>
          <table
            className="w-full border-collapse text-[7px] mb-3"
            style={{ tableLayout: "fixed" }}
          >
            <thead>
              <tr className="bg-gray-300">
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Date
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Staff
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Booking
                </th>
                <th className="border border-gray-600 px-1 py-1 text-left font-bold text-[7px]">
                  Purpose
                </th>
                <th className="border border-gray-600 px-1 py-1 text-right font-bold text-[7px]">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {data.reimbursements.map((row: any, idx: number) => (
                <tr
                  key={idx}
                  style={{
                    backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f9f9f9",
                  }}
                >
                  <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                    {row.date ? formatDate(row.date) : "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                    {row.staffName || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                    {row.bookingNumber || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-[7px]">
                    {row.purpose || "-"}
                  </td>
                  <td className="border border-gray-300 px-1 py-0.5 text-right font-semibold text-[7px]">
                    {(row.amount || 0).toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold bg-gray-50">
                <td
                  colSpan={4}
                  className="border border-gray-600 px-1 py-1 text-right text-[8px]"
                >
                  REIMBURSEMENTS SUBTOTAL:
                </td>
                <td className="border border-gray-600 px-1 py-1 text-right font-bold text-[8px]">
                  ₹
                  {(categoryTotals.reimbursements || 0).toLocaleString(
                    "en-IN",
                    { minimumFractionDigits: 2, maximumFractionDigits: 2 },
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </>
      )}

      <div>
        <table className="w-full border-collapse text-[7px] mb-3">
          <tbody>
            {[
              { label: "Outsource", value: categoryTotals.outsource },
              { label: "Fixed", value: categoryTotals.fixed },
            ].map((item, idx) => (
              <tr
                key={idx}
                className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}
              >
                <td className="border border-gray-300 px-1 py-0.5 font-semibold">
                  {item.label}
                </td>
                <td className="border border-gray-300 px-1 py-0.5 text-right">
                  ₹
                  {item.value.toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Grand Total */}
      <div className="mt-2 bg-gray-800 text-white px-2 py-1 text-center font-bold text-[9px]">
        GRAND TOTAL EXPENSES: ₹
        {grandTotal.toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
      </div>

      {/* Signature Section */}
      <div className="mt-3 text-center text-[7px]">
        <div className="border-t border-gray-800 pt-1">Authorized By</div>
      </div>
    </div>
  );
});

ExpenseStatementPDF.displayName = "ExpenseStatementPDF";

export const BalanceSheetPDF = forwardRef<HTMLDivElement, BalanceSheetPDFProps>(
  ({ data, branch, startDate, endDate }, ref) => {
    const renderAmount = (amount?: number) => {
      if (!amount) return "₹0.00";
      return `₹${amount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    };

    const formatDateDMY = (date?: string | Date) => {
      if (!date) return "-";
      try {
        const d = new Date(date);
        return d.toLocaleDateString("en-IN");
      } catch {
        return "-";
      }
    };

    return (
      <div
        ref={ref}
        className="pdf-landscape bg-white p-6"
        style={{ width: "297mm", height: "210mm" }}
      >
        {/* Header */}
        <div className="flex justify-between items-start mb-6 border-b-2 border-gray-800 pb-4">
          <div className="flex items-start">
            <img
              src={logo}
              alt="Logo"
              crossOrigin="anonymous"
              className="h-20 w-20 mr-4 object-contain"
            />
            <div>
              <div className="font-bold text-2xl">
                Abeer Motion Picture Pvt. Ltd.
              </div>
              <div className="text-sm text-gray-600 mt-1">
                DRB MALL, Mothijheel, Muzaffarpur, Bihar
              </div>
            </div>
          </div>
          <div className="text-right text-sm">
            <div className="font-semibold">
              Printed On: {new Date().toLocaleDateString("en-IN")}
            </div>
            <div className="mt-1">
              Period: {formatDate(startDate)} to {formatDate(endDate)}
            </div>
            {branch && <div className="mt-1">Branch: {branch.name}</div>}
          </div>
        </div>

        <h2 className="text-center text-xl font-bold mb-6 bg-gray-100 p-3 border-2 border-gray-400">
          PROFIT & LOSS STATEMENT
        </h2>

        {/* Two Column Layout */}
        <div className="grid grid-cols-2 gap-4">
          {/* Expenses Column */}
          <div className="border-2 border-gray-600 flex flex-col">
            <div className="bg-red-100 border-b-2 border-gray-600 p-2">
              <h3 className="font-bold text-center text-red-800">EXPENSES</h3>
            </div>

            <div className="p-3 flex-grow">
              {/* Inventory */}
              <div className="mb-4">
                <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                  1. Inventory Purchases
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {data.expense.categories.inventory.length > 0 ? (
                      data.expense.categories.inventory.map(
                        (item: any, idx: number) => (
                          <tr key={idx} className="border-b border-gray-200">
                            <td className="py-1 px-2">{item.name || "Item"}</td>
                            <td className="py-1 px-2 text-right">
                              {renderAmount(item.total)}
                            </td>
                          </tr>
                        ),
                      )
                    ) : (
                      <tr>
                        <td
                          className="py-1 px-2 text-gray-500 italic"
                          colSpan={2}
                        >
                          No inventory purchases
                        </td>
                      </tr>
                    )}
                    <tr className="font-semibold bg-gray-50">
                      <td className="py-1 px-2">Subtotal:</td>
                      <td className="py-1 px-2 text-right">
                        {renderAmount(
                          data.expense.categories.inventory.reduce(
                            (s: number, i: any) => s + (i.total || 0),
                            0,
                          ),
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Salary */}
              <div className="mb-4">
                <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                  2. Salary Expenses
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {data.expense.categories.salary.length > 0 ? (
                      data.expense.categories.salary.map(
                        (item: any, idx: number) => (
                          <tr key={idx} className="border-b border-gray-200">
                            <td className="py-1 px-2">
                              {item.staffName || "Staff"}
                            </td>
                            <td className="py-1 px-2 text-right">
                              {renderAmount(item.amount)}
                            </td>
                          </tr>
                        ),
                      )
                    ) : (
                      <tr>
                        <td
                          className="py-1 px-2 text-gray-500 italic"
                          colSpan={2}
                        >
                          No salary expenses
                        </td>
                      </tr>
                    )}
                    <tr className="font-semibold bg-gray-50">
                      <td className="py-1 px-2">Subtotal:</td>
                      <td className="py-1 px-2 text-right">
                        {renderAmount(
                          data.expense.categories.salary.reduce(
                            (s: number, i: any) => s + (i.amount || 0),
                            0,
                          ),
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Daily */}
              <div className="mb-4">
                <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                  3. Daily Expenses
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {data.expense.categories.daily.length > 0 ? (
                      data.expense.categories.daily.map(
                        (item: any, idx: number) => (
                          <tr key={idx} className="border-b border-gray-200">
                            <td className="py-1 px-2">
                              {item.purpose || "Expense"}
                            </td>
                            <td className="py-1 px-2 text-right">
                              {renderAmount(item.amount)}
                            </td>
                          </tr>
                        ),
                      )
                    ) : (
                      <tr>
                        <td
                          className="py-1 px-2 text-gray-500 italic"
                          colSpan={2}
                        >
                          No daily expenses
                        </td>
                      </tr>
                    )}
                    <tr className="font-semibold bg-gray-50">
                      <td className="py-1 px-2">Subtotal:</td>
                      <td className="py-1 px-2 text-right">
                        {renderAmount(
                          data.expense.categories.daily.reduce(
                            (s: number, i: any) => s + (i.amount || 0),
                            0,
                          ),
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Loan */}
              <div className="mb-4">
                <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                  4. Loan Repayments
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {data.expense.categories.loan.length > 0 ? (
                      data.expense.categories.loan.map(
                        (item: any, idx: number) => (
                          <tr key={idx} className="border-b border-gray-200">
                            <td className="py-1 px-2">
                              {item.loanName || "Loan"}
                            </td>
                            <td className="py-1 px-2 text-right">
                              {renderAmount(item.amount)}
                            </td>
                          </tr>
                        ),
                      )
                    ) : (
                      <tr>
                        <td
                          className="py-1 px-2 text-gray-500 italic"
                          colSpan={2}
                        >
                          No loan repayments
                        </td>
                      </tr>
                    )}
                    <tr className="font-semibold bg-gray-50">
                      <td className="py-1 px-2">Subtotal:</td>
                      <td className="py-1 px-2 text-right">
                        {renderAmount(
                          data.expense.categories.loan.reduce(
                            (s: number, i: any) => s + (i.amount || 0),
                            0,
                          ),
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Outsource */}
              <div className="mb-4">
                <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                  5. Outsource Expenses
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {data.expense.categories.outsource.length > 0 ? (
                      data.expense.categories.outsource.map(
                        (item: any, idx: number) => (
                          <tr key={idx} className="border-b border-gray-200">
                            <td className="py-1 px-2">
                              {item.type} - {item.name || "Vendor"}
                            </td>
                            <td className="py-1 px-2 text-right">
                              {renderAmount(item.amount)}
                            </td>
                          </tr>
                        ),
                      )
                    ) : (
                      <tr>
                        <td
                          className="py-1 px-2 text-gray-500 italic"
                          colSpan={2}
                        >
                          No outsource expenses
                        </td>
                      </tr>
                    )}
                    <tr className="font-semibold bg-gray-50">
                      <td className="py-1 px-2">Subtotal:</td>
                      <td className="py-1 px-2 text-right">
                        {renderAmount(
                          data.expense.categories.outsource.reduce(
                            (s: number, i: any) => s + (i.amount || 0),
                            0,
                          ),
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Reimbursements */}
              <div className="mb-4">
                <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                  6. Reimbursements (Approved)
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {data.expense.categories.reimbursements &&
                    data.expense.categories.reimbursements.length > 0 ? (
                      data.expense.categories.reimbursements.map(
                        (item: any, idx: number) => (
                          <tr key={idx} className="border-b border-gray-200">
                            <td className="py-1 px-2">
                              {item.staffName || "Staff"}
                            </td>
                            <td className="py-1 px-2">
                              {item.bookingNumber || "-"}
                            </td>
                            <td className="py-1 px-2 text-right">
                              {renderAmount(item.amount)}
                            </td>
                          </tr>
                        ),
                      )
                    ) : (
                      <tr>
                        <td
                          className="py-1 px-2 text-gray-500 italic"
                          colSpan={3}
                        >
                          No reimbursements
                        </td>
                      </tr>
                    )}
                    <tr className="font-semibold bg-gray-50">
                      <td colSpan={2} className="py-1 px-2">
                        Subtotal:
                      </td>
                      <td className="py-1 px-2 text-right">
                        {renderAmount(
                          (data.expense.categories.reimbursements || []).reduce(
                            (s: number, i: any) => s + (i.amount || 0),
                            0,
                          ),
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Fixed */}
              <div className="mb-4">
                <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                  6. Fixed Expenses
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {data.expense.categories.fixed.length > 0 ? (
                      data.expense.categories.fixed.map(
                        (item: any, idx: number) => (
                          <tr key={idx} className="border-b border-gray-200">
                            <td className="py-1 px-2">
                              {item.name || "Fixed Expense"}
                            </td>
                            <td className="py-1 px-2 text-right">
                              {renderAmount(item.amount)}
                            </td>
                          </tr>
                        ),
                      )
                    ) : (
                      <tr>
                        <td
                          className="py-1 px-2 text-gray-500 italic"
                          colSpan={2}
                        >
                          No fixed expenses
                        </td>
                      </tr>
                    )}
                    <tr className="font-semibold bg-gray-50">
                      <td className="py-1 px-2">Subtotal:</td>
                      <td className="py-1 px-2 text-right">
                        {renderAmount(
                          data.expense.categories.fixed.reduce(
                            (s: number, i: any) => s + (i.amount || 0),
                            0,
                          ),
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Net Profit Indicator */}
              {data.netProfitLoss > 0 && (
                <div className="mb-2">
                  <div className="font-bold text-sm bg-green-100 p-2 border border-green-400 text-green-800">
                    Net Profit
                  </div>
                  <table className="w-full text-xs">
                    <tbody>
                      <tr className="font-bold bg-green-50">
                        <td className="py-2 px-2">Profit for the period</td>
                        <td className="py-2 px-2 text-right text-green-700">
                          {renderAmount(data.netProfitLoss)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Expenses Total */}
            <div className="bg-red-200 border-t-2 border-gray-600 p-3 mt-auto">
              <div className="flex justify-between font-bold text-sm">
                <span>TOTAL:</span>
                <span className="text-red-800">
                  {renderAmount(
                    data.expense.total +
                      (data.netProfitLoss > 0 ? data.netProfitLoss : 0),
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Income Column */}
          <div className="border-2 border-gray-600 flex flex-col">
            <div className="bg-green-100 border-b-2 border-gray-600 p-2">
              <h3 className="font-bold text-center text-green-800">INCOME</h3>
            </div>

            <div className="p-3 flex-grow">
              <div className="mb-4">
                <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                  Revenue from Operations
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {data.income.details.length > 0 ? (
                      data.income.details.map((item: any, idx: number) => (
                        <tr key={idx} className="border-b border-gray-200">
                          <td className="py-1 px-2">
                            <div>{item.clientName || "Client"}</div>
                            <div className="text-[10px] text-gray-500">
                              {item.receiptNumber
                                ? `Receipt: ${item.receiptNumber}`
                                : ""}
                              {item.date
                                ? ` | ${formatDateDMY(item.date)}`
                                : ""}
                            </div>
                          </td>
                          <td className="py-1 px-2 text-right">
                            {renderAmount(item.amount)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          className="py-1 px-2 text-gray-500 italic"
                          colSpan={2}
                        >
                          No income received
                        </td>
                      </tr>
                    )}
                    <tr className="font-semibold bg-gray-50">
                      <td className="py-1 px-2">Subtotal:</td>
                      <td className="py-1 px-2 text-right">
                        {renderAmount(data.income.total)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Net Loss Indicator */}
              {data.netProfitLoss < 0 && (
                <div className="mb-2">
                  <div className="font-bold text-sm bg-red-100 p-2 border border-red-400 text-red-800">
                    Net Loss
                  </div>
                  <table className="w-full text-xs">
                    <tbody>
                      <tr className="font-bold bg-red-50">
                        <td className="py-2 px-2">Loss for the period</td>
                        <td className="py-2 px-2 text-right text-red-700">
                          {renderAmount(Math.abs(data.netProfitLoss))}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Income Total */}
            <div className="bg-green-200 border-t-2 border-gray-600 p-3 mt-auto">
              <div className="flex justify-between font-bold text-sm">
                <span>TOTAL:</span>
                <span className="text-green-800">
                  {renderAmount(
                    data.income.total +
                      (data.netProfitLoss < 0
                        ? Math.abs(data.netProfitLoss)
                        : 0),
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Net Profit/Loss Summary */}
        <div
          className={`mt-6 p-4 border-2 ${
            data.netProfitLoss >= 0
              ? "bg-green-50 border-green-500"
              : "bg-red-50 border-red-500"
          }`}
        >
          <div className="text-center">
            <div className="text-sm font-semibold mb-2">
              {data.netProfitLoss >= 0 ? "NET PROFIT" : "NET LOSS"}
            </div>
            <div
              className={`text-3xl font-bold ${
                data.netProfitLoss >= 0 ? "text-green-700" : "text-red-700"
              }`}
            >
              ₹
              {Math.abs(data.netProfitLoss).toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="text-xs text-gray-600 mt-2">
              Total Income: {renderAmount(data.income.total)} | Total Expenses:{" "}
              {renderAmount(data.expense.total)}
            </div>
          </div>
        </div>

        {/* Signature Section */}
        <div className="mt-12 text-right">
          <div className="inline-block">
            <div className="border-t-2 border-gray-800 pt-2 px-8">
              <p className="text-sm font-semibold">Authorized Signatory</p>
            </div>
          </div>
        </div>
      </div>
    );
  },
);

BalanceSheetPDF.displayName = "BalanceSheetPDF";

export const DuesStatementPDF = forwardRef<
  HTMLDivElement,
  DuesStatementPDFProps
>(({ data, branch, startDate, endDate, rowsPerPage = 12 }, ref) => {
  const renderAmount = (amount?: number) => {
    if (!amount) return "₹0.00";
    return `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDateDMY = (date?: string | Date) => {
    if (!date) return "-";
    try {
      const d = new Date(date);
      return d.toLocaleDateString("en-IN");
    } catch {
      return "-";
    }
  };

  // Paginate dues into pages of `rowsPerPage` rows
  const pages: DuesStatement[][] = [];
  for (let i = 0; i < data.length; i += rowsPerPage) {
    pages.push(data.slice(i, i + rowsPerPage));
  }
  if (pages.length === 0) pages.push([]);

  // Render portrait A4 by default for dues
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
            <div className="flex items-start">
            </div>
            <div className="text-right text-xs">
              <div className="font-semibold">
                Printed: {formatDate(new Date().toISOString())}
              </div>
              <div className="mt-1">
                Statement Period: {formatDate(startDate)} to {formatDate(endDate)}
              </div>
              {branch && <div className="mt-1">Branch: {branch.name}</div>}
            </div>
          </div>

          <h2 className="text-center text-lg font-bold mb-4 mt-10">Dues Statement</h2>

          <div className="overflow-x-auto">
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
                    const globalIndex = pageIndex * rowsPerPage + idx;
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

              {/* Totals only on last page */}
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

          {/* Totals only on last page */}
          {pageIndex === pages.length - 1 && data.length > 0 && (
            <div className="mt-6 p-4 border-2 bg-red-50 border-red-500">
              <div className="text-center">
                <div className="text-xs font-semibold mb-2">TOTAL OUTSTANDING DUES</div>
                <div className="text-xl font-bold text-red-700">
                  ₹
                  {data
                    .reduce((sum, row) => sum + (row.totalDuesAmount || 0), 0)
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
          )}

          {/* Authorized Signatory on every page (smaller spacing for intermediate pages) */}
          {data.length > 0 && (
            <div className={pageIndex === pages.length - 1 ? "mt-20 text-right" : "mt-20 text-right"}>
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
