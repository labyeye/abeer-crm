import { useState, useRef, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useNotification } from "../contexts/NotificationContext";
import {
  FileText,
  Download,
  Calendar,
  Building2,
  Users,
  ClipboardList,
  IndianRupee,
} from "lucide-react";
import {
  LoanStatementPDF,
  TaskStatementPDF,
  StaffStatementPDF,
  ClientReportPDF,
} from "../components/reports/SpecialReportsPDF";
import logo from "../images/logo.png";
import { generateDocumentPDF } from "../utils/pdfGenerator";
import {
  loanAPI,
  branchAPI,
  staffAPI,
  attendanceAPI,
  bookingAPI,
  clientAPI,
  paymentAPI,
  expenseAPI,
  fixedExpenseAPI,
  inventoryAPI,
  advanceAPI,
} from "../services/api";

type ReportType =
  | "loan"
  | "task"
  | "pending"
  | "staff"
  | "client"
  | "income"
  | "expense"
  | "balanceSheet"
  | "dues";

const SpecialReports = () => {
  const { user } = useAuth();
  const { addNotification } = useNotification();

  const [activeReport, setActiveReport] = useState<ReportType>("task");
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    date.setMonth(date.getMonth() - 1);
    return date.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(
    () => new Date().toISOString().split("T")[0],
  );

  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [selectedBranch, setSelectedBranch] = useState<any>(null);

  const [staffList, setStaffList] = useState<any[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState("");

  const [clientList, setClientList] = useState<any[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");

  const [clientReportRows, setClientReportRows] = useState<any[]>([]);
  const [clientBookingRows, setClientBookingRows] = useState<any[]>([]);
  const [clientServiceRows, setClientServiceRows] = useState<any[]>([]);
  const [clientPayments, setClientPayments] = useState<any[]>([]);
  const [selectedClient, setSelectedClient] = useState<any>(null);

  const [incomeData, setIncomeData] = useState<any[]>([]);
  const [expenseData, setExpenseData] = useState<any>({
    inventory: [],
    salary: [],
    daily: [],
    loan: [],
    outsource: [],
    fixed: [],
    total: 0,
  });
  const [balanceSheetData, setBalanceSheetData] = useState<any>({
    income: { total: 0, details: [] },
    expense: { total: 0, details: [] },
    profit: 0,
    loss: 0,
  });
  const [duesData, setDuesData] = useState<any[]>([]);

  const isPlaceholder = (arr: any[]) =>
    Array.isArray(arr) && arr.length === 1 && arr[0] && arr[0]._placeholder;
  const renderAmount = (val: any) => {
    if (val === null || val === undefined || val === "--") return "--";
    if (typeof val === "number")
      return `₹${val.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    const n = Number(val);
    if (isNaN(n)) return "--";
    return `₹${n.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDateDMY = (d?: any) => {
    if (!d) return "--";
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const yyyy = dt.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  const [loanData, setLoanData] = useState<any[]>([]);
  const [taskData, setTaskData] = useState<any[]>([]);
  const [staffData, setStaffData] = useState<any>(null);

  const [loading, setLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const loanPdfRef = useRef<HTMLDivElement>(null);
  const taskPdfRef = useRef<HTMLDivElement>(null);
  const pendingPdfRef = useRef<HTMLDivElement>(null);
  const staffPdfRef = useRef<HTMLDivElement>(null);
  const clientPdfRef = useRef<HTMLDivElement>(null);
  const incomePdfRef = useRef<HTMLDivElement>(null);
  const expensePdfRef = useRef<HTMLDivElement>(null);
  const balanceSheetPdfRef = useRef<HTMLDivElement>(null);
  const duesPdfRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const loadBranches = async () => {
      try {
        const res = await branchAPI.getBranches();
        const list = Array.isArray(res)
          ? res
          : res?.data || res?.branches || [];
        setBranches(list);

        if (user?.branchId && user?.role !== "chairman") {
          setSelectedBranchId(user.branchId);
        }
      } catch (err: any) {
        console.error("Failed to load branches:", err);
      }
    };
    loadBranches();
  }, [user]);

  useEffect(() => {
    if (activeReport === "staff" && selectedBranchId) {
      const loadStaff = async () => {
        try {
          const res = await staffAPI.getStaff({ branch: selectedBranchId });
          const list = Array.isArray(res) ? res : res?.data || res?.staff || [];
          setStaffList(list);
        } catch (err: any) {
          console.error("Failed to load staff:", err);
        }
      };
      loadStaff();
    }
  }, [activeReport, selectedBranchId]);

  useEffect(() => {
    if (activeReport === "client" && selectedBranchId) {
      const loadClients = async () => {
        try {
          const res = await clientAPI.getClients({ branch: selectedBranchId });
          const list = Array.isArray(res)
            ? res
            : res?.data || res?.clients || [];
          setClientList(list);
        } catch (err: any) {
          console.error("Failed to load clients:", err);
        }
      };
      loadClients();
    }
  }, [activeReport, selectedBranchId]);

  useEffect(() => {
    if (selectedBranchId) {
      const branch = branches.find((b) => b._id === selectedBranchId);
      setSelectedBranch(branch || null);
    } else {
      setSelectedBranch(null);
    }
  }, [selectedBranchId, branches]);

  const handleGenerateReport = async () => {
    if (!startDate || !endDate) {
      addNotification({
        type: "error",
        title: "Missing Dates",
        message: "Please select start and end dates",
      });
      return;
    }

    if (!selectedBranchId) {
      addNotification({
        type: "error",
        title: "Missing Branch",
        message: "Please select a branch",
      });
      return;
    }

    if (activeReport === "staff" && !selectedStaffId) {
      addNotification({
        type: "error",
        title: "Missing Staff",
        message: "Please select a staff member",
      });
      return;
    }

    if (activeReport === "client" && !selectedClientId) {
      addNotification({
        type: "error",
        title: "Missing Client",
        message: "Please select a client",
      });
      return;
    }

    setLoading(true);
    setShowPreview(false);

    try {
      const params: any = {
        startDate,
        endDate,
      };
      if (selectedBranchId) {
        params.branch = selectedBranchId;
      }

      switch (activeReport) {
        case "loan": {
          const res = await loanAPI.listLoans(params);
          const loans = Array.isArray(res)
            ? res
            : res?.data || res?.loans || [];
          setLoanData(loans);
          break;
        }

        case "task": {
          const res = await bookingAPI.getBookings(params);
          const bookings = Array.isArray(res)
            ? res
            : res?.data || res?.bookings || [];

          const tasks: any[] = [];
          const start = startDate ? new Date(startDate) : null;
          const end = endDate ? new Date(endDate) : null;

          bookings.forEach((booking: any) => {
            if (
              booking.functionDetailsList &&
              Array.isArray(booking.functionDetailsList)
            ) {
              booking.functionDetailsList.forEach((service: any) => {
                const serviceDate = service.date
                  ? new Date(service.date)
                  : null;

                if (start && end && serviceDate) {
                  if (serviceDate < start || serviceDate > end) {
                    return; 
                  }
                }

                const serviceTypeArray =
                  service.serviceType && Array.isArray(service.serviceType)
                    ? service.serviceType
                    : [];

                const taskObj = {
                  _id: `${booking._id}-${service.date}`,
                  booking: {
                    _id: booking._id,
                    bookingId: booking.bookingNumber,
                  },
                  bookingNumber: booking.bookingNumber,
                  client: booking.client,
                  bookingService: service.service || booking.serviceNeeded,
                  service: service.service || booking.serviceNeeded,
                  serviceType: serviceTypeArray,
                  serviceCategory: service.serviceCategory,
                  date: service.date || booking.functionDetails?.date,
                  time: service.time,
                  venue: service.venue,
                  functionDetails: booking.functionDetails,
                  assignedStaff: service.assignedStaff || [],
                  inventorySelection: service.inventorySelection || [],
                  outsourceStaff: service.outsourceStaff || [],
                  outsourceEquipment: service.outsourceEquipment || [],
                };

                tasks.push(taskObj);
              });
            }
          });

          tasks.sort((a: any, b: any) => {
            const dateA = new Date(a.date).getTime();
            const dateB = new Date(b.date).getTime();
            return dateA - dateB;
          });

          setTaskData(tasks);
          console.log("Task Data Received (from Booking model):", tasks);
          break;
        }

        case "staff": {
          const staffRes = await staffAPI.getStaffMember(selectedStaffId);
          const staff = staffRes?.data || staffRes;

          const salaryType = staff?.staffType || staff?.salaryType || "";
          const isPerTask = salaryType.toLowerCase().includes("task");

          console.log("Staff Salary Type:", salaryType);
          console.log("Is Per Task:", isPerTask);

          let advances: any[] = [];
          try {
            const advRes =
              await advanceAPI.listAdvancesForStaff(selectedStaffId);
            advances = Array.isArray(advRes)
              ? advRes
              : advRes?.data || advRes?.advances || [];
          } catch (error) {
            console.error("Failed to load advances:", error);
          }

          let reportData: any = {
            staff,
            advances,
            totalDetect: 0,
            totalAllowance: 0,
            totalPaid: 3000,
            outstandingSalary: 600,
            overpayment: 0,
          };

          if (isPerTask) {
            try {
              const bookingsRes = await bookingAPI.getBookingsForStaff(
                selectedStaffId,
                {
                  startDate,
                  endDate,
                },
              );

              const bookings = Array.isArray(bookingsRes)
                ? bookingsRes
                : bookingsRes?.data || bookingsRes?.bookings || [];

              console.log("=== BOOKINGS FETCH ===");
              console.log("Total Bookings:", bookings.length);
              if (bookings.length > 0) {
                console.log(
                  "First Booking Full Data:",
                  JSON.stringify(bookings[0], null, 2),
                );
                if (
                  bookings[0].functionDetailsList &&
                  bookings[0].functionDetailsList[0]
                ) {
                  console.log(
                    "First Function Detail Full Data:",
                    JSON.stringify(bookings[0].functionDetailsList[0], null, 2),
                  );
                }
              }

              const salaryRes = await staffAPI.getStaffSalary(selectedStaffId, {
                startDate,
                endDate,
              });

              const salaries = Array.isArray(salaryRes)
                ? salaryRes
                : salaryRes?.data || salaryRes?.salaries || [];

              console.log("=== SALARY FETCH ===");
              console.log("Total Salaries:", salaries.length);
              if (salaries.length > 0) {
                console.log(
                  "First Salary Full Data:",
                  JSON.stringify(salaries[0], null, 2),
                );
                if (salaries[0].paidTasks && salaries[0].paidTasks[0]) {
                  console.log(
                    "First Paid Task Full Data:",
                    JSON.stringify(salaries[0].paidTasks[0], null, 2),
                  );
                }
              }

              const salaryMap = new Map();
              console.log("\n=== BUILDING SALARY MAP (Per Service) ===");
              salaries.forEach((salary: any) => {
                if (salary.paidTasks && Array.isArray(salary.paidTasks)) {
                  salary.paidTasks.forEach((paidTask: any) => {
                    const bookingId =
                      paidTask.booking?.toString() || paidTask.booking;
                    const bookingNumber = paidTask.bookingNumber;
                    const taskDate = paidTask.taskDate; 
                    const serviceName = paidTask.service; 

                    const serviceDate = taskDate
                      ? new Date(taskDate).toISOString().split("T")[0]
                      : "";
                    const uniqueKey = `${bookingId}-${serviceDate}`;
                    const uniqueKeyWithNumber = bookingNumber
                      ? `${bookingNumber}-${serviceDate}`
                      : null;

                    const salaryInfo = {
                      amount: paidTask.amount || 0,
                      paymentDate: paidTask.paymentDate,
                      paymentStatus: salary.paymentStatus,
                      bookingNumber: bookingNumber,
                      taskDate: taskDate,
                      service: serviceName,
                    };

                    salaryMap.set(uniqueKey, salaryInfo);

                    if (uniqueKeyWithNumber) {
                      salaryMap.set(uniqueKeyWithNumber, salaryInfo);
                    }

                    console.log(
                      `Mapped service: ${uniqueKey} → amount=${paidTask.amount}, status=${salary.paymentStatus}, paymentDate=${paidTask.paymentDate}`,
                    );
                  });
                }
              });
              console.log("Salary Map Keys:", Array.from(salaryMap.keys()));
              const tasks: any[] = [];
              console.log("\n=== PROCESSING BOOKINGS ===");
              bookings.forEach((booking: any) => {
                if (
                  booking.functionDetailsList &&
                  Array.isArray(booking.functionDetailsList)
                ) {
                  booking.functionDetailsList.forEach((service: any) => {
                    if (
                      service.assignedStaff &&
                      Array.isArray(service.assignedStaff)
                    ) {
                      const isAssigned = service.assignedStaff.some(
                        (s: any) =>
                          s._id === selectedStaffId || s === selectedStaffId,
                      );

                      if (isAssigned) {
                        const bookingIdStr =
                          booking._id?.toString() || booking._id;
                        const bookingNumberStr = booking.bookingNumber;
                        const serviceDate = service.date
                          ? new Date(service.date).toISOString().split("T")[0]
                          : "";

                        const uniqueKey = `${bookingIdStr}-${serviceDate}`;
                        const uniqueKeyWithNumber = bookingNumberStr
                          ? `${bookingNumberStr}-${serviceDate}`
                          : null;

                        let salaryInfo = salaryMap.get(uniqueKey);
                        if (!salaryInfo && uniqueKeyWithNumber) {
                          salaryInfo = salaryMap.get(uniqueKeyWithNumber);
                        }

                        if (!salaryInfo) {
                          salaryInfo = {
                            amount: 0,
                            paymentDate: null,
                            paymentStatus: "pending",
                          };
                        }

                        const serviceTypeArray =
                          service.serviceType &&
                          Array.isArray(service.serviceType)
                            ? service.serviceType
                            : [];

                        console.log("Processing service:", {
                          bookingNumber: booking.bookingNumber,
                          serviceName: service.service,
                          serviceType: serviceTypeArray,
                          serviceDate: service.date,
                          uniqueKey: uniqueKey,
                          hasServiceType: !!service.serviceType,
                          serviceTypeFromDb: service.serviceType,
                          salaryStatus: salaryInfo.paymentStatus,
                          salaryAmount: salaryInfo.amount,
                          paymentDate: salaryInfo.paymentDate,
                        });

                        const taskObj = {
                          _id: `${bookingIdStr}-${service.date}`,
                          booking: {
                            _id: booking._id,
                            bookingId: booking.bookingNumber,
                          },
                          bookingNumber: booking.bookingNumber,
                          title: service.service || booking.serviceNeeded,
                          bookingService:
                            service.service || booking.serviceNeeded,
                          serviceType: serviceTypeArray,
                          serviceCategory: service.serviceCategory,
                          scheduledDate:
                            service.date || booking.functionDetails?.date,
                          date: service.date || booking.functionDetails?.date,
                          salaryPaid: salaryInfo.amount || 0,
                          paymentDate: salaryInfo.paymentDate,
                          paymentStatus: salaryInfo.paymentStatus || "pending",
                        };

                        tasks.push(taskObj);

                        console.log(
                          `Task: ${booking.bookingNumber} - ${service.service}`,
                        );
                        console.log(
                          `  Service Type: [${serviceTypeArray.join(", ")}]`,
                        );
                        console.log(
                          `  Status: ${salaryInfo.paymentStatus}, Amount: ${salaryInfo.amount}, Date: ${salaryInfo.paymentDate}`,
                        );
                      }
                    }
                  });
                }
              });

              console.log("\n=== FINAL TASKS ===");
              console.log("Total Tasks:", tasks.length);
              console.log("Tasks:", JSON.stringify(tasks, null, 2));

              tasks.sort((a: any, b: any) => {
                const dateA = new Date(a.date || a.scheduledDate).getTime();
                const dateB = new Date(b.date || b.scheduledDate).getTime();
                return dateA - dateB;
              });

              console.log("Sorted Tasks:", JSON.stringify(tasks, null, 2));

              reportData.tasks = tasks;
              reportData.attendance = [];
            } catch (taskErr) {
              console.error("Error fetching bookings or salary:", taskErr);
              reportData.tasks = [];
              reportData.attendance = [];
            }
          } else {
            try {
              const attRes = await attendanceAPI.getAttendance({
                staff: selectedStaffId,
                startDate,
                endDate,
              });

              console.log("Attendance Raw Response:", attRes);

              let attendance = [];
              if (Array.isArray(attRes)) {
                attendance = attRes;
              } else if (attRes?.data && Array.isArray(attRes.data)) {
                attendance = attRes.data;
              } else if (
                attRes?.attendance &&
                Array.isArray(attRes.attendance)
              ) {
                attendance = attRes.attendance;
              }

              console.log("Processed Attendance:", attendance);

              reportData.attendance = attendance;
              reportData.tasks = [];
            } catch (attErr) {
              console.error("Error fetching attendance:", attErr);
              reportData.attendance = [];
              reportData.tasks = [];
            }
          }

          setStaffData(reportData);
          break;
        }

        case "client": {
          const rows: any[] = [];
          try {
            const clientRes = await clientAPI.getClient(selectedClientId);
            const clientObj = clientRes?.data || clientRes;
            setSelectedClient(clientObj);

            const bookingsRes = await bookingAPI.getBookings({
              branch: selectedBranchId,
              startDate,
              endDate,
            });
            const allBookings = Array.isArray(bookingsRes)
              ? bookingsRes
              : bookingsRes?.data || bookingsRes?.bookings || [];

            const ownBookings = allBookings.filter(
              (b: any) =>
                String(b.client?._id || b.client || "") ===
                String(selectedClientId),
            );

            let invoiceDateByBooking: Record<string, string> = {};
            try {
              const invRes = await clientAPI.getClientInvoices(
                selectedClientId,
                {
                  startDate,
                  endDate,
                },
              );
              const invoices = Array.isArray(invRes)
                ? invRes
                : invRes?.data || invRes?.invoices || [];
              invoices.forEach((inv: any) => {
                if (inv.booking && inv.invoiceDate) {
                  const bId = inv.booking?._id || inv.booking;
                  invoiceDateByBooking[String(bId)] = new Date(inv.invoiceDate)
                    .toISOString()
                    .split("T")[0];
                }
              });
            } catch (e) {
              console.warn("Failed to load client invoices:", e);
            }

            ownBookings.forEach((booking: any) => {
              const bookingId = booking._id?.toString() || booking._id;
              const invoiceDate = invoiceDateByBooking[bookingId] || "";
              const servicesArray = Array.isArray(booking.services)
                ? booking.services
                : [];
              const fdl = Array.isArray(booking.functionDetailsList)
                ? booking.functionDetailsList
                : [];

              fdl.forEach((svc: any) => {
                const svcDate = svc.date ? new Date(svc.date) : null;
                const sDate = startDate ? new Date(startDate) : null;
                const eDate = endDate ? new Date(endDate) : null;
                if (svcDate && sDate && eDate) {
                  if (svcDate < sDate || svcDate > eDate) return;
                }

                const matchItem = servicesArray.find((it: any) => {
                  const svcName = String(
                    svc.service || booking.serviceNeeded || "",
                  ).toLowerCase();
                  const itName = String(it.service || "").toLowerCase();
                  if (itName !== svcName) return false;
                  const svcType = Array.isArray(svc.serviceType)
                    ? String(svc.serviceType[0] || "").toLowerCase()
                    : String(svc.serviceType || "").toLowerCase();
                  const itType = Array.isArray(it.serviceType)
                    ? String(it.serviceType[0] || "").toLowerCase()
                    : String(it.serviceType || "").toLowerCase();
                  if (svcType && itType) {
                    return svcType === itType;
                  }
                  return true;
                });
                const amountForService = matchItem?.rate ?? null;

                rows.push({
                  booking: booking,
                  type: "own",
                  bookingNumber: booking.bookingNumber,
                  bookingDate: svc.date
                    ? new Date(svc.date).toISOString().split("T")[0]
                    : booking.functionDetails?.date
                      ? new Date(booking.functionDetails.date)
                          .toISOString()
                          .split("T")[0]
                      : "",
                  invoiceDate,
                  serviceName: svc.service || booking.serviceNeeded || "",
                  serviceType: Array.isArray(svc.serviceType)
                    ? svc.serviceType
                    : [],
                  amountForService,
                  venueName:
                    (typeof svc.venue === "string"
                      ? svc.venue
                      : svc.venue?.name) ||
                    (typeof booking.functionDetails?.venue === "string"
                      ? booking.functionDetails?.venue
                      : booking.functionDetails?.venue?.name) ||
                    "",
                  venueAddress:
                    svc.venue?.address ||
                    svc.venue?.location ||
                    booking.functionDetails?.venue?.address ||
                    "",
                  startTime:
                    svc.startTime ||
                    svc.time?.start ||
                    booking.functionDetails?.time?.start ||
                    svc.time ||
                    "",
                  endTime:
                    svc.endTime ||
                    svc.time?.end ||
                    booking.functionDetails?.time?.end ||
                    "",
                  assignedBooking: "",
                  professionalPaidAmount: 0,
                  inventoryName: "",
                  inventoryRentAmount: 0,
                  paymentStatus: booking.paymentStatus || "pending",
                });
              });
            });

            try {
              const paymentsRes = await paymentAPI.getPayments({
                client: selectedClientId,
                limit: 1000,
              });
              const payments = Array.isArray(paymentsRes)
                ? paymentsRes
                : paymentsRes?.data || paymentsRes?.payments || [];
              setClientPayments(payments);
            } catch (e) {
              console.warn("Failed to load payments for client:", e);
              setClientPayments([]);
            }

            const isProfessional = String(clientObj?.category || "")
              .toLowerCase()
              .includes("professional");

            if (isProfessional) {
              const bookingsRes = await bookingAPI.getBookings({
                branch: selectedBranchId,
                startDate,
                endDate,
              });
              const allBookings = Array.isArray(bookingsRes)
                ? bookingsRes
                : bookingsRes?.data || bookingsRes?.bookings || [];

              let paymentsRes: any = [];
              try {
                paymentsRes = await paymentAPI.getPayments({
                  client: selectedClientId,
                });
              } catch (e) {
                console.warn("Failed to load payments for professional:", e);
              }
              const payments = Array.isArray(paymentsRes)
                ? paymentsRes
                : paymentsRes?.data || paymentsRes?.payments || [];
              

              
              const paidByBooking: Record<string, number> = {};
              payments.forEach((p: any) => {
                const bookingId = p.booking
                  ? String(p.booking?._id || p.booking)
                  : null;
                if (bookingId) {
                  
                  let appliedTotal = 0;
                  if (
                    Array.isArray(p.allocations) &&
                    p.allocations.length > 0
                  ) {
                    p.allocations.forEach((a: any) => {
                      if (a.booking) {
                        const aid = String(a.booking?._id || a.booking);
                        paidByBooking[aid] =
                          (paidByBooking[aid] || 0) +
                          Number(a.appliedAmount || a.amount || 0);
                        appliedTotal += Number(
                          a.appliedAmount || a.amount || 0,
                        );
                      }
                    });
                  }
                  if (!appliedTotal) {
                    paidByBooking[bookingId] =
                      (paidByBooking[bookingId] || 0) + Number(p.amount || 0);
                  }
                }
              });

              
              allBookings.forEach((booking: any) => {
                const bookingId = String(booking._id || "");
                const fdl = Array.isArray(booking.functionDetailsList)
                  ? booking.functionDetailsList
                  : [];

                let remainingPaid = paidByBooking[bookingId] || 0;

                fdl.forEach((svc: any) => {
                  const staffAssigned = Array.isArray(svc.outsourceStaff)
                    ? svc.outsourceStaff.some(
                        (x: any) =>
                          String(x.personId?._id || x.personId || "") ===
                          selectedClientId,
                      )
                    : false;
                  const equipmentAssigned = Array.isArray(
                    svc.outsourceEquipment,
                  )
                    ? svc.outsourceEquipment.filter(
                        (x: any) =>
                          String(
                            x.rentingFromPersonId?._id ||
                              x.rentingFromPersonId ||
                              "",
                          ) === selectedClientId,
                      )
                    : [];

                  if (
                    staffAssigned ||
                    (equipmentAssigned && equipmentAssigned.length > 0)
                  ) {
                    
                    console.log("=== PROFESSIONAL ASSIGNMENT DEBUG ===");
                    console.log("Booking:", booking.bookingNumber);
                    console.log("Service:", svc.service);
                    console.log("Selected Client ID:", selectedClientId);
                    console.log(
                      "OutsourceStaff full array:",
                      JSON.stringify(svc.outsourceStaff, null, 2),
                    );
                    console.log(
                      "OutsourceEquipment full array:",
                      JSON.stringify(svc.outsourceEquipment, null, 2),
                    );

                    const staffRent = staffAssigned
                      ? (svc.outsourceStaff || [])
                          .filter((x: any) => {
                            const personIdStr = String(
                              x.personId?._id || x.personId || "",
                            );
                            console.log(
                              "Comparing personId:",
                              personIdStr,
                              "with selectedClientId:",
                              selectedClientId,
                              "Match:",
                              personIdStr === selectedClientId,
                            );
                            return personIdStr === selectedClientId;
                          })
                          .reduce((s: number, x: any) => {
                            console.log(
                              "Adding rentingAmount:",
                              x.rentingAmount,
                              "Type:",
                              typeof x.rentingAmount,
                            );
                            return s + Number(x.rentingAmount || 0);
                          }, 0)
                      : 0;
                    const equipRent = (equipmentAssigned || []).reduce(
                      (s: number, x: any) => s + Number(x.rentingAmount || 0),
                      0,
                    );
                    const totalRent = staffRent + equipRent;

                    console.log("Staff Assigned:", staffAssigned);
                    console.log("Equipment Assigned:", equipmentAssigned);
                    console.log("Staff Rent:", staffRent);
                    console.log("Equipment Rent:", equipRent);
                    console.log("Total Rent:", totalRent);

                    const paidHere = Math.min(
                      totalRent,
                      Math.max(0, remainingPaid),
                    );
                    remainingPaid = Math.max(0, remainingPaid - paidHere);

                    console.log("Paid Here:", paidHere);
                    console.log("Remaining Paid Pool:", remainingPaid);

                    rows.push({
                      booking: booking,
                      type: "professional",
                      bookingNumber: booking.bookingNumber,
                      bookingDate: svc.date
                        ? new Date(svc.date).toISOString().split("T")[0]
                        : booking.functionDetails?.date
                          ? new Date(booking.functionDetails.date)
                              .toISOString()
                              .split("T")[0]
                          : "",
                      invoiceDate: "", 
                      serviceName: svc.service || booking.serviceNeeded || "",
                      serviceType: Array.isArray(svc.serviceType)
                        ? svc.serviceType
                        : [],
                      amountForService: totalRent, 
                      assignedBooking: booking.bookingNumber,
                      professionalPaidAmount: staffRent, 
                      assignedStaffNames: staffAssigned
                        ? (svc.outsourceStaff || [])
                            .filter((x: any) => {
                              const personIdStr = String(
                                x.personId?._id || x.personId || "",
                              );
                              return personIdStr === selectedClientId;
                            })
                            .map(
                              (x: any) =>
                                x.personId?.name ||
                                x.personId?.personName ||
                                x.name ||
                                x.personName ||
                                String(x.personId || ""),
                            )
                            .filter(Boolean)
                            .join(", ")
                        : "",
                      inventoryName:
                        equipmentAssigned && equipmentAssigned.length > 0
                          ? equipmentAssigned
                              .map((x: any) => x.name || x.modelNo || x.sku)
                              .filter(Boolean)
                              .join(", ")
                          : "",
                      inventoryRentAmount: equipRent,
                      paymentStatus: paidHere >= totalRent ? "paid" : "pending",
                      
                      venueName:
                        (typeof svc.venue === "string"
                          ? svc.venue
                          : svc.venue?.name) ||
                        (typeof booking.functionDetails?.venue === "string"
                          ? booking.functionDetails?.venue
                          : booking.functionDetails?.venue?.name) ||
                        "",
                      venueAddress:
                        svc.venue?.address ||
                        svc.venue?.location ||
                        booking.functionDetails?.venue?.address ||
                        "",
                      startTime:
                        svc.startTime ||
                        svc.time?.start ||
                        booking.functionDetails?.time?.start ||
                        svc.time ||
                        "",
                      endTime:
                        svc.endTime ||
                        svc.time?.end ||
                        booking.functionDetails?.time?.end ||
                        "",
                    });
                  }
                });
              });
            }
            rows.sort((a: any, b: any) => {
              const da = new Date(a.bookingDate || a.date || 0).getTime();
              const db = new Date(b.bookingDate || b.date || 0).getTime();
              return da - db;
            });

            
            const bookingRows: any[] = [];
            const serviceRows: any[] = [];

            
            rows.forEach((r: any) => {
              if (r.type === "own") {
                
                bookingRows.push({
                  booking: r.booking,
                  bookingNumber: r.bookingNumber,
                  bookingDate: r.bookingDate,
                  serviceNeeded: r.serviceName,
                  serviceType: r.serviceType || [],
                  venueName: r.venueName || r.venue?.name || "",
                  venueAddress: r.venueAddress || r.venue?.address || "",
                  startTime: r.startTime || r.time?.start || "",
                  endTime: r.endTime || r.time?.end || "",
                  paymentStatus:
                    r.paymentStatus || r.booking?.paymentStatus || "pending",
                  amountForService: r.amountForService || 0,
                });

                
                
              } else if (r.type === "professional") {
                
                serviceRows.push(r);
              } else {
                
                serviceRows.push(r);
              }
            });

            setClientBookingRows(bookingRows);
            setClientServiceRows(serviceRows);
            setClientReportRows(serviceRows);
          } catch (err) {
            console.error("Failed to generate client report:", err);
            setClientBookingRows([]);
            setClientServiceRows([]);
            setClientReportRows([]);
          }
          break;
        }

        case "income": {
          try {
            const paymentsRes = await paymentAPI.getPayments({
              branch: selectedBranchId,
              startDate,
              endDate,
              limit: 1000,
            });
            const payments = Array.isArray(paymentsRes)
              ? paymentsRes
              : paymentsRes?.data || paymentsRes || [];

            const incomeRows = (payments || []).map((p: any) => {
              const bookingNumbers: string[] = [];
              if (Array.isArray(p.allocations)) {
                p.allocations.forEach((a: any) => {
                  if (a.booking && typeof a.booking === "object") {
                    bookingNumbers.push(
                      a.booking.bookingNumber || a.booking._id,
                    );
                  } else if (a.booking) bookingNumbers.push(String(a.booking));
                });
              }
              if (p.booking && p.booking.bookingNumber) {
                bookingNumbers.push(p.booking.bookingNumber);
              }

              return {
                date: p.date
                  ? new Date(p.date).toISOString().split("T")[0]
                  : "",
                receiptNumber: p.receiptNumber || "",
                clientName: p.client?.name || "-",
                clientPhone: p.client?.phone || "-",
                amount: Number(p.amount || 0),
                method: p.method || "",
                reference: p.reference || "",
                notes: p.notes || "",
                bookings: bookingNumbers.filter(Boolean).join(", "),
              };
            });

            setIncomeData(incomeRows);
          } catch (err) {
            console.error("Failed to generate income statement:", err);
            setIncomeData([]);
          }
          break;
        }

        case "expense": {
          
          try {
            const expenseCategories: any = {
              inventory: [],
              salary: [],
              daily: [],
              loan: [],
              outsource: [],
              fixed: [],
              total: 0,
            };

            
            try {
              const invRes = await inventoryAPI.getInventory({
                branch: selectedBranchId,
                startDate,
                endDate,
                limit: 1000, 
              });
              
              const invCandidates =
                Array.isArray(invRes) && invRes
                  ? invRes
                  : invRes?.data?.docs ||
                    invRes?.data?.items ||
                    invRes?.data ||
                    invRes?.docs ||
                    invRes?.inventory ||
                    [];
              const invArray = Array.isArray(invCandidates)
                ? invCandidates
                : [];

              expenseCategories.inventory = invArray.map((item: any) => {
                const isEmi =
                  String(item.buyingMethod || "").toLowerCase() === "emi";

                const quantity = item.quantity || 1;
                const normalTotal = (item.purchasePrice || 0) * quantity;

                const emiDownPayment =
                  Number(item.emiDetails?.downPayment) ||
                  Number(item.downPayment) ||
                  0;

                return {
                  name: item.name,
                  category: item.category,
                  purchasePrice: item.purchasePrice || 0,
                  quantity,
                  purchaseDate: item.purchaseDate || item.date || null,
                  buyingMethod: item.buyingMethod || "",
                  emiDetails: item.emiDetails || null,

                  
                  total: isEmi ? emiDownPayment : normalTotal,

                  supplier: item.supplier || null,
                  supplierName: item.supplier?.name || item.supplierName || "",
                  supplierContact:
                    item.supplier?.phone ||
                    item.supplier?.contact ||
                    item.supplierContact ||
                    "",
                };
              });

              
              try {
                const s = startDate ? new Date(startDate) : null;
                const e = endDate ? new Date(endDate) : null;
                if (s && e) {
                  expenseCategories.inventory =
                    expenseCategories.inventory.filter((it: any) => {
                      const pd = it.purchaseDate
                        ? new Date(it.purchaseDate)
                        : null;
                      if (!pd) return false;
                      
                      e.setHours(23, 59, 59, 999);
                      return pd >= s && pd <= e;
                    });
                }
              } catch (err) {
                
              }
            } catch (e) {
              console.warn("Failed to load inventory expenses:", e);
            }

            
            try {
              const staffRes = await staffAPI.getStaff({
                branch: selectedBranchId,
              });
              const staffList = Array.isArray(staffRes)
                ? staffRes
                : staffRes?.data || staffRes?.staff || [];

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              for (const staff of staffList) {
                try {
                  const salaryRes = await staffAPI.getStaffSalary(staff._id, {
                    startDate,
                    endDate,
                  });
                  const salaries = Array.isArray(salaryRes)
                    ? salaryRes
                    : salaryRes?.data || salaryRes?.salaries || [];

                  salaries.forEach((salary: any) => {
                    
                    if (salary.paidTasks && Array.isArray(salary.paidTasks)) {
                      salary.paidTasks.forEach((task: any) => {
                        const taskDate = task.taskDate
                          ? new Date(task.taskDate)
                          : null;
                        
                        if (taskDate && sDate && eDate) {
                          if (taskDate >= sDate && taskDate <= eDate) {
                            expenseCategories.salary.push({
                              staffName: staff.name,
                              staffType: staff.staffType || staff.salaryType,
                              paymentDate: salary.paymentDate || salary.date,
                              taskDate: task.taskDate,
                              bookingNumber: task.bookingNumber || "-",
                              service: task.service || "-",
                              amount: task.amount || 0,
                              status: salary.paymentStatus || "pending",
                            });
                          }
                        } else if (!sDate || !eDate) {
                          expenseCategories.salary.push({
                            staffName: staff.name,
                            staffType: staff.staffType || staff.salaryType,
                            paymentDate: salary.paymentDate || salary.date,
                            taskDate: task.taskDate,
                            bookingNumber: task.bookingNumber || "-",
                            service: task.service || "-",
                            amount: task.amount || 0,
                            status: salary.paymentStatus || "pending",
                          });
                        }
                      });
                    }
                  });
                } catch (e) {
                  console.warn(
                    `Failed to load salary for staff ${staff._id}:`,
                    e,
                  );
                }
              }
            } catch (e) {
              console.warn("Failed to load staff expenses:", e);
            }

            
            try {
              
              const analyticsRes = await expenseAPI.getFinanceAnalytics({
                branch: selectedBranchId,
                startDate,
                endDate,
              });
              const dailyCandidates =
                analyticsRes?.data?.expenseCategories?.daily ||
                analyticsRes?.expenseCategories?.daily ||
                analyticsRes?.data?.daily ||
                analyticsRes?.daily ||
                [];
              const dailyArray = Array.isArray(dailyCandidates)
                ? dailyCandidates
                : [];
              expenseCategories.daily = dailyArray.map((exp: any) => ({
                date: exp.date,
                purpose: exp.purpose,
                amount: exp.amount || 0,
                category: exp.category,
                
                paidBy: exp.paidBy || exp.paidByName || exp.paidById || null,
                branch: exp.branch || exp.branchName || exp.branchId || null,
                notes: exp.notes || exp.note || exp.description || "",
              }));
            } catch (e) {
              console.warn("Failed to load daily expenses:", e);
            }

            
            try {
              const loanRes = await loanAPI.listLoans({
                branch: selectedBranchId,
              });
              const loans = Array.isArray(loanRes)
                ? loanRes
                : loanRes?.data || loanRes?.loans || [];

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              loans.forEach((loan: any) => {
                if (Array.isArray(loan.repayments)) {
                  loan.repayments.forEach((repay: any) => {
                    
                    const repayDate = repay.date ? new Date(repay.date) : null;
                    if (repayDate && sDate && eDate) {
                      if (repayDate >= sDate && repayDate <= eDate) {
                        expenseCategories.loan.push({
                          loanName:
                            loan.type === "bank"
                              ? loan.bankName
                              : loan.client?.name,
                          date: repay.date,
                          amount: repay.amount || 0,
                        });
                      }
                    } else if (!sDate || !eDate) {
                      expenseCategories.loan.push({
                        loanName:
                          loan.type === "bank"
                            ? loan.bankName
                            : loan.client?.name,
                        date: repay.date,
                        amount: repay.amount || 0,
                      });
                    }
                  });
                }
              });
            } catch (e) {
              console.warn("Failed to load loan expenses:", e);
            }

            
            try {
              const bookingsRes = await bookingAPI.getBookings({
                branch: selectedBranchId,
                startDate,
                endDate,
              });
              const bookings = Array.isArray(bookingsRes)
                ? bookingsRes
                : bookingsRes?.data || bookingsRes?.bookings || [];

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              bookings.forEach((booking: any) => {
                const fdl = Array.isArray(booking.functionDetailsList)
                  ? booking.functionDetailsList
                  : [];

                fdl.forEach((svc: any) => {
                  
                  const svcDate = svc.date ? new Date(svc.date) : null;
                  if (svcDate && sDate && eDate) {
                    if (svcDate < sDate || svcDate > eDate) return;
                  }

                  
                  if (Array.isArray(svc.outsourceStaff)) {
                    svc.outsourceStaff.forEach((staff: any) => {
                      expenseCategories.outsource.push({
                        type: "Staff",
                        booking: booking.bookingNumber,
                        name: staff.name,
                        phone: staff.phone,
                        amount: staff.rentingAmount || 0,
                        date: svc.date,
                      });
                    });
                  }

                  
                  if (Array.isArray(svc.outsourceEquipment)) {
                    svc.outsourceEquipment.forEach((equip: any) => {
                      expenseCategories.outsource.push({
                        type: "Equipment",
                        booking: booking.bookingNumber,
                        name: equip.name || equip.modelNo,
                        vendor: equip.rentingFromPersonName,
                        amount: equip.rentingAmount || 0,
                        date: svc.date,
                      });
                    });
                  }
                });
              });
            } catch (e) {
              console.warn("Failed to load outsource expenses:", e);
            }

            
            try {
              const fixedRes = await fixedExpenseAPI.getFixedExpenses({
                branch: selectedBranchId,
              });
              let fixed = Array.isArray(fixedRes)
                ? fixedRes
                : fixedRes?.data || fixedRes?.expenses || [];

              
              console.debug("fixedRes (raw)", fixedRes);
              
              console.debug(
                "fixed (parsed)",
                fixed?.map
                  ? fixed.map((f: any) => f.title || f.name || f._id)
                  : fixed,
              );

              
              try {
                if (
                  (!Array.isArray(fixed) || fixed.length < 2) &&
                  selectedBranchId
                ) {
                  const tryAll = await fixedExpenseAPI.getFixedExpenses({
                    active: true,
                  });
                  const maybeAll = Array.isArray(tryAll)
                    ? tryAll
                    : tryAll?.data || tryAll?.expenses || [];
                  if (
                    Array.isArray(maybeAll) &&
                    maybeAll.length > (fixed?.length || 0)
                  ) {
                    fixed = maybeAll;
                    
                    console.debug(
                      "fixed fallback: used active=true result",
                      fixed.map((f: any) => f.title || f.name || f._id),
                    );
                  }
                }
              } catch (err) {
                
              }

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              
              fixed.forEach((exp: any) => {
                const payments = Array.isArray(exp.payments)
                  ? exp.payments
                  : [];
                const normalized = payments.map((p: any) => ({
                  date: p.month || p.paidAt || null,
                  amount: p.amount || exp.amount || 0,
                  paid: !!p.paid,
                  paidAt: p.paidAt || null,
                }));

                
                const inRange = normalized.filter((p: any) => {
                  if (!p.date) return false;
                  const pd = new Date(p.date);
                  if (sDate && eDate) return pd >= sDate && pd <= eDate;
                  return true;
                });

                
                const row: any = {
                  name: exp.title || exp.name,
                  category: exp.category,
                  frequency: exp.recurrence || exp.frequency,
                  emiDetails: exp.emiDetails || exp.emiDetail || null,
                  payments: normalized,
                  paymentDates: inRange.map((p: any) => p.date),
                  paid: inRange.some((p: any) => p.paid === true),
                  amount: inRange.reduce(
                    (s: number, p: any) => s + (Number(p.amount) || 0),
                    0,
                  ),
                };

                
                if (row.paymentDates.length === 0) {
                  const expDate = exp.startDate || exp.createdAt || null;
                  if (expDate) {
                    const d = new Date(expDate);
                    if (!sDate || !eDate || (d >= sDate && d <= eDate)) {
                      row.date = expDate;
                      row.amount = exp.amount || row.amount || 0;
                    }
                  }
                }

                
                
                expenseCategories.fixed.push(row);
              });
            } catch (e) {
              console.warn("Failed to load fixed expenses:", e);
            }

            
            const total =
              expenseCategories.inventory.reduce(
                (s: number, i: any) => s + (i.total || 0),
                0,
              ) +
              expenseCategories.salary.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              ) +
              expenseCategories.daily.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              ) +
              expenseCategories.loan.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              ) +
              expenseCategories.outsource.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              ) +
              expenseCategories.fixed.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              );

            expenseCategories.total = total;
            setExpenseData(expenseCategories);
          } catch (err) {
            console.error("Failed to generate expense statement:", err);
            setExpenseData({
              inventory: [],
              salary: [],
              daily: [],
              loan: [],
              outsource: [],
              fixed: [],
              total: 0,
            });
          }
          break;
        }

        case "balanceSheet": {
          
          try {
            
            const paymentsRes = await paymentAPI.getPayments({
              branch: selectedBranchId,
              startDate,
              endDate,
              limit: 1000,
            });
            const payments = Array.isArray(paymentsRes)
              ? paymentsRes
              : paymentsRes?.data || paymentsRes || [];

            const totalIncome = (payments || []).reduce(
              (sum: number, p: any) => sum + (Number(p.amount) || 0),
              0,
            );

            
            const expenseCategories: any = {
              inventory: [],
              salary: [],
              daily: [],
              loan: [],
              outsource: [],
              fixed: [],
              total: 0,
            };

            
            try {
              const invRes = await inventoryAPI.getInventory({
                branch: selectedBranchId,
                startDate,
                endDate,
                limit: 1000,
              });
              const invCandidates =
                Array.isArray(invRes) && invRes
                  ? invRes
                  : invRes?.data?.docs ||
                    invRes?.data?.items ||
                    invRes?.data ||
                    invRes?.docs ||
                    invRes?.inventory ||
                    [];
              const invArray = Array.isArray(invCandidates)
                ? invCandidates
                : [];

              expenseCategories.inventory = invArray.map((item: any) => {
                const isEmi =
                  String(item.buyingMethod || "").toLowerCase() === "emi";
                const quantity = item.quantity || 1;
                const normalTotal = (item.purchasePrice || 0) * quantity;
                const emiDownPayment =
                  Number(item.emiDetails?.downPayment) ||
                  Number(item.downPayment) ||
                  0;

                return {
                  name: item.name,
                  category: item.category,
                  total: isEmi ? emiDownPayment : normalTotal,
                  purchaseDate: item.purchaseDate || item.date || null,
                };
              });

              
              try {
                const s = startDate ? new Date(startDate) : null;
                const e = endDate ? new Date(endDate) : null;
                if (s && e) {
                  expenseCategories.inventory =
                    expenseCategories.inventory.filter((it: any) => {
                      const pd = it.purchaseDate
                        ? new Date(it.purchaseDate)
                        : null;
                      if (!pd) return false;
                      e.setHours(23, 59, 59, 999);
                      return pd >= s && pd <= e;
                    });
                }
              } catch (err) {
                
              }
            } catch (e) {
              console.warn("Failed to load inventory expenses:", e);
            }

            
            try {
              const staffRes = await staffAPI.getStaff({
                branch: selectedBranchId,
              });
              const staffList = Array.isArray(staffRes)
                ? staffRes
                : staffRes?.data || staffRes?.staff || [];

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              for (const staff of staffList) {
                try {
                  const salaryRes = await staffAPI.getStaffSalary(staff._id, {
                    startDate,
                    endDate,
                  });
                  const salaries = Array.isArray(salaryRes)
                    ? salaryRes
                    : salaryRes?.data || salaryRes?.salaries || [];

                  salaries.forEach((salary: any) => {
                    if (salary.paidTasks && Array.isArray(salary.paidTasks)) {
                      salary.paidTasks.forEach((task: any) => {
                        const taskDate = task.taskDate
                          ? new Date(task.taskDate)
                          : null;
                        if (taskDate && sDate && eDate) {
                          if (taskDate < sDate || taskDate > eDate) return;
                        }
                        expenseCategories.salary.push({
                          staffName: staff.name,
                          amount: task.amount || 0,
                        });
                      });
                    }
                  });
                } catch (e) {
                  console.warn(`Failed to load salary for ${staff.name}:`, e);
                }
              }
            } catch (e) {
              console.warn("Failed to load salary expenses:", e);
            }

            
            try {
              const analyticsRes = await expenseAPI.getFinanceAnalytics({
                branch: selectedBranchId,
                startDate,
                endDate,
              });
              const dailyCandidates =
                analyticsRes?.data?.expenseCategories?.daily ||
                analyticsRes?.expenseCategories?.daily ||
                analyticsRes?.data?.daily ||
                analyticsRes?.daily ||
                [];
              const dailyArray = Array.isArray(dailyCandidates)
                ? dailyCandidates
                : [];
              expenseCategories.daily = dailyArray.map((exp: any) => ({
                purpose: exp.purpose,
                amount: exp.amount || 0,
              }));
            } catch (e) {
              console.warn("Failed to load daily expenses:", e);
            }

            
            try {
              const loanRes = await loanAPI.listLoans({
                branch: selectedBranchId,
              });
              const loans = Array.isArray(loanRes)
                ? loanRes
                : loanRes?.data || loanRes?.loans || [];

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              loans.forEach((loan: any) => {
                if (loan.repayments && Array.isArray(loan.repayments)) {
                  loan.repayments.forEach((rep: any) => {
                    const repDate = rep.date ? new Date(rep.date) : null;
                    if (repDate && sDate && eDate) {
                      if (repDate < sDate || repDate > eDate) return;
                    }
                    expenseCategories.loan.push({
                      loanName:
                        loan.type === "bank"
                          ? loan.bankName
                          : loan.client?.name,
                      amount: rep.amount || 0,
                    });
                  });
                }
              });
            } catch (e) {
              console.warn("Failed to load loan repayments:", e);
            }

            
            try {
              const bookingsRes = await bookingAPI.getBookings({
                branch: selectedBranchId,
                startDate,
                endDate,
              });
              const bookings = Array.isArray(bookingsRes)
                ? bookingsRes
                : bookingsRes?.data || bookingsRes?.bookings || [];

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              bookings.forEach((booking: any) => {
                const fdl = Array.isArray(booking.functionDetailsList)
                  ? booking.functionDetailsList
                  : [];

                fdl.forEach((svc: any) => {
                  const svcDate = svc.date ? new Date(svc.date) : null;
                  if (svcDate && sDate && eDate) {
                    if (svcDate < sDate || svcDate > eDate) return;
                  }

                  if (Array.isArray(svc.outsourceStaff)) {
                    svc.outsourceStaff.forEach((staff: any) => {
                      expenseCategories.outsource.push({
                        type: "Staff",
                        name: staff.name,
                        amount: staff.rentingAmount || 0,
                      });
                    });
                  }

                  if (Array.isArray(svc.outsourceEquipment)) {
                    svc.outsourceEquipment.forEach((equip: any) => {
                      expenseCategories.outsource.push({
                        type: "Equipment",
                        name: equip.name || equip.modelNo,
                        amount: equip.rentingAmount || 0,
                      });
                    });
                  }
                });
              });
            } catch (e) {
              console.warn("Failed to load outsource expenses:", e);
            }

            
            try {
              const fixedRes = await fixedExpenseAPI.getFixedExpenses({
                branch: selectedBranchId,
              });
              let fixed = Array.isArray(fixedRes)
                ? fixedRes
                : fixedRes?.data || fixedRes?.expenses || [];

              
              if (
                (!Array.isArray(fixed) || fixed.length < 2) &&
                selectedBranchId
              ) {
                try {
                  const tryAll = await fixedExpenseAPI.getFixedExpenses({
                    active: true,
                  });
                  const maybeAll = Array.isArray(tryAll)
                    ? tryAll
                    : tryAll?.data || tryAll?.expenses || [];
                  if (
                    Array.isArray(maybeAll) &&
                    maybeAll.length > (fixed?.length || 0)
                  ) {
                    fixed = maybeAll;
                  }
                } catch (err) {
                  
                }
              }

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              fixed.forEach((exp: any) => {
                const payments = Array.isArray(exp.payments)
                  ? exp.payments
                  : [];
                const normalized = payments.map((p: any) => ({
                  date: p.month || p.paidAt || null,
                  amount: p.amount || exp.amount || 0,
                  paid: !!p.paid,
                }));

                const inRange = normalized.filter((p: any) => {
                  if (!p.date) return false;
                  const pd = new Date(p.date);
                  if (sDate && eDate) return pd >= sDate && pd <= eDate;
                  return true;
                });

                const amountInRange = inRange.reduce(
                  (s: number, p: any) => s + (Number(p.amount) || 0),
                  0,
                );

                if (amountInRange > 0) {
                  expenseCategories.fixed.push({
                    name: exp.title || exp.name,
                    amount: amountInRange,
                  });
                } else if (inRange.length === 0) {
                  
                  const expDate = exp.startDate || exp.createdAt || null;
                  if (expDate) {
                    const d = new Date(expDate);
                    if (!sDate || !eDate || (d >= sDate && d <= eDate)) {
                      expenseCategories.fixed.push({
                        name: exp.title || exp.name,
                        amount: exp.amount || 0,
                      });
                    }
                  }
                }
              });
            } catch (e) {
              console.warn("Failed to load fixed expenses:", e);
            }

            
            const totalExpense =
              expenseCategories.inventory.reduce(
                (s: number, i: any) => s + (i.total || 0),
                0,
              ) +
              expenseCategories.salary.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              ) +
              expenseCategories.daily.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              ) +
              expenseCategories.loan.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              ) +
              expenseCategories.outsource.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              ) +
              expenseCategories.fixed.reduce(
                (s: number, i: any) => s + (i.amount || 0),
                0,
              );

            
            const profitOrLoss = totalIncome - totalExpense;

            setBalanceSheetData({
              income: {
                total: totalIncome,
                details: payments.map((p: any) => ({
                  date: p.date,
                  clientName: p.client?.name || "-",
                  amount: p.amount || 0,
                  receiptNumber: p.receiptNumber || "",
                })),
              },
              expense: {
                total: totalExpense,
                categories: expenseCategories,
              },
              profit: profitOrLoss > 0 ? profitOrLoss : 0,
              loss: profitOrLoss < 0 ? Math.abs(profitOrLoss) : 0,
              netProfitLoss: profitOrLoss,
            });
          } catch (err) {
            console.error("Failed to generate balance sheet:", err);
            setBalanceSheetData({
              income: { total: 0, details: [] },
              expense: { total: 0, details: [] },
              profit: 0,
              loss: 0,
              netProfitLoss: 0,
            });
          }
          break;
        }

        case "dues": {
          
          try {
            const bookingsRes = await bookingAPI.getBookings({
              branch: selectedBranchId,
              startDate,
              endDate,
            });
            const bookings = Array.isArray(bookingsRes)
              ? bookingsRes
              : bookingsRes?.data || bookingsRes?.bookings || [];

            const duesRows: any[] = [];

            for (const booking of bookings) {
              
              const totalAmount = Number(booking.pricing?.totalAmount) || 0;
              const remainingAmount =
                Number(booking.pricing?.remainingAmount) || 0;
              const paidAmount = totalAmount - remainingAmount;

              
              if (remainingAmount > 0) {
                duesRows.push({
                  bookingNumber: booking.bookingNumber || "-",
                  bookingDate: booking.bookingDate || booking.createdAt,
                  clientName: booking.client?.name || "-",
                  clientPhone: booking.client?.phone || "-",
                  eventType: booking.eventType || "-",
                  eventDate: booking.eventDate || "-",
                  totalAmount: totalAmount,
                  paidAmount: paidAmount,
                  duesAmount: remainingAmount,
                  paymentStatus: booking.paymentStatus || "pending",
                });
              }
            }

            
            duesRows.sort((a, b) => {
              const dateA = new Date(a.bookingDate).getTime();
              const dateB = new Date(b.bookingDate).getTime();
              return dateA - dateB;
            });

            setDuesData(duesRows);
          } catch (err) {
            console.error("Failed to generate dues statement:", err);
            setDuesData([]);
          }
          break;
        }
      }

      setShowPreview(true);
      addNotification({
        type: "success",
        title: "Report Generated",
        message: "Report has been generated successfully",
      });
    } catch (err: any) {
      console.error("Failed to generate report:", err);
      addNotification({
        type: "error",
        title: "Generation Failed",
        message: err.message || "Failed to generate report",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = async () => {
    try {
      let ref = null;
      let filename = "";

      switch (activeReport) {
        case "loan":
          ref = loanPdfRef;
          filename = `loan-statement-${startDate}-to-${endDate}.pdf`;
          break;
        case "task":
          ref = taskPdfRef;
          filename = `task-statement-${startDate}-to-${endDate}.pdf`;
          break;
        case "pending":
          ref = pendingPdfRef;
          filename = `pending-work-${startDate}-to-${endDate}.pdf`;
          break;
        case "staff":
          ref = staffPdfRef;
          filename = `staff-statement-${selectedStaffId}-${startDate}-to-${endDate}.pdf`;
          break;
        case "client":
          ref = clientPdfRef;
          const clientName = selectedClient?.name || "Client";
          const dateRange = `${startDate}-to-${endDate}`;
          filename = `AMP/${dateRange}/${clientName}.pdf`;
          break;
        case "income":
          ref = incomePdfRef;
          filename = `income-statement-${startDate}-to-${endDate}.pdf`;
          break;
        case "expense":
          ref = expensePdfRef;
          filename = `expense-statement-${startDate}-to-${endDate}.pdf`;
          break;
        case "balanceSheet":
          ref = balanceSheetPdfRef;
          filename = `balance-sheet-${startDate}-to-${endDate}.pdf`;
          break;
        case "dues":
          ref = duesPdfRef;
          filename = `dues-statement-${startDate}-to-${endDate}.pdf`;
          break;
      }

      if (ref && ref.current) {
        const orientation =
          activeReport === "task" ||
          activeReport === "expense" ||
          activeReport === "client" ||
          activeReport === "balanceSheet" ||
          activeReport === "dues"
            ? "landscape"
            : "portrait";
        await generateDocumentPDF(ref, filename, orientation);
        console.debug("PDF generated and saved:", filename, orientation);
        addNotification({
          type: "success",
          title: "PDF Downloaded",
          message: "Report has been downloaded successfully",
        });
      } else {
        addNotification({
          type: "error",
          title: "No Preview",
          message:
            "No preview available to download. Generate the report and open Preview first.",
        });
      }
    } catch (err: any) {
      console.error("Failed to download PDF:", err);
      addNotification({
        type: "error",
        title: "Download Failed",
        message: err.message || "Failed to download PDF",
      });
    }
  };

  const reportTypes = [
    { id: "task", label: "Task Statement", icon: ClipboardList },
    { id: "staff", label: "Staff Statement", icon: Users },
    { id: "loan", label: "Loan Statement", icon: IndianRupee },
    { id: "client", label: "Client Report", icon: Users },
    { id: "income", label: "Income Statement", icon: IndianRupee },
    { id: "expense", label: "Expense Statement", icon: IndianRupee },
    { id: "balanceSheet", label: "Balance Sheet", icon: FileText },
    { id: "dues", label: "Dues Statement", icon: IndianRupee },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <FileText className="h-7 w-7 text-blue-600" />
                Special Reports
              </h1>
              <p className="text-gray-600 mt-1">
                Generate detailed reports for loans, tasks, staff, and pending
                work
              </p>
            </div>
          </div>
        </div>

        {(user?.role === "chairman" ||
          user?.additionalRoles?.includes("chairman")) && (
          <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
            <div className="flex items-center gap-2 mb-4">
              <Building2 className="h-5 w-5 text-blue-600" />
              <h3 className="text-lg font-semibold">Step 1: Select Branch</h3>
            </div>
            <div className="max-w-md">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Branch
              </label>
              <select
                value={selectedBranchId}
                onChange={(e) => {
                  setSelectedBranchId(e.target.value);
                  setShowPreview(false);
                }}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Select Branch</option>
                {branches.map((branch) => (
                  <option key={branch._id} value={branch._id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <FileText className="h-5 w-5 text-blue-600" />
            <h3 className="text-lg font-semibold">
              {user?.role === "chairman" ||
              user?.additionalRoles?.includes("chairman")
                ? "Step 2: Select Report Type"
                : "Select Report Type"}
            </h3>
          </div>
          {(user?.role === "chairman" ||
            user?.additionalRoles?.includes("chairman")) &&
            !selectedBranchId && (
              <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                <p className="text-yellow-800 text-sm">
                  Please select a branch first to continue
                </p>
              </div>
            )}
          <div
            className={`grid grid-cols-2 md:grid-cols-3 gap-4 ${
              (user?.role === "chairman" ||
                user?.additionalRoles?.includes("chairman")) &&
              !selectedBranchId
                ? "opacity-50 pointer-events-none"
                : ""
            }`}
          >
            {reportTypes.map((type) => (
              <button
                key={type.id}
                onClick={() => {
                  setActiveReport(type.id as ReportType);
                  setShowPreview(false);
                }}
                disabled={
                  (user?.role === "chairman" ||
                    user?.additionalRoles?.includes("chairman")) &&
                  !selectedBranchId
                }
                className={`p-4 rounded-lg border-2 transition-all ${
                  activeReport === type.id
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-gray-200 hover:border-blue-300"
                }`}
              >
                <type.icon className="h-8 w-8 mx-auto mb-2" />
                <p className="text-sm font-medium text-center">{type.label}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="h-5 w-5 text-blue-600" />
            <h3 className="text-lg font-semibold">
              {user?.role === "chairman" ||
              user?.additionalRoles?.includes("chairman")
                ? "Step 3: Set Date Range & Filters"
                : "Set Date Range & Filters"}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="inline h-4 w-4 mr-1" />
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="inline h-4 w-4 mr-1" />
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {user?.role !== "chairman" &&
              !user?.additionalRoles?.includes("chairman") && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Building2 className="inline h-4 w-4 mr-1" />
                    Branch
                  </label>
                  <select
                    value={selectedBranchId}
                    onChange={(e) => {
                      setSelectedBranchId(e.target.value);
                      setShowPreview(false);
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    disabled={user?.branchId ? true : false}
                  >
                    <option value="">Select Branch</option>
                    {branches.map((branch) => (
                      <option key={branch._id} value={branch._id}>
                        {branch.name || branch.code}
                      </option>
                    ))}
                  </select>
                </div>
              )}

            {activeReport === "staff" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Users className="inline h-4 w-4 mr-1" />
                  Staff Member *
                </label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select Staff</option>
                  {staffList.map((staff) => (
                    <option key={staff._id} value={staff._id}>
                      {staff.name} - {staff.designation}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeReport === "client" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Users className="inline h-4 w-4 mr-1" />
                  Client *
                </label>
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select Client</option>
                  {clientList.map((client) => (
                    <option key={client._id} value={client._id}>
                      {client.name} - {client.category}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="mt-6">
            <h4 className="text-sm font-medium text-gray-700 mb-3">
              {user?.role === "chairman" ||
              user?.additionalRoles?.includes("chairman")
                ? "Step 4: Generate Report"
                : "Generate Report"}
            </h4>
            <div className="flex gap-4">
              <button
                onClick={handleGenerateReport}
                disabled={loading || !selectedBranchId}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <FileText className="h-5 w-5" />
                {loading ? "Generating..." : "Generate Report"}
              </button>

              {showPreview && (
                <>
                  <button
                    onClick={handleDownloadPDF}
                    className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-2"
                  >
                    <Download className="h-5 w-5" />
                    Download PDF
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {showPreview && (
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-lg font-semibold mb-4">Report Preview</h3>

            <div className="border border-gray-300 rounded-lg overflow-auto bg-gray-100 p-4">
              {activeReport === "loan" && loanData.length > 0 && (
                <LoanStatementPDF
                  ref={loanPdfRef}
                  loans={loanData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {activeReport === "task" && taskData.length > 0 && (
                <TaskStatementPDF
                  ref={taskPdfRef}
                  tasks={taskData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {activeReport === "staff" && staffData && (
                <StaffStatementPDF
                  ref={staffPdfRef}
                  data={staffData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {activeReport === "client" &&
                selectedClient &&
                (clientBookingRows.length > 0 ||
                  clientServiceRows.length > 0) && (
                  <ClientReportPDF
                    ref={clientPdfRef}
                    bookingRows={clientBookingRows}
                    rows={clientServiceRows}
                    client={selectedClient}
                    branch={selectedBranch}
                    startDate={startDate}
                    endDate={endDate}
                    payments={clientPayments}
                  />
                )}

              {activeReport === "income" && incomeData.length > 0 && (
                <div
                  ref={incomePdfRef}
                  className="overflow-x-auto bg-white rounded-lg border p-4"
                >
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-start">
                      <img
                        src={logo}
                        alt="Logo"
                        className="h-16 w-16 mr-3 object-contain"
                      />
                      <div>
                        <div className="font-bold">
                          Abeer Motion Picture Pvt. Ltd.
                        </div>
                        <div className="text-sm">Income Statement</div>
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <div className="font-semibold">
                        Prepared On: {new Date().toLocaleDateString()}
                      </div>
                      <div>
                        Statement Period: {startDate} to {endDate}
                      </div>
                      {selectedBranch && (
                        <div>Branch: {selectedBranch.name}</div>
                      )}
                    </div>
                  </div>

                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-700">
                          Date
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-700">
                          Receipt#
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-700">
                          Client
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-700">
                          Phone
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-700">
                          Bookings
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-700">
                          Method
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-700">
                          Reference
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-700">
                          Notes
                        </th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-700">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {incomeData.map((row, idx) => (
                        <tr key={idx} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-sm text-gray-800">
                            {row.date || "-"}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-800">
                            {row.receiptNumber || "-"}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-800">
                            {row.clientName || "-"}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-800">
                            {row.clientPhone || "-"}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-800">
                            {row.bookings || "-"}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-800">
                            {row.method || "-"}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-800">
                            {row.reference || "-"}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-800">
                            {row.notes || "-"}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-800 text-right">
                            ₹{(row.amount || 0).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-green-50 font-bold">
                        <td
                          colSpan={8}
                          className="px-4 py-3 text-sm text-right"
                        >
                          Total Received:
                        </td>
                        <td className="px-4 py-3 text-sm text-right text-green-700">
                          ₹
                          {incomeData
                            .reduce((s: any, r: any) => s + (r.amount || 0), 0)
                            .toFixed(2)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {activeReport === "expense" && (
                <div ref={expensePdfRef} className="space-y-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-start">
                      <img
                        src={logo}
                        alt="Logo"
                        className="h-16 w-16 mr-3 object-contain"
                      />
                      <div>
                        <div className="font-bold">
                          Abeer Motion Picture Pvt. Ltd.
                        </div>
                        <div className="text-sm">Expense Statement</div>
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <div className="font-semibold">
                        Prepared On: {new Date().toLocaleDateString()}
                      </div>
                      <div>
                        Statement Period: {startDate} to {endDate}
                      </div>
                      {selectedBranch && (
                        <div>Branch: {selectedBranch.name}</div>
                      )}
                    </div>
                  </div>

                  <div className="bg-white rounded-lg border overflow-hidden">
                    <h4 className="text-md font-semibold p-4 bg-gray-50 border-b">
                      1. Inventory Expenses
                    </h4>
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Item Name
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Purchase Date
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Category
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Buying Method
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Supplier
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Supplier Contact
                          </th>
                          <th className="px-4 py-2 text-right text-xs font-medium">
                            Purchase Price
                          </th>
                          <th className="px-4 py-2 text-right text-xs font-medium">
                            Quantity
                          </th>
                          <th className="px-4 py-2 text-right text-xs font-medium">
                            Total
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {isPlaceholder(expenseData.inventory) ? (
                          <tr>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm text-right">--</td>
                            <td className="px-4 py-2 text-sm text-right">--</td>
                            <td className="px-4 py-2 text-sm text-right">--</td>
                          </tr>
                        ) : (
                          expenseData.inventory.map(
                            (item: any, idx: number) => (
                              <tr key={idx}>
                                <td className="px-4 py-2 text-sm">
                                  {item.name || "--"}
                                </td>
                                <td className="px-4 py-2 text-sm">
                                  {item.purchaseDate
                                    ? formatDateDMY(item.purchaseDate)
                                    : "--"}
                                </td>
                                <td className="px-4 py-2 text-sm">
                                  {item.category || "--"}
                                </td>
                                <td className="px-4 py-2 text-sm">
                                  {item.buyingMethod || "--"}
                                </td>
                                <td className="px-4 py-2 text-sm">
                                  {(item.supplier &&
                                    (item.supplier.name ||
                                      item.supplierName)) ||
                                    item.supplierName ||
                                    "--"}
                                </td>
                                <td className="px-4 py-2 text-sm">
                                  {(item.supplier &&
                                    (item.supplier.phone ||
                                      item.supplier.contact ||
                                      item.supplier.mobile)) ||
                                    item.supplierContact ||
                                    "--"}
                                </td>
                                <td className="px-4 py-2 text-sm text-right">
                                  {renderAmount(item.purchasePrice)}
                                </td>
                                <td className="px-4 py-2 text-sm text-right">
                                  {item.quantity === undefined ||
                                  item.quantity === null
                                    ? "--"
                                    : item.quantity}
                                </td>
                                <td className="px-4 py-2 text-sm text-right">
                                  {renderAmount(item.total)}
                                </td>
                              </tr>
                            ),
                          )
                        )}
                        <tr className="bg-blue-50 font-semibold">
                          <td
                            colSpan={8}
                            className="px-4 py-2 text-sm text-right"
                          >
                            Subtotal:
                          </td>
                          <td className="px-4 py-2 text-sm text-right">
                            {isPlaceholder(expenseData.inventory)
                              ? "--"
                              : `₹${expenseData.inventory
                                  .reduce(
                                    (s: number, i: any) =>
                                      s + (Number(i.total) || 0),
                                    0,
                                  )
                                  .toFixed(2)}`}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {Array.isArray(expenseData.inventory) &&
                      expenseData.inventory.length > 0 && (
                        <div className="mt-4 p-4 bg-gray-50 rounded">
                          <h5 className="font-semibold mb-2">
                            Inventory Category Summary
                          </h5>
                          <div className="flex flex-wrap gap-4 text-sm">
                            {(() => {
                              const map: Record<string, number> = {};
                              expenseData.inventory.forEach((it: any) => {
                                const key = it.category || "Unspecified";
                                map[key] =
                                  (map[key] || 0) + Number(it.total || 0);
                              });
                              return Object.keys(map).map((k) => (
                                <div
                                  key={k}
                                  className="bg-white border px-3 py-1 rounded"
                                >
                                  <strong>{k}:</strong> ₹{map[k].toFixed(2)}
                                </div>
                              ));
                            })()}
                          </div>
                        </div>
                      )}
                  </div>

                  <div className="bg-white rounded-lg border overflow-hidden">
                    <h4 className="text-md font-semibold p-4 bg-gray-50 border-b">
                      2. Salary Expenses
                    </h4>
                    <table className="min-w-full border-collapse border border-gray-300">
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Staff Name
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Type
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Task Date
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Booking#
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Service
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Payment Dates
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Status
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-right text-xs font-medium">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {isPlaceholder(expenseData.salary) ? (
                          <tr>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm text-right">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm text-center">
                              --
                            </td>
                          </tr>
                        ) : (
                          expenseData.salary.map((item: any, idx: number) => (
                            <tr key={idx} className="hover:bg-gray-50">
                              <td className="border border-gray-300 px-3 py-2 text-sm">
                                {item.staffName || "--"}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-sm">
                                {item.staffType || "--"}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-sm">
                                {item.taskDate
                                  ? new Date(item.taskDate).toLocaleDateString()
                                  : "--"}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-sm">
                                {item.bookingNumber || "--"}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-sm">
                                {item.service || "--"}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-sm">
                                {item.paymentDate
                                  ? new Date(
                                      item.paymentDate,
                                    ).toLocaleDateString()
                                  : "--"}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-sm text-right">
                                {renderAmount(item.amount)}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-sm text-center">
                                <span
                                  className={`px-2 py-1 rounded-full text-xs ${
                                    item.status === "paid"
                                      ? "bg-green-100 text-green-700"
                                      : "bg-yellow-100 text-yellow-700"
                                  }`}
                                >
                                  {item.status || "--"}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                        <tr className="bg-gray-50 font-bold">
                          <td
                            colSpan={6}
                            className="border border-gray-300 px-3 py-2 text-sm text-right"
                          >
                            Subtotal:
                          </td>
                          <td className="border border-gray-300 px-3 py-2 text-sm text-right">
                            {isPlaceholder(expenseData.salary)
                              ? "--"
                              : `₹${expenseData.salary
                                  .reduce(
                                    (s: number, i: any) =>
                                      s + (Number(i.amount) || 0),
                                    0,
                                  )
                                  .toLocaleString("en-IN")}`}
                          </td>
                          <td className="border border-gray-300"></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white rounded-lg border overflow-hidden">
                    <h4 className="text-md font-semibold p-4 bg-gray-50 border-b">
                      3. Daily Expenses
                    </h4>

                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Date
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Purpose
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Paid By
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Branch
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Notes
                          </th>
                          <th className="px-4 py-2 text-right text-xs font-medium">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {isPlaceholder(expenseData.daily) ? (
                          <tr>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm text-right">--</td>
                          </tr>
                        ) : (
                          expenseData.daily.map((item: any, idx: number) => (
                            <tr key={idx}>
                              <td className="px-4 py-2 text-sm">
                                {item.date ? formatDateDMY(item.date) : "--"}
                              </td>
                              <td className="px-4 py-2 text-sm">
                                <span className="inline-block bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-xs font-medium">
                                  {item.purpose || "--"}
                                </span>
                              </td>
                              <td className="px-4 py-2 text-sm">
                                {(item.paidBy &&
                                  (item.paidBy.name || item.paidBy)) ||
                                  "-"}
                              </td>
                              <td className="px-4 py-2 text-sm">
                                {(item.branch &&
                                  (item.branch.name || item.branch)) ||
                                  branches.find(
                                    (b) =>
                                      String(b._id) === String(item.branch),
                                  )?.name ||
                                  "-"}
                              </td>
                              <td className="px-4 py-2 text-sm">
                                {item.notes || item.note || "-"}
                              </td>
                              <td className="px-4 py-2 text-sm text-right">
                                {renderAmount(item.amount)}
                              </td>
                            </tr>
                          ))
                        )}
                        <tr className="bg-blue-50 font-semibold">
                          <td
                            colSpan={5}
                            className="px-4 py-2 text-sm text-right"
                          >
                            Subtotal:
                          </td>
                          <td className="px-4 py-2 text-sm text-right">
                            {isPlaceholder(expenseData.daily)
                              ? "--"
                              : `₹${expenseData.daily
                                  .reduce(
                                    (s: number, i: any) =>
                                      s + (Number(i.amount) || 0),
                                    0,
                                  )
                                  .toFixed(2)}`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                    {Array.isArray(expenseData.daily) &&
                      expenseData.daily.length > 0 && (
                        <div className="mt-4 p-4 bg-gray-50 rounded">
                          <h5 className="font-semibold mb-2">
                            Purpose Summary
                          </h5>
                          <div className="flex flex-wrap gap-4 text-sm">
                            {(() => {
                              const map: Record<string, number> = {};
                              expenseData.daily.forEach((it: any) => {
                                const key = it.purpose || "Unspecified";
                                map[key] =
                                  (map[key] || 0) + Number(it.amount || 0);
                              });
                              return Object.keys(map).map((k) => (
                                <div
                                  key={k}
                                  className="bg-white border px-3 py-1 rounded"
                                >
                                  <strong>{k}:</strong> ₹{map[k].toFixed(2)}
                                </div>
                              ));
                            })()}
                          </div>
                        </div>
                      )}
                  </div>

                  <div className="bg-white rounded-lg border overflow-hidden">
                    <h4 className="text-md font-semibold p-4 bg-gray-50 border-b">
                      4. Loan Expenses
                    </h4>
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Loan Name
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Date
                          </th>
                          <th className="px-4 py-2 text-right text-xs font-medium">
                            Amount Paid
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {isPlaceholder(expenseData.loan) ? (
                          <tr>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm text-right">--</td>
                          </tr>
                        ) : (
                          expenseData.loan.map((item: any, idx: number) => (
                            <tr key={idx}>
                              <td className="px-4 py-2 text-sm">
                                {item.loanName || "--"}
                              </td>
                              <td className="px-4 py-2 text-sm">
                                {item.date
                                  ? new Date(item.date).toLocaleDateString()
                                  : "--"}
                              </td>
                              <td className="px-4 py-2 text-sm text-right">
                                {renderAmount(item.amount)}
                              </td>
                            </tr>
                          ))
                        )}
                        <tr className="bg-blue-50 font-semibold">
                          <td
                            colSpan={2}
                            className="px-4 py-2 text-sm text-right"
                          >
                            Subtotal:
                          </td>
                          <td className="px-4 py-2 text-sm text-right">
                            {isPlaceholder(expenseData.loan)
                              ? "--"
                              : `₹${expenseData.loan
                                  .reduce(
                                    (s: number, i: any) =>
                                      s + (Number(i.amount) || 0),
                                    0,
                                  )
                                  .toFixed(2)}`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white rounded-lg border overflow-hidden">
                    <h4 className="text-md font-semibold p-4 bg-gray-50 border-b">
                      5. Outsource Expenses
                    </h4>
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Type
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Booking
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Name
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium">
                            Date
                          </th>
                          <th className="px-4 py-2 text-right text-xs font-medium">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {isPlaceholder(expenseData.outsource) ? (
                          <tr>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm">--</td>
                            <td className="px-4 py-2 text-sm text-right">--</td>
                          </tr>
                        ) : (
                          expenseData.outsource.map(
                            (item: any, idx: number) => (
                              <tr key={idx}>
                                <td className="px-4 py-2 text-sm">
                                  {item.type || "--"}
                                </td>
                                <td className="px-4 py-2 text-sm">
                                  {item.booking || "--"}
                                </td>
                                <td className="px-4 py-2 text-sm">
                                  {item.type === "Staff" && (item.name || "--")}

                                  {item.type === "Equipment" && (
                                    <>
                                      {item.vendor || "--"}
                                      {item.vendor && item.name && (
                                        <span className="text-gray-500 text-sm">
                                          {" - "}
                                          {item.name}
                                        </span>
                                      )}
                                    </>
                                  )}
                                </td>

                                <td className="px-4 py-2 text-sm">
                                  {item.date
                                    ? new Date(item.date).toLocaleDateString()
                                    : "--"}
                                </td>
                                <td className="px-4 py-2 text-sm text-right">
                                  {renderAmount(item.amount)}
                                </td>
                              </tr>
                            ),
                          )
                        )}
                        <tr className="bg-blue-50 font-semibold">
                          <td
                            colSpan={4}
                            className="px-4 py-2 text-sm text-right"
                          >
                            Subtotal:
                          </td>
                          <td className="px-4 py-2 text-sm text-right">
                            {isPlaceholder(expenseData.outsource)
                              ? "--"
                              : `₹${expenseData.outsource
                                  .reduce(
                                    (s: number, i: any) =>
                                      s + (Number(i.amount) || 0),
                                    0,
                                  )
                                  .toFixed(2)}`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white rounded-lg border overflow-hidden">
                    <h4 className="text-md font-semibold p-4 bg-gray-50 border-b">
                      6. Fixed Expenses (Electricity, Office Rent, etc.)
                    </h4>
                    <table className="min-w-full border-collapse border border-gray-300">
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Name
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Category
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Frequency
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            EMI Details
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Payment Date
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-left text-xs font-medium">
                            Status
                          </th>
                          <th className="border border-gray-300 px-3 py-2 text-right text-xs font-medium">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {isPlaceholder(expenseData.fixed) ? (
                          <tr>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm">
                              --
                            </td>
                            <td className="border border-gray-300 px-3 py-2 text-sm text-right">
                              --
                            </td>
                          </tr>
                        ) : (
                          expenseData.fixed.map((item: any, idx: number) => {
                            const paymentsToShow = Array.isArray(item.payments)
                              ? item.payments.filter((p: any) => {
                                  
                                  const raw =
                                    p.paidAt || p.date || p.month || null;
                                  if (!raw) return false;
                                  const pd = new Date(raw);
                                  if (isNaN(pd.getTime())) return false;
                                  const s = startDate
                                    ? new Date(startDate)
                                    : null;
                                  const e = endDate ? new Date(endDate) : null;
                                  if (s) s.setHours(0, 0, 0, 0);
                                  if (e) e.setHours(23, 59, 59, 999);
                                  if (s && e) return pd >= s && pd <= e;
                                  return true;
                                })
                              : [];

                            return (
                              <tr key={idx} className="hover:bg-gray-50">
                                <td className="border border-gray-300 px-3 py-2 text-sm">
                                  {item.name || "--"}
                                </td>
                                <td className="border border-gray-300 px-3 py-2 text-sm">
                                  {item.category || "--"}
                                </td>
                                <td className="border border-gray-300 px-3 py-2 text-sm">
                                  {item.frequency || "--"}
                                </td>
                                <td className="border border-gray-300 px-3 py-2 text-sm">
                                  {item.emiDetails ? (
                                    <div className="text-sm">
                                      {item.emiDetails.months !== undefined && (
                                        <div>
                                          Months: {item.emiDetails.months}
                                        </div>
                                      )}
                                      {item.emiDetails.monthlyAmount !==
                                        undefined && (
                                        <div>
                                          Monthly:{" "}
                                          {renderAmount(
                                            item.emiDetails.monthlyAmount,
                                          )}
                                        </div>
                                      )}
                                      {item.emiDetails.downPayment !==
                                        undefined && (
                                        <div>
                                          Down:{" "}
                                          {renderAmount(
                                            item.emiDetails.downPayment,
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    "--"
                                  )}
                                </td>
                                <td className="border border-gray-300 px-3 py-2 text-sm">
                                  {paymentsToShow.length > 0 ? (
                                    <div className="flex flex-col gap-1">
                                      {paymentsToShow.map(
                                        (p: any, i: number) => (
                                          <span key={i} className="text-sm">
                                            {formatDateDMY(p.date)} —{" "}
                                            {renderAmount(p.amount)}{" "}
                                            {p.paid ? (
                                              <span className="text-green-700">
                                                (Paid
                                                {p.paidAt
                                                  ? ` ${formatDateDMY(
                                                      p.paidAt,
                                                    )}`
                                                  : ""}
                                                )
                                              </span>
                                            ) : (
                                              <span className="text-amber-700">
                                                (Unpaid)
                                              </span>
                                            )}
                                          </span>
                                        ),
                                      )}
                                    </div>
                                  ) : item.date ? (
                                    <span>{formatDateDMY(item.date)}</span>
                                  ) : (
                                    "--"
                                  )}
                                </td>
                                <td className="border border-gray-300 px-3 py-2 text-sm">
                                  {item.paid ? (
                                    <span className="text-green-700 font-semibold">
                                      Paid
                                    </span>
                                  ) : (
                                    <span className="text-amber-700">
                                      Unpaid
                                    </span>
                                  )}
                                </td>
                                <td className="border border-gray-300 px-3 py-2 text-sm text-right">
                                  {renderAmount(item.amount)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                        <tr className="bg-gray-50 font-bold">
                          <td
                            colSpan={6}
                            className="border border-gray-300 px-3 py-2 text-sm text-right"
                          >
                            Subtotal:
                          </td>
                          <td className="border border-gray-300 px-3 py-2 text-sm text-right">
                            {isPlaceholder(expenseData.fixed)
                              ? "--"
                              : `₹${expenseData.fixed
                                  .reduce(
                                    (s: number, i: any) =>
                                      s + (Number(i.amount) || 0),
                                    0,
                                  )
                                  .toLocaleString("en-IN")}`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-gradient-to-r from-red-50 to-red-100 rounded-lg border-2 border-red-300 p-6">
                    <h4 className="text-lg font-bold mb-4 text-red-800">
                      Total Expense Summary
                    </h4>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                      <div>
                        <p className="text-gray-600">Inventory</p>
                        <p className="font-semibold">
                          {isPlaceholder(expenseData.inventory)
                            ? "--"
                            : `₹${expenseData.inventory
                                .reduce(
                                  (s: number, i: any) =>
                                    s + (Number(i.total) || 0),
                                  0,
                                )
                                .toFixed(2)}`}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-600">Salary</p>
                        <p className="font-semibold">
                          {isPlaceholder(expenseData.salary)
                            ? "--"
                            : `₹${expenseData.salary
                                .reduce(
                                  (s: number, i: any) =>
                                    s + (Number(i.amount) || 0),
                                  0,
                                )
                                .toFixed(2)}`}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-600">Daily</p>
                        <p className="font-semibold">
                          {isPlaceholder(expenseData.daily)
                            ? "--"
                            : `₹${expenseData.daily
                                .reduce(
                                  (s: number, i: any) =>
                                    s + (Number(i.amount) || 0),
                                  0,
                                )
                                .toFixed(2)}`}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-600">Loan</p>
                        <p className="font-semibold">
                          {isPlaceholder(expenseData.loan)
                            ? "--"
                            : `₹${expenseData.loan
                                .reduce(
                                  (s: number, i: any) =>
                                    s + (Number(i.amount) || 0),
                                  0,
                                )
                                .toFixed(2)}`}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-600">Outsource</p>
                        <p className="font-semibold">
                          {isPlaceholder(expenseData.outsource)
                            ? "--"
                            : `₹${expenseData.outsource
                                .reduce(
                                  (s: number, i: any) =>
                                    s + (Number(i.amount) || 0),
                                  0,
                                )
                                .toFixed(2)}`}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-600">Fixed</p>
                        <p className="font-semibold">
                          {isPlaceholder(expenseData.fixed)
                            ? "--"
                            : `₹${expenseData.fixed
                                .reduce(
                                  (s: number, i: any) =>
                                    s + (Number(i.amount) || 0),
                                  0,
                                )
                                .toFixed(2)}`}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 pt-4 border-t-2 border-red-300">
                      <div className="flex justify-between items-center">
                        <p className="text-lg font-bold text-red-800">
                          TOTAL EXPENSES:
                        </p>
                        <p className="text-2xl font-bold text-red-800">
                          {isPlaceholder(expenseData.inventory) &&
                          isPlaceholder(expenseData.salary) &&
                          isPlaceholder(expenseData.daily) &&
                          isPlaceholder(expenseData.loan) &&
                          isPlaceholder(expenseData.outsource) &&
                          isPlaceholder(expenseData.fixed)
                            ? "--"
                            : `₹${Number(expenseData.total || 0).toFixed(2)}`}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeReport === "balanceSheet" && balanceSheetData && (
                <div ref={balanceSheetPdfRef} className="bg-white p-6">
                  {}
                  <div className="flex justify-between items-start mb-6 border-b-2 border-gray-800 pb-4">
                    <div className="flex items-start">
                      <img
                        src={logo}
                        alt="Logo"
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
                        Period: {formatDateDMY(startDate)} to{" "}
                        {formatDateDMY(endDate)}
                      </div>
                      {selectedBranch && (
                        <div className="mt-1">
                          Branch: {selectedBranch.name}
                        </div>
                      )}
                    </div>
                  </div>

                  <h2 className="text-center text-xl font-bold mb-6 bg-gray-100 p-3 border-2 border-gray-400">
                    PROFIT & LOSS STATEMENT
                  </h2>

                  {}
                  <div className="grid grid-cols-2 gap-4">
                    {}
                    <div className="border-2 border-gray-600 flex flex-col">
                      <div className="bg-red-100 border-b-2 border-gray-600 p-2">
                        <h3 className="font-bold text-center text-red-800">
                          EXPENSES
                        </h3>
                      </div>

                      <div className="p-3 flex-grow">
                        {}
                        <div className="mb-4">
                          <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                            1. Inventory Purchases
                          </div>
                          <table className="w-full text-xs">
                            <tbody>
                              {balanceSheetData.expense.categories.inventory
                                .length > 0 ? (
                                balanceSheetData.expense.categories.inventory.map(
                                  (item: any, idx: number) => (
                                    <tr
                                      key={idx}
                                      className="border-b border-gray-200"
                                    >
                                      <td className="py-1 px-2">
                                        {item.name || "Item"}
                                      </td>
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
                                    balanceSheetData.expense.categories.inventory.reduce(
                                      (s: number, i: any) => s + (i.total || 0),
                                      0,
                                    ),
                                  )}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {}
                        <div className="mb-4">
                          <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                            2. Salary Expenses
                          </div>
                          <table className="w-full text-xs">
                            <tbody>
                              {balanceSheetData.expense.categories.salary
                                .length > 0 ? (
                                balanceSheetData.expense.categories.salary.map(
                                  (item: any, idx: number) => (
                                    <tr
                                      key={idx}
                                      className="border-b border-gray-200"
                                    >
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
                                    balanceSheetData.expense.categories.salary.reduce(
                                      (s: number, i: any) =>
                                        s + (i.amount || 0),
                                      0,
                                    ),
                                  )}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {}
                        <div className="mb-4">
                          <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                            3. Daily Expenses
                          </div>
                          <table className="w-full text-xs">
                            <tbody>
                              {balanceSheetData.expense.categories.daily
                                .length > 0 ? (
                                balanceSheetData.expense.categories.daily.map(
                                  (item: any, idx: number) => (
                                    <tr
                                      key={idx}
                                      className="border-b border-gray-200"
                                    >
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
                                    balanceSheetData.expense.categories.daily.reduce(
                                      (s: number, i: any) =>
                                        s + (i.amount || 0),
                                      0,
                                    ),
                                  )}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {}
                        <div className="mb-4">
                          <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                            4. Loan Repayments
                          </div>
                          <table className="w-full text-xs">
                            <tbody>
                              {balanceSheetData.expense.categories.loan.length >
                              0 ? (
                                balanceSheetData.expense.categories.loan.map(
                                  (item: any, idx: number) => (
                                    <tr
                                      key={idx}
                                      className="border-b border-gray-200"
                                    >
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
                                    balanceSheetData.expense.categories.loan.reduce(
                                      (s: number, i: any) =>
                                        s + (i.amount || 0),
                                      0,
                                    ),
                                  )}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {}
                        <div className="mb-4">
                          <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                            5. Outsource Expenses
                          </div>
                          <table className="w-full text-xs">
                            <tbody>
                              {balanceSheetData.expense.categories.outsource
                                .length > 0 ? (
                                balanceSheetData.expense.categories.outsource.map(
                                  (item: any, idx: number) => (
                                    <tr
                                      key={idx}
                                      className="border-b border-gray-200"
                                    >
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
                                    balanceSheetData.expense.categories.outsource.reduce(
                                      (s: number, i: any) =>
                                        s + (i.amount || 0),
                                      0,
                                    ),
                                  )}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {}
                        <div className="mb-4">
                          <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                            6. Fixed Expenses
                          </div>
                          <table className="w-full text-xs">
                            <tbody>
                              {balanceSheetData.expense.categories.fixed
                                .length > 0 ? (
                                balanceSheetData.expense.categories.fixed.map(
                                  (item: any, idx: number) => (
                                    <tr
                                      key={idx}
                                      className="border-b border-gray-200"
                                    >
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
                                    balanceSheetData.expense.categories.fixed.reduce(
                                      (s: number, i: any) =>
                                        s + (i.amount || 0),
                                      0,
                                    ),
                                  )}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {}
                        {balanceSheetData.netProfitLoss > 0 && (
                          <div className="mb-2">
                            <div className="font-bold text-sm bg-green-100 p-2 border border-green-400 text-green-800">
                              Net Profit
                            </div>
                            <table className="w-full text-xs">
                              <tbody>
                                <tr className="font-bold bg-green-50">
                                  <td className="py-2 px-2">
                                    Profit for the period
                                  </td>
                                  <td className="py-2 px-2 text-right text-green-700">
                                    {renderAmount(
                                      balanceSheetData.netProfitLoss,
                                    )}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>

                      {}
                      <div className="bg-red-200 border-t-2 border-gray-600 p-3 mt-auto">
                        <div className="flex justify-between font-bold text-sm">
                          <span>TOTAL:</span>
                          <span className="text-red-800">
                            {renderAmount(
                              balanceSheetData.expense.total +
                                (balanceSheetData.netProfitLoss > 0
                                  ? balanceSheetData.netProfitLoss
                                  : 0),
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {}
                    <div className="border-2 border-gray-600 flex flex-col">
                      <div className="bg-green-100 border-b-2 border-gray-600 p-2">
                        <h3 className="font-bold text-center text-green-800">
                          INCOME
                        </h3>
                      </div>

                      <div className="p-3 flex-grow">
                        {}
                        <div className="mb-4">
                          <div className="font-semibold text-sm bg-gray-100 p-2 border-b border-gray-400">
                            Revenue from Operations
                          </div>
                          <table className="w-full text-xs">
                            <tbody>
                              {balanceSheetData.income.details.length > 0 ? (
                                balanceSheetData.income.details.map(
                                  (item: any, idx: number) => (
                                    <tr
                                      key={idx}
                                      className="border-b border-gray-200"
                                    >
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
                                  ),
                                )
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
                                  {renderAmount(balanceSheetData.income.total)}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {}
                        {balanceSheetData.netProfitLoss < 0 && (
                          <div className="mb-2">
                            <div className="font-bold text-sm bg-red-100 p-2 border border-red-400 text-red-800">
                              Net Loss
                            </div>
                            <table className="w-full text-xs">
                              <tbody>
                                <tr className="font-bold bg-red-50">
                                  <td className="py-2 px-2">
                                    Loss for the period
                                  </td>
                                  <td className="py-2 px-2 text-right text-red-700">
                                    {renderAmount(
                                      Math.abs(balanceSheetData.netProfitLoss),
                                    )}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>

                      {}
                      <div className="bg-green-200 border-t-2 border-gray-600 p-3 mt-auto">
                        <div className="flex justify-between font-bold text-sm">
                          <span>TOTAL:</span>
                          <span className="text-green-800">
                            {renderAmount(
                              balanceSheetData.income.total +
                                (balanceSheetData.netProfitLoss < 0
                                  ? Math.abs(balanceSheetData.netProfitLoss)
                                  : 0),
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {}
                  <div
                    className={`mt-6 p-4 border-2 ${
                      balanceSheetData.netProfitLoss >= 0
                        ? "bg-green-50 border-green-500"
                        : "bg-red-50 border-red-500"
                    }`}
                  >
                    <div className="text-center">
                      <div className="text-sm font-semibold mb-2">
                        {balanceSheetData.netProfitLoss >= 0
                          ? "NET PROFIT"
                          : "NET LOSS"}
                      </div>
                      <div
                        className={`text-3xl font-bold ${
                          balanceSheetData.netProfitLoss >= 0
                            ? "text-green-700"
                            : "text-red-700"
                        }`}
                      >
                        ₹
                        {Math.abs(
                          balanceSheetData.netProfitLoss,
                        ).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                      <div className="text-xs text-gray-600 mt-2">
                        Total Income:{" "}
                        {renderAmount(balanceSheetData.income.total)} | Total
                        Expenses: {renderAmount(balanceSheetData.expense.total)}
                      </div>
                    </div>
                  </div>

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
                </div>
              )}

              {activeReport === "dues" && duesData && (
                <div ref={duesPdfRef} className="bg-white p-6">
                  {}
                  <div className="flex justify-between items-start mb-6 border-b-2 border-gray-800 pb-4">
                    <div className="flex items-start">
                      <img
                        src={logo}
                        alt="Logo"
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
                        Period: {formatDateDMY(startDate)} to{" "}
                        {formatDateDMY(endDate)}
                      </div>
                      {selectedBranch && (
                        <div className="mt-1">
                          Branch: {selectedBranch.name}
                        </div>
                      )}
                    </div>
                  </div>

                  <h2 className="text-center text-xl font-bold mb-6 bg-red-100 p-3 border-2 border-red-400">
                    DUES STATEMENT - OUTSTANDING PAYMENTS
                  </h2>

                  {}
                  <div className="overflow-x-auto">
                    <table className="w-full border-2 border-gray-600 text-sm">
                      <thead>
                        <tr className="bg-gray-200 border-b-2 border-gray-600">
                          <th className="border border-gray-400 px-3 py-2 text-left">
                            S.No
                          </th>
                          <th className="border border-gray-400 px-3 py-2 text-left">
                            Booking No.
                          </th>
                          <th className="border border-gray-400 px-3 py-2 text-left">
                            Booking Date
                          </th>
                          <th className="border border-gray-400 px-3 py-2 text-left">
                            Client Name
                          </th>
                          <th className="border border-gray-400 px-3 py-2 text-left">
                            Phone
                          </th>
                          <th className="border border-gray-400 px-3 py-2 text-left">
                            Event Type
                          </th>
                          <th className="border border-gray-400 px-3 py-2 text-left">
                            Event Date
                          </th>
                          <th className="border border-gray-400 px-3 py-2 text-right">
                            Total Amount
                          </th>
                          <th className="border border-gray-400 px-3 py-2 text-right">
                            Paid Amount
                          </th>
                          <th className="border border-gray-400 px-3 py-2 text-right bg-red-50">
                            Dues Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {duesData.length > 0 ? (
                          duesData.map((row: any, idx: number) => (
                            <tr
                              key={idx}
                              className="border-b border-gray-300 hover:bg-gray-50"
                            >
                              <td className="border border-gray-300 px-3 py-2">
                                {idx + 1}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 font-medium">
                                {row.bookingNumber}
                              </td>
                              <td className="border border-gray-300 px-3 py-2">
                                {formatDateDMY(row.bookingDate)}
                              </td>
                              <td className="border border-gray-300 px-3 py-2">
                                {row.clientName}
                              </td>
                              <td className="border border-gray-300 px-3 py-2">
                                {row.clientPhone}
                              </td>
                              <td className="border border-gray-300 px-3 py-2">
                                {row.eventType}
                              </td>
                              <td className="border border-gray-300 px-3 py-2">
                                {formatDateDMY(row.eventDate)}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-right">
                                {renderAmount(row.totalAmount)}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-right text-green-700">
                                {renderAmount(row.paidAmount)}
                              </td>
                              <td className="border border-gray-300 px-3 py-2 text-right font-semibold text-red-700 bg-red-50">
                                {renderAmount(row.duesAmount)}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td
                              colSpan={10}
                              className="border border-gray-300 px-3 py-8 text-center text-gray-500"
                            >
                              No outstanding dues found for the selected period
                            </td>
                          </tr>
                        )}
                      </tbody>
                      {duesData.length > 0 && (
                        <tfoot>
                          <tr className="bg-red-100 border-t-2 border-gray-600 font-bold">
                            <td
                              colSpan={7}
                              className="border border-gray-400 px-3 py-3 text-right"
                            >
                              TOTAL:
                            </td>
                            <td className="border border-gray-400 px-3 py-3 text-right">
                              {renderAmount(
                                duesData.reduce(
                                  (sum, row) => sum + (row.totalAmount || 0),
                                  0,
                                ),
                              )}
                            </td>
                            <td className="border border-gray-400 px-3 py-3 text-right text-green-700">
                              {renderAmount(
                                duesData.reduce(
                                  (sum, row) => sum + (row.paidAmount || 0),
                                  0,
                                ),
                              )}
                            </td>
                            <td className="border border-gray-400 px-3 py-3 text-right text-red-800 bg-red-200">
                              {renderAmount(
                                duesData.reduce(
                                  (sum, row) => sum + (row.duesAmount || 0),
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
                  {duesData.length > 0 && (
                    <div className="mt-6 p-4 border-2 bg-red-50 border-red-500">
                      <div className="text-center">
                        <div className="text-sm font-semibold mb-2">
                          TOTAL OUTSTANDING DUES
                        </div>
                        <div className="text-3xl font-bold text-red-700">
                          ₹
                          {duesData
                            .reduce(
                              (sum, row) => sum + (row.duesAmount || 0),
                              0,
                            )
                            .toLocaleString("en-IN", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                        </div>
                        <div className="text-xs text-gray-600 mt-2">
                          Total Bookings with Dues: {duesData.length}
                        </div>
                      </div>
                    </div>
                  )}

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
                </div>
              )}

              {((activeReport === "loan" && loanData.length === 0) ||
                (activeReport === "task" && taskData.length === 0) ||
                (activeReport === "staff" && !staffData) ||
                (activeReport === "client" && clientReportRows.length === 0) ||
                (activeReport === "income" && incomeData.length === 0) ||
                (activeReport === "dues" && duesData.length === 0)) && (
                <div className="text-center py-12 text-gray-500">
                  <FileText className="h-16 w-16 mx-auto mb-4 text-gray-300" />
                  <p>No data available for the selected criteria</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SpecialReports;
