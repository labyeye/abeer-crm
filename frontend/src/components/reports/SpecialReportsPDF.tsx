import { forwardRef } from "react";
import logo from "../../../src/images/logo.png";
type Branch = { _id?: string; name?: string; code?: string } | null;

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
}
@media screen {
  .pdf-page { box-shadow: none; }
}
`;

const formatTime = (timeStr?: string) => {
  if (!timeStr) return "-";
  const time = new Date(timeStr);
  return time.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const calculateEMI = (loan: Loan) => {
  // Simple EMI calculation fallback: principal / months (no interest) if missing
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
      0
    );
    const totalOutstanding = loans.reduce(
      (s, l) => s + (l.remainingAmount || 0),
      0
    );
    const totalPaying = totalLoanAmount - totalOutstanding + totalInterest;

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

        <table className="w-full border-collapse border border-gray-400 mb-8">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-400 p-2 text-sm">Date</th>
              <th className="border border-gray-400 p-2 text-sm">Name</th>
              <th className="border border-gray-400 p-2 text-sm">Amount</th>
              <th className="border border-gray-400 p-2 text-sm">Interest</th>
              <th className="border border-gray-400 p-2 text-sm">
                Total Month
              </th>
              <th className="border border-gray-400 p-2 text-sm">
                Outstanding month
              </th>
              <th className="border border-gray-400 p-2 text-sm">
                EMI monthly
              </th>
              <th className="border border-gray-400 p-2 text-sm">Paid EMI</th>
              <th className="border border-gray-400 p-2 text-sm">
                Outstanding
              </th>
            </tr>
          </thead>
          <tbody>
            {loans.map((loan) => {
              const emi = calculateEMI(loan);
              const totalMonths =
                loan.tenureUnit === "years"
                  ? (loan.tenure || 0) * 12
                  : loan.tenure || 0;
              const paidAmount =
                (loan.amount || 0) - (loan.remainingAmount || 0);
              const outstandingMonths = emi
                ? Math.ceil((loan.remainingAmount || 0) / emi)
                : 0;
              return (
                <tr key={loan._id}>
                  <td className="border border-gray-400 p-2 text-sm">
                    {formatDate(loan.dateReceived)}
                  </td>
                  <td className="border border-gray-400 p-2 text-sm">
                    {loan.type === "bank" ? loan.bankName : loan.client?.name}
                  </td>
                  <td className="border border-gray-400 p-2 text-sm text-right">
                    {(loan.amount || 0).toLocaleString()}/-
                  </td>
                  <td className="border border-gray-400 p-2 text-sm text-center">
                    {loan.interestRate || 0}%
                  </td>
                  <td className="border border-gray-400 p-2 text-sm text-center">
                    {totalMonths}
                  </td>
                  <td className="border border-gray-400 p-2 text-sm text-center">
                    {outstandingMonths}
                  </td>
                  <td className="border border-gray-400 p-2 text-sm text-right">
                    {emi.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                    /-
                  </td>
                  <td className="border border-gray-400 p-2 text-sm text-right">
                    {paidAmount.toLocaleString()}/-
                  </td>
                  <td className="border border-gray-400 p-2 text-sm text-right">
                    {(loan.remainingAmount || 0).toLocaleString()}/-
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-bold bg-gray-50">
              <td colSpan={2} className="border border-gray-400 p-2 text-sm">
                Total Loan Amount {totalLoanAmount.toLocaleString()}/-
              </td>
              <td colSpan={3} className="border border-gray-400 p-2 text-sm">
                Total Interest Amount:{" "}
                {totalInterest.toLocaleString("en-IN", {
                  maximumFractionDigits: 0,
                })}
                /-
              </td>
              <td colSpan={2} className="border border-gray-400 p-2 text-sm">
                Total paying Amount:{" "}
                {totalPaying.toLocaleString("en-IN", {
                  maximumFractionDigits: 0,
                })}
                /-
              </td>
              <td colSpan={2} className="border border-gray-400 p-2 text-sm">
                Total Outstanding Amount: {totalOutstanding.toLocaleString()}/-
              </td>
            </tr>
          </tfoot>
        </table>

        <div className="fixed inset-0 flex items-center justify-center pointer-events-none opacity-10">
          <img src={logo} alt="Watermark" className="w-96 h-96" />
        </div>

        <div className="absolute bottom-8 right-8 text-right">
          <p className="text-sm italic">Authorized Signature</p>
        </div>
      </div>
    );
  }
);

LoanStatementPDF.displayName = "LoanStatementPDF";

export const TaskStatementPDF = forwardRef<HTMLDivElement, TaskStatementProps>(
  ({ tasks = [], branch, startDate, endDate }, ref) => {
    return (
      <div
        ref={ref}
        className="bg-white p-8 pdf-page"
        style={{ width: "210mm", minHeight: "297mm" }}
      >
        <style dangerouslySetInnerHTML={{ __html: pageStyles }} />
        <div className="flex justify-between items-start mb-8 border-b pb-4">
          <div className="flex items-center">
            <img src={logo} alt="Company Logo" className="h-16 w-16 mr-4" />
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold">
              Prepared On: {formatDate(new Date().toISOString())}
            </p>
            <p>
              Statement Period: {formatDate(startDate)} to {formatDate(endDate)}
            </p>
            {branch && <p>Branch: {branch.name}</p>}
          </div>
        </div>

        <h2 className="text-xl font-bold text-center mb-6">Task Statement</h2>

        <table className="w-full border-collapse border border-gray-400">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-400 p-2 text-sm">Date</th>
              <th className="border border-gray-400 p-2 text-sm">Booking</th>
              <th className="border border-gray-400 p-2 text-sm">Client</th>
              <th className="border border-gray-400 p-2 text-sm">Service</th>
              <th className="border border-gray-400 p-2 text-sm">Inventory</th>
              <th className="border border-gray-400 p-2 text-sm">Staff</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task._id}>
                <td className="border border-gray-400 p-2 text-sm">
                  {formatDate(task.workStartDate || task.date)}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.booking?.bookingId || task.booking?._id}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.booking?.client?.name || "-"}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.bookingService}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.requirements?.equipment
                    ?.map((eq: any) => eq.equipment.name)
                    .join(", ") || "-"}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.assignedTo?.map((a: any) => a.staff.name).join(", ") ||
                    "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="fixed inset-0 flex items-center justify-center pointer-events-none opacity-10">
          <img src={logo} alt="Watermark" className="w-96 h-96" />
        </div>

        <div className="absolute bottom-8 right-8 text-right">
          <p className="text-sm italic">Authorized Signature</p>
        </div>
      </div>
    );
  }
);

TaskStatementPDF.displayName = "TaskStatementPDF";

export const PendingWorkPDF = forwardRef<HTMLDivElement, PendingWorkProps>(
  ({ pendingTasks = [], branch, startDate, endDate }, ref) => {
    return (
      <div
        ref={ref}
        className="bg-white p-8 pdf-page"
        style={{ width: "210mm", minHeight: "297mm" }}
      >
        <style dangerouslySetInnerHTML={{ __html: pageStyles }} />
        <div className="flex justify-between items-start mb-8 border-b pb-4">
          <div className="flex items-center">
            <img src={logo} alt="Company Logo" className="h-16 w-16 mr-4" />
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold">
              Prepared On: {formatDate(new Date().toISOString())}
            </p>
            <p>
              Statement Period: {formatDate(startDate)} to {formatDate(endDate)}
            </p>
            {branch && <p>Branch: {branch.name}</p>}
          </div>
        </div>

        <h2 className="text-xl font-bold text-center mb-6">Pending Work</h2>

        <table className="w-full border-collapse border border-gray-400">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-400 p-2 text-sm">Date</th>
              <th className="border border-gray-400 p-2 text-sm">note</th>
              <th className="border border-gray-400 p-2 text-sm">Service</th>
              <th className="border border-gray-400 p-2 text-sm">Inventory</th>
              <th className="border border-gray-400 p-2 text-sm">Staff</th>
              <th className="border border-gray-400 p-2 text-sm">Remark</th>
            </tr>
          </thead>
          <tbody>
            {pendingTasks.map((task: any) => (
              <tr key={task._id}>
                <td className="border border-gray-400 p-2 text-sm">
                  {formatDate(task.date)}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.client?.name || "-"}
                  <br />
                  Invoice No.: {task.booking?.bookingId || "-"}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.bookingService}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.requirements?.equipment
                    ?.map((eq: any) => eq.equipment.name)
                    .join(", ") || "-"}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.assignedTo?.map((a: any) => a.staff.name).join(", ") ||
                    "-"}
                </td>
                <td className="border border-gray-400 p-2 text-sm">
                  {task.notes || ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="fixed inset-0 flex items-center justify-center pointer-events-none opacity-10">
          <img src={logo} alt="Watermark" className="w-96 h-96" />
        </div>

        <div className="absolute bottom-8 right-8 text-right">
          <p className="text-sm italic">Authorized Signature</p>
        </div>
      </div>
    );
  }
);

PendingWorkPDF.displayName = "PendingWorkPDF";

export const StaffStatementPDF = forwardRef<
  HTMLDivElement,
  StaffStatementProps
>(({ data, branch, startDate, endDate }, ref) => {
  // Backend uses 'staffType' not 'salaryType'
  const salaryType =
    data?.staff?.staffType || data?.staff?.salaryType || "Per Day";
  const isPerTask = salaryType.toLowerCase().includes("task");
  const isPerDay = salaryType.toLowerCase().includes("day");
  const isMonthly = salaryType.toLowerCase().includes("month");
  return (
    <div
      ref={ref}
      className="bg-white p-8 pdf-page"
      style={{ width: "210mm", minHeight: "297mm" }}
    >
      <style dangerouslySetInnerHTML={{ __html: pageStyles }} />
      <div className="flex justify-between items-start mb-8 border-b pb-4">
        <div className="flex items-center">
          <img src={logo} alt="Company Logo" className="h-16 w-16 mr-4" />
        </div>
        <div className="text-right text-sm">
          <p className="font-semibold">
            Prepared On: {formatDate(new Date().toISOString())}
          </p>
          <p>
            Statement Period: {formatDate(startDate)} to {formatDate(endDate)}
          </p>
          {branch && <p>Branch: {branch.name}</p>}
        </div>
      </div>

      <h2 className="text-xl font-bold text-center mb-6">Staff Statement</h2>

      <div className="mb-6 text-xs">
        <p>
          <strong>Employ ID:</strong>{" "}
          {data?.staff?.employeeId || data?.staff?._id}
        </p>
        <p>
          <strong>Name:</strong> {data?.staff?.name}
        </p>
        <p>
          <strong>Department:</strong> {data?.staff?.department || "Camera"}
        </p>
        <p>
          <strong>Designation:</strong> {data?.staff?.designation}
        </p>
        <p>
          <strong>Gender:</strong> {data?.staff?.gender || "Male"}
        </p>
        <p>
          <strong>Salary Type:</strong>{" "}
          {isPerTask
            ? "Per Task"
            : isPerDay
            ? "Per Day"
            : isMonthly
            ? "Monthly"
            : salaryType}
        </p>
        <p>
          <strong>Email:</strong> {data?.staff?.email || ""}
        </p>
      </div>

      {/* Per Task Staff Table */}
      {isPerTask && (
        <>
          <table className="w-full border-collapse border border-gray-400 mb-4">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-gray-400 p-2 text-xs">Date</th>
                <th className="border border-gray-400 p-2 text-xs">
                  Booking No
                </th>
                <th className="border border-gray-400 p-2 text-xs">
                  Work / Service
                </th>
                <th className="border border-gray-400 p-2 text-xs">
                  Service Type
                </th>
                <th className="border border-gray-400 p-2 text-xs">Amount</th>
                <th className="border border-gray-400 p-2 text-xs">
                  Payment Status
                </th>
                <th className="border border-gray-400 p-2 text-xs">
                  Payment Date
                </th>
              </tr>
            </thead>
            <tbody>
              {Array.isArray(data?.tasks) && data.tasks.length > 0 ? (
                data.tasks.map((task: any, idx: number) => (
                  <tr key={idx}>
                    <td className="border border-gray-400 p-2 text-xs">
                      {formatDate(task.scheduledDate || task.date)}
                    </td>
                    <td className="border border-gray-400 p-2 text-xs">
                      {task.booking?.bookingId || task.bookingId || "-"}
                    </td>
                    <td className="border border-gray-400 p-2 text-xs">
                      {task.title || task.bookingService || "-"}
                    </td>
                    <td className="border border-gray-400 p-2 text-xs">
                      {Array.isArray(task.serviceType) &&
                      task.serviceType.length > 0
                        ? task.serviceType.join(", ")
                        : "-"}
                    </td>
                    <td className="border border-gray-400 p-2 text-xs text-right">
                      {(data?.staff?.salary ||
                        data?.staff?.perTaskSalary ||
                        data?.staff?.salaryPerTask ||
                        task.salaryPaid ||
                        0) > 0
                        ? `${(
                            data?.staff?.salary ||
                            data?.staff?.perTaskSalary ||
                            data?.staff?.salaryPerTask ||
                            task.salaryPaid ||
                            0
                          ).toLocaleString()}/-`
                        : "-"}
                    </td>
                    <td className="border border-gray-400 p-2 text-xs">
                      <span
                        className={`px-2 py-1 rounded text-xs font-semibold ${
                          task.paymentStatus === "paid"
                            ? "bg-green-100 text-green-800"
                            : task.paymentStatus === "partial"
                            ? "bg-yellow-100 text-yellow-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {task.paymentStatus
                          ? task.paymentStatus.charAt(0).toUpperCase() +
                            task.paymentStatus.slice(1)
                          : "Pending"}
                      </span>
                    </td>
                    <td className="border border-gray-400 p-2 text-xs">
                      {task.paymentStatus === "paid" && task.paymentDate
                        ? formatDate(task.paymentDate)
                        : "-"}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="border border-gray-400 p-4 text-center text-gray-500"
                  >
                    No task records found
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Per Task Summary Section */}
          {Array.isArray(data?.tasks) &&
            data.tasks.length > 0 &&
            (() => {
              const staffSalaryPerTask =
                data?.staff?.salary ||
                data?.staff?.perTaskSalary ||
                data?.staff?.salaryPerTask ||
                0;

              // Calculate totals based on payment status
              const paidTasks = data.tasks.filter(
                (task: any) => task.paymentStatus === "paid"
              );
              const pendingTasks = data.tasks.filter(
                (task: any) =>
                  task.paymentStatus === "pending" ||
                  task.paymentStatus === "partial"
              );

              // Total Payment = all tasks × salary per task
              const totalPayment = data.tasks.length * staffSalaryPerTask;

              // Amount Received = sum of paid tasks salary + partial paid amounts
              const amountReceived =
                paidTasks.reduce(
                  (total: number, task: any) =>
                    total + (task.salaryPaid || staffSalaryPerTask),
                  0
                ) +
                pendingTasks.reduce(
                  (total: number, task: any) => total + (task.partialPaid || 0),
                  0
                );

              // Pending Amount = unpaid tasks × salary per task + remaining from partial payments
              const pendingAmount = pendingTasks.reduce(
                (total: number, task: any) => {
                  if (task.paymentStatus === "partial") {
                    return (
                      total + (staffSalaryPerTask - (task.partialPaid || 0))
                    );
                  }
                  return total + staffSalaryPerTask;
                },
                0
              );

              return (
                <div className="mb-6 p-4 bg-gray-50 border-2 border-gray-300">
                  <h3 className="text-sm font-bold mb-3">Payment Summary</h3>
                  <table className="w-full border-collapse border border-gray-400">
                    <tbody>
                      <tr className="bg-blue-50">
                        <td className="border border-gray-400 p-3 text-sm font-semibold">
                          Total Payment (All Tasks × Salary per Task)
                        </td>
                        <td className="border border-gray-400 p-3 text-sm font-bold text-right text-blue-700">
                          {totalPayment.toLocaleString()}/-
                        </td>
                      </tr>
                      <tr className="bg-green-50">
                        <td className="border border-gray-400 p-3 text-sm font-semibold">
                          Amount Received (Paid Tasks)
                        </td>
                        <td className="border border-gray-400 p-3 text-sm font-bold text-right text-green-700">
                          {amountReceived.toLocaleString()}/-
                        </td>
                      </tr>
                      <tr className="bg-red-50">
                        <td className="border border-gray-400 p-3 text-sm font-semibold">
                          Pending Amount (Unpaid/Partial Tasks)
                        </td>
                        <td className="border border-gray-400 p-3 text-sm font-bold text-right text-red-700">
                          {pendingAmount.toLocaleString()}/-
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              );
            })()}
        </>
      )}

      {/* Per Day Staff Table */}
      {isPerDay && (
        <table className="w-full border-collapse border border-gray-400 mb-4">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-400 p-2 text-xs">Date</th>
              <th className="border border-gray-400 p-2 text-xs">Time In</th>
              <th className="border border-gray-400 p-2 text-xs">Time Out</th>
              <th className="border border-gray-400 p-2 text-xs">
                Booking No Assigned
              </th>
              <th className="border border-gray-400 p-2 text-xs">
                Work from Booking
              </th>
              <th className="border border-gray-400 p-2 text-xs">
                Payment Date
              </th>
              <th className="border border-gray-400 p-2 text-xs">
                Amount Paid
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.isArray(data?.attendance) && data.attendance.length > 0 ? (
              data.attendance.map((att: any, idx: number) => (
                <tr key={idx}>
                  <td className="border border-gray-400 p-2 text-xs">
                    {formatDate(att.date)}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {formatTime(att.checkIn?.time || att.checkIn)}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {formatTime(att.checkOut?.time || att.checkOut)}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {att.tasks
                      ?.map(
                        (t: any) =>
                          t.task?.booking?.bookingId || t.booking?.bookingId
                      )
                      .filter(Boolean)
                      .join(", ") || "-"}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {att.tasks
                      ?.map(
                        (t: any) => t.task?.bookingService || t.bookingService
                      )
                      .filter(Boolean)
                      .join(", ") || "-"}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {att.paymentDate ? formatDate(att.paymentDate) : "-"}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs text-right">
                    {att.salaryPaid
                      ? `${att.salaryPaid.toLocaleString()}/-`
                      : "-"}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={7}
                  className="border border-gray-400 p-4 text-center text-gray-500"
                >
                  No attendance records found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      {/* Monthly Staff Table */}
      {isMonthly && (
        <table className="w-full border-collapse border border-gray-400 mb-4">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-400 p-2 text-xs">Date</th>
              <th className="border border-gray-400 p-2 text-xs">Time In</th>
              <th className="border border-gray-400 p-2 text-xs">Time Out</th>
              <th className="border border-gray-400 p-2 text-xs">
                Booking No Assigned
              </th>
              <th className="border border-gray-400 p-2 text-xs">
                Work from Booking
              </th>
              <th className="border border-gray-400 p-2 text-xs">
                Payment Date
              </th>
              <th className="border border-gray-400 p-2 text-xs">
                Amount Paid
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.isArray(data?.attendance) && data.attendance.length > 0 ? (
              data.attendance.map((att: any, idx: number) => (
                <tr key={idx}>
                  <td className="border border-gray-400 p-2 text-xs">
                    {formatDate(att.date)}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {formatTime(att.checkIn?.time || att.checkIn)}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {formatTime(att.checkOut?.time || att.checkOut)}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {att.tasks
                      ?.map(
                        (t: any) =>
                          t.task?.booking?.bookingId || t.booking?.bookingId
                      )
                      .filter(Boolean)
                      .join(", ") || "-"}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {att.tasks
                      ?.map(
                        (t: any) => t.task?.bookingService || t.bookingService
                      )
                      .filter(Boolean)
                      .join(", ") || "-"}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs">
                    {att.paymentDate ? formatDate(att.paymentDate) : "-"}
                  </td>
                  <td className="border border-gray-400 p-2 text-xs text-right">
                    {att.salaryPaid
                      ? `${att.salaryPaid.toLocaleString()}/-`
                      : "-"}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={7}
                  className="border border-gray-400 p-4 text-center text-gray-500"
                >
                  No attendance records found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <div className="fixed inset-0 flex items-center justify-center pointer-events-none opacity-10">
        <img src={logo} alt="Watermark" className="w-96 h-96" />
      </div>

      <div className="mt-6 border-t border-gray-400 pt-20">
        <div className="flex justify-between items-end">
          <div className="text-center" style={{ width: "45%" }}>
            <div
              className="border-t border-gray-400 mb-1"
              style={{ height: "24px" }}
            ></div>
            <p className="text-xs font-semibold mt-1">Chairman</p>
          </div>
          <div className="text-center" style={{ width: "45%" }}>
            <div
              className="border-t border-gray-400 mb-1"
              style={{ height: "24px" }}
            ></div>
            <p className="text-xs font-semibold mt-1">
              {data?.staff?.name || "Staff Name"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});

StaffStatementPDF.displayName = "StaffStatementPDF";
