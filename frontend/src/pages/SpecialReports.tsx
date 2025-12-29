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
  Printer,
} from "lucide-react";
import {
  LoanStatementPDF,
  TaskStatementPDF,
  StaffStatementPDF,
} from "../components/reports/SpecialReportsPDF";
import { generateDocumentPDF } from "../utils/pdfGenerator";
import {
  loanAPI,
  branchAPI,
  staffAPI,
  attendanceAPI,
  bookingAPI,
} from "../services/api";

type ReportType = "loan" | "task" | "pending" | "staff";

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
    () => new Date().toISOString().split("T")[0]
  );

  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [selectedBranch, setSelectedBranch] = useState<any>(null);

  const [staffList, setStaffList] = useState<any[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState("");

  const [loanData, setLoanData] = useState<any[]>([]);
  const [taskData, setTaskData] = useState<any[]>([]);
  const [staffData, setStaffData] = useState<any>(null);

  const [loading, setLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const loanPdfRef = useRef<HTMLDivElement>(null);
  const taskPdfRef = useRef<HTMLDivElement>(null);
  const pendingPdfRef = useRef<HTMLDivElement>(null);
  const staffPdfRef = useRef<HTMLDivElement>(null);

  // Load branches on mount
  useEffect(() => {
    const loadBranches = async () => {
      try {
        const res = await branchAPI.getBranches();
        const list = Array.isArray(res)
          ? res
          : res?.data || res?.branches || [];
        setBranches(list);

        // Auto-select user's branch if they have one
        if (user?.branchId && user?.role !== "chairman") {
          setSelectedBranchId(user.branchId);
        }
      } catch (err: any) {
        console.error("Failed to load branches:", err);
      }
    };
    loadBranches();
  }, [user]);

  // Load staff when branch changes (for staff statement)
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

  // Update selected branch object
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
          // ⚠️ IMPORTANT: Fetch from Booking model ONLY, not Task model
          // All task data comes from booking.functionDetailsList array
          // Fetch bookings instead of tasks - all task data comes from Booking model
          const res = await bookingAPI.getBookings(params);
          const bookings = Array.isArray(res)
            ? res
            : res?.data || res?.bookings || [];
          
          // Extract tasks from bookings' functionDetailsList
          // IMPORTANT: Filter services by date range
          const tasks: any[] = [];
          const start = startDate ? new Date(startDate) : null;
          const end = endDate ? new Date(endDate) : null;
          
          bookings.forEach((booking: any) => {
            if (
              booking.functionDetailsList &&
              Array.isArray(booking.functionDetailsList)
            ) {
              booking.functionDetailsList.forEach((service: any) => {
                // Filter service by date range
                const serviceDate = service.date ? new Date(service.date) : null;
                
                // Skip services outside the date range
                if (start && end && serviceDate) {
                  if (serviceDate < start || serviceDate > end) {
                    return; // Skip this service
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

          // Sort tasks by date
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
          // Get staff details
          const staffRes = await staffAPI.getStaffMember(selectedStaffId);
          const staff = staffRes?.data || staffRes;

          // Check salary type to determine what data to fetch
          // Backend uses 'staffType' not 'salaryType'
          const salaryType = staff?.staffType || staff?.salaryType || "";
          const isPerTask = salaryType.toLowerCase().includes("task");

          console.log("Staff Salary Type:", salaryType);
          console.log("Is Per Task:", isPerTask);

          let reportData: any = {
            staff,
            totalDetect: 0,
            totalAllowance: 0,
            totalPaid: 3000,
            outstandingSalary: 600,
            overpayment: 0,
          };

          if (isPerTask) {
            // For per-task staff, fetch bookings with assigned tasks AND salary records
            try {
              // Fetch bookings using the staff-specific endpoint
              // This filters bookings where the staff is assigned
              const bookingsRes = await bookingAPI.getBookingsForStaff(
                selectedStaffId,
                {
                  startDate,
                  endDate,
                }
              );

              const bookings = Array.isArray(bookingsRes)
                ? bookingsRes
                : bookingsRes?.data || bookingsRes?.bookings || [];

              console.log("=== BOOKINGS FETCH ===");
              console.log("Total Bookings:", bookings.length);
              if (bookings.length > 0) {
                console.log(
                  "First Booking Full Data:",
                  JSON.stringify(bookings[0], null, 2)
                );
                if (
                  bookings[0].functionDetailsList &&
                  bookings[0].functionDetailsList[0]
                ) {
                  console.log(
                    "First Function Detail Full Data:",
                    JSON.stringify(bookings[0].functionDetailsList[0], null, 2)
                  );
                }
              }

              // Fetch salary records for this staff member in the date range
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
                  JSON.stringify(salaries[0], null, 2)
                );
                if (salaries[0].paidTasks && salaries[0].paidTasks[0]) {
                  console.log(
                    "First Paid Task Full Data:",
                    JSON.stringify(salaries[0].paidTasks[0], null, 2)
                  );
                }
              }

              // CRITICAL FIX: Create a map using booking + service date as unique key
              // This prevents marking all services in a booking as paid when only one is paid
              const salaryMap = new Map();
              console.log("\n=== BUILDING SALARY MAP (Per Service) ===");
              salaries.forEach((salary: any) => {
                if (salary.paidTasks && Array.isArray(salary.paidTasks)) {
                  salary.paidTasks.forEach((paidTask: any) => {
                    const bookingId =
                      paidTask.booking?.toString() || paidTask.booking;
                    const bookingNumber = paidTask.bookingNumber;
                    const taskDate = paidTask.taskDate; // Service date
                    const serviceName = paidTask.service; // Service name

                    // Create unique key: bookingId + taskDate + serviceName
                    // This ensures each service in a booking has its own payment status
                    const serviceDate = taskDate ? new Date(taskDate).toISOString().split('T')[0] : '';
                    const uniqueKey = `${bookingId}-${serviceDate}`;
                    const uniqueKeyWithNumber = bookingNumber ? `${bookingNumber}-${serviceDate}` : null;

                    const salaryInfo = {
                      amount: paidTask.amount || 0,
                      paymentDate: paidTask.paymentDate,
                      paymentStatus: salary.paymentStatus,
                      bookingNumber: bookingNumber,
                      taskDate: taskDate,
                      service: serviceName,
                    };

                    // Map by booking ID + date
                    salaryMap.set(uniqueKey, salaryInfo);

                    // Also map by booking number + date if available
                    if (uniqueKeyWithNumber) {
                      salaryMap.set(uniqueKeyWithNumber, salaryInfo);
                    }

                    console.log(
                      `Mapped service: ${uniqueKey} → amount=${paidTask.amount}, status=${salary.paymentStatus}, paymentDate=${paidTask.paymentDate}`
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
                      // Check if this staff member is assigned to this service
                      const isAssigned = service.assignedStaff.some(
                        (s: any) =>
                          s._id === selectedStaffId || s === selectedStaffId
                      );

                      if (isAssigned) {
                        // CRITICAL FIX: Look up salary by booking + service date (unique key)
                        // This ensures we only mark a service as paid if IT has a payment record
                        const bookingIdStr =
                          booking._id?.toString() || booking._id;
                        const bookingNumberStr = booking.bookingNumber;
                        const serviceDate = service.date ? new Date(service.date).toISOString().split('T')[0] : '';
                        
                        // Create the same unique key format as in salary map
                        const uniqueKey = `${bookingIdStr}-${serviceDate}`;
                        const uniqueKeyWithNumber = bookingNumberStr ? `${bookingNumberStr}-${serviceDate}` : null;

                        // Try to find salary info by unique key (booking + date)
                        let salaryInfo = salaryMap.get(uniqueKey);
                        if (!salaryInfo && uniqueKeyWithNumber) {
                          salaryInfo = salaryMap.get(uniqueKeyWithNumber);
                        }
                        
                        // If no salary record found, mark as pending
                        if (!salaryInfo) {
                          salaryInfo = {
                            amount: 0,
                            paymentDate: null,
                            paymentStatus: "pending",
                          };
                        }

                        // Get service type - it's an array in the booking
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
                          `Task: ${booking.bookingNumber} - ${service.service}`
                        );
                        console.log(
                          `  Service Type: [${serviceTypeArray.join(", ")}]`
                        );
                        console.log(
                          `  Status: ${salaryInfo.paymentStatus}, Amount: ${salaryInfo.amount}, Date: ${salaryInfo.paymentDate}`
                        );
                      }
                    }
                  });
                }
              });

              console.log("\n=== FINAL TASKS ===");
              console.log("Total Tasks:", tasks.length);
              console.log("Tasks:", JSON.stringify(tasks, null, 2));

              // Sort tasks by date from earliest to latest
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
            // For per-day and monthly staff, fetch attendance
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
      }

      if (ref && ref.current) {
        await generateDocumentPDF(ref, filename);
        addNotification({
          type: "success",
          title: "PDF Downloaded",
          message: "Report has been downloaded successfully",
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

  const handlePrint = () => {
    window.print();
  };

  const reportTypes = [
    { id: "task", label: "Task Statement", icon: ClipboardList },
    { id: "staff", label: "Staff Statement", icon: Users },
    { id: "loan", label: "Loan Statement", icon: IndianRupee },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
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

        {/* Branch Selection - Show first for Chairman or staff with chairman privileges */}
        {(user?.role === "chairman" || user?.additionalRoles?.includes("chairman")) && (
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

        {/* Report Type Selection */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <FileText className="h-5 w-5 text-blue-600" />
            <h3 className="text-lg font-semibold">
              {user?.role === "chairman" || user?.additionalRoles?.includes("chairman")
                ? "Step 2: Select Report Type"
                : "Select Report Type"}
            </h3>
          </div>
          {(user?.role === "chairman" || user?.additionalRoles?.includes("chairman")) && !selectedBranchId && (
            <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-yellow-800 text-sm">
                Please select a branch first to continue
              </p>
            </div>
          )}
          <div
            className={`grid grid-cols-2 md:grid-cols-4 gap-4 ${
              (user?.role === "chairman" || user?.additionalRoles?.includes("chairman")) && !selectedBranchId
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
                disabled={(user?.role === "chairman" || user?.additionalRoles?.includes("chairman")) && !selectedBranchId}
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

        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="h-5 w-5 text-blue-600" />
            <h3 className="text-lg font-semibold">
              {user?.role === "chairman" || user?.additionalRoles?.includes("chairman")
                ? "Step 3: Set Date Range & Filters"
                : "Set Date Range & Filters"}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Date Range */}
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

            {/* Branch Selection for non-chairman users */}
            {user?.role !== "chairman" && !user?.additionalRoles?.includes("chairman") && (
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

            {/* Staff Selection (only for staff statement) */}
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
          </div>

          {/* Action Buttons */}
          <div className="mt-6">
            <h4 className="text-sm font-medium text-gray-700 mb-3">
              {user?.role === "chairman" || user?.additionalRoles?.includes("chairman")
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

                  <button
                    onClick={handlePrint}
                    className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 flex items-center gap-2"
                  >
                    <Printer className="h-5 w-5" />
                    Print
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Preview */}
        {showPreview && (
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-lg font-semibold mb-4">Report Preview</h3>

            <div className="border border-gray-300 rounded-lg overflow-hidden bg-gray-100 p-4">
              {/* Loan Statement */}
              {activeReport === "loan" && loanData.length > 0 && (
                <LoanStatementPDF
                  ref={loanPdfRef}
                  loans={loanData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {/* Task Statement */}
              {activeReport === "task" && taskData.length > 0 && (
                <TaskStatementPDF
                  ref={taskPdfRef}
                  tasks={taskData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}


              {/* Staff Statement */}
              {activeReport === "staff" && staffData && (
                <StaffStatementPDF
                  ref={staffPdfRef}
                  data={staffData}
                  branch={selectedBranch}
                  startDate={startDate}
                  endDate={endDate}
                />
              )}

              {/* No Data Message */}
              {((activeReport === "loan" && loanData.length === 0) ||
                (activeReport === "task" && taskData.length === 0) ||
                (activeReport === "staff" && !staffData)) && (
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
