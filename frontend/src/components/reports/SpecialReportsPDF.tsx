import { forwardRef, useEffect, useState } from "react";
import logo from "../../../src/images/logo.png";
import { dailyExpensesAPI } from "../../services/api";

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
};

type TaskStatementProps = {
  tasks: Task[];
  branch?: Branch;
  startDate?: string;
  endDate?: string;
  orientation?: "portrait" | "landscape";
};

type PendingWorkProps = {
  pendingTasks: PendingTask[];
  branch?: Branch;
  startDate?: string;
  endDate?: string;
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
@media print {
  @page { size: A4 portrait; margin: 10mm; }
  html, body { height: 100%; }
  .pdf-page { width: 210mm; min-height: 297mm; box-sizing: border-box; }
  .pdf-page * { -webkit-print-color-adjust: exact; }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
  .avoid-break { page-break-inside: avoid; }
  td, th { vertical-align: middle !important; }
}
@media screen {
  .pdf-page { box-shadow: none; }
}
`;

const formatTime = (timeInput?: any) => {
  if (!timeInput) return "-";

  let t: any = timeInput;
  if (typeof timeInput === "object") {
    if (timeInput.start) t = timeInput.start;
    else if (timeInput.time) t = timeInput.time;
    else return "-";
  }

  if (!t) return "-";

  try {
    if (
      typeof t === "string" &&
      (t.includes("T") || /[Z\+\-]\d{2}:?\d{2}$/.test(t))
    ) {
      const d = new Date(t);
      if (!isNaN(d.getTime()))
        return d.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });
    }

    if (typeof t === "string" && /^\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t)) {
      const parts = t.split(":");
      let hour = parseInt(parts[0], 10) || 0;
      const minute = parts[1] || "00";
      const ampm = hour >= 12 ? "PM" : "AM";
      hour = hour % 12 === 0 ? 12 : hour % 12;
      return `${hour.toString().padStart(2, "0")}:${minute}${
        ampm ? " " + ampm : ""
      }`;
    }

    const d2 = new Date(t);
    if (!isNaN(d2.getTime()))
      return d2.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
  } catch (e) {}

  return String(t);
};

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
  ({ loans = [], branch, startDate, endDate }, ref) => {
    const totalLoanAmount = loans.reduce((s, l) => s + (l.amount || 0), 0);
    const totalInterest = loans.reduce(
      (s, l) => s + ((l.interestRate || 0) * (l.amount || 0)) / 100,
      0,
    );
    const totalOutstanding = loans.reduce(
      (s, l) => s + (l.remainingAmount || 0),
      0,
    );

    return (
      <div
        ref={ref}
        className="bg-white p-6 pdf-page"
        style={{ width: "210mm", minHeight: "297mm", fontSize: "10px" }}
      >
        <style dangerouslySetInnerHTML={{ __html: pageStyles }} />
        <div className="flex justify-between items-start mb-2">
          <div className="flex items-start">
            <img
              src={logo}
              alt="Company Logo"
              className="h-20 w-20 mr-3 object-contain"
            />
            <div style={{ lineHeight: 1 }}>
              <div className="font-bold text-[12px]">
                Abeer Motion Picture Pvt. Ltd.
              </div>
              <div className="text-[9px]">
                DRB MALL, Mothijheel, Muzaffarpur, Bihar
              </div>
            </div>
          </div>
          <div className="text-right text-[10px]">
            <div className="font-semibold">
              Prepared On: {formatDate(new Date().toISOString())}
            </div>
            <div>
              Statement Period: {formatDate(startDate)} to {formatDate(endDate)}
            </div>
            {branch && <div>Branch: {branch.name}</div>}
          </div>
        </div>

        <h2 className="text-center text-lg font-bold mb-4">Total Loan</h2>

        <div className="w-full mb-8">
          <table className="w-full border-collapse">
            <tbody>
              {loans.map((loan) => {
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
                  <tr key={loan._id} className="avoid-break">
                    <td className="pb-6 border-0">
                      <div className="border border-gray-400 p-3">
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
                              <td className="text-xs">
                                {loan.interestRate || 0}%
                              </td>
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
                                    (sum: number, p: any) =>
                                      sum + (p.amount || 0),
                                    0,
                                  );
                                const remainingAfterPayment =
                                  (loan.amount || 0) - totalPaidSoFar;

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
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <table className="w-full border-collapse border border-gray-400">
          <tfoot>
            <tr className="font-bold bg-gray-50">
              <td colSpan={2} className="border border-gray-400 p-2 text-sm">
                Total Loan Amount {totalLoanAmount.toLocaleString("en-IN")}/-
              </td>
              <td colSpan={3} className="border border-gray-400 p-2 text-sm">
                Total Interest Amount:{" "}
                {totalInterest.toLocaleString("en-IN", {
                  maximumFractionDigits: 0,
                })}
                /-
              </td>
              <td colSpan={2} className="border border-gray-400 p-2 text-sm">
                Total Paid Amount:{" "}
                {loans
                  .reduce(
                    (sum, l) =>
                      sum + ((l.amount || 0) - (l.remainingAmount || 0)),
                    0,
                  )
                  .toLocaleString("en-IN", {
                    maximumFractionDigits: 0,
                  })}
                /-
              </td>
              <td colSpan={2} className="border border-gray-400 p-2 text-sm">
                Total Outstanding Amount:{" "}
                {totalOutstanding.toLocaleString("en-IN")}/-
              </td>
            </tr>
          </tfoot>
        </table>

        <div className="absolute bottom-8 right-8 text-right">
          <p className="text-sm italic">Authorized Signature</p>
        </div>
      </div>
    );
  },
);

LoanStatementPDF.displayName = "LoanStatementPDF";

export const TaskStatementPDF = forwardRef<HTMLDivElement, TaskStatementProps>(
  (
    { tasks = [], branch, startDate, endDate, orientation = "landscape" },
    ref,
  ) => {
    const isLandscape = orientation === "landscape";
    const width = isLandscape ? "297mm" : "210mm";
    const minHeight = isLandscape ? "210mm" : "297mm";

    const localPageStyles = `${pageStyles}\n@media print { @page { size: A4 ${
      isLandscape ? "landscape" : "portrait"
    }; margin: 6mm 8mm 8mm 8mm; } } .task-pdf *{font-size:9px;} tr.avoid-break{page-break-inside:avoid;}`;

    return (
      <div
        ref={ref}
        className={`bg-white p-3 pdf-page ${
          isLandscape ? "pdf-landscape" : ""
        } task-pdf`}
        style={{ width, minHeight, fontSize: "9px" }}
      >
        <style dangerouslySetInnerHTML={{ __html: localPageStyles }} />
        <div className="flex justify-between items-start mb-4 border-b pb-3">
          <div className="flex items-center">
            <img
              src={logo}
              alt="Company Logo"
              className="h-24 w-24 mr-3 object-contain"
            />
          </div>
          <div className="text-right text-xs">
            <p className="font-semibold">
              Prepared On: {formatDate(new Date().toISOString())}
            </p>
            <p>
              Statement Period: {formatDate(startDate)} to {formatDate(endDate)}
            </p>
            {branch && <p>Branch: {branch.name}</p>}
          </div>
        </div>

        <h2 className="text-base font-bold text-center mb-3">Task Statement</h2>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-gray-400 text-[9px]">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-gray-400 p-1.5">Date</th>
                <th className="border border-gray-400 p-1.5">Booking No</th>
                <th className="border border-gray-400 p-1.5">Client</th>

                <th className="border border-gray-400 p-1.5">Service & Type</th>
                <th className="border border-gray-400 p-1.5">
                  Venue & Address
                </th>
                <th className="border border-gray-400 p-1.5">Time</th>
                <th className="border border-gray-400 p-1.5">Internal Staff</th>
                <th className="border border-gray-400 p-1.5">
                  Internal Inventory
                </th>
                <th className="border border-gray-400 p-1.5">
                  Professional Staff
                </th>

                <th className="border border-gray-400 p-1.5">Rent Inventory</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => {
                const venue = task.venue || task.functionDetails?.venue || {};
                const timeStart =
                  task.time?.start || task.functionDetails?.time?.start || "–";
                const timeEnd =
                  task.time?.end || task.functionDetails?.time?.end || "–";
                const serviceType = Array.isArray(task.serviceType)
                  ? task.serviceType.join(", ")
                  : "–";

                const internalStaff =
                  task.assignedStaff
                    ?.filter((s: any) => s && typeof s === "object" && s.name)
                    .map((s: any) => s.name)
                    .join(", ") || "–";
                const outsourceStaff =
                  task.outsourceStaff
                    ?.filter((s: any) => s && s.name)
                    .map((s: any) => s.name)
                    .join(", ") || "–";

                const internalInventory =
                  task.inventorySelection
                    ?.filter((i: any) => i && typeof i === "object" && i.name)
                    .map((i: any) => i.name)
                    .join(", ") || "–";
                const outsourceInventory =
                  task.outsourceEquipment
                    ?.filter((e: any) => e && e.name)
                    .map((e: any) => e.name)
                    .join(", ") || "–";

                return (
                  <tr key={task._id} className="avoid-break">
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
                      <div className="font-medium">{venue.name || "–"}</div>
                      {venue.address && (
                        <div className="text-gray-600">{venue.address}</div>
                      )}
                    </td>
                    <td className="border border-gray-400 p-1.5 whitespace-nowrap">
                      {timeStart} - {timeEnd}
                    </td>

                    <td className="border border-gray-400 p-1.5">
                      {internalStaff}
                    </td>

                    <td className="border border-gray-400 p-1.5">
                      {internalInventory}
                    </td>
                    <td className="border border-gray-400 p-1.5">
                      {outsourceStaff}
                    </td>
                    <td className="border border-gray-400 p-1.5">
                      {outsourceInventory}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-18 text-right">
          <p className="text-xs italic">Chairman</p>
        </div>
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
        style={{ width: "210mm", minHeight: "297mm" }}
      >
        <style dangerouslySetInnerHTML={{ __html: pageStyles }} />
        <div className="flex justify-between items-start mb-4 border-b pb-3">
          <div className="flex items-center">
            <img
              src={logo}
              alt="Company Logo"
              className="h-12 w-12 mr-3 object-contain"
            />
          </div>
          <div className="text-right text-xs">
            <p className="font-semibold">
              Prepared On: {formatDate(new Date().toISOString())}
            </p>
            <p>
              Statement Period: {formatDate(startDate)} to {formatDate(endDate)}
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
>(({ data, branch, startDate, endDate, orientation = "landscape" }, ref) => {
  const isLandscape = orientation === "landscape";
  const width = isLandscape ? "297mm" : "210mm";
  const minHeight = isLandscape ? "210mm" : "297mm";

  const localPageStyles = `${pageStyles}\n@media print { @page { size: A4 ${
    isLandscape ? "landscape" : ""
  }; margin: 6mm 8mm 8mm 8mm; } }`;

  const salaryType =
    data?.staff?.staffType || data?.staff?.salaryType || "Per Day";
  const isPerTask = salaryType.toLowerCase().includes("task");
  const isPerDay = salaryType.toLowerCase().includes("day");
  const isMonthly = salaryType.toLowerCase().includes("month");

  // Calculate ledger transactions
  const ledgerTransactions: any[] = [];
  let openingBalance = 0;

  // Process advances as Credit (staff owes to company)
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

    // Add repayments as Debit (staff pays back)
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
  });

  // Process salary transactions
  if (isPerTask && Array.isArray(data?.tasks)) {
    const staffSalaryPerTask =
      data?.staff?.salary ||
      data?.staff?.perTaskSalary ||
      data?.staff?.salaryPerTask ||
      0;

    data.tasks.forEach((task: any) => {
      const taskDate = task.scheduledDate || task.date;
      const salaryAmount = task.salaryPaid || staffSalaryPerTask;

      // Debit entry for salary earned
      ledgerTransactions.push({
        date: taskDate,
        particulars: `${task.title || task.bookingService || "Service"} - ${task.booking?.bookingId || task.bookingNumber || ""}`,
        voucherType: "Salary",
        voucherNo: task.booking?.bookingId || task.bookingNumber || "-",
        debit: salaryAmount,
        credit: 0,
        type: "salary_earned",
        serviceType: Array.isArray(task.serviceType)
          ? task.serviceType.join(", ")
          : "-",
      });

      // Credit entry when salary is paid
      if (task.paymentStatus === "paid" && task.paymentDate) {
        ledgerTransactions.push({
          date: task.paymentDate,
          particulars: `Salary Payment - ${task.booking?.bookingId || task.bookingNumber || ""}`,
          voucherType: "Payment",
          voucherNo: task.booking?.bookingId || task.bookingNumber || "-",
          debit: 0,
          credit: salaryAmount,
          type: "salary_paid",
        });
      }
    });
  } else if ((isPerDay || isMonthly) && Array.isArray(data?.attendance)) {
    data.attendance.forEach((att: any) => {
      const attDate = att.date;
      const salaryAmount = att.salaryPaid || data?.staff?.salary || 0;

      // Debit entry for attendance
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

        // Credit entry when salary is paid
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

  // Sort transactions by date
  ledgerTransactions.sort((a, b) => {
    const dateA = new Date(a.date || "1900-01-01").getTime();
    const dateB = new Date(b.date || "1900-01-01").getTime();
    return dateA - dateB;
  });

  // Calculate running balance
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
      className={`bg-white p-3 pdf-page ${
        isLandscape ? "pdf-landscape" : ""
      } staff-pdf`}
      style={{ width, minHeight, fontSize: "10px" }}
    >
      <style dangerouslySetInnerHTML={{ __html: localPageStyles }} />
      <div className="flex justify-between items-start mb-6 border-b-2 border-gray-800 pb-3">
        <div className="flex items-center">
          <img src={logo} alt="Company Logo" className="h-16 w-16 mr-4" />
          <div>
            <h1 className="text-2xl font-bold">Staff Ledger</h1>
            <p className="text-xs text-gray-600 mt-1">Account Statement</p>
          </div>
        </div>
        <div className="text-right text-xs">
          <p className="font-semibold">
            Printed: {formatDate(new Date().toISOString())}
          </p>
          <p className="mt-1">
            Period: {formatDate(startDate)} to {formatDate(endDate)}
          </p>
          {branch && <p className="mt-1">Branch: {branch.name}</p>}
        </div>
      </div>

      <div className="mb-4 bg-gray-50 border border-gray-300 p-3">
        <div className="grid grid-cols-3 gap-x-8 text-xs">
          <div>
            <p className="text-gray-600">Employee ID</p>
            <p className="font-semibold">
              {data?.staff?.employeeId || data?.staff?._id?.slice(-6)}
            </p>
          </div>
          <div>
            <p className="text-gray-600">Name</p>
            <p className="font-semibold">{data?.staff?.name}</p>
          </div>
          <div>
            <p className="text-gray-600">Department</p>
            <p className="font-semibold">
              {data?.staff?.department || "Camera"}
            </p>
          </div>
          <div className="mt-2">
            <p className="text-gray-600">Designation</p>
            <p className="font-semibold">{data?.staff?.designation}</p>
          </div>
          <div className="mt-2">
            <p className="text-gray-600">Salary Type</p>
            <p className="font-semibold">
              {isPerTask
                ? "Per Task"
                : isPerDay
                  ? "Per Day"
                  : isMonthly
                    ? "Monthly"
                    : salaryType}
            </p>
          </div>
          <div className="mt-2">
            <p className="text-gray-600">Rate</p>
            <p className="font-semibold">
              ₹
              {(
                data?.staff?.salary ||
                data?.staff?.perTaskSalary ||
                data?.staff?.salaryPerTask ||
                0
              ).toLocaleString("en-IN")}
            </p>
          </div>
        </div>
      </div>

      {/* Tally-Style Ledger Table */}
      <div className="mb-6">
        <h3 className="text-sm font-bold mb-3 text-center bg-gray-200 p-2 border border-gray-400">
          LEDGER ACCOUNT
        </h3>

        <table className="w-full border-collapse border-2 border-gray-600 text-xs">
          <thead>
            <tr className="bg-gray-300">
              <th className="border border-gray-600 p-2 text-left w-20">Date</th>
              <th className="border border-gray-600 p-2 text-left">Particulars</th>
              <th className="border border-gray-600 p-2 text-center w-20">Vch Type</th>
              <th className="border border-gray-600 p-2 text-center w-20">Vch No.</th>
              <th className="border border-gray-600 p-2 text-right w-24">Debit (₹)</th>
              <th className="border border-gray-600 p-2 text-right w-24">Credit (₹)</th>
              <th className="border border-gray-600 p-2 text-right w-28">Balance (₹)</th>
            </tr>
          </thead>
          <tbody>
            {/* Opening Balance Row */}
            <tr className="bg-blue-50 font-semibold">
              <td className="border border-gray-600 p-2" colSpan={4}>
                Opening Balance
              </td>
              <td className="border border-gray-600 p-2 text-right">
                {openingBalance > 0 ? openingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
              </td>
              <td className="border border-gray-600 p-2 text-right">
                {openingBalance < 0 ? Math.abs(openingBalance).toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
              </td>
              <td className="border border-gray-600 p-2 text-right font-bold">
                {openingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </td>
            </tr>

            {/* Transaction Rows */}
            {ledgerWithBalance.length > 0 ? (
              ledgerWithBalance.map((txn, idx) => (
                <tr key={idx} className={txn.type === "advance" ? "bg-red-50" : txn.type === "repayment" ? "bg-green-50" : ""}>
                  <td className="border border-gray-600 p-2">
                    {formatDate(txn.date)}
                  </td>
                  <td className="border border-gray-600 p-2">
                    {txn.particulars}
                    {txn.serviceType && (
                      <div className="text-[10px] text-gray-600 mt-0.5">
                        [{txn.serviceType}]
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
                    {txn.debit > 0 ? txn.debit.toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                  </td>
                  <td className="border border-gray-600 p-2 text-right">
                    {txn.credit > 0 ? txn.credit.toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                  </td>
                  <td className={`border border-gray-600 p-2 text-right font-semibold ${txn.balance < 0 ? "text-red-700" : "text-green-700"}`}>
                    {txn.balance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="border border-gray-600 p-4 text-center text-gray-500">
                  No transactions found for the selected period
                </td>
              </tr>
            )}

            {/* Closing Balance Row */}
            {ledgerWithBalance.length > 0 && (
              <tr className="bg-blue-100 font-bold text-sm">
                <td className="border-2 border-gray-800 p-2" colSpan={4}>
                  Closing Balance
                </td>
                <td className="border-2 border-gray-800 p-2 text-right">
                  {closingBalance > 0 ? closingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                </td>
                <td className="border-2 border-gray-800 p-2 text-right">
                  {closingBalance < 0 ? Math.abs(closingBalance).toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                </td>
                <td className={`border-2 border-gray-800 p-2 text-right ${closingBalance < 0 ? "text-red-700" : "text-green-700"}`}>
                  {closingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </td>
              </tr>
            )}

            {/* Total Row */}
            {ledgerWithBalance.length > 0 && (
              <tr className="bg-gray-700 text-white font-bold">
                <td className="border-2 border-gray-900 p-2" colSpan={4}>
                  TOTAL
                </td>
                <td className="border-2 border-gray-900 p-2 text-right">
                  {totalDebit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </td>
                <td className="border-2 border-gray-900 p-2 text-right">
                  {totalCredit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </td>
                <td className="border-2 border-gray-900 p-2 text-right">
                  -
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Summary Section */}
      {ledgerWithBalance.length > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-4">
          <div className="border-2 border-gray-400 p-3 bg-gray-50">
            <h4 className="text-xs font-bold mb-2 border-b border-gray-400 pb-1">ACCOUNT SUMMARY</h4>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span>Total Salary Earned:</span>
                <span className="font-semibold">₹{ledgerTransactions.filter(t => t.type === "salary_earned").reduce((s, t) => s + t.debit, 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between">
                <span>Total Salary Paid:</span>
                <span className="font-semibold text-green-700">₹{ledgerTransactions.filter(t => t.type === "salary_paid").reduce((s, t) => s + t.credit, 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between">
                <span>Salary Pending:</span>
                <span className="font-semibold text-orange-700">
                  ₹{(ledgerTransactions.filter(t => t.type === "salary_earned").reduce((s, t) => s + t.debit, 0) - ledgerTransactions.filter(t => t.type === "salary_paid").reduce((s, t) => s + t.credit, 0)).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          <div className="border-2 border-gray-400 p-3 bg-gray-50">
            <h4 className="text-xs font-bold mb-2 border-b border-gray-400 pb-1">ADVANCE SUMMARY</h4>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span>Total Advance Taken:</span>
                <span className="font-semibold text-red-700">₹{ledgerTransactions.filter(t => t.type === "advance").reduce((s, t) => s + t.credit, 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between">
                <span>Total Advance Repaid:</span>
                <span className="font-semibold text-green-700">₹{ledgerTransactions.filter(t => t.type === "repayment").reduce((s, t) => s + t.debit, 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between">
                <span>Advance Balance:</span>
                <span className="font-semibold text-orange-700">
                  ₹{(ledgerTransactions.filter(t => t.type === "advance").reduce((s, t) => s + t.credit, 0) - ledgerTransactions.filter(t => t.type === "repayment").reduce((s, t) => s + t.debit, 0)).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Net Amount Due */}
      {ledgerWithBalance.length > 0 && (
        <div className="mb-6 border-2 border-blue-600 bg-blue-50 p-4">
          <div className="flex justify-between items-center">
            <span className="text-sm font-bold">NET AMOUNT {closingBalance >= 0 ? "RECEIVABLE" : "PAYABLE"}:</span>
            <span className={`text-xl font-bold ${closingBalance >= 0 ? "text-green-700" : "text-red-700"}`}>
              ₹{Math.abs(closingBalance).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </span>
          </div>
          <p className="text-xs text-gray-600 mt-2">
            {closingBalance >= 0 
              ? "Amount to be paid to staff member" 
              : "Amount staff member owes to company (advance balance)"}
          </p>
        </div>
      )}

      {/* Legend */}
      <div className="mb-6 text-[10px] bg-gray-100 p-2 border border-gray-300">
        <p className="font-semibold mb-1">Legend:</p>
        <div className="grid grid-cols-3 gap-2">
          <div><span className="font-semibold">Debit:</span> Salary earned, Advance repayment</div>
          <div><span className="font-semibold">Credit:</span> Salary paid, Advance taken</div>
          <div><span className="font-semibold">Balance:</span> <span className="text-green-700">Positive</span> = Receivable, <span className="text-red-700">Negative</span> = Payable</div>
        </div>
      </div>

      <div className="mt-8 border-t-2 border-gray-400 pt-12">
        <div className="flex justify-between items-end">
          <div className="text-center" style={{ width: "45%" }}>
            <div className="border-t-2 border-gray-800 mb-1" style={{ height: "1px" }}></div>
            <p className="text-xs font-semibold mt-2">Authorized Signatory</p>
            <p className="text-[10px] text-gray-600">Company Representative</p>
          </div>
          <div className="text-center" style={{ width: "45%" }}>
            <div className="border-t-2 border-gray-800 mb-1" style={{ height: "1px" }}></div>
            <p className="text-xs font-semibold mt-2">{data?.staff?.name || "Staff Member"}</p>
            <p className="text-[10px] text-gray-600">Staff Signature</p>
          </div>
        </div>
      </div>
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
    const [clientExpenses, setClientExpenses] = useState<any[]>([]);

    useEffect(() => {
      const loadClientExpenses = async () => {
        if (!client) return setClientExpenses([]);
        try {
          const res = await dailyExpensesAPI.getExpenses({
            branch: branch?._id || undefined,
            startDate,
            endDate,
          });
          const list = Array.isArray(res) ? res : res?.data || res || [];
          const filtered = (list || []).filter(
            (exp: any) =>
              String(exp.client?._id || exp.client || "") ===
              String(client._id || client || ""),
          );
          const rows = filtered.map((exp: any) => ({
            date: exp.date
              ? new Date(exp.date).toISOString().split("T")[0]
              : "",
            purpose: exp.purpose || exp.description || "",
            category: exp.category || "",
            amount: exp.amount || 0,
            paymentMethod: exp.paymentMethod || "",
            notes: exp.notes || "",
          }));
          setClientExpenses(rows);
        } catch (e) {
          setClientExpenses([]);
        }
      };
      loadClientExpenses();
    }, [client, branch, startDate, endDate]);

    const isLandscape = true;
    const width = isLandscape ? "297mm" : "210mm";
    const minHeight = isLandscape ? "210mm" : "297mm";

    const localPageStyles = `${pageStyles}\n@media print { @page { size: A4 landscape; margin: 6mm 8mm 8mm 8mm; } }`;

    // Build Tally-style ledger transactions
    const ledgerTransactions: any[] = [];
    let openingBalance = 0;

    // Process booking services as Debit (client owes to company - sales)
    (bookingRows || []).forEach((row: any) => {
      if (row.amountForService && row.amountForService > 0) {
        ledgerTransactions.push({
          date: row.bookingDate,
          particulars: `Sales - ${row.serviceName || row.serviceNeeded || "Service"}${row.bookingNumber ? ` (${row.bookingNumber})` : ""}`,
          voucherType: "Sales",
          voucherNo: row.bookingNumber || "-",
          debit: Number(row.amountForService) || 0,
          credit: 0,
          type: "service_sale",
          details: {
            serviceType: Array.isArray(row.serviceType) ? row.serviceType.join(", ") : "",
            venue: row.venueName || "",
          }
        });
      }
    });

    // Process professional services (client provides service - purchase from client)
    (rows || []).forEach((row: any) => {
      if (row.type === "professional") {
        // Staff rent as credit (we owe to client)
        if (row.professionalPaidAmount && row.professionalPaidAmount > 0) {
          ledgerTransactions.push({
            date: row.bookingDate,
            particulars: `Professional Service - ${row.serviceName}${row.assignedStaffNames ? ` (${row.assignedStaffNames})` : ""}`,
            voucherType: "Purchase",
            voucherNo: row.bookingNumber || "-",
            debit: 0,
            credit: Number(row.professionalPaidAmount) || 0,
            type: "professional_service",
            details: {
              serviceType: Array.isArray(row.serviceType) ? row.serviceType.join(", ") : "",
            }
          });
        }

        // Inventory rent as credit (we owe to client)
        if (row.inventoryRentAmount && row.inventoryRentAmount > 0) {
          ledgerTransactions.push({
            date: row.bookingDate,
            particulars: `Inventory Rent - ${row.inventoryName || "Equipment"}`,
            voucherType: "Purchase",
            voucherNo: row.bookingNumber || "-",
            debit: 0,
            credit: Number(row.inventoryRentAmount) || 0,
            type: "inventory_rent",
            details: {
              serviceType: Array.isArray(row.serviceType) ? row.serviceType.join(", ") : "",
            }
          });
        }
      }
    });

    // Process payments received from client as Credit
    (payments || []).forEach((payment: any) => {
      const paymentAmount = Number(payment.amount || 0);
      if (paymentAmount > 0) {
        const bookingRef = payment.bookingNumber || 
                          payment.booking?.bookingId || 
                          payment.booking?.bookingNumber || 
                          (payment.booking?._id ? payment.booking._id.toString().slice(-6) : "");
        
        ledgerTransactions.push({
          date: payment.date || payment.paymentDate || payment.createdAt,
          particulars: `Payment Received${bookingRef ? ` - ${bookingRef}` : ""}${payment.note || payment.notes ? ` (${payment.note || payment.notes})` : ""}`,
          voucherType: "Receipt",
          voucherNo: payment._id?.slice(-6) || "-",
          debit: 0,
          credit: paymentAmount,
          type: "payment_received",
          details: {
            method: payment.method || payment.paymentMethod || "",
          }
        });
      }
    });

    // Process expenses/payments to client as Debit
    clientExpenses.forEach((exp: any) => {
      if (exp.amount && exp.amount > 0) {
        ledgerTransactions.push({
          date: exp.date,
          particulars: `Payment to Client - ${exp.purpose || exp.category || "Expense"}`,
          voucherType: "Payment",
          voucherNo: "-",
          debit: Number(exp.amount) || 0,
          credit: 0,
          type: "payment_to_client",
          details: {
            method: exp.paymentMethod || "",
            notes: exp.notes || "",
          }
        });
      }
    });

    // Sort transactions by date
    ledgerTransactions.sort((a, b) => {
      const dateA = new Date(a.date || "1900-01-01").getTime();
      const dateB = new Date(b.date || "1900-01-01").getTime();
      return dateA - dateB;
    });

    // Calculate running balance
    let runningBalance = openingBalance;
    const ledgerWithBalance = ledgerTransactions.map((txn) => {
      runningBalance += txn.debit - txn.credit;
      return { ...txn, balance: runningBalance };
    });

    const closingBalance = runningBalance;
    const totalDebit = ledgerTransactions.reduce((sum, txn) => sum + txn.debit, openingBalance);
    const totalCredit = ledgerTransactions.reduce((sum, txn) => sum + txn.credit, 0);

    return (
      <div
        ref={ref}
        className="bg-white p-3 pdf-page pdf-landscape client-pdf"
        style={{ width, minHeight, fontSize: "10px" }}
      >
        <style>{localPageStyles}</style>

        {/* Header */}
        <div className="flex justify-between items-start mb-6 border-b-2 border-gray-800 pb-3">
          <div className="flex items-center">
            <img src={logo} alt="Company Logo" className="h-16 w-16 mr-4" />
            <div>
              <h1 className="text-2xl font-bold">Client Ledger</h1>
              <p className="text-xs text-gray-600 mt-1">Account Statement</p>
            </div>
          </div>
          <div className="text-right text-xs">
            <p className="font-semibold">
              Printed: {formatDate(new Date().toISOString())}
            </p>
            <p className="mt-1">
              Period: {formatDate(startDate)} to {formatDate(endDate)}
            </p>
            {branch && <p className="mt-1">Branch: {branch.name}</p>}
          </div>
        </div>

        {/* Client Info */}
        <div className="mb-4 bg-gray-50 border border-gray-300 p-3">
          <div className="grid grid-cols-4 gap-x-8 text-xs">
            <div>
              <p className="text-gray-600">Client ID</p>
              <p className="font-semibold">{client?._id?.slice(-6) || "-"}</p>
            </div>
            <div>
              <p className="text-gray-600">Name</p>
              <p className="font-semibold">{client?.name || "-"}</p>
            </div>
            <div>
              <p className="text-gray-600">Phone</p>
              <p className="font-semibold">{client?.phone || "-"}</p>
            </div>
            <div>
              <p className="text-gray-600">Category</p>
              <p className="font-semibold capitalize">{client?.category || "-"}</p>
            </div>
          </div>
        </div>

        {/* Tally-Style Ledger Table */}
        <div className="mb-6">
          <h3 className="text-sm font-bold mb-3 text-center bg-gray-200 p-2 border border-gray-400">
            LEDGER ACCOUNT
          </h3>

          <table className="w-full border-collapse border-2 border-gray-600 text-xs">
            <thead>
              <tr className="bg-gray-300">
                <th className="border border-gray-600 p-2 text-left w-20">Date</th>
                <th className="border border-gray-600 p-2 text-left">Particulars</th>
                <th className="border border-gray-600 p-2 text-center w-20">Vch Type</th>
                <th className="border border-gray-600 p-2 text-center w-20">Vch No.</th>
                <th className="border border-gray-600 p-2 text-right w-24">Debit (₹)</th>
                <th className="border border-gray-600 p-2 text-right w-24">Credit (₹)</th>
                <th className="border border-gray-600 p-2 text-right w-28">Balance (₹)</th>
              </tr>
            </thead>
            <tbody>
              {/* Opening Balance Row */}
              <tr className="bg-blue-50 font-semibold">
                <td className="border border-gray-600 p-2" colSpan={4}>
                  Opening Balance
                </td>
                <td className="border border-gray-600 p-2 text-right">
                  {openingBalance > 0 ? openingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                </td>
                <td className="border border-gray-600 p-2 text-right">
                  {openingBalance < 0 ? Math.abs(openingBalance).toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                </td>
                <td className="border border-gray-600 p-2 text-right font-bold">
                  {openingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </td>
              </tr>

              {/* Transaction Rows */}
              {ledgerWithBalance.length > 0 ? (
                ledgerWithBalance.map((txn, idx) => (
                  <tr 
                    key={idx} 
                    className={
                      txn.type === "service_sale" ? "bg-green-50" : 
                      txn.type === "payment_received" ? "bg-blue-50" :
                      txn.type === "professional_service" || txn.type === "inventory_rent" ? "bg-yellow-50" :
                      txn.type === "payment_to_client" ? "bg-purple-50" : ""
                    }
                  >
                    <td className="border border-gray-600 p-2">
                      {formatDate(txn.date)}
                    </td>
                    <td className="border border-gray-600 p-2">
                      {txn.particulars}
                      {txn.details?.serviceType && (
                        <div className="text-[10px] text-gray-600 mt-0.5">
                          [{txn.details.serviceType}]
                        </div>
                      )}
                      {txn.details?.venue && (
                        <div className="text-[10px] text-gray-600 mt-0.5">
                          Venue: {txn.details.venue}
                        </div>
                      )}
                      {txn.details?.method && (
                        <div className="text-[10px] text-gray-600 mt-0.5">
                          Method: {txn.details.method}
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
                      {txn.debit > 0 ? txn.debit.toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                    </td>
                    <td className="border border-gray-600 p-2 text-right">
                      {txn.credit > 0 ? txn.credit.toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                    </td>
                    <td className={`border border-gray-600 p-2 text-right font-semibold ${txn.balance < 0 ? "text-red-700" : "text-green-700"}`}>
                      {txn.balance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="border border-gray-600 p-4 text-center text-gray-500">
                    No transactions found for the selected period
                  </td>
                </tr>
              )}

              {/* Closing Balance Row */}
              {ledgerWithBalance.length > 0 && (
                <tr className="bg-blue-100 font-bold text-sm">
                  <td className="border-2 border-gray-800 p-2" colSpan={4}>
                    Closing Balance
                  </td>
                  <td className="border-2 border-gray-800 p-2 text-right">
                    {closingBalance > 0 ? closingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                  </td>
                  <td className="border-2 border-gray-800 p-2 text-right">
                    {closingBalance < 0 ? Math.abs(closingBalance).toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "-"}
                  </td>
                  <td className={`border-2 border-gray-800 p-2 text-right ${closingBalance < 0 ? "text-red-700" : "text-green-700"}`}>
                    {closingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              )}

              {/* Total Row */}
              {ledgerWithBalance.length > 0 && (
                <tr className="bg-gray-700 text-white font-bold">
                  <td className="border-2 border-gray-900 p-2" colSpan={4}>
                    TOTAL
                  </td>
                  <td className="border-2 border-gray-900 p-2 text-right">
                    {totalDebit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="border-2 border-gray-900 p-2 text-right">
                    {totalCredit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="border-2 border-gray-900 p-2 text-right">
                    -
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Summary Section */}
        {ledgerWithBalance.length > 0 && (
          <div className="mb-6 grid grid-cols-3 gap-4">
            <div className="border-2 border-gray-400 p-3 bg-gray-50">
              <h4 className="text-xs font-bold mb-2 border-b border-gray-400 pb-1">SALES SUMMARY</h4>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>Total Service Sales:</span>
                  <span className="font-semibold">
                    ₹{ledgerTransactions.filter(t => t.type === "service_sale").reduce((s, t) => s + t.debit, 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Payments Received:</span>
                  <span className="font-semibold text-green-700">
                    ₹{ledgerTransactions.filter(t => t.type === "payment_received").reduce((s, t) => s + t.credit, 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Outstanding from Client:</span>
                  <span className="font-semibold text-orange-700">
                    ₹{(ledgerTransactions.filter(t => t.type === "service_sale").reduce((s, t) => s + t.debit, 0) - 
                       ledgerTransactions.filter(t => t.type === "payment_received").reduce((s, t) => s + t.credit, 0)).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-2 border-gray-400 p-3 bg-gray-50">
              <h4 className="text-xs font-bold mb-2 border-b border-gray-400 pb-1">PURCHASE SUMMARY</h4>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>Professional Services:</span>
                  <span className="font-semibold text-red-700">
                    ₹{ledgerTransactions.filter(t => t.type === "professional_service").reduce((s, t) => s + t.credit, 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Inventory Rent:</span>
                  <span className="font-semibold text-red-700">
                    ₹{ledgerTransactions.filter(t => t.type === "inventory_rent").reduce((s, t) => s + t.credit, 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Total Purchase:</span>
                  <span className="font-semibold text-red-700">
                    ₹{(ledgerTransactions.filter(t => t.type === "professional_service").reduce((s, t) => s + t.credit, 0) +
                       ledgerTransactions.filter(t => t.type === "inventory_rent").reduce((s, t) => s + t.credit, 0)).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-2 border-gray-400 p-3 bg-gray-50">
              <h4 className="text-xs font-bold mb-2 border-b border-gray-400 pb-1">PAYMENT TO CLIENT</h4>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>Amount Payable:</span>
                  <span className="font-semibold text-red-700">
                    ₹{(ledgerTransactions.filter(t => t.type === "professional_service").reduce((s, t) => s + t.credit, 0) +
                       ledgerTransactions.filter(t => t.type === "inventory_rent").reduce((s, t) => s + t.credit, 0)).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Amount Paid:</span>
                  <span className="font-semibold text-green-700">
                    ₹{ledgerTransactions.filter(t => t.type === "payment_to_client").reduce((s, t) => s + t.debit, 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Balance Payable:</span>
                  <span className="font-semibold text-orange-700">
                    ₹{((ledgerTransactions.filter(t => t.type === "professional_service").reduce((s, t) => s + t.credit, 0) +
                        ledgerTransactions.filter(t => t.type === "inventory_rent").reduce((s, t) => s + t.credit, 0)) -
                       ledgerTransactions.filter(t => t.type === "payment_to_client").reduce((s, t) => s + t.debit, 0)).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Net Closing Balance */}
        {ledgerWithBalance.length > 0 && (
          <div className="mb-6 border-2 border-blue-600 bg-blue-50 p-4">
            <div className="flex justify-between items-center">
              <span className="text-sm font-bold">NET CLOSING BALANCE:</span>
              <span className={`text-xl font-bold ${closingBalance < 0 ? "text-red-700" : "text-green-700"}`}>
                ₹{Math.abs(closingBalance).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </span>
            </div>
            <p className="text-xs text-gray-600 mt-2">
              {closingBalance >= 0 
                ? "Amount receivable from client (client owes to company)" 
                : "Amount payable to client (company owes to client)"}
            </p>
          </div>
        )}

        {/* Legend */}
        <div className="mb-6 text-[10px] bg-gray-100 p-2 border border-gray-300">
          <p className="font-semibold mb-1">Legend:</p>
          <div className="grid grid-cols-4 gap-2">
            <div><span className="font-semibold">Debit:</span> Sales, Payments to client</div>
            <div><span className="font-semibold">Credit:</span> Purchases from client, Payments received</div>
            <div><span className="bg-green-50 px-1">Sales</span> | <span className="bg-blue-50 px-1">Receipt</span></div>
            <div><span className="bg-yellow-50 px-1">Purchase</span> | <span className="bg-purple-50 px-1">Payment</span></div>
          </div>
        </div>

        {/* Signature Section */}
        <div className="mt-8 border-t-2 border-gray-400 pt-12">
          <div className="flex justify-between items-end">
            <div className="text-center" style={{ width: "45%" }}>
              <div className="border-t-2 border-gray-800 mb-1" style={{ height: "1px" }}></div>
              <p className="text-xs font-semibold mt-2">Authorized Signatory</p>
              <p className="text-[10px] text-gray-600">Company Representative</p>
            </div>
            <div className="text-center" style={{ width: "45%" }}>
              <div className="border-t-2 border-gray-800 mb-1" style={{ height: "1px" }}></div>
              <p className="text-xs font-semibold mt-2">{client?.name || "Client"}</p>
              <p className="text-[10px] text-gray-600">Client Signature</p>
            </div>
          </div>
        </div>
      </div>
    );
  },
);

ClientReportPDF.displayName = "ClientReportPDF";
