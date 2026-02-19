import { useState, useEffect } from "react";
import {
  X,
  Clock,
  Calendar,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ChevronDown,
} from "lucide-react";
import StatCard from "../ui/StatCard";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../contexts/AuthContext";
import { attendanceAPI, staffAPI } from "../../services/api";

interface Staff {
  _id: string;
  name: string;
  employeeId?: string;
  designation?: string;
  branch?: {
    name: string;
  };
  isActive?: boolean;
  performance?: {
    score?: number;
    lateArrivals?: number;
    completedTasks?: number;
  };
  avatarUrl?: string;
}

interface AttendanceRecord {
  _id?: string;
  date: string;
  status: string;
  checkInTime?: string;
  checkOutTime?: string;
  checkIn?: {
    time: string;
    location?: {
      latitude?: number;
      longitude?: number;
      address?: string;
    };
  };
  checkOut?: {
    time: string;
    location?: {
      latitude?: number;
      longitude?: number;
      address?: string;
    };
  };
  workingHours?: string;
}

interface AttendanceDetailsRecord {
  _id?: string;
  date: string;
  status: string;
  checkInTime?: string;
  checkOutTime?: string;
  checkIn?: {
    time: string;
    location?: {
      latitude?: number;
      longitude?: number;
      address?: string;
    };
  };
  checkOut?: {
    time: string;
    location?: {
      latitude?: number;
      longitude?: number;
      address?: string;
    };
  };
  workingHours?: string;
}

const AttendanceManagement = () => {
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [todayAttendance, setTodayAttendance] = useState<any[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceModalStaff, setAttendanceModalStaff] =
    useState<Staff | null>(null);
  const [attendanceHistory, setAttendanceHistory] = useState<
    AttendanceRecord[]
  >([]);
  const [historyStartDate, setHistoryStartDate] = useState<string>("");
  const [historyEndDate, setHistoryEndDate] = useState<string>("");
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [showCheckOutModal, setShowCheckOutModal] = useState(false);
  const [showLeaveRequestModal, setShowLeaveRequestModal] = useState(false);
  const [showRecordPanel, setShowRecordPanel] = useState(false);
  const [isLeaveMode, setIsLeaveMode] = useState(false);
  const [leaveFromDate, setLeaveFromDate] = useState<string>("");
  const [leaveToDate, setLeaveToDate] = useState<string>("");
  const [leavePurposeText, setLeavePurposeText] = useState<string>("");
  const [leaveRequestLoading, setLeaveRequestLoading] = useState(false);
  const [staffSearchTerm, setStaffSearchTerm] = useState("");
  const [attendanceDetailsModalStaff, setAttendanceDetailsModalStaff] =
    useState<Staff | null>(null);
  const [attendanceDetailsHistory, setAttendanceDetailsHistory] = useState<
    AttendanceDetailsRecord[]
  >([]);
  const [attendanceDetailsLoading, setAttendanceDetailsLoading] =
    useState(false);
  const [myAttendanceHistory, setMyAttendanceHistory] = useState<
    AttendanceRecord[]
  >([]);
  const [myAttendanceLoading, setMyAttendanceLoading] = useState(false);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [leaveType, setLeaveType] = useState<"normal" | "emergency">("normal");
  const [emergencyStaffId, setEmergencyStaffId] = useState<string | null>(null);
  const [emergencyPurpose, setEmergencyPurpose] = useState<string>("");
  const [emergencyFrom, setEmergencyFrom] = useState<string>("");
  const [emergencyTo, setEmergencyTo] = useState<string>("");
  const [emergencyLoading, setEmergencyLoading] = useState(false);
  const [emergencyLeaves, setEmergencyLeaves] = useState<AttendanceRecord[]>(
    [],
  );
  const [editingGroup, setEditingGroup] = useState<any | null>(null);
  const [editToDate, setEditToDate] = useState<string>("");
  const [editLoading, setEditLoading] = useState(false);
  const [editNotes, setEditNotes] = useState<string>("");
  const [isEmergencyStaffDropdownOpen, setIsEmergencyStaffDropdownOpen] =
    useState(false);
  const [isRecordPanelStaffDropdownOpen, setIsRecordPanelStaffDropdownOpen] =
    useState(false);
  const { addNotification } = useNotification();
  const { user } = useAuth();

  useEffect(() => {
    if (user?.role === "staff") {
      fetchMyAttendance();
    } else {
      fetchStaff();
      fetchEmergencyLeaves();
      fetchTodayAttendance();
    }
  }, []);

  const fetchTodayAttendance = async () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await attendanceAPI.getAttendance({ date: today });
      const list = res.data?.data || res.data || res || [];
      console.log("Today Attendance:", list);
      setTodayAttendance(list);
    } catch (err) {
      console.error("Error fetching attendance:", err);
      setTodayAttendance([]);
    }
  };

  const fetchEmergencyLeaves = async (params?: any) => {
    try {
      const p: any = { status: "leave" };
      if (params?.startDate) p.startDate = params.startDate;
      if (params?.endDate) p.endDate = params.endDate;
      const res = await attendanceAPI.getAttendance(p);
      // API returns data in res.data or res.data.data depending on response style
      const data = res.data?.data || res.data || res;
      setEmergencyLeaves(data || []);
    } catch (err) {
      setEmergencyLeaves([]);
    }
  };

  // Group raw per-day leave records into ranges: { staffId, staffName, notes, branch, from: Date, to: Date }
  const groupEmergencyLeaves = (leaves: any[]) => {
    if (!leaves || leaves.length === 0) return [];

    // Normalize items
    const items = leaves.map((l) => ({
      _id: l._id,
      staffId:
        l.staff && l.staff._id
          ? l.staff._id
          : typeof l.staff === "string"
            ? l.staff
            : null,
      staffName: l.staff && l.staff.name ? l.staff.name : l.staff?.name || "",
      notes: l.notes || l.notes || "",
      branch: l.branch && l.branch.name ? l.branch.name : l.branch?.name || "",
      dateObj: new Date(l.date),
    }));

    // sort by staff then date
    items.sort((a, b) => {
      if (a.staffId !== b.staffId)
        return (a.staffName || "").localeCompare(b.staffName || "");
      return a.dateObj.getTime() - b.dateObj.getTime();
    });

    const groups: any[] = [];

    for (const it of items) {
      const last = groups.length ? groups[groups.length - 1] : null;
      if (
        !last ||
        last.staffId !== it.staffId ||
        (last.notes || "") !== (it.notes || "") ||
        (last.branch || "") !== (it.branch || "")
      ) {
        groups.push({
          staffId: it.staffId,
          staffName: it.staffName,
          notes: it.notes,
          branch: it.branch,
          from: it.dateObj,
          to: it.dateObj,
          count: 1,
          ids: [it._id],
        });
      } else {
        // check contiguous day
        const prevTo = new Date(last.to);
        prevTo.setDate(prevTo.getDate() + 1);
        const curDate = it.dateObj;
        if (
          prevTo.getFullYear() === curDate.getFullYear() &&
          prevTo.getMonth() === curDate.getMonth() &&
          prevTo.getDate() === curDate.getDate()
        ) {
          last.to = curDate;
          last.count = (last.count || 1) + 1;
          last.ids.push(it._id);
        } else {
          groups.push({
            staffId: it.staffId,
            staffName: it.staffName,
            notes: it.notes,
            branch: it.branch,
            from: it.dateObj,
            to: it.dateObj,
            count: 1,
            ids: [it._id],
          });
        }
      }
    }

    return groups;
  };

  const fetchStaff = async () => {
    try {
      const res = await staffAPI.getStaff();
      console.log("Staff API response:", res);
      setStaffList(res.data?.data || res.data || []);
    } catch {
      setStaffList([]);
    }
  };

  const fetchMyAttendance = async () => {
    setMyAttendanceLoading(true);
    try {
      const res = await attendanceAPI.getMyAttendance();
      setMyAttendanceHistory(res.data?.data || res.data || []);
    } catch (error: any) {
      console.error("Failed to fetch my attendance:", error);
      setMyAttendanceHistory([]);
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to load your attendance records",
      });
    } finally {
      setMyAttendanceLoading(false);
    }
  };

  const handleCheckIn = async (staffId: string) => {
    setAttendanceLoading(true);
    try {
      const location = await getCurrentLocation();
      await attendanceAPI.checkIn({ staffId, location });
      addNotification({
        type: "success",
        title: "Check In",
        message: "Check-in marked successfully.",
      });
      // Immediately refresh attendance data
      await fetchTodayAttendance();
      if (user?.role === "staff") {
        fetchMyAttendance();
      }
      // Don't close the panel so user can see check-out button
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Check In",
        message:
          error instanceof Error ? error.message : "Failed to mark check-in.",
      });
    } finally {
      setAttendanceLoading(false);
      setShowCheckInModal(false);
    }
  };

  const handleCheckOut = async (staffId: string) => {
    setAttendanceLoading(true);
    try {
      const location = await getCurrentLocation();
      await attendanceAPI.checkOut({ staffId, location });
      addNotification({
        type: "success",
        title: "Check Out",
        message: "Check-out marked successfully.",
      });
      // Immediately refresh attendance data
      await fetchTodayAttendance();
      if (user?.role === "staff") {
        fetchMyAttendance();
      }
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Check Out",
        message:
          error instanceof Error ? error.message : "Failed to mark check-out.",
      });
    } finally {
      setAttendanceLoading(false);
      setShowCheckOutModal(false);
    }
  };

  // Helper to get browser geolocation (wrapped in a promise)
  const getCurrentLocation = (): Promise<{
    latitude: number;
    longitude: number;
  } | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        addNotification({
          type: "error",
          title: "Location",
          message: "Geolocation is not supported by your browser.",
        });
        return resolve(null);
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = pos.coords;
          resolve({ latitude: coords.latitude, longitude: coords.longitude });
        },
        (err) => {
          // Permission denied or other error
          if (err.code === err.PERMISSION_DENIED) {
            addNotification({
              type: "error",
              title: "Location",
              message:
                "Location permission denied. Attendance will be recorded without location.",
            });
          } else {
            addNotification({
              type: "error",
              title: "Location",
              message: "Failed to get location: " + err.message,
            });
          }
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000 },
      );
    });
  };

  // Emergency Leave helpers (inside component scope)
  const datesBetween = (start: string, end: string) => {
    const s = new Date(start);
    const e = new Date(end);
    const dates: string[] = [];
    for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      // push a yyyy-mm-dd string so backend creates correct day
      const copy = new Date(d);
      copy.setHours(0, 0, 0, 0);
      dates.push(copy.toISOString());
    }
    return dates;
  };

  const handleSaveEmergencyLeave = async () => {
    if (!emergencyStaffId) {
      addNotification({
        type: "error",
        title: "Emergency Leave",
        message: "Please select a staff member.",
      });
      return;
    }
    if (!emergencyFrom || !emergencyTo) {
      addNotification({
        type: "error",
        title: "Emergency Leave",
        message: "Please select from and to dates.",
      });
      return;
    }

    setEmergencyLoading(true);
    const dates = datesBetween(emergencyFrom, emergencyTo);
    try {
      const prefix = leaveType === "emergency" ? "EMERGENCY: " : "NORMAL: ";
      const notesToSave =
        emergencyPurpose && emergencyPurpose.trim()
          ? `${prefix}${emergencyPurpose.trim()}`
          : `${prefix}${
              leaveType === "emergency" ? "Emergency Leave" : "Normal Leave"
            }`;
      const promises = dates.map((dateStr) => {
        return attendanceAPI.markAttendanceManually({
          staffId: emergencyStaffId,
          date: dateStr,
          status: "leave",
          notes: notesToSave,
        });
      });

      const results = await Promise.allSettled(promises);
      const failed = results.filter((r) => r.status === "rejected");
      if (failed.length > 0) {
        addNotification({
          type: "error",
          title: "Emergency Leave",
          message: `Some dates could not be saved (${failed.length} failures).`,
        });
      } else {
        addNotification({
          type: "success",
          title: "Emergency Leave",
          message: "Emergency leave saved.",
        });
      }
      // refresh
      fetchEmergencyLeaves();
    } catch (err) {
      addNotification({
        type: "error",
        title: "Emergency Leave",
        message: "Failed to save emergency leave.",
      });
    } finally {
      setEmergencyLoading(false);
      setShowEmergencyModal(false);
      setShowRecordPanel(false);
      setEmergencyPurpose("");
      setEmergencyFrom("");
      setEmergencyTo("");
      setEmergencyStaffId(null);
    }
  };

  // Edit existing grouped leave: allow changing 'to' date (trim future days) and update notes
  const handleSaveEdit = async () => {
    if (!editingGroup) return;
    if (!editToDate) {
      addNotification({
        type: "error",
        title: "Edit Leave",
        message: "Please select a new To date.",
      });
      return;
    }

    setEditLoading(true);
    try {
      const newTo = new Date(editToDate);
      newTo.setHours(0, 0, 0, 0);

      // editingGroup.ids contains attendance IDs for the original grouped days
      const ids: string[] = editingGroup.ids || [];
      // fetch each attendance record to know its date (we assume ids are valid)
      const records: any[] = [];
      for (const id of ids) {
        try {
          const res = await attendanceAPI.getAttendanceRecord(id);
          const rec = res.data?.data || res.data || res;
          records.push(rec);
        } catch (err) {
          // ignore missing
        }
      }

      // For records whose date > newTo, delete them. For records <= newTo, update notes if changed.
      const prefix =
        editingGroup.notes &&
        typeof editingGroup.notes === "string" &&
        editingGroup.notes.startsWith("EMERGENCY:")
          ? "EMERGENCY: "
          : "NORMAL: ";
      const newNotes =
        editNotes && editNotes.trim()
          ? `${prefix}${editNotes.trim()}`
          : editingGroup.notes;

      const ops: Promise<any>[] = [];
      for (const r of records) {
        const rDate = new Date(r.date);
        rDate.setHours(0, 0, 0, 0);
        if (rDate.getTime() > newTo.getTime()) {
          ops.push(attendanceAPI.deleteAttendance(r._id));
        } else {
          // update notes if different
          if ((r.notes || "") !== newNotes) {
            ops.push(
              attendanceAPI.updateAttendance(r._id, { notes: newNotes }),
            );
          }
        }
      }

      const results = await Promise.allSettled(ops);
      const failed = results.filter((r) => r.status === "rejected");
      if (failed.length > 0) {
        addNotification({
          type: "error",
          title: "Edit Leave",
          message: `Some operations failed (${failed.length}).`,
        });
      } else {
        addNotification({
          type: "success",
          title: "Edit Leave",
          message: "Leave updated.",
        });
      }

      // refresh list
      fetchEmergencyLeaves();
    } catch (err) {
      addNotification({
        type: "error",
        title: "Edit Leave",
        message: "Failed to edit leave.",
      });
    } finally {
      setEditLoading(false);
      setEditingGroup(null);
      setEditToDate("");
      setEditNotes("");
    }
  };

  const filteredStaffList = staffList.filter((staff: Staff) => {
    const term = staffSearchTerm.toLowerCase();
    return (
      staff.name.toLowerCase().includes(term) ||
      staff.employeeId?.toLowerCase().includes(term) ||
      staff.designation?.toLowerCase().includes(term)
    );
  });

  const handleViewAttendanceDetails = async (staff: Staff) => {
    setAttendanceDetailsModalStaff(staff);
    setAttendanceDetailsLoading(true);
    try {
      const params: any = { staff: staff._id };
      if (historyStartDate) params.startDate = historyStartDate;
      if (historyEndDate) params.endDate = historyEndDate;
      const res = await attendanceAPI.getAttendance(params);
      setAttendanceDetailsHistory(res.data || []);
    } catch {
      setAttendanceDetailsHistory([]);
    } finally {
      setAttendanceDetailsLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "present":
        return CheckCircle;
      case "absent":
        return XCircle;
      case "late":
        return AlertTriangle;
      default:
        return Clock;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "present":
        return "text-green-600 bg-green-50";
      case "absent":
        return "text-red-600 bg-red-50";
      case "late":
        return "text-yellow-600 bg-yellow-50";
      default:
        return "text-gray-600 bg-gray-50";
    }
  };

  if (user?.role === "staff") {
    return (
      <div className="space-y-6">
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl text-white p-8">
          <h1 className="text-3xl font-bold">My Attendance</h1>
          <p className="text-blue-100 mt-2">
            Track your daily attendance and working hours
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          <StatCard
            title="Present Days"
            value={
              myAttendanceHistory.filter((a) => a.status === "present").length
            }
            icon={CheckCircle}
            iconColor="text-white"
            color="bg-primary"
          />

          <StatCard
            title="Late Days"
            value={
              myAttendanceHistory.filter((a) => a.status === "late").length
            }
            icon={AlertTriangle}
            iconColor="text-white"
            color="bg-secondary"
          />

          <StatCard
            title="Total Hours"
            value={Number(
              myAttendanceHistory
                .reduce((sum, a) => sum + parseFloat(a.workingHours || "0"), 0)
                .toFixed(1),
            )}
            icon={Clock}
            iconColor="text-white"
            color="bg-primary"
          />
        </div>

        <div className="flex gap-4 mb-6">
          <button
            className="px-6 py-3 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors flex items-center"
            onClick={() => setShowLeaveRequestModal(true)}
          >
            <Clock className="w-5 h-5 mr-2" />
            Request Leave
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-bold text-gray-900">
              Attendance History
            </h2>
          </div>
          <div className="p-6">
            {myAttendanceLoading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                <p className="text-gray-600 mt-2">Loading your attendance...</p>
              </div>
            ) : myAttendanceHistory.length === 0 ? (
              <div className="text-center py-8">
                <Calendar className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  No attendance records
                </h3>
                <p className="text-gray-600">
                  Your attendance records will appear here once you start
                  checking in.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {myAttendanceHistory.map((record) => {
                  const StatusIcon = getStatusIcon(record.status);
                  return (
                    <div
                      key={record._id}
                      className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
                    >
                      <div className="flex items-center">
                        <div
                          className={`p-2 rounded-lg mr-4 ${getStatusColor(
                            record.status,
                          )}`}
                        >
                          <StatusIcon className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">
                            {new Date(record.date).toLocaleDateString("en-US", {
                              weekday: "long",
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                            })}
                          </p>
                          <p className="text-sm text-gray-600 capitalize">
                            {record.status.replace("_", " ")}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-gray-900">
                          {record.checkIn?.time
                            ? new Date(record.checkIn.time).toLocaleTimeString(
                                "en-US",
                                {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                },
                              )
                            : "Not checked in"}
                        </p>
                        <p className="text-sm text-gray-600">
                          {record.checkOut?.time
                            ? `Out: ${new Date(
                                record.checkOut.time,
                              ).toLocaleTimeString("en-US", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}`
                            : "Not checked out"}
                        </p>
                        {record.workingHours && (
                          <p className="text-sm font-medium text-blue-600">
                            {record.workingHours}h worked
                          </p>
                        )}
                      </div>
                      <div className="text-right mt-2">
                        {/* Show check-in location if available */}
                        {record.checkIn?.location ? (
                          record.checkIn.location.address ? (
                            <p className="text-sm text-gray-600">
                              In: {record.checkIn.location.address}
                            </p>
                          ) : (
                            <a
                              className="text-sm text-blue-600"
                              target="_blank"
                              rel="noreferrer"
                              href={`https://www.google.com/maps?q=${record.checkIn.location.latitude},${record.checkIn.location.longitude}`}
                            >
                              View check-in location
                            </a>
                          )
                        ) : null}
                        {record.checkOut?.location ? (
                          record.checkOut.location.address ? (
                            <p className="text-sm text-gray-600">
                              Out: {record.checkOut.location.address}
                            </p>
                          ) : (
                            <a
                              className="text-sm text-blue-600"
                              target="_blank"
                              rel="noreferrer"
                              href={`https://www.google.com/maps?q=${record.checkOut.location.latitude},${record.checkOut.location.longitude}`}
                            >
                              View check-out location
                            </a>
                          )
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {}
        {showLeaveRequestModal && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start sm:items-center justify-center z-50 p-4">
            <div className="bg-white rounded-none sm:rounded-xl w-full sm:max-w-md h-full sm:h-auto p-4 sm:p-6 overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">
                  Request Leave
                </h2>
                <button
                  onClick={() => setShowLeaveRequestModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    From
                  </label>
                  <input
                    type="date"
                    value={leaveFromDate}
                    onChange={(e) => setLeaveFromDate(e.target.value)}
                    className="mt-1 block w-full border border-gray-200 rounded p-2 text-base"
                    style={{ WebkitAppearance: 'none', appearance: 'none' }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    To
                  </label>
                  <input
                    type="date"
                    value={leaveToDate}
                    onChange={(e) => setLeaveToDate(e.target.value)}
                    className="mt-1 block w-full border border-gray-200 rounded p-2 text-base"
                    style={{ WebkitAppearance: 'none', appearance: 'none' }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Purpose (optional)
                  </label>
                  <textarea
                    value={leavePurposeText}
                    onChange={(e) => setLeavePurposeText(e.target.value)}
                    className="mt-1 block w-full border border-gray-200 rounded p-2"
                    rows={3}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setShowLeaveRequestModal(false)}
                    className="px-4 py-2 border rounded"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      if (!leaveFromDate || !leaveToDate) {
                        addNotification({
                          type: "error",
                          title: "Validation",
                          message: "Please select both from and to dates",
                        });
                        return;
                      }
                      setLeaveRequestLoading(true);
                      try {
                        await attendanceAPI.requestLeave({
                          fromDate: leaveFromDate,
                          toDate: leaveToDate,
                          type: "normal",
                          purpose: leavePurposeText,
                        });
                        addNotification({
                          type: "success",
                          title: "Leave Requested",
                          message: "Your leave request was submitted.",
                        });
                        fetchMyAttendance();
                        setShowLeaveRequestModal(false);
                        setLeaveFromDate("");
                        setLeaveToDate("");
                        setLeavePurposeText("");
                      } catch (err: any) {
                        addNotification({
                          type: "error",
                          title: "Error",
                          message:
                            (err && err.message) || "Failed to request leave",
                        });
                      } finally {
                        setLeaveRequestLoading(false);
                      }
                    }}
                    className="px-4 py-2 bg-amber-600 text-white rounded"
                  >
                    {leaveRequestLoading ? "Submitting..." : "Submit Request"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 page-animate w-full">
      {/* Header */}
      <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center space-y-4 sm:space-y-0">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">
              Attendance Management
            </h1>
            <p className="text-gray-500 mt-1 text-sm">
              Track staff attendance and working hours
            </p>
          </div>
          <div className="flex gap-3">
            <button
              className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-600 font-medium transition-all shadow-md hover:shadow-lg flex items-center gap-2"
              onClick={() => {
                setShowRecordPanel(true);
                setIsLeaveMode(false);
              }}
            >
              Record
            </button>
          </div>
        </div>
      </div>

      {/* Today's attendance summary */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard
          title="Present Today"
          value={todayAttendance.filter((a) => a.status === "present").length}
          icon={CheckCircle}
          iconColor="text-white"
          color="bg-primary"
        />

        <StatCard
          title="On Leave"
          value={
            todayAttendance.filter(
              (a) => a.status === "leave" || a.status === "absent_leave",
            ).length
          }
          icon={AlertTriangle}
          iconColor="text-white"
          color="bg-secondary"
        />

        <StatCard
          title="Absent"
          value={todayAttendance.filter((a) => a.status === "absent").length}
          icon={XCircle}
          iconColor="text-white"
          color="bg-primary"
        />
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
        <input
          type="text"
          placeholder="Search staff by name, ID, or designation..."
          value={staffSearchTerm}
          onChange={(e) => setStaffSearchTerm(e.target.value)}
          className="border border-gray-200 p-3 rounded-lg w-full focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      </div>

      {/* Staff Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden card-animate">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm border">
            <thead>
              <tr className="bg-gray-100">
                <th className="p-2">Staff</th>
                <th className="p-2">Employee ID</th>
                <th className="p-2">Designation</th>
                <th className="p-2">Branch</th>
                <th className="p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredStaffList.map((staff: Staff) => (
                <tr key={staff._id} className="border-b">
                  <td className="p-2 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center overflow-hidden">
                        {staff.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={staff.avatarUrl}
                            alt={staff.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-sm font-semibold text-gray-700">
                            {staff.name
                              .split(" ")
                              .map((s) => s[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="font-medium">{staff.name}</div>
                        {staff.isActive === false ? (
                          <div className="text-xs text-red-600">Inactive</div>
                        ) : (
                          <div className="text-xs text-green-600">Active</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="p-2 whitespace-nowrap">{staff.employeeId}</td>
                  <td className="p-2 whitespace-nowrap">{staff.designation}</td>
                  <td className="p-2 whitespace-nowrap">
                    {staff.branch?.name ?? "-"}
                  </td>
                  <td className="p-2 whitespace-nowrap flex items-center gap-3">
                    <button
                      className="px-3 py-1 bg-gray-600 text-white rounded hover:bg-gray-700"
                      onClick={() => handleViewAttendanceDetails(staff)}
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {showCheckInModal && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start sm:items-center justify-center z-50 p-4">
            <div className="bg-white shadow-2xl shadow-black/50 rounded-none sm:rounded-xl w-full max-w-full sm:max-w-7xl h-full sm:max-h-[90vh] overflow-y-auto p-4 sm:p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">
                  Mark Check In
                </h2>
                <button
                  onClick={() => setShowCheckInModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <table className="min-w-full text-sm border">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="p-2">Name</th>
                    <th className="p-2">Employee ID</th>
                    <th className="p-2">Designation</th>
                    <th className="p-2">Branch</th>
                    <th className="p-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {staffList.map((staff: Staff) => (
                    <tr key={staff._id} className="border-b">
                      <td className="p-2 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center overflow-hidden">
                            {staff.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={staff.avatarUrl}
                                alt={staff.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-xs font-semibold text-gray-700">
                                {staff.name
                                  .split(" ")
                                  .map((s) => s[0])
                                  .slice(0, 2)
                                  .join("")
                                  .toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div>{staff.name}</div>
                        </div>
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {staff.employeeId}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {staff.designation}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {staff.branch?.name ?? "-"}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        <button
                          className={`px-3 py-1 rounded ${
                            staff.isActive === false
                              ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                              : "bg-blue-600 text-white hover:bg-blue-700"
                          } disabled:opacity-60`}
                          onClick={() => handleCheckIn(staff._id)}
                          disabled={
                            attendanceLoading || staff.isActive === false
                          }
                        >
                          {staff.isActive === false ? "Inactive" : "Check In"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Edit Leave modal */}
        {editingGroup && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start sm:items-center justify-center z-50 p-4">
            <div className="bg-white rounded-none sm:rounded-xl w-full sm:max-w-md h-full sm:h-auto p-4 sm:p-6 overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">
                  Edit Leave - {editingGroup.staffName}
                </h2>
                <button
                  onClick={() => setEditingGroup(null)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-sm block mb-1">From</label>
                  <input
                    type="date"
                    className="w-full border p-2 rounded text-base"
                    style={{ WebkitAppearance: 'none', appearance: 'none' }}
                    value={
                      editingGroup.from
                        ? new Date(editingGroup.from).toISOString().slice(0, 10)
                        : ""
                    }
                    disabled
                  />
                </div>
                <div>
                  <label className="text-sm block mb-1">To</label>
                  <input
                    type="date"
                    className="w-full border p-2 rounded text-base"
                    style={{ WebkitAppearance: 'none', appearance: 'none' }}
                    value={editToDate}
                    onChange={(e) => setEditToDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm block mb-1">Purpose</label>
                  <input
                    className="w-full border p-2 rounded"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setEditingGroup(null)}
                    className="px-4 py-2 border rounded"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    disabled={editLoading}
                    className="px-4 py-2 bg-blue-600 text-white rounded"
                  >
                    {editLoading ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {showCheckOutModal && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start sm:items-center justify-center z-50 p-4">
            <div className="bg-white shadow-2xl shadow-black/50 rounded-none sm:rounded-xl w-full max-w-full sm:max-w-7xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">
                  Mark Check Out
                </h2>
                <button
                  onClick={() => setShowCheckOutModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <table className="min-w-full text-sm border">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="p-2">Name</th>
                    <th className="p-2">Employee ID</th>
                    <th className="p-2">Designation</th>
                    <th className="p-2">Branch</th>
                    <th className="p-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {staffList.map((staff: Staff) => (
                    <tr key={staff._id} className="border-b">
                      <td className="p-2 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center overflow-hidden">
                            {staff.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={staff.avatarUrl}
                                alt={staff.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-xs font-semibold text-gray-700">
                                {staff.name
                                  .split(" ")
                                  .map((s) => s[0])
                                  .slice(0, 2)
                                  .join("")
                                  .toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div>{staff.name}</div>
                        </div>
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {staff.employeeId}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {staff.designation}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {staff.branch?.name ?? "-"}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        <button
                          className={`px-3 py-1 rounded ${
                            staff.isActive === false
                              ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                              : "bg-green-600 text-white hover:bg-green-700"
                          } disabled:opacity-60`}
                          onClick={() => handleCheckOut(staff._id)}
                          disabled={
                            attendanceLoading || staff.isActive === false
                          }
                        >
                          {staff.isActive === false ? "Inactive" : "Check Out"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {attendanceModalStaff && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start sm:items-center justify-center z-50 p-4">
            <div className="bg-white shadow-2xl shadow-black/50 rounded-none sm:rounded-xl w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">
                  Attendance History - {attendanceModalStaff.name}
                </h2>
                <button
                  onClick={() => {
                    setAttendanceModalStaff(null);
                    setAttendanceHistory([]);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="flex gap-2 items-center mb-4">
                <label className="text-sm text-gray-600">From</label>
                <input
                  type="date"
                  className="border p-1 rounded text-base"
                  style={{ WebkitAppearance: 'none', appearance: 'none' }}
                  value={historyStartDate}
                  onChange={(e) => setHistoryStartDate(e.target.value)}
                />
                <label className="text-sm text-gray-600">To</label>
                <input
                  type="date"
                  className="border p-1 rounded text-base"
                  style={{ WebkitAppearance: 'none', appearance: 'none' }}
                  value={historyEndDate}
                  onChange={(e) => setHistoryEndDate(e.target.value)}
                />
                <button
                  className="px-3 py-1 bg-blue-600 text-white rounded"
                  onClick={() =>
                    handleViewAttendanceDetails(attendanceModalStaff)
                  }
                >
                  Filter
                </button>
              </div>
              {attendanceLoading ? (
                <div className="w-8 h-8 animate-spin border-4 border-t-transparent rounded-full border-blue-600 mx-auto"></div>
              ) : attendanceHistory.length === 0 ? (
                <div className="text-center py-8 text-gray-600">
                  No attendance records found.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm border">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="p-2">Date</th>
                        <th className="p-2">Status</th>
                        <th className="p-2">Marked At</th>
                        <th className="p-2">Check In</th>
                        <th className="p-2">Check Out</th>
                        <th className="p-2">Location</th>
                        <th className="p-2">Working Hours</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendanceHistory.map(
                        (att: AttendanceRecord, idx: number) => (
                          <tr key={att._id || idx} className="border-b">
                            <td className="p-2 whitespace-nowrap">
                              {new Date(att.date).toLocaleDateString()}
                            </td>
                            <td className="p-2 font-semibold whitespace-nowrap">
                              {att.status === "present"
                                ? "Present"
                                : att.status === "absent"
                                  ? "Absent"
                                  : att.status.charAt(0).toUpperCase() +
                                    att.status.slice(1)}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {att.checkIn?.time
                                ? new Date(att.checkIn.time).toLocaleString()
                                : "-"}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {att.checkIn?.time
                                ? new Date(
                                    att.checkIn.time,
                                  ).toLocaleTimeString()
                                : "-"}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {att.checkOut?.time
                                ? new Date(
                                    att.checkOut.time,
                                  ).toLocaleTimeString()
                                : "-"}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {att.checkIn?.location ? (
                                att.checkIn.location.address ? (
                                  att.checkIn.location.address
                                ) : (
                                  <a
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-blue-600"
                                    href={`https://www.google.com/maps?q=${att.checkIn.location.latitude},${att.checkIn.location.longitude}`}
                                  >
                                    View
                                  </a>
                                )
                              ) : att.checkOut?.location ? (
                                att.checkOut.location.address ? (
                                  att.checkOut.location.address
                                ) : (
                                  <a
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-blue-600"
                                    href={`https://www.google.com/maps?q=${att.checkOut.location.latitude},${att.checkOut.location.longitude}`}
                                  >
                                    View
                                  </a>
                                )
                              ) : (
                                "-"
                              )}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {att.workingHours ?? "-"}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
        {attendanceDetailsModalStaff && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start sm:items-center justify-center z-50 p-4">
            <div className="bg-white rounded-none sm:rounded-xl w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">
                  Attendance History - {attendanceDetailsModalStaff.name}
                </h2>
                <button
                  onClick={() => {
                    setAttendanceDetailsModalStaff(null);
                    setAttendanceDetailsHistory([]);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              {attendanceDetailsLoading ? (
                <div className="w-8 h-8 animate-spin border-4 border-t-transparent rounded-full border-blue-600 mx-auto"></div>
              ) : attendanceDetailsHistory.length === 0 ? (
                <div className="text-center py-8 text-gray-600">
                  No attendance records found.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm border">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="p-2">Date</th>
                        <th className="p-2">Status</th>
                        <th className="p-2">Check In</th>
                        <th className="p-2">Check Out</th>
                        <th className="p-2">Location</th>
                        <th className="p-2">Working Hours</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendanceDetailsHistory.map(
                        (att: AttendanceDetailsRecord, idx: number) => (
                          <tr key={att._id || idx} className="border-b">
                            <td className="p-2 whitespace-nowrap">
                              {new Date(att.date).toLocaleDateString()}
                            </td>
                            <td className="p-2 font-semibold whitespace-nowrap">
                              {att.status === "present"
                                ? "Present"
                                : att.status === "absent"
                                  ? "Absent"
                                  : att.status.charAt(0).toUpperCase() +
                                    att.status.slice(1)}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {att.checkIn?.time
                                ? new Date(att.checkIn.time).toLocaleString()
                                : "-"}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {att.checkOut?.time
                                ? new Date(
                                    att.checkOut.time,
                                  ).toLocaleTimeString()
                                : "-"}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {att.checkIn?.location ? (
                                att.checkIn.location.address ? (
                                  att.checkIn.location.address
                                ) : (
                                  <a
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-blue-600"
                                    href={`https://www.google.com/maps?q=${att.checkIn.location.latitude},${att.checkIn.location.longitude}`}
                                  >
                                    View
                                  </a>
                                )
                              ) : att.checkOut?.location ? (
                                att.checkOut.location.address ? (
                                  att.checkOut.location.address
                                ) : (
                                  <a
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-blue-600"
                                    href={`https://www.google.com/maps?q=${att.checkOut.location.latitude},${att.checkOut.location.longitude}`}
                                  >
                                    View
                                  </a>
                                )
                              ) : (
                                "-"
                              )}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {att.workingHours ?? "-"}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Emergency Leave modal */}
        {showEmergencyModal && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-start sm:items-center justify-center z-50 p-4">
            <div className="bg-white shadow-2xl shadow-black/50 rounded-none sm:rounded-xl w-full sm:max-w-lg h-full sm:h-auto p-4 sm:p-6 overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">
                  Emergency Leave
                </h2>
                <button
                  onClick={() => setShowEmergencyModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-sm block mb-1">Type</label>
                  <div className="flex gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() => setLeaveType("normal")}
                      className={`px-3 py-1 rounded ${
                        leaveType === "normal"
                          ? "bg-green-600 text-white"
                          : "bg-gray-100"
                      }`}
                    >
                      Normal
                    </button>
                    <button
                      type="button"
                      onClick={() => setLeaveType("emergency")}
                      className={`px-3 py-1 rounded ${
                        leaveType === "emergency"
                          ? "bg-red-600 text-white"
                          : "bg-gray-100"
                      }`}
                    >
                      Emergency
                    </button>
                  </div>
                  <label className="text-sm block mb-1">Staff</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setIsEmergencyStaffDropdownOpen(
                          !isEmergencyStaffDropdownOpen,
                        )
                      }
                      className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${
                        isEmergencyStaffDropdownOpen
                          ? "border-blue-500 ring-2 ring-blue-500/20"
                          : "border-gray-200"
                      } rounded outline-none text-sm text-gray-700 shadow-sm transition-all`}
                    >
                      <span className="truncate">
                        {emergencyStaffId
                          ? (() => {
                              const s = staffList.find(
                                (s) => s._id === emergencyStaffId,
                              );
                              return s
                                ? `${s.name}${
                                    s.employeeId ? ` (${s.employeeId})` : ""
                                  }`
                                : "Select staff";
                            })()
                          : "Select staff"}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                          isEmergencyStaffDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isEmergencyStaffDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-[60]"
                          onClick={() => setIsEmergencyStaffDropdownOpen(false)}
                        />
                        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                          <button
                            type="button"
                            onClick={() => {
                              setEmergencyStaffId(null);
                              setIsEmergencyStaffDropdownOpen(false);
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                          >
                            Select staff
                          </button>
                          {staffList.map((s) => (
                            <button
                              key={s._id}
                              type="button"
                              onClick={() => {
                                setEmergencyStaffId(s._id);
                                setIsEmergencyStaffDropdownOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                emergencyStaffId === s._id
                                  ? "bg-blue-50 text-blue-600 font-bold"
                                  : "text-gray-700 hover:bg-gray-50"
                              }`}
                            >
                              {s.name} {s.employeeId ? `(${s.employeeId})` : ""}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-sm block mb-1">Purpose</label>
                  <input
                    className="w-full border p-2 rounded"
                    value={emergencyPurpose}
                    onChange={(e) => setEmergencyPurpose(e.target.value)}
                    placeholder="Reason for leave"
                  />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="text-sm block mb-1">From</label>
                    <input
                      type="date"
                      className="w-full border p-2 rounded text-base"
                      style={{ WebkitAppearance: 'none', appearance: 'none' }}
                      value={emergencyFrom}
                      onChange={(e) => setEmergencyFrom(e.target.value)}
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-sm block mb-1">To</label>
                    <input
                      type="date"
                      className="w-full border p-2 rounded text-base"
                      style={{ WebkitAppearance: 'none', appearance: 'none' }}
                      value={emergencyTo}
                      onChange={(e) => setEmergencyTo(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setShowEmergencyModal(false)}
                    className="px-4 py-2 border rounded"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveEmergencyLeave}
                    disabled={emergencyLoading}
                    className="px-4 py-2 bg-amber-600 text-white rounded hover:bg-amber-700"
                  >
                    {emergencyLoading ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Emergency Leaves list */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mt-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold">Leaves</h2>
            <div className="text-sm text-gray-600">Showing leave ranges</div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm border">
              <thead>
                <tr className="bg-gray-100">
                  <th className="p-2">From</th>
                  <th className="p-2">To</th>
                  <th className="p-2">Staff</th>
                  <th className="p-2">Purpose</th>
                  <th className="p-2">Branch</th>
                </tr>
              </thead>
              <tbody>
                {emergencyLeaves.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-gray-600">
                      No emergency leave records found.
                    </td>
                  </tr>
                ) : (
                  groupEmergencyLeaves(emergencyLeaves).map(
                    (g: any, idx: number) => {
                      const isEmergency =
                        typeof g.notes === "string" &&
                        g.notes.startsWith("EMERGENCY:");
                      const displayNotes =
                        typeof g.notes === "string"
                          ? g.notes.replace(/^EMERGENCY:\s*|^NORMAL:\s*/i, "")
                          : g.notes;
                      return (
                        <tr key={idx} className="border-b">
                          <td className="p-2 whitespace-nowrap">
                            {g.from
                              ? new Date(g.from).toLocaleDateString()
                              : "-"}
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            {g.to ? new Date(g.to).toLocaleDateString() : "-"}
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            {g.staffName || "-"}
                          </td>
                          <td className="p-2">
                            <span
                              className={`inline-block px-2 py-1 rounded text-white text-xs mr-2 ${
                                isEmergency ? "bg-red-600" : "bg-green-600"
                              }`}
                            >
                              {isEmergency ? "Emergency" : "Normal"}
                            </span>
                            {displayNotes || "-"}
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            {g.branch || "-"}
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            <button
                              className="px-2 py-1 bg-blue-600 text-white rounded text-sm"
                              onClick={() => {
                                // open edit modal
                                setEditingGroup(g);
                                setEditToDate(
                                  g.to
                                    ? new Date(g.to).toISOString().slice(0, 10)
                                    : "",
                                );
                                setEditNotes(displayNotes || "");
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="ml-2 px-2 py-1 bg-red-600 text-white rounded text-sm"
                              onClick={async () => {
                                if (
                                  !confirm(
                                    "Are you sure you want to delete this leave range? This will remove all underlying days.",
                                  )
                                )
                                  return;
                                try {
                                  // cancel each attendance record in the group
                                  const ops = (g.ids || []).map((id: string) =>
                                    attendanceAPI.cancelLeave(id),
                                  );
                                  await Promise.allSettled(ops);
                                  addNotification({
                                    type: "success",
                                    title: "Delete Leave",
                                    message: "Leave range deleted.",
                                  });
                                  fetchEmergencyLeaves();
                                } catch (err) {
                                  addNotification({
                                    type: "error",
                                    title: "Delete Leave",
                                    message: "Failed to delete leave range.",
                                  });
                                }
                              }}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    },
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Unified Record Side Panel */}
      {showRecordPanel && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black bg-opacity-50 z-40 transition-opacity"
            onClick={() => setShowRecordPanel(false)}
          />
          <div className="fixed right-0 top-0 h-screen w-full sm:w-[640px] lg:w-[780px] bg-white shadow-2xl z-50 transform transition-transform duration-300 ease-out animate-slide-in-right overflow-hidden flex flex-col">
            {/* Panel Header */}
            <div className="bg-primary text-white p-6 shadow-md flex-shrink-0">
              <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-white">
                  Record Attendance
                </h2>
                <button
                  onClick={() => setShowRecordPanel(false)}
                  className="text-white hover:bg-white/20 rounded-full p-2 transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Panel Content */}
            <div className="flex-1 px-8 py-4 overflow-y-auto">
              {/* Leave Toggle */}
              <div className="flex items-center justify-between p-4 bg-gray-50 border-b border-gray-200">
                <div>
                  <p className="font-semibold text-gray-900">Leave Mode</p>
                  <p className="text-sm text-gray-600">
                    Toggle to mark leave instead of attendance
                  </p>
                </div>
                <button
                  onClick={() => setIsLeaveMode(!isLeaveMode)}
                  className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                    isLeaveMode ? "bg-primary" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${
                      isLeaveMode ? "translate-x-7" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Conditional Content */}
              {!isLeaveMode ? (
                /* Check In/Check Out Interface */
                <div className="p-4">
                  <div className="flex items-center gap-2 text-primary font-semibold mb-4">
                    <Clock className="w-5 h-5" />
                    <span>Attendance Recording</span>
                  </div>

                  {/* Staff List for Check In/Out */}
                  <div className="space-y-3">
                    {staffList.map((staff: Staff) => {
                      const hasCheckedIn = todayAttendance.some((att) => {
                        const staffId = att.staff?._id || att.staff;
                        return (
                          staffId === staff._id &&
                          att.checkIn?.time &&
                          !att.checkOut?.time
                        );
                      });

                      return (
                        <div
                          key={staff._id}
                          className="w-full border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow"
                        >
                          <div className="flex flex-col md:flex-row items-center justify-between ">
                            <div className="flex flex-col md:flex-row items-center gap-3">
                              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-primary-600 flex items-center justify-center text-white font-bold overflow-hidden">
                                {staff.avatarUrl ? (
                                  <img
                                    src={staff.avatarUrl}
                                    alt={staff.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  staff.name
                                    .split(" ")
                                    .map((s) => s[0])
                                    .slice(0, 2)
                                    .join("")
                                    .toUpperCase()
                                )}
                              </div>
                              <div>
                                <p className="font-semibold text-gray-900 text-center md:text-left">
                                  {staff.name}
                                </p>
                                <p className="text-sm text-gray-600 text-center md:text-left">
                                  {staff.employeeId} • {staff.designation}
                                </p>
                                <p className="text-xs text-gray-500 text-center md:text-left">
                                  {staff.branch?.name || "No branch"}
                                </p>
                              </div>
                            </div>
                            <div className="flex gap-2 mt-2 md:mt-0">
                              {!hasCheckedIn ? (
                                <button
                                  onClick={() => {
                                    handleCheckIn(staff._id);
                                  }}
                                  disabled={attendanceLoading}
                                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-600 disabled:opacity-50 transition-colors font-medium"
                                >
                                  Check In
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    handleCheckOut(staff._id);
                                  }}
                                  disabled={attendanceLoading}
                                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors font-medium"
                                >
                                  Check Out
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* Leave Interface */
                <div className="p-4">
                  <div className="flex items-center gap-2 text-amber-600 font-semibold mb-4">
                    <AlertTriangle className="w-5 h-5" />
                    <span>Leave Management</span>
                  </div>

                  <div className="space-y-4">
                    {/* Leave Type */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Leave Type
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setLeaveType("normal")}
                          className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
                            leaveType === "normal"
                              ? "bg-green-600 text-white"
                              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                          }`}
                        >
                          Normal
                        </button>
                        <button
                          type="button"
                          onClick={() => setLeaveType("emergency")}
                          className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
                            leaveType === "emergency"
                              ? "bg-red-600 text-white"
                              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                          }`}
                        >
                          Emergency
                        </button>
                      </div>
                    </div>

                    {/* Staff Selection */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Select Staff
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setIsRecordPanelStaffDropdownOpen(
                              !isRecordPanelStaffDropdownOpen,
                            )
                          }
                          className={`w-full flex items-center justify-between px-4 py-2 bg-white border ${
                            isRecordPanelStaffDropdownOpen
                              ? "border-primary ring-2 ring-primary/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-base text-gray-700 shadow-sm hover:border-primary/50`}
                        >
                          <span className="truncate">
                            {emergencyStaffId
                              ? (() => {
                                  const s = staffList.find(
                                    (s) => s._id === emergencyStaffId,
                                  );
                                  return s
                                    ? `${s.name} - ${s.employeeId || ""}`
                                    : "Select staff member";
                                })()
                              : "Select staff member"}
                          </span>
                          <ChevronDown
                            className={`w-5 h-5 text-gray-400 transition-transform duration-200 ${
                              isRecordPanelStaffDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isRecordPanelStaffDropdownOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() =>
                                setIsRecordPanelStaffDropdownOpen(false)
                              }
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                              <button
                                type="button"
                                onClick={() => {
                                  setEmergencyStaffId(null);
                                  setIsRecordPanelStaffDropdownOpen(false);
                                }}
                                className="w-full text-left px-4 py-3 text-base text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                              >
                                Select staff member
                              </button>
                              {staffList.map((s) => (
                                <button
                                  key={s._id}
                                  type="button"
                                  onClick={() => {
                                    setEmergencyStaffId(s._id);
                                    setIsRecordPanelStaffDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-3 text-base transition-colors border-b border-gray-50 last:border-0 ${
                                    emergencyStaffId === s._id
                                      ? "bg-primary/5 text-primary font-bold"
                                      : "text-gray-700 hover:bg-gray-50"
                                  }`}
                                >
                                  {s.name} - {s.employeeId}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Purpose */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Purpose / Reason
                      </label>
                      <textarea
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                        rows={3}
                        placeholder="Enter reason for leave..."
                        value={emergencyPurpose}
                        onChange={(e) => setEmergencyPurpose(e.target.value)}
                      />
                    </div>

                    {/* Date Range */}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          From Date
                        </label>
                        <input
                          type="date"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent text-base"
                          style={{ WebkitAppearance: 'none', appearance: 'none' }}
                          value={emergencyFrom}
                          onChange={(e) => setEmergencyFrom(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          To Date
                        </label>
                        <input
                          type="date"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent text-base"
                          style={{ WebkitAppearance: 'none', appearance: 'none' }}
                          value={emergencyTo}
                          onChange={(e) => setEmergencyTo(e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Submit Button */}
                    <button
                      onClick={handleSaveEmergencyLeave}
                      disabled={emergencyLoading}
                      className="w-full px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-600 disabled:opacity-50 transition-colors font-semibold shadow-md hover:shadow-lg"
                    >
                      {emergencyLoading ? (
                        <span className="flex items-center justify-center gap-2">
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Processing...
                        </span>
                      ) : (
                        "Submit Leave Request"
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default AttendanceManagement;
