import ClientName from "../components/dashboard/ClientName";
import { useState, useRef, useEffect } from "react";
import DesignedDocument, {
  loadDocumentDesign,
} from "../components/designer/DesignedDocument";
import DocumentDesigner, {
  canEditDesigns,
  EditDesignButton,
} from "../components/designer/DocumentDesigner";
import FitToWidth from "../components/reports/FitToWidth";
import WhatsAppButton from "../components/whatsapp/WhatsAppButton";
import { whatsappAPI } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { useNotification } from "../contexts/NotificationContext";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import {
  FileText,
  Calendar,
  Building2,
  Users,
  ClipboardList,
  IndianRupee,
  ChevronDown,
} from "lucide-react";
import {
  LoanStatementPDF,
  TaskStatementPDF,
  StaffStatementPDF,
  ClientReportPDF,
  IncomeStatementPDF,
  ExpenseStatementPDF,
  BalanceSheetPDF,
  DuesStatementPDF,
  getDuesPeriod,
} from "../components/reports/SpecialReportsPDF";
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
  reimbursementAPI,
  advanceAPI,
  dailyExpensesAPI,
  duesStatementAPI,
} from "../services/api";

type ReportType =
  | "loan"
  | "task"
  | "staff"
  | "client"
  | "income"
  | "expense"
  | "balanceSheet"
  | "dues";

// Calendar-day key (YYYY-MM-DD) for a stored date. Fixed-expense paidAt values
// are saved as UTC midnight of the chosen day, so those use the UTC date; real
// timestamps use the local date. Comparing day keys avoids timezone drift that
// dropped payments made on the end date of the range.
const dayKey = (d: unknown): string => {
  const dt = new Date(d as string);
  if (isNaN(dt.getTime())) return "";
  const utcMidnight =
    dt.getUTCHours() === 0 &&
    dt.getUTCMinutes() === 0 &&
    dt.getUTCSeconds() === 0;
  if (utcMidnight) return dt.toISOString().slice(0, 10);
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${dt.getFullYear()}-${m}-${day}`;
};
const inDayRange = (d: unknown, from?: string, to?: string) => {
  const k = dayKey(d);
  if (!k) return false;
  if (from && k < from.slice(0, 10)) return false;
  if (to && k > to.slice(0, 10)) return false;
  return true;
};
// Fixed expenses saved without a branch belong to every branch's report.
const forBranch = (list: any[], branchId?: string) =>
  !branchId
    ? list
    : list.filter((e) => {
        const b = e?.branch?._id || e?.branch;
        return !b || String(b) === String(branchId);
      });

// In-house staff paid per booking service (Booking.functionDetailsList[].staffPayments).
// Counted as an expense on the service's event date, like outsource pay.
const loadInHouseStaffPay = async (
  branchId: string,
  from: string,
  to: string,
): Promise<any[]> => {
  try {
    const res = await bookingAPI.getBookings({
      branch: branchId,
      startDate: from,
      endDate: to,
      limit: 1000,
    });
    const list = Array.isArray(res) ? res : res?.data || res?.bookings || [];
    const rows: any[] = [];
    list.forEach((b: any) => {
      const st = String(b.status || "").toLowerCase();
      if (st === "enquiry" || st === "cancelled" || b.isDeleted) return;
      (b.functionDetailsList || []).forEach((fd: any) => {
        if (!inDayRange(fd.date, from, to)) return;
        (fd.staffPayments || []).forEach((sp: any) => {
          const amount = Number(sp.amount) || 0;
          if (amount <= 0) return;
          rows.push({
            type: "In-house Staff",
            booking: b.bookingNumber,
            name: sp.name || sp.staff?.name || "Staff",
            date: fd.date,
            amount,
          });
        });
      });
    });
    return rows;
  } catch (e) {
    console.warn("Failed to load in-house staff pay:", e);
    return [];
  }
};

const SpecialReports = () => {
  const { user } = useAuth();
  const { addNotification } = useNotification();

  const hasRole = (role: string) =>
    user?.role === role ||
    (Array.isArray(user?.additionalRoles) &&
      user?.additionalRoles.includes(role));

  const [editingDesign, setEditingDesign] = useState(false);
  const [activeReport, setActiveReport] = useState<ReportType>("task");
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    date.setMonth(date.getMonth() - 1);
    return date.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(
    () => new Date().toISOString().split("T")[0],
  );

  useEffect(() => {
    if (user?.role === "staff" && !hasRole("chairman")) setActiveReport("task");
    if (user?.role === "client") setActiveReport("client");
  }, [user]);

  const [branches, setBranches] = useState<any[]>([]);
  const [branchesStatus, setBranchesStatus] = useState<"loading" | "ready" | "failed">("loading");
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
  const [clientLoans, setClientLoans] = useState<any[]>([]);
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [clientTrueTotals, setClientTrueTotals] = useState<{
    totalAmount: number;
    totalReceived: number;
    totalRemaining: number;
  } | null>(null);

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

  const [loanData, setLoanData] = useState<any[]>([]);
  const [taskData, setTaskData] = useState<any[]>([]);
  const [staffData, setStaffData] = useState<any>(null);

  const [loading, setLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [isFilterBranchDropdownOpen, setIsFilterBranchDropdownOpen] =
    useState(false);
  const [isStaffDropdownOpen, setIsStaffDropdownOpen] = useState(false);
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);

  const loanPdfRef = useRef<HTMLDivElement>(null);
  const taskPdfRef = useRef<HTMLDivElement>(null);
  const staffPdfRef = useRef<HTMLDivElement>(null);
  const clientPdfRef = useRef<HTMLDivElement>(null);
  const incomePdfRef = useRef<HTMLDivElement>(null);
  const expensePdfRef = useRef<HTMLDivElement>(null);
  const balanceSheetPdfRef = useRef<HTMLDivElement>(null);
  const duesPdfRef = useRef<HTMLDivElement>(null);
  const [manualDuesClientId, setManualDuesClientId] = useState<string>("");
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [showImagePreviewModal, setShowImagePreviewModal] =
    useState<boolean>(false);

  const getActiveRef = () => {
    switch (activeReport) {
      case "loan":
        return loanPdfRef;
      case "task":
        return taskPdfRef;
      case "staff":
        return staffPdfRef;
      case "client":
        return clientPdfRef;
      case "income":
        return incomePdfRef;
      case "expense":
        return expensePdfRef;
      case "balanceSheet":
        return balanceSheetPdfRef;
      case "dues":
        return duesPdfRef;
      default:
        return null;
    }
  };

  const capturePageCanvases = async (): Promise<HTMLCanvasElement[] | null> => {
    await loadDocumentDesign(`report-${activeReport}`);
    // Phones show the report scaled down; capture it at full size.
    const scaled = getActiveRef()?.current?.closest<HTMLElement>("[data-fit-width]");
    const zoom = scaled?.style.zoom || "";
    if (scaled) {
      scaled.dataset.capturing = "1";
      scaled.style.zoom = "";
    }
    // html2canvas measures text with an inline image; the global "img: block"
    // rule breaks that and pushes the words down inside their rows.
    const fix = document.createElement("style");
    fix.textContent = "body > div > img { display: inline !important; }";
    if (activeReport === "loan") document.head.appendChild(fix);
    try {
      return await captureFullSizeCanvases();
    } finally {
      fix.remove();
      if (scaled) {
        delete scaled.dataset.capturing;
        scaled.style.zoom = zoom;
      }
    }
  };

  const captureFullSizeCanvases = async (): Promise<HTMLCanvasElement[] | null> => {
    const r = getActiveRef();
    const node = r?.current as HTMLElement | null;
    if (!node) {
      addNotification({
        type: "error",
        title: "Capture Failed",
        message: "Nothing to capture. Generate the report first.",
      });
      return null;
    }

    try {
      const options: any = {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#ffffff",
        logging: false,
        windowWidth: node.scrollWidth,
        windowHeight: node.scrollHeight,
        letterRendering: true,
        scrollY: -window.scrollY,
        scrollX: -window.scrollX,
      };

      const pageNodes = node.querySelectorAll?.(
        ".task-pdf, .staff-pdf-page, .loan-pdf-page, .dues-pdf-page, .client-pdf-page, .income-pdf-page, .expense-pdf-page, .balance-sheet-pdf-page",
      );
      if (pageNodes && pageNodes.length > 0) {
        const canvases: HTMLCanvasElement[] = [];
        for (let i = 0; i < pageNodes.length; i++) {
          const pageEl = pageNodes[i] as HTMLElement;
          const prevWidth = pageEl.style.width;
          const prevHeight = pageEl.style.height;
          const prevBg = pageEl.style.backgroundColor;
          const prevBoxSizing = pageEl.style.boxSizing;
          try {
            const isPortrait =
              activeReport === "staff" ||
              activeReport === "loan" ||
              activeReport === "dues";
            pageEl.style.width = isPortrait ? "210mm" : "297mm";
            pageEl.style.height = isPortrait ? "297mm" : "210mm";
            pageEl.style.backgroundColor = prevBg || "#ffffff";
            pageEl.style.boxSizing = "border-box";
            const c = await html2canvas(pageEl, options);
            canvases.push(c);
          } finally {
            pageEl.style.width = prevWidth || "";
            pageEl.style.height = prevHeight || "";
            pageEl.style.backgroundColor = prevBg || "";
            pageEl.style.boxSizing = prevBoxSizing || "";
          }
        }
        return canvases;
      }

      const prevWidth = node.style.width;
      const prevHeight = node.style.height;
      const prevBackground = node.style.backgroundColor;
      const prevBoxSizing = node.style.boxSizing;
      try {
        const isPortrait = activeReport === "staff" || activeReport === "loan";
        node.style.width = isPortrait ? "210mm" : "297mm";
        node.style.height = isPortrait ? "297mm" : "210mm";
        node.style.backgroundColor = "#ffffff";
        node.style.boxSizing = "border-box";

        const canvas = await html2canvas(node, options);
        return canvas ? [canvas] : null;
      } finally {
        node.style.width = prevWidth || "";
        node.style.height = prevHeight || "";
        node.style.backgroundColor = prevBackground || "";
        node.style.boxSizing = prevBoxSizing || "";
      }
    } catch (err: any) {
      console.error("html2canvas error:", err);
      addNotification({
        type: "error",
        title: "Capture Error",
        message: err?.message || "Failed to capture report",
      });
      return null;
    }
  };

  const handleDownloadReport = async (
    returnBlob = false,
  ): Promise<Blob | undefined> => {
    const r = getActiveRef();
    if (!r?.current) return undefined;

    const node = r.current as HTMLElement;

    // The loan statement is captured exactly as shown; its pages are filled to fit.
    const allCells = node.querySelectorAll(
      activeReport === "loan" ? "td[data-none]" : "td, th",
    );
    const originalCellStyles: Array<{ el: HTMLElement; style: string }> = [];

    allCells.forEach((cell) => {
      const htmlCell = cell as HTMLElement;

      originalCellStyles.push({
        el: htmlCell,
        style: htmlCell.getAttribute("style") || "",
      });

      htmlCell.style.verticalAlign = "top";
      htmlCell.style.paddingTop = "6px";
      htmlCell.style.paddingBottom = "18px";

      if (!htmlCell.querySelector(".top-align-wrapper")) {
        const wrapper = document.createElement("div");
        wrapper.className = "top-align-wrapper";
        wrapper.style.display = "block";
        wrapper.style.width = "100%";
        wrapper.style.textAlign = htmlCell.style.textAlign || "left";

        while (htmlCell.firstChild) {
          wrapper.appendChild(htmlCell.firstChild);
        }
        htmlCell.appendChild(wrapper);
      }
    });

    const textElements = node.querySelectorAll("div, p, span");
    const originalTextStyles: Array<{ el: HTMLElement; style: string }> = [];

    textElements.forEach((elem) => {
      const htmlElem = elem as HTMLElement;

      if (htmlElem.classList.contains("top-align-wrapper")) return;

      originalTextStyles.push({
        el: htmlElem,
        style: htmlElem.getAttribute("style") || "",
      });

      htmlElem.style.verticalAlign = "top";
    });

    node.offsetHeight;
    await new Promise((resolve) => setTimeout(resolve, 150));

    const canvases = await capturePageCanvases();

    originalCellStyles.forEach(({ el, style }) => {
      if (style) {
        el.setAttribute("style", style);
      } else {
        el.removeAttribute("style");
      }

      const wrapper = el.querySelector(".top-align-wrapper");
      if (wrapper) {
        while (wrapper.firstChild) {
          el.appendChild(wrapper.firstChild);
        }
        wrapper.remove();
      }
    });

    originalTextStyles.forEach(({ el, style }) => {
      if (style) {
        el.setAttribute("style", style);
      } else {
        el.removeAttribute("style");
      }
    });

    if (!canvases || canvases.length === 0) return undefined;

    try {
      const orientation =
        activeReport === "staff" ||
        activeReport === "loan" ||
        activeReport === "dues"
          ? "portrait"
          : "landscape";
      const pdf = new jsPDF({
        orientation: orientation as any,
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      for (let i = 0; i < canvases.length; i++) {
        const c = canvases[i];
        const imgData = c.toDataURL("image/jpeg", 0.82);
        if (i > 0) pdf.addPage();
        const canvasAspect = c.width / c.height;
        const pageAspect = pdfWidth / pdfHeight;
        let finalWidth = pdfWidth;
        let finalHeight = pdfHeight;
        let xOffset = 0;
        let yOffset = 0;
        if (canvasAspect > pageAspect) {
          finalHeight = pdfWidth / canvasAspect;
          yOffset = (pdfHeight - finalHeight) / 2;
        } else {
          finalWidth = pdfHeight * canvasAspect;
          xOffset = (pdfWidth - finalWidth) / 2;
        }
        pdf.addImage(
          imgData,
          "JPEG",
          xOffset,
          yOffset,
          finalWidth,
          finalHeight,
          undefined,
          "FAST",
        );
      }

      if (returnBlob) {
        return pdf.output("blob");
      }

      const filename = `${activeReport}_report_${startDate}_to_${endDate}.pdf`;
      try {
        pdf.save(filename);
        addNotification({
          type: "success",
          title: "Downloaded",
          message: `Report downloaded as ${filename}`,
        });
      } catch (err: any) {
        console.error("PDF save error:", err);
        addNotification({
          type: "error",
          title: "Download Failed",
          message: "Failed to save PDF. Check console for details.",
        });
      }
    } catch (errMain: any) {
      console.error("handleDownloadReport error:", errMain);
      addNotification({
        type: "error",
        title: "Download Error",
        message: errMain?.message || "Failed to generate report",
      });
    }
    return undefined;
  };

  const handlePreviewReport = async () => {
    const canvases = await capturePageCanvases();
    if (!canvases || canvases.length === 0) return;
    try {
      if (canvases.length === 1) {
        setCapturedImage(canvases[0].toDataURL("image/jpeg", 0.9));
        setShowImagePreviewModal(true);
        return;
      }

      const totalHeight = canvases.reduce((s, c) => s + c.height, 0);
      const width = canvases[0].width;
      const combined = document.createElement("canvas");
      combined.width = width;
      combined.height = totalHeight;
      const ctx = combined.getContext("2d");
      if (!ctx) throw new Error("Unable to create combined preview canvas");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, combined.width, combined.height);
      let offset = 0;
      for (const c of canvases) {
        ctx.drawImage(c, 0, offset);
        offset += c.height;
      }

      setCapturedImage(combined.toDataURL("image/jpeg", 0.9));
      setShowImagePreviewModal(true);
    } catch (err: any) {
      console.error("Preview generation failed:", err);
      addNotification({
        type: "error",
        title: "Preview Failed",
        message: err?.message || "Unable to generate preview",
      });
    }
  };
  useEffect(() => {
    const fetchMyIdentity = async () => {
      if (user?.role === "chairman") {
        try {
          const res = await branchAPI.getBranches();
          const list = Array.isArray(res)
            ? res
            : res?.data || res?.branches || [];
          setBranches(list);
          setBranchesStatus("ready");
        } catch (err) {
          setBranchesStatus("failed");
          console.error("Failed to load branches:", err);
        }
      } else if (user?.role === "admin") {
        if (user.branchId) {
          setSelectedBranchId(user.branchId);
        }
      } else if (user?.role === "staff") {
        try {
          const res = await staffAPI.getStaff();
          const list = Array.isArray(res) ? res : res?.data || [];
          const me = list.find(
            (s: any) =>
              s.user === user.id ||
              (s.user && (s.user._id === user.id || s.user === user.id)),
          );
          if (me) {
            setSelectedStaffId(me._id);
            setSelectedBranchId(me.branch?._id || me.branch || "");
          }
        } catch (e) {}
      } else if (user?.role === "client") {
        setSelectedClientId(user.id);
      }
    };
    fetchMyIdentity();
  }, [user]);

  useEffect(() => {
    if (user?.role === "client" && selectedClientId) {
      const findClientBranch = async () => {
        try {
          const res = await clientAPI.getClient(selectedClientId);
          const c = res?.data || res;
          if (c?.branch) {
            setSelectedBranchId(c.branch._id || c.branch);
          }
        } catch (e) {}
      };
      findClientBranch();
    }
  }, [selectedClientId, user]);

  useEffect(() => {
    if (activeReport === "staff" && selectedBranchId) {
      const loadStaff = async () => {
        try {
          const res = await staffAPI.getStaff({ branch: selectedBranchId });
          const list = Array.isArray(res) ? res : res?.data || res?.staff || [];
          if (Array.isArray(list)) {
            list.sort((a: any, b: any) =>
              (a.name || "").localeCompare(b.name || ""),
            );
          }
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
          if (Array.isArray(list)) {
            list.sort((a: any, b: any) =>
              (a.name || "").localeCompare(b.name || ""),
            );
          }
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
          loans.sort(
            (a: any, b: any) =>
              new Date(b.startDate || b.date || b.createdAt || 0).getTime() -
              new Date(a.startDate || a.date || a.createdAt || 0).getTime(),
          );
          setLoanData(loans);
          break;
        }

        case "task": {
          const res = await bookingAPI.getBookings({ ...params, limit: 1000 });
          const bookings = Array.isArray(res)
            ? res
            : res?.data || res?.bookings || [];

          const tasks: any[] = [];
          const start = startDate ? new Date(startDate) : null;
          const end = endDate ? new Date(endDate) : null;

          bookings.forEach((booking: any) => {
            const bookingStatus = String(booking.status || "").toLowerCase();
            if (bookingStatus === "enquiry" || bookingStatus === "cancelled") {
              return;
            }
            if (
              booking.functionDetailsList &&
              Array.isArray(booking.functionDetailsList)
            ) {
              booking.functionDetailsList.forEach((service: any) => {
                if (user?.role === "staff" && selectedStaffId) {
                  const assigned = Array.isArray(service.assignedStaff)
                    ? service.assignedStaff.some(
                        (s: any) =>
                          s?._id === selectedStaffId || s === selectedStaffId,
                      )
                    : false;
                  if (!assigned) return;
                }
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
            return dateB - dateA;
          });

          setTaskData(tasks);
          break;
        }

        case "staff": {
          const staffRes = await staffAPI.getStaffMember(selectedStaffId);
          const staff = staffRes?.data || staffRes;

          const salaryType = staff?.staffType || staff?.salaryType || "";
          const isPerTask = salaryType.toLowerCase().includes("task");

          let staffDefaultRate = 0;
          if (typeof staff?.salary === "number") {
            staffDefaultRate = staff.salary;
          } else if (
            typeof staff?.salary === "object" &&
            staff.salary !== null
          ) {
            staffDefaultRate =
              Number(staff.salary.basic || staff.salary.rate || 0) || 0;
          } else if (staff?.salary) {
            staffDefaultRate = Number(staff.salary) || 0;
          } else if (staff?.rate) {
            staffDefaultRate = Number(staff.rate) || 0;
          }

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

              if (bookings.length > 0) {
                if (
                  bookings[0].functionDetailsList &&
                  bookings[0].functionDetailsList[0]
                ) {
                }
              }

              const salaryRes = await staffAPI.getStaffSalary(selectedStaffId, {
                startDate,
                endDate,
              });

              const salaries = Array.isArray(salaryRes)
                ? salaryRes
                : salaryRes?.data || salaryRes?.salaries || [];

              if (salaries.length > 0) {
                if (salaries[0].paidTasks && salaries[0].paidTasks[0]) {
                }
              }

              const salaryMap = new Map();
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
                      paymentDate:
                        paidTask.paymentDate ||
                        salary.paymentDate ||
                        salary.paidDate ||
                        salary.date,
                      paymentStatus:
                        Number(paidTask.amount || 0) > 0
                          ? "paid"
                          : salary.paymentStatus,
                      bookingNumber: bookingNumber,
                      taskDate: taskDate,
                      service: serviceName,
                      taskRate: paidTask.taskRate || 0,
                      taskCount: paidTask.taskCount || 1,
                      transactionId:
                        paidTask.transactionId ||
                        salary.transactionId ||
                        undefined,
                      paymentMethod:
                        paidTask.paymentMethod ||
                        salary.paymentMethod ||
                        undefined,
                    };

                    salaryMap.set(uniqueKey, salaryInfo);

                    if (uniqueKeyWithNumber) {
                      salaryMap.set(uniqueKeyWithNumber, salaryInfo);
                    }
                  });
                }
              });
              const tasks: any[] = [];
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
                            taskRate: 0,
                          };
                        }

                        const serviceTypeArray =
                          service.serviceType &&
                          Array.isArray(service.serviceType)
                            ? service.serviceType
                            : [];

                        let estimatedRate = 0;
                        if (
                          booking.services &&
                          Array.isArray(booking.services)
                        ) {
                          const match = booking.services.find(
                            (s: any) =>
                              s.service === service.service ||
                              s.service === booking.serviceNeeded,
                          );

                          if (staffDefaultRate > 0) {
                            estimatedRate = staffDefaultRate;
                          } else if (
                            match &&
                            match.staffRate !== undefined &&
                            match.staffRate !== null
                          ) {
                            estimatedRate = match.staffRate;
                          }
                        }

                        if (estimatedRate === 0 && staffDefaultRate > 0) {
                          estimatedRate = staffDefaultRate;
                        }

                        let finalTaskRate =
                          salaryInfo.taskRate || estimatedRate || 0;
                        if (staffDefaultRate > 0) {
                          finalTaskRate = staffDefaultRate;
                        }
                        // paying amount entered on the booking for this staff member wins
                        const bookingPay = (service.staffPayments || []).find(
                          (p: any) =>
                            String(p.staff?._id || p.staff) ===
                            String(selectedStaffId),
                        );
                        if (bookingPay && bookingPay.amount != null) {
                          finalTaskRate = Number(bookingPay.amount) || 0;
                        }

                        const grossSalary =
                          finalTaskRate * (salaryInfo.taskCount || 1);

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
                          taskRate: finalTaskRate,
                          grossSalary:
                            grossSalary ||
                            salaryInfo.amount ||
                            finalTaskRate ||
                            0,
                          paymentDate: salaryInfo.paymentDate,
                          paymentStatus: salaryInfo.paymentStatus || "pending",
                          transactionId: salaryInfo.transactionId,
                          paymentMethod: salaryInfo.paymentMethod,
                          eventName:
                            service.event ||
                            service.eventName ||
                            service.type ||
                            booking.functionDetails?.event ||
                            booking.functionDetails?.type ||
                            booking.event ||
                            "",
                          venueName:
                            (typeof service.venue === "string"
                              ? service.venue
                              : service.venue?.name) ||
                            (typeof booking.functionDetails?.venue === "string"
                              ? booking.functionDetails?.venue
                              : booking.functionDetails?.venue?.name) ||
                            "",
                          venueAddress:
                            service.venue?.address ||
                            service.venue?.location ||
                            booking.functionDetails?.venue?.address ||
                            "",
                        };

                        tasks.push(taskObj);
                      }
                    }
                  });
                }
              });

              tasks.sort((a: any, b: any) => {
                const dateA = new Date(a.date || a.scheduledDate).getTime();
                const dateB = new Date(b.date || b.scheduledDate).getTime();
                return dateB - dateA;
              });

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

              reportData.attendance = attendance;
              reportData.tasks = [];

              // booking pay entered per service for this in-house staff member
              try {
                const bRes = await bookingAPI.getBookingsForStaff(
                  selectedStaffId,
                  { startDate, endDate },
                );
                const bList = Array.isArray(bRes)
                  ? bRes
                  : bRes?.data || bRes?.bookings || [];
                const pay: any[] = [];
                bList.forEach((b: any) => {
                  const st = String(b.status || "").toLowerCase();
                  if (st === "enquiry" || st === "cancelled") return;
                  (b.functionDetailsList || []).forEach((fd: any) => {
                    if (!inDayRange(fd.date, startDate, endDate)) return;
                    (fd.staffPayments || []).forEach((sp: any) => {
                      if (
                        String(sp.staff?._id || sp.staff) !==
                        String(selectedStaffId)
                      )
                        return;
                      const amount = Number(sp.amount) || 0;
                      if (amount <= 0) return;
                      pay.push({
                        date: fd.date,
                        bookingNumber: b.bookingNumber,
                        title: fd.service || b.serviceNeeded || "Service",
                        serviceType: fd.serviceType || [],
                        eventName: fd.event || "",
                        venueName: fd.venue?.name || "",
                        venueAddress: fd.venue?.address || "",
                        amount,
                      });
                    });
                  });
                });
                reportData.bookingPay = pay;
              } catch (e) {
                console.warn("Failed to load booking pay:", e);
                reportData.bookingPay = [];
              }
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
              limit: 1000,
            });
            const allBookings = Array.isArray(bookingsRes)
              ? bookingsRes
              : bookingsRes?.data || bookingsRes?.bookings || [];

            const shouldExcludeFromClientReport = (booking: any) => {
              const bookingStatus = String(booking?.status || "").toLowerCase();
              return (
                bookingStatus === "enquiry" || bookingStatus === "cancelled"
              );
            };

            const ownBookings = allBookings.filter(
              (b: any) =>
                String(b.client?._id || b.client || "") ===
                  String(selectedClientId) && !shouldExcludeFromClientReport(b),
            );

            // The "Total Due" summary must reflect the client's TRUE outstanding
            // balance, not just bookings whose event date falls inside the
            // selected report period — otherwise a booking dated outside the
            // range silently drops out and its due amount reads as ₹0 here even
            // though the Booking record still shows it. So fetch this client's
            // bookings without a date filter, and sum straight from each
            // booking's own pricing fields (the same source the Booking page uses).
            try {
              const allClientBookingsRes = await bookingAPI.getBookings({
                branch: selectedBranchId,
                client: selectedClientId,
                limit: 1000,
              });
              const allClientBookings = (
                Array.isArray(allClientBookingsRes)
                  ? allClientBookingsRes
                  : allClientBookingsRes?.data ||
                    allClientBookingsRes?.bookings ||
                    []
              ).filter(
                (b: any) =>
                  String(b.client?._id || b.client || "") ===
                    String(selectedClientId) &&
                  !shouldExcludeFromClientReport(b),
              );

              const trueTotals = allClientBookings.reduce(
                (acc: any, b: any) => {
                  acc.totalAmount += Number(b.pricing?.totalAmount) || 0;
                  acc.totalReceived += Number(b.pricing?.totalReceived) || 0;
                  acc.totalRemaining += Number(b.pricing?.remainingAmount) || 0;
                  return acc;
                },
                { totalAmount: 0, totalReceived: 0, totalRemaining: 0 },
              );
              setClientTrueTotals(trueTotals);
            } catch (e) {
              console.warn("Failed to load true client totals:", e);
              setClientTrueTotals(null);
            }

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

              const totalBookingAmount = Number(
                booking.pricing?.totalAmount ??
                  booking.pricing?.total ??
                  booking.pricing?.grandTotal ??
                  booking.totalAmount ??
                  booking.grandTotal ??
                  booking.finalAmount ??
                  booking.total ??
                  booking.amount ??
                  0,
              );

              const servicesPool = servicesArray.map((s: any) => ({ ...s }));

              fdl.forEach((svc: any) => {
                const svcDate = svc.date ? new Date(svc.date) : null;
                const sDate = startDate ? new Date(startDate) : null;
                const eDate = endDate ? new Date(endDate) : null;
                if (svcDate && sDate && eDate) {
                  if (svcDate < sDate || svcDate > eDate) return;
                }

                const matchIndex = servicesPool.findIndex((it: any) => {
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

                let matchItem: any = null;
                if (matchIndex >= 0) {
                  matchItem = servicesPool.splice(matchIndex, 1)[0];
                } else {
                  matchItem = servicesArray.find((it: any) => {
                    const svcName = String(
                      svc.service || booking.serviceNeeded || "",
                    ).toLowerCase();
                    const itName = String(it.service || "").toLowerCase();
                    if (itName !== svcName) return false;
                    return true;
                  });
                }
                const serviceLineAmount = Number(
                  matchItem?.amount ?? matchItem?.rate ?? 0,
                );
                const pricingSubtotal = Number(booking.pricing?.subtotal || 0);

                let finalServiceAmount = 0;

                if (pricingSubtotal > 0 && totalBookingAmount > 0) {
                  finalServiceAmount =
                    (serviceLineAmount / pricingSubtotal) * totalBookingAmount;
                } else if (serviceLineAmount > 0) {
                  finalServiceAmount = serviceLineAmount;
                } else if (totalBookingAmount > 0 && servicesArray.length > 0) {
                  finalServiceAmount =
                    totalBookingAmount / servicesArray.length;
                } else {
                  finalServiceAmount = 0;
                }

                rows.push({
                  booking: booking,
                  type: "own",
                  bookingNumber: booking.bookingNumber,
                  eventName:
                    svc.event ||
                    svc.eventName ||
                    svc.type ||
                    booking.functionDetails?.event ||
                    booking.functionDetails?.type ||
                    booking.event ||
                    "",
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
                  amountForService: finalServiceAmount,
                  totalBookingAmount: totalBookingAmount,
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
                startDate,
                endDate,
                limit: 1000,
              });
              const payments = Array.isArray(paymentsRes)
                ? paymentsRes
                : paymentsRes?.data || paymentsRes?.payments || [];

              const filteredPayments = payments.filter((p: any) => {
                if (!startDate || !endDate) return true;
                const paymentDate = p.date ? new Date(p.date) : null;
                if (!paymentDate) return false;
                const sDate = new Date(startDate);
                const eDate = new Date(endDate);
                eDate.setHours(23, 59, 59, 999);
                return paymentDate >= sDate && paymentDate <= eDate;
              });

              let clientExpenses: any[] = [];
              try {
                const expenseRes = await dailyExpensesAPI.getExpenses({
                  client: selectedClientId,
                  startDate,
                  endDate,
                });
                const expenseData = Array.isArray(expenseRes)
                  ? expenseRes
                  : expenseRes?.data ||
                    expenseRes?.expenses ||
                    expenseRes?.items ||
                    [];
                clientExpenses = Array.isArray(expenseData) ? expenseData : [];
              } catch (expErr) {
                console.warn("Failed to fetch client expenses", expErr);
              }

              const formattedExpenses = clientExpenses.map((exp: any) => ({
                _id: exp._id,
                date: exp.date || exp.createdAt,
                amount: exp.amount,
                method: exp.paymentMethod || "cash",
                receiptNumber:
                  "PAY-" + (exp.transactionId || exp._id.slice(-6)),
                notes: exp.purpose,
                isExpense: true,
                vchType: "Payment",
                client: { name: selectedClient?.name || "Client" },
              }));

              const allTransactions = [
                ...filteredPayments,
                ...formattedExpenses,
              ].sort(
                (a, b) =>
                  new Date(a.date || 0).getTime() -
                  new Date(b.date || 0).getTime(),
              );

              setClientPayments(allTransactions);
            } catch (e) {
              console.warn("Failed to load payments for client:", e);
              setClientPayments([]);
            }

            // Client logins may not read loans; their report simply has none.
            if (user?.role === "client") {
              setClientLoans([]);
            } else {
              try {
                const loanRes = await loanAPI.listLoans({
                  type: "third_party",
                });
                const loans = Array.isArray(loanRes)
                  ? loanRes
                  : loanRes?.data || loanRes?.loans || [];
                const periodEnd = endDate ? new Date(endDate) : null;
                periodEnd?.setHours(23, 59, 59, 999);
                setClientLoans(
                  loans.filter(
                    (l: any) =>
                      String(l.client?._id || l.client || "") ===
                        selectedClientId &&
                      (!periodEnd || new Date(l.dateReceived) <= periodEnd),
                  ),
                );
              } catch (e) {
                console.warn("Failed to load loans for client:", e);
                setClientLoans([]);
              }
            }

            const isProfessional = String(clientObj?.category || "")
              .toLowerCase()
              .includes("professional");

            if (isProfessional) {
              const bookingsRes = await bookingAPI.getBookings({
                branch: selectedBranchId,
                startDate,
                endDate,
                limit: 1000,
              });
              const allBookings = (
                Array.isArray(bookingsRes)
                  ? bookingsRes
                  : bookingsRes?.data || bookingsRes?.bookings || []
              ).filter((b: any) => !shouldExcludeFromClientReport(b));

              let paymentsRes: any = [];
              try {
                paymentsRes = await paymentAPI.getPayments({
                  client: selectedClientId,
                  startDate,
                  endDate,
                  limit: 1000,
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
                    const staffRent = staffAssigned
                      ? (svc.outsourceStaff || [])
                          .filter((x: any) => {
                            const personIdStr = String(
                              x.personId?._id || x.personId || "",
                            );
                            return personIdStr === selectedClientId;
                          })
                          .reduce((s: number, x: any) => {
                            return s + Number(x.rentingAmount || 0);
                          }, 0)
                      : 0;
                    const equipRent = (equipmentAssigned || []).reduce(
                      (s: number, x: any) => s + Number(x.rentingAmount || 0),
                      0,
                    );
                    const totalRent = staffRent + equipRent;

                    const paidHere = Math.min(
                      totalRent,
                      Math.max(0, remainingPaid),
                    );
                    remainingPaid = Math.max(0, remainingPaid - paidHere);

                    rows.push({
                      booking: booking,
                      type: "professional",
                      bookingNumber: booking.bookingNumber,
                      eventName:
                        svc.event ||
                        svc.eventName ||
                        booking.functionDetails?.event ||
                        booking.event ||
                        "",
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
              return db - da;
            });

            const bookingRows: any[] = [];
            const serviceRows: any[] = [];

            rows.forEach((r: any) => {
              if (r.type === "own") {
                bookingRows.push({
                  booking: r.booking,
                  bookingNumber: r.bookingNumber,
                  bookingDate: r.bookingDate,
                  eventName: r.eventName || "",
                  serviceNeeded: r.serviceName || "",
                  serviceType: r.serviceType || [],
                  venueName: r.venueName || r.venue?.name || "",
                  venueAddress: r.venueAddress || r.venue?.address || "",
                  startTime: r.startTime || r.time?.start || "",
                  endTime: r.endTime || r.time?.end || "",
                  paymentStatus:
                    r.paymentStatus || r.booking?.paymentStatus || "pending",
                  amountForService: Number(r.amountForService) || 0,
                  totalBookingAmount: Number(r.totalBookingAmount) || 0,
                });
              } else {
                serviceRows.push(r);
              }
            });

            bookingRows.sort((a, b) => {
              const da = new Date(a.bookingDate || 0).getTime();
              const db = new Date(b.bookingDate || 0).getTime();
              return db - da;
            });

            setClientBookingRows(bookingRows);
            setClientServiceRows(serviceRows);
            setClientReportRows(serviceRows);
          } catch (err) {
            console.error("Failed to generate client report:", err);
            setClientBookingRows([]);
            setClientServiceRows([]);
            setClientReportRows([]);
            setClientLoans([]);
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
                    if (a.booking.bookingNumber) {
                      bookingNumbers.push(a.booking.bookingNumber);
                    }
                  }
                });
              }
              if (p.booking && p.booking.bookingNumber) {
                bookingNumbers.push(p.booking.bookingNumber);
              }
              const uniqueBookingNumbers = Array.from(
                new Set(bookingNumbers.filter(Boolean)),
              );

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
                transactionId: p.method === "upi" ? "" : p.transactionId || "",
                upiRef: p.method === "upi" ? p.transactionId || "" : "",
                notes: p.notes || "",
                bookings: uniqueBookingNumbers.join(", "),
              };
            });

            incomeRows.sort(
              (a: any, b: any) =>
                new Date(b.date || 0).getTime() -
                new Date(a.date || 0).getTime(),
            );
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
              reimbursements: [],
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
              } catch (err) {}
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
                        const paymentDateValue =
                          task.paymentDate ||
                          salary.paymentDate ||
                          salary.paidDate ||
                          salary.date;
                        const paymentDate = paymentDateValue
                          ? new Date(paymentDateValue)
                          : null;
                        if (paymentDate && sDate && eDate) {
                          eDate.setHours(23, 59, 59, 999);
                          if (paymentDate >= sDate && paymentDate <= eDate) {
                            expenseCategories.salary.push({
                              staffName: staff.name,
                              staffType: staff.staffType || staff.salaryType,
                              paymentDate: paymentDateValue,
                              taskDate: task.taskDate,
                              bookingNumber: task.bookingNumber || "-",
                              service: task.service || "-",
                              amount: task.amount || 0,
                              status: salary.paymentStatus || "pending",
                              transactionId:
                                task.transactionId ||
                                salary.transactionId ||
                                "",
                            });
                          }
                        } else if (!sDate || !eDate) {
                          expenseCategories.salary.push({
                            staffName: staff.name,
                            staffType: staff.staffType || staff.salaryType,
                            paymentDate: paymentDateValue,
                            taskDate: task.taskDate,
                            bookingNumber: task.bookingNumber || "-",
                            service: task.service || "-",
                            amount: task.amount || 0,
                            status: salary.paymentStatus || "pending",
                            transactionId:
                              task.transactionId || salary.transactionId || "",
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

                paidBy: exp.paidBy?.name || exp.paidBy || exp.paidByName || "-",
                branch:
                  exp.branch?.name ||
                  exp.branch?.code ||
                  exp.branch ||
                  exp.branchName ||
                  "-",
                notes: exp.notes || exp.note || exp.description || "",
                transactionId: exp.transactionId || "",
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
              const fixedRes = await fixedExpenseAPI.getFixedExpenses({});
              let fixed = forBranch(
                Array.isArray(fixedRes)
                  ? fixedRes
                  : fixedRes?.data || fixedRes?.expenses || [],
                selectedBranchId,
              );

              try {
                if (
                  (!Array.isArray(fixed) || fixed.length < 2) &&
                  selectedBranchId
                ) {
                  const tryAll = await fixedExpenseAPI.getFixedExpenses({
                    active: true,
                  });
                  const maybeAll = forBranch(
                    Array.isArray(tryAll)
                      ? tryAll
                      : tryAll?.data || tryAll?.expenses || [],
                    selectedBranchId,
                  );
                  if (
                    Array.isArray(maybeAll) &&
                    maybeAll.length > (fixed?.length || 0)
                  ) {
                    fixed = maybeAll;
                  }
                }
              } catch (err) {}

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              if (eDate) {
                eDate.setHours(23, 59, 59, 999);
              }

              fixed.forEach((exp: any) => {
                const payments = Array.isArray(exp.payments)
                  ? exp.payments
                  : [];
                const normalized = payments.map((p: any) => ({
                  // Use actual paidAt date for paid entries so month-start doesn't fall outside range
                  date:
                    !!p.paid && p.paidAt
                      ? p.paidAt
                      : p.month || p.paidAt || null,
                  amount: p.amount || exp.amount || 0,
                  paid: !!p.paid,
                  paidAt: p.paidAt || null,
                  transactionId: p.transactionId || "",
                }));

                // Only include paid payments in the expense report
                const inRange = normalized.filter((p: any) => {
                  if (!p.paid) return false;
                  if (!p.date) return false;
                  if (sDate && eDate)
                    return inDayRange(p.date, startDate, endDate);
                  return true;
                });

                // one row per actual payment (paid entries in the payments array)
                inRange.forEach((pay: any) => {
                  const amt = Number(pay.amount) || 0;
                  if (amt <= 0) return;
                  expenseCategories.fixed.push({
                    name: exp.title || exp.name,
                    category: exp.category,
                    frequency: exp.recurrence || exp.frequency,
                    emiDetails: exp.emiDetails || exp.emiDetail || null,
                    payments: normalized,
                    paymentDates: [pay.date],
                    date: pay.date,
                    transactionId: pay.transactionId || "",
                    paid: true,
                    amount: amt,
                  });
                });
              });
            } catch (e) {
              console.warn("Failed to load fixed expenses:", e);
            }

            try {
              const reimbRes = await reimbursementAPI.getReimbursements({
                branch: selectedBranchId,
                startDate,
                endDate,
                limit: 1000,
              });
              const reimbursements = Array.isArray(reimbRes)
                ? reimbRes
                : reimbRes?.data || reimbRes?.reimbursements || [];

              reimbursements.forEach((r: any) => {
                const items = Array.isArray(r.items) ? r.items : [];
                items.forEach((it: any) => {
                  if (String(it.status || "").toLowerCase() !== "approved")
                    return;
                  expenseCategories.reimbursements.push({
                    staffName:
                      r.staff?.name || (r.staff && r.staff.name) || "-",
                    staff: r.staff || null,
                    bookingNumber:
                      (r.booking && (r.booking.bookingNumber || r.booking)) ||
                      "-",
                    booking: r.booking || null,
                    purpose: it.purpose || "-",
                    amount: it.amount || 0,
                    date: it.date || r.createdAt || null,
                    reimbursementId: r._id,
                  });
                });
              });
            } catch (e) {
              console.warn("Failed to load reimbursements:", e);
            }

            expenseCategories.outsource.push(
              ...(await loadInHouseStaffPay(
                selectedBranchId,
                startDate,
                endDate,
              )),
            );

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

            const reimburseTotal = (
              expenseCategories.reimbursements || []
            ).reduce((s: number, i: any) => s + (i.amount || 0), 0);

            expenseCategories.total = total + reimburseTotal;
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
              reimbursements: [],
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
              } catch (err) {}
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
                        const paymentDateValue =
                          task.paymentDate ||
                          salary.paymentDate ||
                          salary.paidDate ||
                          salary.date;
                        const paymentDate = paymentDateValue
                          ? new Date(paymentDateValue)
                          : null;
                        if (paymentDate && sDate && eDate) {
                          eDate.setHours(23, 59, 59, 999);
                          if (paymentDate < sDate || paymentDate > eDate)
                            return;
                        }
                        expenseCategories.salary.push({
                          staffName: staff.name,
                          amount: task.amount || 0,
                          taskDate: task.taskDate || null,
                          paymentDate: paymentDateValue || null,
                          date: paymentDateValue || task.taskDate || null,
                          transactionId:
                            task.transactionId || salary.transactionId || "",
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
              const reimbRes = await reimbursementAPI.getReimbursements({
                branch: selectedBranchId,
                startDate,
                endDate,
                limit: 1000,
              });
              const reimbursements = Array.isArray(reimbRes)
                ? reimbRes
                : reimbRes?.data || reimbRes?.reimbursements || [];

              reimbursements.forEach((r: any) => {
                const items = Array.isArray(r.items) ? r.items : [];
                items.forEach((it: any) => {
                  if (String(it.status || "").toLowerCase() !== "approved")
                    return;
                  expenseCategories.reimbursements.push({
                    staffName: r.staff?.name || "-",
                    staff: r.staff || null,
                    bookingNumber:
                      (r.booking && (r.booking.bookingNumber || r.booking)) ||
                      "-",
                    booking: r.booking || null,
                    amount: it.amount || 0,
                    date: it.date || r.createdAt || null,
                    purpose: it.purpose || "-",
                  });
                });
              });
            } catch (e) {
              console.warn(
                "Failed to load reimbursements for balance sheet:",
                e,
              );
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
                date: exp.date || exp.createdAt || null,
                transactionId: exp.transactionId || "",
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
                      date: rep.date || rep.createdAt || null,
                    });
                  });
                }
              });
            } catch (e) {
              console.warn("Failed to load loan repayments:", e);
            }

            try {
              const fixedRes = await fixedExpenseAPI.getFixedExpenses({});
              let fixed = forBranch(
                Array.isArray(fixedRes)
                  ? fixedRes
                  : fixedRes?.data || fixedRes?.expenses || [],
                selectedBranchId,
              );

              if (
                (!Array.isArray(fixed) || fixed.length < 2) &&
                selectedBranchId
              ) {
                try {
                  const tryAll = await fixedExpenseAPI.getFixedExpenses({
                    active: true,
                  });
                  const maybeAll = forBranch(
                    Array.isArray(tryAll)
                      ? tryAll
                      : tryAll?.data || tryAll?.expenses || [],
                    selectedBranchId,
                  );
                  if (
                    Array.isArray(maybeAll) &&
                    maybeAll.length > (fixed?.length || 0)
                  ) {
                    fixed = maybeAll;
                  }
                } catch (err) {}
              }

              const sDate = startDate ? new Date(startDate) : null;
              const eDate = endDate ? new Date(endDate) : null;

              fixed.forEach((exp: any) => {
                const payments = Array.isArray(exp.payments)
                  ? exp.payments
                  : [];
                const normalized = payments.map((p: any) => ({
                  // Use actual paidAt date for paid entries so month-start doesn't fall outside range
                  date:
                    !!p.paid && p.paidAt
                      ? p.paidAt
                      : p.month || p.paidAt || null,
                  amount: p.amount || exp.amount || 0,
                  paid: !!p.paid,
                  transactionId: p.transactionId || "",
                }));

                const inRange = normalized.filter((p: any) => {
                  if (!p.paid) return false;
                  if (!p.date) return false;
                  if (sDate && eDate)
                    return inDayRange(p.date, startDate, endDate);
                  return true;
                });

                // one row per actual payment (paid entries in the payments array)
                inRange.forEach((pay: any) => {
                  const amt = Number(pay.amount) || 0;
                  if (amt <= 0) return;
                  expenseCategories.fixed.push({
                    name: exp.title || exp.name,
                    amount: amt,
                    date: pay.date,
                    transactionId: pay.transactionId || "",
                  });
                });
              });
            } catch (e) {
              console.warn("Failed to load fixed expenses:", e);
            }

            expenseCategories.outsource.push(
              ...(await loadInHouseStaffPay(
                selectedBranchId,
                startDate,
                endDate,
              )),
            );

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

            const reimburseTotal = (
              expenseCategories.reimbursements || []
            ).reduce((s: number, i: any) => s + (i.amount || 0), 0);

            const totalExpenseWithReimburse = totalExpense + reimburseTotal;

            const profitOrLoss = totalIncome - totalExpenseWithReimburse;

            setBalanceSheetData({
              income: {
                total: totalIncome,
                details: payments.map((p: any) => ({
                  date: p.date,
                  clientName: p.client?.name || "-",
                  amount: p.amount || 0,
                  receiptNumber: p.receiptNumber || "",
                  transactionId: p.transactionId || "",
                })),
              },
              expense: {
                total: totalExpenseWithReimburse,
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
              limit: 1000,
            });
            const bookings = Array.isArray(bookingsRes)
              ? bookingsRes
              : bookingsRes?.data || bookingsRes?.bookings || [];

            // A booking's due amount must not disappear just because its event
            // date falls outside the selected report period (the Booking record
            // itself shows the balance regardless of date) — so dues are summed
            // from ALL of the branch's bookings, independent of the date filter.
            const allBookingsRes = await bookingAPI.getBookings({
              branch: selectedBranchId,
              limit: 1000,
            });
            const allBookingsForDues = Array.isArray(allBookingsRes)
              ? allBookingsRes
              : allBookingsRes?.data || allBookingsRes?.bookings || [];

            const paymentsRes = await paymentAPI.getPayments({
              branch: selectedBranchId,
              limit: 10000,
            });
            const allPayments = Array.isArray(paymentsRes)
              ? paymentsRes
              : paymentsRes?.data || paymentsRes?.payments || [];

            const paymentsByBooking: Record<string, number> = {};

            allPayments.forEach((payment: any) => {
              if (
                Array.isArray(payment.allocations) &&
                payment.allocations.length > 0
              ) {
                payment.allocations.forEach((allocation: any) => {
                  const bookingId = String(
                    allocation.booking?._id || allocation.booking || "",
                  );
                  if (bookingId) {
                    paymentsByBooking[bookingId] =
                      (paymentsByBooking[bookingId] || 0) +
                      Number(
                        allocation.appliedAmount || allocation.amount || 0,
                      );
                  }
                });
              } else if (payment.booking) {
                const bookingId = String(
                  payment.booking?._id || payment.booking || "",
                );
                if (bookingId) {
                  paymentsByBooking[bookingId] =
                    (paymentsByBooking[bookingId] || 0) +
                    Number(payment.amount || 0);
                }
              }
            });

            let dailyExpenses: any[] = [];
            try {
              const expRes = await dailyExpensesAPI.getExpenses({
                branch: selectedBranchId,
                startDate,
                endDate,
              });
              dailyExpenses = Array.isArray(expRes)
                ? expRes
                : expRes?.data || expRes?.expenses || [];
            } catch (e) {
              console.warn("Failed to fetch daily expenses for dues:", e);
            }

            const clientDuesMap: Record<string, any> = {};

            const getOrCreateClient = (
              id: string,
              name: string,
              phone: string,
            ) => {
              const cid = String(id || "");
              if (!cid) return null;
              if (!clientDuesMap[cid]) {
                clientDuesMap[cid] = {
                  clientId: cid,
                  clientName: name || "Unknown Client",
                  clientPhone: phone || "-",
                  totalBookingAmount: 0,
                  totalRentAmount: 0,
                  totalPaidAmount: 0,
                  totalRentPaid: 0,
                  totalDuesAmount: 0,
                  bookingCount: 0,
                };
              }
              return clientDuesMap[cid];
            };

            // Bookings within the selected date range — used only for the
            // period-scoped booking count, not for the due-amount totals below.
            const bookingIdsInPeriod = new Set(
              bookings.map((b: any) => String(b._id || "")),
            );

            for (const booking of allBookingsForDues) {
              const status = String(booking.status || "").toLowerCase();
              if (status === "enquiry" || status === "cancelled") continue;

              const totalAmount = Number(booking.pricing?.totalAmount) || 0;

              const pClientId = String(
                booking.client?._id || booking.client || "",
              );
              if (pClientId) {
                const pClient = getOrCreateClient(
                  pClientId,
                  booking.client?.name,
                  booking.client?.phone,
                );
                if (pClient) {
                  pClient.totalBookingAmount += totalAmount;
                  pClient.totalBookingDue =
                    (pClient.totalBookingDue || 0) +
                    Number(
                      booking.pricing?.remainingAmount ??
                        Math.max(
                          0,
                          totalAmount -
                            Number(booking.pricing?.totalReceived || 0),
                        ),
                    );
                  if (bookingIdsInPeriod.has(String(booking._id || ""))) {
                    pClient.bookingCount += 1;
                  }
                }
              }

              if (Array.isArray(booking.functionDetailsList)) {
                booking.functionDetailsList.forEach((fd: any) => {
                  if (Array.isArray(fd.outsourceStaff)) {
                    fd.outsourceStaff.forEach((os: any) => {
                      const sId = String(os.personId?._id || os.personId || "");
                      if (sId) {
                        const sClient = getOrCreateClient(
                          sId,
                          os.personId?.name || os.name,
                          os.personId?.phone,
                        );
                        if (sClient) {
                          sClient.totalRentAmount += Number(
                            os.rentingAmount || 0,
                          );
                        }
                      }
                    });
                  }

                  if (Array.isArray(fd.outsourceEquipment)) {
                    fd.outsourceEquipment.forEach((oe: any) => {
                      const eId = String(
                        oe.rentingFromPersonId?._id ||
                          oe.rentingFromPersonId ||
                          "",
                      );
                      if (eId) {
                        const eClient = getOrCreateClient(
                          eId,
                          oe.rentingFromPersonId?.name || oe.name,
                          oe.rentingFromPersonId?.phone,
                        );
                        if (eClient) {
                          eClient.totalRentAmount += Number(
                            oe.rentingAmount || 0,
                          );
                        }
                      }
                    });
                  }
                });
              }
            }

            dailyExpenses.forEach((exp: any) => {
              const clientId = String(exp.client?._id || exp.client || "");
              if (clientId) {
                const client = getOrCreateClient(
                  clientId,
                  exp.client?.name || exp.clientName,
                  exp.client?.phone,
                );
                if (client) {
                  client.totalRentPaid += Number(exp.amount || 0);
                }
              }
            });

            // Paid = booking totals − booking remaining (same as Booking page and
            // dues statement PDF); raw payment sums would count money left on
            // deleted bookings or credited as advance.
            Object.values(clientDuesMap).forEach((client: any) => {
              client.totalPaidAmount =
                client.totalBookingAmount - (client.totalBookingDue || 0);
            });

            // Every entry date per client, for the statement period.
            const addEntryDate = (ref: any, date: any) => {
              const client = clientDuesMap[String(ref?._id || ref || "")];
              if (client && date) (client.entryDates ||= []).push(date);
            };
            allBookingsForDues.forEach((b: any) => {
              const status = String(b.status || "").toLowerCase();
              if (status === "enquiry" || status === "cancelled") return;
              const fds = b.functionDetailsList || [];
              const dates = fds.map((fd: any) => fd.date).filter(Boolean);
              (dates.length ? dates : [b.createdAt]).forEach((date: any) => {
                addEntryDate(b.client, date);
                fds.forEach((fd: any) => {
                  (fd.outsourceStaff || []).forEach((os: any) =>
                    addEntryDate(os.personId, date),
                  );
                  (fd.outsourceEquipment || []).forEach((oe: any) =>
                    addEntryDate(oe.rentingFromPersonId, date),
                  );
                });
              });
            });
            [...allPayments, ...dailyExpenses].forEach((p: any) =>
              addEntryDate(p.client, p.date),
            );

            const duesRows = Object.values(clientDuesMap)
              .map((client: any) => {
                const netBookingDue =
                  client.totalBookingAmount - client.totalPaidAmount;
                const netRentDue =
                  client.totalRentAmount - client.totalRentPaid;
                client.totalDuesAmount = netBookingDue - netRentDue;
                return client;
              })
              .filter((client: any) => Math.abs(client.totalDuesAmount) > 0.01)
              .sort((a: any, b: any) => b.totalDuesAmount - a.totalDuesAmount);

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

  const allReportTypes = [
    { id: "task", label: "Task Statement", icon: ClipboardList },
    { id: "staff", label: "Crew Member Statement", icon: Users },
    { id: "loan", label: "Loan Statement", icon: IndianRupee },
    { id: "client", label: "Client Report", icon: Users },
    { id: "income", label: "Income Statement", icon: IndianRupee },
    { id: "expense", label: "Expense Statement", icon: IndianRupee },
    { id: "balanceSheet", label: "Profit/Loss Statement", icon: FileText },
    { id: "dues", label: "Dues Statement", icon: IndianRupee },
  ];

  const designType = `report-${activeReport}`;
  const designFields = {
    clientName: activeReport === "client" ? selectedClient?.name || "" : "",
    branch: selectedBranch?.name || "",
    from: startDate,
    to: endDate,
  };
  // The live copy is what gets downloaded; the design editor shows another.
  const reportDocument = (live = true) => (
    <>
              {activeReport === "loan" && loanData.length > 0 && (
                <LoanStatementPDF
                  ref={live ? loanPdfRef : undefined}
                  loans={loanData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {activeReport === "task" && taskData.length > 0 && (
                <TaskStatementPDF
                  ref={live ? taskPdfRef : undefined}
                  tasks={taskData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {activeReport === "staff" && staffData && (
                <StaffStatementPDF
                  ref={live ? staffPdfRef : undefined}
                  data={staffData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {activeReport === "client" &&
                selectedClient &&
                (clientBookingRows.length > 0 ||
                  clientServiceRows.length > 0 ||
                  clientLoans.length > 0) && (
                  <ClientReportPDF
                    ref={live ? clientPdfRef : undefined}
                    bookingRows={clientBookingRows}
                    rows={clientServiceRows}
                    client={selectedClient}
                    branch={selectedBranch}
                    startDate={startDate}
                    endDate={endDate}
                    payments={clientPayments}
                    loans={clientLoans}
                    trueTotals={clientTrueTotals}
                  />
                )}

              {activeReport === "income" && incomeData.length > 0 && (
                <IncomeStatementPDF
                  ref={live ? incomePdfRef : undefined}
                  data={incomeData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {activeReport === "expense" && (
                <ExpenseStatementPDF
                  ref={live ? expensePdfRef : undefined}
                  data={expenseData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {activeReport === "balanceSheet" && balanceSheetData && (
                <BalanceSheetPDF
                  ref={live ? balanceSheetPdfRef : undefined}
                  data={balanceSheetData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {activeReport === "dues" && duesData.length > 0 && (
                <DuesStatementPDF
                  ref={live ? duesPdfRef : undefined}
                  data={duesData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {((activeReport === "loan" && loanData.length === 0) ||
                (activeReport === "task" && taskData.length === 0) ||
                (activeReport === "staff" && !staffData) ||
                (activeReport === "client" &&
                  clientBookingRows.length === 0 &&
                  clientServiceRows.length === 0 &&
                  clientLoans.length === 0) ||
                (activeReport === "income" && incomeData.length === 0) ||
                (activeReport === "expense" && expenseData.total === 0) ||
                (activeReport === "balanceSheet" &&
                  (!balanceSheetData || balanceSheetData.income.total === 0)) ||
                (activeReport === "dues" && duesData.length === 0)) && (
                <div className="text-center py-12 text-gray-500">
                  <FileText className="h-16 w-16 mx-auto mb-4 text-gray-300" />
                  <p>No data available for the selected criteria</p>
                </div>
              )}
    </>
  );

  const reportTypes = allReportTypes.filter((type) => {
    if (user?.role === "staff" && !hasRole("chairman"))
      return type.id === "task" || type.id === "staff";
    if (user?.role === "client") return type.id === "client";
    return true;
  });

  return (
    <div className="special-reports">
      <div className="special-reports-content">
        {user?.role === "chairman" && (
          <div className="report-section">
            <div className="report-section-heading">
              <Building2 className="h-5 w-5 text-blue-600" />
              <h3 className="text-lg font-semibold">Select Branch</h3>
            </div>
            <div className="report-branch-field">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Branch
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsBranchDropdownOpen(!isBranchDropdownOpen)}
                  className={`report-branch-trigger w-full flex items-center justify-between px-4 py-2 border ${
                    isBranchDropdownOpen
                      ? "border-blue-500 ring-2 ring-blue-500/20"
                      : "border-gray-300"
                  } rounded-lg bg-white transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                >
                  <span className="truncate">
                    {selectedBranchId
                      ? branches.find((b) => b._id === selectedBranchId)?.name
                      : "Select Branch"}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                      isBranchDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isBranchDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-[60]"
                      onClick={() => setIsBranchDropdownOpen(false)}
                    />
                    <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBranchId("");
                          setShowPreview(false);
                          setIsBranchDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                      >
                        Select Branch
                      </button>
                      {branches.length === 0 && (
                        <p className="px-4 py-2 text-sm text-gray-500" role="status">
                          {branchesStatus === "loading"
                            ? "Loading branches…"
                            : branchesStatus === "failed"
                              ? "Branches could not be loaded. Please refresh the page."
                              : "No branches found"}
                        </p>
                      )}
                      {branches.map((branch) => (
                        <button
                          key={branch._id}
                          type="button"
                          onClick={() => {
                            setSelectedBranchId(branch._id);
                            setShowPreview(false);
                            setIsBranchDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                            selectedBranchId === branch._id
                              ? "bg-blue-50 text-blue-700 font-bold"
                              : "text-gray-700 hover:bg-blue-50/50"
                          }`}
                        >
                          {branch.name}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="report-section">
          <div className="report-section-heading">
            <FileText className="h-5 w-5 text-blue-600" />
            <h3 className="text-lg font-semibold">
              {user?.role === "chairman" ||
              user?.additionalRoles?.includes("chairman")
                ? "Select Report Type"
                : "Select Report Type"}
            </h3>
          </div>
          {user?.role === "chairman" && !selectedBranchId && (
            <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-yellow-800 text-sm">
                Please select a branch first to continue
              </p>
            </div>
          )}
          <div
            className={`report-type-grid ${
              user?.role === "chairman" && !selectedBranchId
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
                aria-pressed={activeReport === type.id}
                className={`report-type-tile ${activeReport === type.id ? "is-selected" : ""}`}
              >
                <span className="report-type-icon"><type.icon size={19} /></span>
                <span>{type.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="report-section">
          <div className="report-section-heading">
            <Calendar className="h-5 w-5 text-blue-600" />
            <h3 className="text-lg font-semibold">
              {user?.role === "chairman" ||
              user?.additionalRoles?.includes("chairman")
                ? "Set Date Range & Filters"
                : "Set Date Range & Filters"}
            </h3>
          </div>
          <div className="report-date-grid">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-base"
                style={{ WebkitAppearance: "none", appearance: "none" }}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-base"
                style={{ WebkitAppearance: "none", appearance: "none" }}
              />
            </div>

            {user?.role !== "chairman" &&
              !user?.additionalRoles?.includes("chairman") &&
              user?.role !== "client" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Building2 className="inline h-4 w-4 mr-1" />
                    Branch
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        !user?.branchId &&
                        setIsFilterBranchDropdownOpen(
                          !isFilterBranchDropdownOpen,
                        )
                      }
                      disabled={user?.branchId ? true : false}
                      className={`w-full flex items-center justify-between px-3 py-2 border ${
                        isFilterBranchDropdownOpen
                          ? "border-blue-500 ring-2 ring-blue-500/20"
                          : "border-gray-300"
                      } rounded-lg bg-white transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400 disabled:bg-gray-100 disabled:cursor-not-allowed`}
                    >
                      <span className="truncate">
                        {selectedBranchId
                          ? branches.find((b) => b._id === selectedBranchId)
                              ?.name ||
                            branches.find((b) => b._id === selectedBranchId)
                              ?.code
                          : "Select Branch"}
                      </span>
                      {!user?.branchId && (
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                            isFilterBranchDropdownOpen ? "rotate-180" : ""
                          }`}
                        />
                      )}
                    </button>
                    {isFilterBranchDropdownOpen && !user?.branchId && (
                      <>
                        <div
                          className="fixed inset-0 z-[60]"
                          onClick={() => setIsFilterBranchDropdownOpen(false)}
                        />
                        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBranchId("");
                              setShowPreview(false);
                              setIsFilterBranchDropdownOpen(false);
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                          >
                            Select Branch
                          </button>
                          {branches.map((branch) => (
                            <button
                              key={branch._id}
                              type="button"
                              onClick={() => {
                                setSelectedBranchId(branch._id);
                                setShowPreview(false);
                                setIsFilterBranchDropdownOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                selectedBranchId === branch._id
                                  ? "bg-blue-50 text-blue-700 font-bold"
                                  : "text-gray-700 hover:bg-blue-50/50"
                              }`}
                            >
                              {branch.name || branch.code}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

            {activeReport === "staff" && user?.role !== "staff" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Users className="inline h-4 w-4 mr-1" />
                  Staff Member *
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsStaffDropdownOpen(!isStaffDropdownOpen)}
                    className={`w-full flex items-center justify-between px-3 py-2 border ${
                      isStaffDropdownOpen
                        ? "border-blue-500 ring-2 ring-blue-500/20"
                        : "border-gray-300"
                    } rounded-lg bg-white transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                  >
                    <span className="truncate">
                      {selectedStaffId
                        ? staffList.find((s) => s._id === selectedStaffId)
                            ?.name ||
                          staffList.find((s) => s._id === selectedStaffId)
                            ?.designation
                          ? `${
                              staffList.find((s) => s._id === selectedStaffId)
                                ?.name
                            } - ${
                              staffList.find((s) => s._id === selectedStaffId)
                                ?.designation
                            }`
                          : selectedStaffId
                        : "Select crew"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                        isStaffDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isStaffDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() => setIsStaffDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStaffId("");
                            setIsStaffDropdownOpen(false);
                          }}
                          className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                        >
                          Select crew
                        </button>
                        {staffList.map((staff) => (
                          <button
                            key={staff._id}
                            type="button"
                            onClick={() => {
                              setSelectedStaffId(staff._id);
                              setIsStaffDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors border-b border-gray-50 last:border-0 ${
                              selectedStaffId === staff._id
                                ? "bg-blue-50 text-blue-700 font-bold"
                                : "text-gray-700 hover:bg-blue-50/50"
                            }`}
                          >
                            {staff.name} - {staff.designation}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {activeReport === "client" && user?.role !== "client" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Users className="inline h-4 w-4 mr-1" />
                  Client *
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setIsClientDropdownOpen(!isClientDropdownOpen)
                    }
                    className={`w-full flex items-center justify-between px-3 py-2 border ${
                      isClientDropdownOpen
                        ? "border-blue-500 ring-2 ring-blue-500/20"
                        : "border-gray-300"
                    } rounded-lg bg-white transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                  >
                    <span className="truncate">
                      {selectedClientId
                        ? clientList.find((c) => c._id === selectedClientId)
                            ?.name ||
                          clientList.find((c) => c._id === selectedClientId)
                            ?.category
                          ? `${
                              clientList.find((c) => c._id === selectedClientId)
                                ?.name
                            } - ${
                              clientList.find((c) => c._id === selectedClientId)
                                ?.category
                            }`
                          : selectedClientId
                        : "Select Client"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                        isClientDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isClientDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() => setIsClientDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClientId("");
                            setIsClientDropdownOpen(false);
                          }}
                          className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                        >
                          Select Client
                        </button>
                        {clientList.map((client) => (
                          <button
                            key={client._id}
                            type="button"
                            onClick={() => {
                              setSelectedClientId(client._id);
                              setIsClientDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors border-b border-gray-50 last:border-0 ${
                              selectedClientId === client._id
                                ? "bg-blue-50 text-blue-700 font-bold"
                                : "text-gray-700 hover:bg-blue-50/50"
                            }`}
                          >
                            <ClientName name={client.name} id={client._id} /> - {client.category}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6">
            <h4 className="text-sm font-medium text-gray-700 mb-3">
              {user?.role === "chairman" ||
              user?.additionalRoles?.includes("chairman")
                ? "Generate Report"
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
            </div>
          </div>
        </div>

        {showPreview && (
          <div data-no-toolbar className="bg-white rounded-lg shadow-sm p-3 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h3 className="text-lg font-semibold">Report Preview</h3>
              <div className="report-preview-actions flex flex-wrap items-center gap-2">
                {canEditDesigns(user) && (
                  <EditDesignButton onClick={() => setEditingDesign(true)} />
                )}
                <button
                  onClick={handlePreviewReport}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm flex items-center gap-2"
                >
                  Preview
                </button>
                <button
                  onClick={() => handleDownloadReport()}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm flex items-center gap-2"
                >
                  Download Report
                </button>
                {/* Send report via WhatsApp — available for staff and client reports */}
                {activeReport === "staff" &&
                  selectedStaffId &&
                  (() => {
                    const staffObj = staffList.find(
                      (s: any) => s._id === selectedStaffId,
                    );
                    const phone = staffObj?.whatsapp || staffObj?.phone || "";
                    const period = `${startDate} to ${endDate}`;
                    return phone ? (
                      <WhatsAppButton
                        entityType="report"
                        templateName="send_report"
                        templateDisplayName="Staff Report"
                        recipientPhone={phone}
                        recipientName={staffObj?.name || "Staff"}
                        recipientType="staff"
                        size="md"
                        label="Send via WhatsApp"
                        directSend
                        variablePreview={[
                          { label: "Recipient", value: staffObj?.name || "" },
                          { label: "Report", value: "Crew Member Statement" },
                          { label: "Period", value: period },
                        ]}
                        sendFn={async () => {
                          const blob = await handleDownloadReport(true);
                          if (!blob)
                            throw new Error("Failed to generate report PDF");
                          return whatsappAPI.sendWithPdf({
                            pdfBlob: blob,
                            filename: `staff_report_${period}.pdf`,
                            to: phone,
                            recipientName: staffObj?.name || "Staff",
                            recipientType: "staff",
                            entityType: "report",
                            templateName: "send_report",
                            bodyParams: [
                              staffObj?.name || "",
                              "Crew Member Statement",
                              period,
                            ],
                          });
                        }}
                      />
                    ) : null;
                  })()}
                {activeReport === "client" &&
                  selectedClientId &&
                  (() => {
                    const clientObj =
                      clientList.find((c: any) => c._id === selectedClientId) ||
                      selectedClient;
                    const phone = clientObj?.whatsapp || clientObj?.phone || "";
                    const period = `${startDate} to ${endDate}`;
                    return phone ? (
                      <WhatsAppButton
                        entityType="report"
                        templateName="send_report"
                        templateDisplayName="Client Report"
                        recipientPhone={phone}
                        recipientName={clientObj?.name || "Client"}
                        recipientType="client"
                        size="md"
                        label="Send via WhatsApp"
                        directSend
                        variablePreview={[
                          { label: "Recipient", value: clientObj?.name || "" },
                          { label: "Report", value: "Client Report" },
                          { label: "Period", value: period },
                        ]}
                        sendFn={async () => {
                          const blob = await handleDownloadReport(true);
                          if (!blob)
                            throw new Error("Failed to generate report PDF");
                          return whatsappAPI.sendWithPdf({
                            pdfBlob: blob,
                            filename: `client_report_${period}.pdf`,
                            to: phone,
                            recipientName: clientObj?.name || "Client",
                            recipientType: "client",
                            entityType: "report",
                            templateName: "send_report",
                            bodyParams: [
                              clientObj?.name || "",
                              "Client Report",
                              period,
                            ],
                          });
                        }}
                      />
                    ) : null;
                  })()}
                {activeReport === "dues" && duesData.length > 0 && (
                  <>
                    <select
                      value={manualDuesClientId}
                      onChange={(e) => setManualDuesClientId(e.target.value)}
                      className="w-full sm:w-auto min-w-0 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    >
                      <option value="">Select client to send…</option>
                      {duesData.map((d: any) => (
                        <option key={d.clientId} value={d.clientId}>
                          {d.clientName} — ₹
                          {Number(d.totalDuesAmount || 0).toLocaleString(
                            "en-IN",
                          )}
                        </option>
                      ))}
                    </select>
                    {manualDuesClientId &&
                      (() => {
                        const row = duesData.find(
                          (d: any) => d.clientId === manualDuesClientId,
                        );
                        const phone = row?.clientPhone || "";
                        return phone && phone !== "-" ? (
                          <WhatsAppButton
                            entityType="report"
                            templateName="send_report"
                            templateDisplayName="Dues Statement"
                            recipientPhone={phone}
                            recipientName={row?.clientName || "Client"}
                            recipientType="client"
                            size="md"
                            label="Send via WhatsApp"
                            directSend
                            variablePreview={[
                              {
                                label: "Recipient",
                                value: row?.clientName || "",
                              },
                              { label: "Report", value: "Dues Statement" },
                              {
                                label: "Period",
                                value: `${getDuesPeriod([row]).from} to ${getDuesPeriod([row]).to}`,
                              },
                              {
                                label: "Outstanding",
                                value: `₹${Number(
                                  row?.totalDuesAmount || 0,
                                ).toLocaleString("en-IN")}`,
                              },
                            ]}
                            sendFn={async () => {
                              const blob =
                                await duesStatementAPI.getPdf(
                                  manualDuesClientId,
                                );
                              if (!blob)
                                throw new Error(
                                  "Failed to generate dues statement PDF",
                                );
                              return whatsappAPI.sendWithPdf({
                                pdfBlob: blob,
                                filename: `dues_statement_${row?.clientName || "client"}.pdf`,
                                to: phone,
                                recipientName: row?.clientName || "Client",
                                recipientType: "client",
                                entityType: "report",
                                templateName: "send_report",
                                bodyParams: [
                                  row?.clientName || "",
                                  "Dues Statement",
                                  `${getDuesPeriod([row]).from} to ${getDuesPeriod([row]).to}`,
                                ],
                              });
                            }}
                          />
                        ) : null;
                      })()}
                  </>
                )}
              </div>
            </div>

            <FitToWidth className="crm-report-classic border border-gray-300 rounded-lg overflow-auto bg-gray-100 p-2 sm:p-4">
              <DesignedDocument type={designType} fields={designFields}>
                {reportDocument()}
              </DesignedDocument>
            </FitToWidth>
            {editingDesign && (
              <DocumentDesigner
                wrap
                type={designType}
                title={`${allReportTypes.find((t) => t.id === activeReport)?.label || "Report"} design`}
                fields={designFields}
                className="crm-report-classic"
                onClose={() => setEditingDesign(false)}
              >
                {reportDocument(false)}
              </DocumentDesigner>
            )}
          </div>
        )}
      </div>
      {showImagePreviewModal && capturedImage && (
        <div className="fixed inset-0 z-[9999] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-auto p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Captured Preview</h3>
              <div className="flex items-center gap-2">
                <a
                  href={capturedImage}
                  download={`${activeReport}_report_${new Date().toISOString().split("T")[0]}.jpg`}
                  className="px-3 py-1 bg-green-600 text-white rounded-lg"
                >
                  Download
                </a>
                <button
                  onClick={() => setShowImagePreviewModal(false)}
                  className="px-3 py-1 bg-gray-200 rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="overflow-auto">
              <img
                src={capturedImage}
                alt="Report capture"
                className="w-full h-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SpecialReports;
