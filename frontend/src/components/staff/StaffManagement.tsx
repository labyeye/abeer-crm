import { resizeImage } from "../../utils/resizeImage";
import { PagerBar, usePager } from "../ui/Pager";
import IndiaAddressFields from "../common/IndiaAddressFields";
import { distinctBranchCode } from "../../utils/branchLabel";
import PageSkeleton from "../ui/PageSkeleton";
import React, { useState, useEffect } from "react";
import {
  Users,
  Search,
  Filter,
  Calendar,
  Printer,
  Edit,
  Trash2,
  X,
  Loader2,
  Plus,
  ChevronDown,
  Info,
  Contact,
} from "lucide-react";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../contexts/AuthContext";
import { staffAPI, branchAPI } from "../../services/api";
import { useBranchFilter } from "../../hooks";
import { BranchDropdown } from "../common/BranchDropdown";
import PasswordInput from "../ui/PasswordInput";
import RecordDetailsModal from "../ui/RecordDetailsModal";
import { ACTION_BTN } from "../ui/ActionButton";

import { SearchableSelect } from "../common/SearchableSelect";
interface StaffMember {
  _id: string;
  createdBy?: { name?: string } | string | null;
  createdAt?: string;
  employeeId: string;
  name: string;
  phone: string;
  address: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  fatherName: string;
  motherName: string;
  aadharNumbers: {
    staff: string;
    father: string;
    mother: string;
  };
  contacts: {
    staff: string;
    father: string;
    mother: string;
  };
  referredBy?: string;
  user: {
    _id: string;
    name: string;
    email: string;
    phone: string;
  };
  avatarUrl?: string;
  designation: string;
  department: string;
  staffType: "monthly" | "per_day" | "per_task";
  joiningDate: string;
  salary: number;
  branch: {
    _id: string;
    name: string;
    code: string;
    companyName: string;
  };
  isActive: boolean;
  additionalRoles?: string[];
  maritalStatus?: "married" | "unmarried";
  children?: {
    boys: {
      count: number;
      names: string[];
    };
    girls: {
      count: number;
      names: string[];
    };
  };
  grandfatherName?: string;
  education?: Array<{
    type?: string;
    degree?: string;
    institution?: string;
    year?: number;
    subjects?: Array<{
      name: string;
      marks?: number;
    }>;
  }>;
  experience?: Array<{
    company?: string;
    role?: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    description?: string;
  }>;
}

interface Branch {
  _id: string;
  name: string;
  code: string;
  companyName: string;
}

interface StaffFormData {
  userId: string;
  employeeId: string;
  name: string;
  phone: string;
  email: string;
  address: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  fatherName: string;
  motherName: string;
  aadharNumbers: {
    staff: string;
    father: string;
    mother: string;
  };
  contacts: {
    staff: string;
    father: string;
    mother: string;
  };
  referredBy: string;
  password: string;
  branch: string;
  staffType: "monthly" | "per_day" | "per_task";
  designation: string;
  department: string;
  joiningDate: string;
  salary: {
    basic: number;
    allowances: number;
  };
  maritalStatus: "married" | "unmarried";
  grandfatherName: string;
  children: {
    boysCount: number;
    girlsCount: number;
    boysNames: string[];
    girlsNames: string[];
  };
  education: Array<{
    type?: string;
    degree?: string;
    institution?: string;
    year?: number;
    subjects?: Array<{
      name: string;
      marks?: number;
    }>;
  }>;
  educationClassSubject?: string;
  experience?: Array<{
    company?: string;
    role?: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    description?: string;
  }>;
  additionalRoles?: string[];
  isActive?: boolean;
  [key: string]: unknown;
}

const StaffManagement = () => {
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staffPhoto, setStaffPhoto] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterBranch, setFilterBranch] = useState("all");
  const pager = usePager([searchTerm, filterStatus, filterBranch]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [recordDetails, setRecordDetails] = useState<StaffMember | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [formData, setFormData] = useState<StaffFormData>({
    userId: "",
    employeeId: "",
    name: "",
    phone: "",
    email: "",
    address: {
      street: "",
      city: "",
      state: "",
      pincode: "",
    },
    fatherName: "",
    motherName: "",
    aadharNumbers: {
      staff: "",
      father: "",
      mother: "",
    },
    contacts: {
      staff: "",
      father: "",
      mother: "",
    },
    referredBy: "",
    password: "",
    branch: "",
    staffType: "monthly",
    designation: "",
    department: "",
    joiningDate: "",
    salary: {
      basic: 0,
      allowances: 0,
    },
    maritalStatus: "unmarried",
    grandfatherName: "",
    children: {
      boysCount: 0,
      girlsCount: 0,
      boysNames: [],
      girlsNames: [],
    },
    education: [
      {
        type: "college",
        degree: "",
        institution: "",
        year: undefined,
        subjects: [{ name: "", marks: undefined }],
      },
    ],
    educationClassSubject: "",
    experience: [],
    additionalRoles: [],
    isActive: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [attendanceModalStaff, setAttendanceModalStaff] =
    useState<StaffMember | null>(null);
  const [attendanceHistory, setAttendanceHistory] = useState<any[]>([]);
  const [attendanceLoading] = useState(false);

  const { addNotification } = useNotification();
  const { user } = useAuth();
  const { appendBranchFilter, canSelectBranch, branchId } = useBranchFilter();

  useEffect(() => {
    fetchStaff();
    fetchBranches();
  }, []);

  useEffect(() => {
    if (selectedStaff) {
      handleEditStaff(selectedStaff);
    } else {
      resetForm();
    }
  }, [selectedStaff, branches]);

  useEffect(() => {
    if (
      user &&
      user.role === "admin" &&
      user.branchId &&
      branches.length > 0 &&
      !selectedStaff
    ) {
      const userBranch = branches.find((b) => b._id === user.branchId);
      if (userBranch && formData.branch !== userBranch._id) {
        setFormData((prev) => ({ ...prev, branch: userBranch._id }));
      }
    }
  }, [branches, user, selectedStaff, formData.branch]);

  useEffect(() => {
    fetchStaff();
  }, [filterBranch, filterStatus]); // search filters the loaded list, no reload per letter

  const fetchStaff = async () => {
    try {
      setLoading(true);

      let params: any = appendBranchFilter();

      console.log("👤 User role:", user?.role);
      console.log("📋 Initial params from appendBranchFilter:", params);
      console.log("🏢 Filter branch:", filterBranch);

      if (user?.role === "chairman" && filterBranch !== "all") {
        params.branch = filterBranch;
      }
      if (filterStatus !== "all") {
        params.status = filterStatus;
      }
      console.log("🔍 Final params being sent to API:", params);
      const staffResponse = await staffAPI.getStaff(params);
      console.log("📦 Full API response:", staffResponse);

      const staffData =
        staffResponse.data?.data || staffResponse.data || staffResponse;

      console.log("Staff data:", staffData);

      if (Array.isArray(staffData)) {
        staffData.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
        setStaffMembers(staffData);
      } else if (staffData && Array.isArray(staffData.data)) {
        staffData.data.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
        setStaffMembers(staffData.data);
      } else {
        console.error("Unexpected data structure:", staffData);
        setStaffMembers([]);
      }
    } catch (error: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: error.message || "Failed to fetch staff",
      });
      setStaffMembers([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchBranches = async () => {
    try {
      const branchResponse = await branchAPI.getBranches();
      const branchesFetched =
        branchResponse?.data?.data || branchResponse?.data || [];
      setBranches(branchesFetched);
    } catch (error: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: error.message || "Failed to fetch branches",
      });
    }
  };

  const resetForm = () => {
    const defaultBranch = branchId || "";

    setFormData({
      userId: "",
      employeeId: "",
      name: "",
      phone: "",
      email: "",
      address: {
        street: "",
        city: "",
        state: "",
        pincode: "",
      },
      fatherName: "",
      motherName: "",
      aadharNumbers: {
        staff: "",
        father: "",
        mother: "",
      },
      contacts: {
        staff: "",
        father: "",
        mother: "",
      },
      referredBy: "",
      password: "",
      branch: defaultBranch,
      staffType: "monthly",
      designation: "",
      department: "",
      joiningDate: "",
      salary: {
        basic: 0,
        allowances: 0,
      },
      maritalStatus: "unmarried",
      grandfatherName: "",
      children: {
        boysCount: 0,
        girlsCount: 0,
        boysNames: [],
        girlsNames: [],
      },
      education: [
        {
          type: "college",
          degree: "",
          institution: "",
          year: undefined,
          subjects: [{ name: "", marks: undefined }],
        },
      ],
      educationClassSubject: "",
      experience: [],
    });
  };

  const handleAddStaff = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleEditStaff = (staff: StaffMember) => {
    setSelectedStaff(staff);
    setFormData({
      userId: staff.user._id || "",
      employeeId: staff.employeeId,
      name: staff.name,
      phone: staff.phone,
      email: staff.user.email || "",
      address: staff.address,
      fatherName: staff.fatherName,
      motherName: staff.motherName,
      aadharNumbers: staff.aadharNumbers,
      contacts: staff.contacts,
      referredBy: staff.referredBy || "",
      password: "",
      branch: staff.branch?._id || "",
      staffType: staff.staffType,
      designation: staff.designation,
      department: staff.department,
      joiningDate: staff.joiningDate.split("T")[0],
      salary:
        typeof staff.salary === "object"
          ? staff.salary
          : { basic: staff.salary || 0, allowances: 0 },
      maritalStatus: (staff.maritalStatus || "unmarried") as
        "married" | "unmarried",
      grandfatherName: staff.grandfatherName || "",
      children: {
        boysCount: staff.children?.boys?.count || 0,
        girlsCount: staff.children?.girls?.count || 0,
        boysNames: staff.children?.boys?.names || [],
        girlsNames: staff.children?.girls?.names || [],
      },
      education:
        staff.education && staff.education.length > 0
          ? staff.education.map((e: any) => ({
              type:
                typeof e.type === "string" &&
                ["school", "college", "university"].includes(e.type)
                  ? e.type
                  : e.type ||
                    e.degree ||
                    e.class ||
                    e.qualification ||
                    "college",
              degree: e.degree || e.class || e.qualification || "",
              institution: e.institution || e.school || e.college || "",
              year: e.year || e.passingYear || undefined,
              subjects:
                Array.isArray(e.subjects) && e.subjects.length > 0
                  ? e.subjects.map((s: any) => ({
                      name: s.name || s.subject || "Overall",
                      marks:
                        s.marks !== undefined
                          ? Number(s.marks)
                          : s.score !== undefined
                            ? Number(s.score)
                            : undefined,
                    }))
                  : e.marks !== undefined
                    ? [
                        {
                          name: e.subjectName || "Overall",
                          marks: Number(e.marks),
                        },
                      ]
                    : [],
            }))
          : [
              {
                type: "college",
                degree: "",
                institution: "",
                year: undefined,
                subjects: [{ name: "", marks: undefined }],
              },
            ],

      experience:
        staff.experience && staff.experience.length > 0
          ? staff.experience.map((e: any) => ({
              company: e.company || "",
              role: e.role || "",
              location: e.location || "",
              startDate: e.startDate ? e.startDate.split("T")[0] : "",
              endDate: e.endDate ? e.endDate.split("T")[0] : "",
              description: e.description || "",
            }))
          : [],
      additionalRoles: staff.additionalRoles || [],
      isActive: staff.isActive !== undefined ? staff.isActive : true,
    });
    setShowEditModal(true);

    setStaffPhoto((staff as any).avatarUrl || "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const normalizedEducation = (formData.education || []).map((ed: any) => {
        const subjects = Array.isArray(ed.subjects)
          ? ed.subjects.map((s: any) => ({
              name: s.name || "Overall",
              marks:
                s.marks !== undefined && s.marks !== ""
                  ? Number(s.marks)
                  : undefined,
            }))
          : [];

        const allowedTypes = ["school", "college", "university"];
        let t = (ed.type || ed.degree || "").toString().toLowerCase();
        if (!allowedTypes.includes(t)) {
          if (/school|class|ssc|hs|10th|12th/i.test(ed.degree || ""))
            t = "school";
          else if (/college|bachelor|bs|ba|bsc|btech|ba/i.test(ed.degree || ""))
            t = "college";
          else if (/university|master|ms|ma|mtech|phd/i.test(ed.degree || ""))
            t = "university";
          else t = "college";
        }

        return {
          ...ed,
          type: t,
          subjects,
        };
      });

      const payload: any = {
        ...formData,
        education: normalizedEducation,
      };

      if (staffPhoto) {
        payload.avatarUrl = staffPhoto;
      }

      const token = localStorage.getItem("token");
      if (!token) {
        addNotification({
          type: "error",
          title: "Not authenticated",
          message: "No auth token found. Please login again and retry.",
        });
        setSubmitting(false);
        return;
      }

      if (selectedStaff) {
        await staffAPI.updateStaff(selectedStaff._id, payload);
        addNotification({
          type: "success",
          title: "Success",
          message: "Staff member updated successfully",
        });
      } else {
        await staffAPI.createStaff(payload);
        addNotification({
          type: "success",
          title: "Success",
          message: "Staff member created successfully",
        });
      }
      fetchStaff();

      try {
        window.dispatchEvent(new Event("branchesUpdated"));
      } catch (err) {}
      setShowAddModal(false);
      setShowEditModal(false);
      setSelectedStaff(null);
      resetForm();
      setStaffPhoto("");
    } catch (error: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: error.message || "Failed to save staff member",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const addExperienceEntry = () => {
    setFormData((prev) => ({
      ...prev,
      experience: [
        ...((prev.experience as any[]) || []),
        {
          company: "",
          role: "",
          location: "",
          startDate: "",
          endDate: "",
          description: "",
        },
      ],
    }));
  };

  const updateExperienceEntry = (
    index: number,
    field: string,
    value: string,
  ) => {
    setFormData((prev) => {
      const exp = Array.isArray(prev.experience)
        ? [...(prev.experience as any[])]
        : [];
      exp[index] = { ...(exp[index] || {}), [field]: value };
      return { ...prev, experience: exp };
    });
  };

  const removeExperienceEntry = (index: number) => {
    setFormData((prev) => {
      const exp = Array.isArray(prev.experience)
        ? [...(prev.experience as any[])]
        : [];
      exp.splice(index, 1);
      return { ...prev, experience: exp };
    });
  };

  const addEducationEntry = () => {
    setFormData((prev) => ({
      ...prev,
      education: [
        ...(Array.isArray(prev.education) ? prev.education : []),
        {
          type: "",
          degree: "",
          institution: "",
          year: undefined,
          subjects: [{ name: "", marks: undefined }],
        },
      ],
    }));
  };

  const updateEducationField = (index: number, field: string, value: any) => {
    setFormData((prev) => {
      const education = Array.isArray(prev.education)
        ? [...(prev.education as any[])]
        : [];
      education[index] = { ...(education[index] || {}), [field]: value };
      return { ...prev, education };
    });
  };

  const removeEducationEntry = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      education: ((prev.education as any[]) || []).filter(
        (_, i) => i !== index,
      ),
    }));
  };

  const addSubjectEntry = (eduIndex: number) => {
    setFormData((prev) => {
      const education = Array.isArray(prev.education)
        ? [...(prev.education as any[])]
        : [];
      const edu = { ...(education[eduIndex] || {}) };
      edu.subjects = Array.isArray(edu.subjects)
        ? [...edu.subjects, { name: "", marks: undefined }]
        : [{ name: "", marks: undefined }];
      education[eduIndex] = edu;
      return { ...prev, education };
    });
  };

  const updateSubjectEntry = (
    eduIndex: number,
    subjIndex: number,
    field: string,
    value: any,
  ) => {
    setFormData((prev) => {
      const education = Array.isArray(prev.education)
        ? [...(prev.education as any[])]
        : [];
      const edu = { ...(education[eduIndex] || {}) };
      edu.subjects = Array.isArray(edu.subjects) ? [...edu.subjects] : [];
      edu.subjects[subjIndex] = {
        ...(edu.subjects[subjIndex] || {}),
        [field]: value,
      };
      education[eduIndex] = edu;
      return { ...prev, education };
    });
  };

  const removeSubjectEntry = (eduIndex: number, subjIndex: number) => {
    setFormData((prev) => {
      const education = Array.isArray(prev.education)
        ? [...(prev.education as any[])]
        : [];
      const edu = { ...(education[eduIndex] || {}) };
      edu.subjects = (edu.subjects || []).filter(
        (_: any, i: number) => i !== subjIndex,
      );
      education[eduIndex] = edu;
      return { ...prev, education };
    });
  };

  const handleDeleteStaff = async (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to delete ${name}?`)) {
      try {
        await staffAPI.deleteStaff(id);
        addNotification({
          type: "success",
          title: "Success",
          message: "Staff member deleted successfully",
        });
        fetchStaff();
        try {
          window.dispatchEvent(new Event("branchesUpdated"));
        } catch (err) {}
      } catch (error: any) {
        addNotification({
          type: "error",
          title: "Error",
          message: error.message || "Failed to delete staff member",
        });
      }
    }
  };

  // Report card: prints only the details that were actually filled in.
  const generateStaffPrintHtml = (staffMember: StaffMember) => {
    const staff = staffMember as any;
    const esc = (v: unknown) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const filled = (v: unknown) =>
      v !== undefined && v !== null && String(v).trim() !== "";
    const fmtDate = (d: unknown) => {
      if (!filled(d)) return "";
      const dt = new Date(d as string);
      return isNaN(dt.getTime()) ? "" : dt.toLocaleDateString("en-GB");
    };
    const cap = (v: unknown) =>
      filled(v)
        ? String(v)
            .replace(/_/g, " ")
            .replace(/^./, (c) => c.toUpperCase())
        : "";

    const rows = (pairs: [string, unknown][]) =>
      pairs
        .filter(([, v]) => filled(v))
        .map(
          ([k, v]) =>
            `<div class="item"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`,
        )
        .join("");
    const section = (title: string, body: string) =>
      body
        ? `<div class="card"><h3>${esc(title)}</h3><div class="grid">${body}</div></div>`
        : "";

    const avatar = staff.avatarUrl
      ? `<img src="${esc(staff.avatarUrl)}" alt="" class="avatar"/>`
      : `<div class="avatar ph">${esc((staff.name || "?").charAt(0).toUpperCase())}</div>`;
    const branchLogo = staff.branch?.logoUrl || "";
    const brandColor =
      staff.branch?.brandColor || staff.branch?.color || "#1f2937";

    const a = staff.address || {};
    const address =
      [a.street, a.city, a.state].filter(filled).join(", ") +
      (filled(a.pincode) ? ` - ${a.pincode}` : "");
    const salaryVal =
      typeof staff.salary === "object" ? staff.salary?.basic : staff.salary;
    const aadhar = staff.aadharNumbers || {};
    const contacts = staff.contacts || {};
    const boys = staff.children?.boys;
    const girls = staff.children?.girls;
    const kids = (c: any) =>
      c && (c.count > 0 || (c.names || []).length)
        ? `${c.count || (c.names || []).length}${(c.names || []).length ? ` (${c.names.join(", ")})` : ""}`
        : "";

    const personal = rows([
      ["Father's Name", staff.fatherName],
      ["Mother's Name", staff.motherName],
      ["Grandfather's Name", staff.grandfatherName],
      ["Marital Status", cap(staff.maritalStatus)],
      ["Sons", kids(boys)],
      ["Daughters", kids(girls)],
      ["Address", address.replace(/^[,\s-]+$/, "")],
      ["Referred By", staff.referredBy],
    ]);
    const contact = rows([
      ["Phone", staff.phone],
      ["Email", staff.user?.email],
      ["Father's Contact", contacts.father],
      ["Mother's Contact", contacts.mother],
      [
        "Staff Alt. Contact",
        contacts.staff !== staff.phone ? contacts.staff : "",
      ],
    ]);
    const ids = rows([
      ["Staff Aadhar", aadhar.staff],
      ["Father's Aadhar", aadhar.father],
      ["Mother's Aadhar", aadhar.mother],
    ]);
    const job = rows([
      ["ID", staff.employeeId],
      ["Designation", staff.designation],
      ["Department", staff.department],
      ["Staff Type", cap(staff.staffType)],
      [
        "Branch",
        [staff.branch?.name, distinctBranchCode(staff.branch?.name, staff.branch?.code) ? `(${staff.branch.code})` : ""]
          .filter(filled)
          .join(" "),
      ],
      ["Joining Date", fmtDate(staff.joiningDate)],
      [
        "Salary",
        filled(salaryVal)
          ? `₹ ${Number(salaryVal).toLocaleString("en-IN")}`
          : "",
      ],
      ["Additional Roles", (staff.additionalRoles || []).map(cap).join(", ")],
    ]);

    const eduItems = (staff.education || []).filter(
      (ed: any) => filled(ed.institution) || filled(ed.degree),
    );
    const educationHtml = eduItems.length
      ? `<div class="card"><h3>Education</h3>${eduItems
          .map((ed: any) => {
            const subs = (ed.subjects || []).filter((x: any) => filled(x.name));
            return `<div class="entry"><div class="et">${esc(
              [cap(ed.type), ed.degree].filter(filled).join(" - ") ||
                "Education",
            )}</div><div class="es">${esc(
              [
                ed.institution,
                ed.passingYear || ed.year,
                ed.division ? `${cap(ed.division)} division` : "",
              ]
                .filter(filled)
                .join(" · "),
            )}</div>${
              subs.length
                ? `<table><tr><th>Subject</th><th>Marks</th></tr>${subs
                    .map(
                      (x: any) =>
                        `<tr><td>${esc(x.name)}</td><td>${esc(x.marks ?? "")}</td></tr>`,
                    )
                    .join("")}</table>`
                : ""
            }</div>`;
          })
          .join("")}${
          filled(staff.educationClassSubject)
            ? `<div class="es">Class / Subject: ${esc(staff.educationClassSubject)}</div>`
            : ""
        }</div>`
      : "";

    const expItems = (staff.experience || []).filter(
      (x: any) => filled(x.company) || filled(x.role),
    );
    const experienceHtml = expItems.length
      ? `<div class="card"><h3>Experience</h3>${expItems
          .map(
            (x: any) =>
              `<div class="entry"><div class="et">${esc(
                [x.role, x.company].filter(filled).join(" at "),
              )}</div><div class="es">${esc(
                [
                  x.location,
                  [fmtDate(x.startDate), fmtDate(x.endDate)]
                    .filter(filled)
                    .join(" - "),
                ]
                  .filter(filled)
                  .join(" · "),
              )}</div>${filled(x.description) ? `<div class="ds">${esc(x.description)}</div>` : ""}</div>`,
          )
          .join("")}</div>`
      : "";

    return `<!doctype html>
<html><head><meta charset="utf-8"/><title>Report Card - ${esc(staff.name)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color:#111827; margin:0; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .wrap { max-width: 780px; margin: 0 auto; border:1px solid #d1d5db; border-radius:10px; overflow:hidden; }
  .banner { background:${esc(brandColor)}; color:#fff; padding:14px 20px; display:flex; justify-content:space-between; align-items:center; }
  .banner .co { font-size:18px; font-weight:700; }
  .banner .sub { font-size:12px; opacity:.9; }
  .logo { width:54px; height:54px; object-fit:contain; background:#fff; border-radius:6px; padding:4px; margin-right:12px; }
  .hero { display:flex; align-items:center; gap:16px; padding:18px 20px; background:#f9fafb; border-bottom:1px solid #e5e7eb; }
  .avatar { width:84px; height:84px; border-radius:50%; object-fit:cover; border:3px solid #fff; box-shadow:0 0 0 1px #d1d5db; }
  .avatar.ph { display:flex; align-items:center; justify-content:center; background:#e5e7eb; font-size:32px; font-weight:700; color:#4b5563; }
  .nm { font-size:22px; font-weight:700; }
  .ds2 { color:#6b7280; margin-top:2px; }
  .badge { display:inline-block; margin-top:6px; font-size:11px; padding:2px 10px; border-radius:99px; background:${staff.isActive === false ? "#fee2e2" : "#dcfce7"}; color:${staff.isActive === false ? "#b91c1c" : "#166534"}; font-weight:600; }
  .body { padding:14px 20px 8px; }
  .card { border:1px solid #e5e7eb; border-radius:8px; padding:10px 14px; margin-bottom:12px; break-inside:avoid; }
  h3 { margin:0 0 8px; font-size:12px; letter-spacing:.08em; text-transform:uppercase; color:${esc(brandColor)}; border-bottom:1px solid #e5e7eb; padding-bottom:5px; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:8px 20px; }
  .k { font-size:10px; text-transform:uppercase; letter-spacing:.05em; color:#6b7280; }
  .v { font-size:13px; font-weight:600; word-break:break-word; }
  .entry { margin-bottom:8px; } .et { font-weight:700; font-size:13px; } .es { color:#4b5563; font-size:12px; } .ds { font-size:12px; margin-top:2px; }
  table { width:100%; border-collapse:collapse; margin-top:4px; font-size:12px; }
  th, td { border:1px solid #e5e7eb; padding:3px 8px; text-align:left; } th { background:#f3f4f6; }
  .foot { padding:8px 20px 12px; color:#9ca3af; font-size:11px; text-align:right; }
</style></head>
<body><div class="wrap">
  <div class="banner">
    <div style="display:flex;align-items:center">${branchLogo ? `<img class="logo" src="${esc(branchLogo)}"/>` : ""}
      <div><div class="co">${esc(staff.branch?.companyName || "Organization")}</div>
      <div class="sub">Staff Report Card</div></div></div>
  </div>
  <div class="hero">${avatar}<div>
    <div class="nm">${esc(staff.name)}</div>
    <div class="ds2">${esc([staff.designation, staff.department].filter(filled).join(" · "))}</div>
    <span class="badge">${staff.isActive === false ? "Inactive" : "Active"}</span>
  </div></div>
  <div class="body">
    ${section("Job Details", job)}
    ${section("Contact", contact)}
    ${section("Personal & Family", personal)}
    ${section("ID Details", ids)}
    ${educationHtml}
    ${experienceHtml}
  </div>
  <div class="foot">Generated: ${esc(new Date().toLocaleString())}</div>
</div></body></html>`;
  };

  const printStaff = (staff: StaffMember) => {
    try {
      const html = generateStaffPrintHtml(staff);
      const w = window.open(
        "",
        "_blank",
        "toolbar=no,location=no,menubar=no,width=900,height=800",
      );
      if (!w) {
        addNotification({
          type: "error",
          title: "Popup blocked",
          message: "Please allow popups to print/download the form.",
        });
        return;
      }
      w.document.open();
      w.document.write(html);
      w.document.close();
      w.focus();

      setTimeout(() => {
        try {
          w.print();
        } catch (err) {
          console.warn("Print failed", err);
        }
      }, 600);
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: err.message || "Failed to prepare print",
      });
    }
  };

  const filteredStaff = staffMembers.filter((staff) => {
    const shouldApplyBranchFilter = user?.role === "chairman";

    if (
      filterStatus === "all" &&
      (!shouldApplyBranchFilter || filterBranch === "all") &&
      searchTerm.trim() === ""
    ) {
      return true;
    }

    const matchesSearch =
      searchTerm === "" ||
      staff.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      staff.employeeId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      staff.designation?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      filterStatus === "all" ||
      (staff.isActive ? "active" : "inactive") === filterStatus;

    const matchesBranch =
      !shouldApplyBranchFilter ||
      filterBranch === "all" ||
      staff.branch?._id === filterBranch ||
      staff.branch?.code === filterBranch;

    return matchesSearch && matchesStatus && matchesBranch;
  });

  if (loading) return <PageSkeleton variant="page" />;

  const getSalaryTypebadgeClasses = (salariesType?: string) => {
    const raw = (salariesType || "").toString().trim().toLowerCase();

    const t = raw.replace(/\s+/g, "_").replace(/-/g, "_");
    switch (t) {
      case "per_day":
        return "crm-badge-day";
      case "per_task":
        return "crm-badge-task";
      case "monthly":
        return "crm-badge-month";
      default:
        return "bg-gray-50 text-gray-700";
    }
  };

  return (
    <div className="space-y-6 px-4 py-10 md:px-0">
      {}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
            Staff Management
          </h1>
          <p className="text-sm md:text-base text-gray-500 mt-1">
            Manage your team members and their information
          </p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5 focus-within:text-primary transition-colors" />
          <input
            type="text"
            placeholder="Search staff members..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none text-sm md:text-base shadow-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="crm-staff-mobile-filters">
            <button type="button" className="crm-client-filter-trigger" aria-expanded={mobileFiltersOpen}
              onClick={() => setMobileFiltersOpen(open => !open)}>
              <Filter size={16} /> Filters <ChevronDown size={14} />
            </button>
            {mobileFiltersOpen && <div className="crm-client-filter-panel">
              <label>Status
                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                  {["all", "active", "inactive", "terminated"].map(status =>
                    <option key={status} value={status}>{status === "all" ? "All Status" : status[0].toUpperCase() + status.slice(1)}</option>)}
                </select>
              </label>
              {user?.role === "chairman" && <label>Branch
                <select value={filterBranch} onChange={e => setFilterBranch(e.target.value)}>
                  <option value="all">All Branches</option>
                  {branches.map(branch => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
                </select>
              </label>}
              <button type="button" onClick={() => { setFilterStatus("all"); setFilterBranch("all"); }}>Reset filters</button>
              <button type="button" onClick={() => setMobileFiltersOpen(false)}>Done</button>
            </div>}
          </div>
          <div className="crm-staff-desktop-filters grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
            {}
            <div className="relative flex-1 sm:min-w-[140px]">
              <button
                type="button"
                onClick={() => {
                  setIsStatusDropdownOpen(!isStatusDropdownOpen);
                  setIsBranchDropdownOpen(false);
                }}
                className={`w-full flex items-center justify-between pl-4 pr-3 py-2.5 bg-white border ${isStatusDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
              >
                <Filter className="w-4 h-4 mr-2 shrink-0 text-gray-500" />
                <span className="flex-1 text-left truncate">
                  {filterStatus === "all"
                    ? "All Status"
                    : filterStatus.charAt(0).toUpperCase() +
                      filterStatus.slice(1)}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isStatusDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>

              {isStatusDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-[60]"
                    onClick={() => setIsStatusDropdownOpen(false)}
                  />
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">
                    {["all", "active", "inactive", "terminated"].map(
                      (status) => (
                        <button
                          key={status}
                          onClick={() => {
                            setFilterStatus(status);
                            setIsStatusDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterStatus === status ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                        >
                          {status === "all"
                            ? "All Status"
                            : status.charAt(0).toUpperCase() + status.slice(1)}
                        </button>
                      ),
                    )}
                  </div>
                </>
              )}
            </div>

            {}
            {user?.role === "chairman" && (
              <div className="relative flex-1 sm:min-w-[150px]">
                <button
                  type="button"
                  onClick={() => {
                    setIsBranchDropdownOpen(!isBranchDropdownOpen);
                    setIsStatusDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between pl-4 pr-3 py-2.5 bg-white border ${isBranchDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                >
                  <span className="truncate">
                    {filterBranch === "all"
                      ? "All Branches"
                      : branches.find((b) => b._id === filterBranch)?.name ||
                        "All Branches"}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isBranchDropdownOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {isBranchDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-[60]"
                      onClick={() => setIsBranchDropdownOpen(false)}
                    />
                    <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-[280px] overflow-y-auto">
                      <button
                        onClick={() => {
                          setFilterBranch("all");
                          setIsBranchDropdownOpen(false);
                        }}
                        className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterBranch === "all" ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                      >
                        All Branches
                      </button>
                      {branches.map((branch) => (
                        <button
                          key={branch._id}
                          onClick={() => {
                            setFilterBranch(branch._id);
                            setIsBranchDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterBranch === branch._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                        >
                          <div className="font-medium">{branch.name}</div>
                          {distinctBranchCode(branch.name, branch.code) && <div className="text-[10px] opacity-70 font-normal">
                            {distinctBranchCode(branch.name, branch.code)}
                          </div>}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
          <button
            onClick={handleAddStaff}
            className="flex-1 sm:flex-none inline-flex items-center justify-center px-4 py-2.5 bg-primary text-white rounded-xl hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-95 gap-1.5 text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Staff</span>
          </button>
        </div>
      </div>

      {}
      <div className="md:hidden bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden divide-y divide-gray-100">
        {filteredStaff.length === 0 ? (
          <div className="text-center py-12">
            <Users className="w-12 h-12 text-gray-400 mx-auto mb-3" />
            <p className="font-medium text-gray-900">No staff members found</p>
            <p className="text-sm text-gray-600">
              Add your first staff member to get started.
            </p>
          </div>
        ) : (
          pager.rows(filteredStaff).map((staff) => (
            <div key={staff._id} className="overflow-hidden">
              {}
              <div className="crm-mobile-card-heading px-4 py-3 flex items-center gap-3">
                <div className="flex-shrink-0">
                  {staff.avatarUrl ? (
                    <img
                      src={staff.avatarUrl}
                      alt={staff.name}
                      className="h-9 w-9 rounded-full object-cover border-2 border-white/30"
                    />
                  ) : (
                    <div className="h-9 w-9 rounded-full bg-white/20 flex items-center justify-center">
                      <span className="text-white font-bold text-sm">
                        {staff.name?.charAt(0).toUpperCase()}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-white text-sm truncate">
                    {staff.name}
                  </p>
                  <p className="text-xs text-white/70 truncate">
                    {staff.user?.email}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${staff.isActive ? "bg-emerald-400 text-white" : "bg-red-400 text-white"}`}
                >
                  {staff.isActive ? "Active" : "Inactive"}
                </span>
              </div>
              {}
              <div className="p-4 hover:bg-gray-50 transition">
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mb-3">
                  <div>
                    <span className="text-gray-500">ID: </span>
                    <span className="font-medium">{staff.employeeId}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Phone: </span>
                    <span>{staff.phone}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Dept: </span>
                    <span>{staff.department}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Branch: </span>
                    <span>{staff.branch?.name || "-"}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Designation: </span>
                    <span>{staff.designation}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Salary: </span>
                    <span className="font-medium">
                      ₹{staff.salary?.toLocaleString() || "N/A"}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium capitalize whitespace-nowrap ${getSalaryTypebadgeClasses(staff.staffType)}`}
                  >
                    {String(staff.staffType).replace(/_/g, " ")}
                  </span>
                  <div className="flex items-center gap-1">
                    <a href={"/id-card-designer?staff=" + encodeURIComponent(staff._id)} className={ACTION_BTN.view} title="Design or print ID card" aria-label="Design or print ID card"><Contact className="w-4 h-4"/></a>
                    <button
                      onClick={() => setRecordDetails(staff)}
                      className={ACTION_BTN.view}
                      title="Crew details"
                    ><Info className="w-4 h-4"/></button>
                    <button
                      onClick={() => handleEditStaff(staff)}
                      className={ACTION_BTN.edit}
                      title="Edit"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => printStaff(staff)}
                      className={ACTION_BTN.print}
                      title="Print"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                    {staff.staffType === "per_day" && (
                      <button
                        onClick={() => setAttendanceModalStaff(staff)}
                        className={ACTION_BTN.view}
                        title="Attendance"
                      >
                        <Calendar className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteStaff(staff._id, staff.name)}
                      className={ACTION_BTN.delete}
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {}
      <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="crm-crew-table w-full text-sm divide-y divide-gray-100">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Staff
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Designation
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Roles
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Department
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Branch
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Contact
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Salary
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-gray-500">
                    <Users className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                    <p className="font-medium">No staff members found</p>
                    <p className="text-sm">
                      Get started by adding your first staff member.
                    </p>
                  </td>
                </tr>
              ) : (
                pager.rows(filteredStaff).map((staff) => (
                  <tr key={staff._id} className="hover:bg-gray-50 transition">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0 h-12 w-12">
                          {staff.avatarUrl ? (
                            <img
                              src={staff.avatarUrl}
                              alt={staff.name}
                              className="h-12 w-12 rounded-full object-cover border-2 border-gray-200"
                            />
                          ) : (
                            <div className="h-12 w-12 rounded-full bg-primary-100 flex items-center justify-center">
                              <span className="text-primary-700 font-semibold text-lg">
                                {staff.name?.charAt(0).toUpperCase()}
                              </span>
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-gray-900">
                            {staff.name}
                          </div>
                          <div className="text-xs text-gray-500">
                            {staff.user?.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-gray-900 font-medium">
                        {staff.employeeId}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-gray-700">{staff.designation}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {staff.additionalRoles?.length ? (
                        <div className="flex items-center gap-1">
                          {staff.additionalRoles.map(role => (
                            <span key={role} className="crm-service-badge inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium">
                              {role.replace(/_/g, " ").replace(/\b\w/g, char => char.toUpperCase())}
                            </span>
                          ))}
                        </div>
                      ) : <span className="crm-service-badge inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium">Staff</span>}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-gray-700">{staff.department}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-gray-700">
                        <div className="font-medium">
                          {staff.branch?.name || "-"}
                        </div>
                        {distinctBranchCode(staff.branch?.name, staff.branch?.code) && (
                          <div className="text-xs text-gray-500">
                            {staff.branch.code}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-gray-700">
                        <div>{staff.phone}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-gray-900 font-medium">
                        ₹{staff.salary?.toLocaleString() || "N/A"}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${getSalaryTypebadgeClasses(staff.staffType)}`}
                      >
                        {String(staff.staffType).replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${staff.isActive ? "crm-badge-active" : "crm-badge-inactive"}`}
                      >
                        {staff.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-2">
                        <a href={"/id-card-designer?staff=" + encodeURIComponent(staff._id)} className={ACTION_BTN.view} title="Design or print ID card" aria-label="Design or print ID card"><Contact className="w-4 h-4"/></a>
                        <button
                          onClick={() => setRecordDetails(staff)}
                          className={ACTION_BTN.view}
                          title="Crew details"
                        ><Info className="w-4 h-4"/></button>
                        <button
                          onClick={() => handleEditStaff(staff)}
                          className={ACTION_BTN.edit}
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => printStaff(staff)}
                          className={ACTION_BTN.print}
                          title="Print/Download"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        {staff.staffType === "per_day" && (
                          <button
                            onClick={() => setAttendanceModalStaff(staff)}
                            className={ACTION_BTN.view}
                            title="Attendance"
                          >
                            <Calendar className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() =>
                            handleDeleteStaff(staff._id, staff.name)
                          }
                          className={ACTION_BTN.delete}
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <PagerBar pager={pager} total={filteredStaff.length} />

      {}
      {recordDetails && <RecordDetailsModal title="Crew details" name={recordDetails.name} createdBy={recordDetails.createdBy} createdAt={recordDetails.createdAt} onClose={() => setRecordDetails(null)}/>}
      {(showAddModal || showEditModal) && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-7xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center p-6 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-900">
                {selectedStaff ? "Edit Staff Member" : "Add New Staff Member"}
              </h2>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setShowEditModal(false);
                  setSelectedStaff(null);
                  resetForm();
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Profile Photo
                </h3>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      resizeImage(file)
                        .then(setStaffPhoto)
                        .catch(() => alert("Unable to read this image. Please choose a JPG or PNG."));
                    }
                  }}
                  className="block w-full max-w-full mb-4"
                />
                {staffPhoto && (
                  <img
                    src={staffPhoto}
                    alt="Staff"
                    className="w-24 h-24 rounded-full object-cover mb-2"
                  />
                )}
              </div>

              {}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Basic Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={formData.phone}
                      onChange={(e) =>
                        setFormData({ ...formData, phone: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Staff Alternate Contact *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={formData.contacts.staff}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          contacts: {
                            ...formData.contacts,
                            staff: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Employee ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.employeeId}
                      onChange={(e) =>
                        setFormData({ ...formData, employeeId: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Designation *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.designation}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          designation: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Department *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.department}
                      onChange={(e) =>
                        setFormData({ ...formData, department: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Branch Assignment *
                    </label>
                    {user && user.role === "admin" ? (
                      <div className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700">
                        {(() => {
                          const userBranch = branches.find(
                            (b) => b._id === user.branchId,
                          );
                          if (userBranch) {
                            return `${userBranch.name} (${userBranch.code})`;
                          } else if (user.branchId) {
                            return `Branch ID: ${user.branchId}`;
                          } else {
                            return "No branch assigned";
                          }
                        })()}
                      </div>
                    ) : selectedStaff ? (
                      canSelectBranch() ? (
                        <BranchDropdown
                          value={formData.branch}
                          onChange={(e) =>
                            setFormData({ ...formData, branch: e.target.value })
                          }
                          required={true}
                        />
                      ) : (
                        <div className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700">
                          {(() => {
                            const currentBranch = branches.find(
                              (b) => b._id === formData.branch,
                            );
                            if (currentBranch) {
                              return `${currentBranch.name} (${currentBranch.code})`;
                            } else if (formData.branch) {
                              return `Branch ID: ${formData.branch}`;
                            } else {
                              return "No branch assigned";
                            }
                          })()}
                        </div>
                      )
                    ) : (
                      <BranchDropdown
                        value={formData.branch}
                        onChange={(e) =>
                          setFormData({ ...formData, branch: e.target.value })
                        }
                        required={true}
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Status *
                    </label>
                    <SearchableSelect
                      required
                      value={formData.isActive ? "active" : "inactive"}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          isActive: e.target.value === "active",
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </SearchableSelect>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Additional Roles (Optional)
                    </label>
                    <div className="space-y-2">
                      {[
                        "chairman",
                        "company_admin",
                        "branch_head",
                        "admin",
                      ].map((role) => (
                        <label
                          key={role}
                          className="flex items-center space-x-2"
                        >
                          <input
                            type="checkbox"
                            checked={formData.additionalRoles?.includes(role)}
                            onChange={(e) => {
                              const currentRoles =
                                formData.additionalRoles || [];
                              if (e.target.checked) {
                                setFormData({
                                  ...formData,
                                  additionalRoles: [...currentRoles, role],
                                });
                              } else {
                                setFormData({
                                  ...formData,
                                  additionalRoles: currentRoles.filter(
                                    (r) => r !== role,
                                  ),
                                });
                              }
                            }}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm text-gray-700 capitalize">
                            {role.replace(/_/g, " ").replace(/\b\w/g, char => char.toUpperCase())}
                          </span>
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Grant additional access roles to this staff member
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Joining Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.joiningDate}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          joiningDate: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base"
                      style={{ WebkitAppearance: "none", appearance: "none" }}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Staff Aadhar *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.aadharNumbers.staff}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          aadharNumbers: {
                            ...formData.aadharNumbers,
                            staff: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Address
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Street Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.address.street}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          address: {
                            ...formData.address,
                            street: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <IndiaAddressFields
                      value={{ city: formData.address.city || "", state: formData.address.state || "", pincode: formData.address.pincode || "" }}
                      onChange={patch => setFormData(prev => ({ ...prev, address: { ...prev.address, ...patch } }))} required
                    />
                </div>
              </div>

              {}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Family Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Father's Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.fatherName}
                      onChange={(e) =>
                        setFormData({ ...formData, fatherName: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div className="w-full">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Father's Contact *
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.contacts.father}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          contacts: {
                            ...formData.contacts,
                            father: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div className="w-full">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Father's Aadhar *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.aadharNumbers.father}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          aadharNumbers: {
                            ...formData.aadharNumbers,
                            father: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
                <div className="w-full grid grid-cols-3 gap-6 mt-10">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Mother's Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.motherName}
                      onChange={(e) =>
                        setFormData({ ...formData, motherName: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div className="w-full">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Mother's Contact *
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.contacts.mother}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          contacts: {
                            ...formData.contacts,
                            mother: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div className="w-full">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Mother's Aadhar *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.aadharNumbers.mother}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          aadharNumbers: {
                            ...formData.aadharNumbers,
                            mother: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Personal Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Marital Status
                    </label>
                    <SearchableSelect
                      value={formData.maritalStatus}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          maritalStatus: e.target.value as any,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="unmarried">Unmarried</option>
                      <option value="married">Married</option>
                    </SearchableSelect>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Grandfather Name
                    </label>
                    <input
                      type="text"
                      value={formData.grandfatherName}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          grandfatherName: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {}

              {}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Children Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-8 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Boys (count)
                    </label>
                    <input
                      type="text"
                      value={formData.children?.boysCount || 0}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          children: {
                            ...(formData.children || {}),
                            boysCount: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Boys Names (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={(formData.children?.boysNames ?? []).join(", ")}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          children: {
                            ...(formData.children || {
                              boysCount: 0,
                              girlsCount: 0,
                              boysNames: [],
                              girlsNames: [],
                            }),
                            boysNames: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Girls (count)
                    </label>
                    <input
                      type="text"
                      value={formData.children?.girlsCount || 0}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          children: {
                            ...(formData.children || {}),
                            girlsCount: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Girls Names (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={(formData.children?.girlsNames ?? []).join(", ")}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          children: {
                            ...(formData.children || {
                              boysCount: 0,
                              girlsCount: 0,
                              boysNames: [],
                              girlsNames: [],
                            }),
                            girlsNames: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900">
                    Education
                  </h3>
                  <button
                    type="button"
                    onClick={addEducationEntry}
                    className="px-3 py-1.5 text-sm bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100"
                  >
                    Add Education
                  </button>
                </div>
              </div>

              {}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Education: Class/Subject
                </h3>
                <p className="text-sm text-gray-600 mb-3">
                  Add education entries and subjects with marks for each entry.
                </p>
                <div className="space-y-4">
                  {(formData.education || []).map((edu: any, eIdx: number) => (
                    <div key={eIdx} className="border rounded-lg p-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input
                          type="text"
                          placeholder="Degree / Class (e.g. 12th Science, B.Com)"
                          value={edu.degree || ""}
                          onChange={(ev) =>
                            updateEducationField(
                              eIdx,
                              "degree",
                              ev.target.value,
                            )
                          }
                          className="px-3 py-2 border rounded"
                        />
                        <input
                          type="text"
                          placeholder="Institution"
                          value={edu.institution || ""}
                          onChange={(ev) =>
                            updateEducationField(
                              eIdx,
                              "institution",
                              ev.target.value,
                            )
                          }
                          className="px-3 py-2 border rounded"
                        />
                        <input
                          type="text"
                          placeholder="Year"
                          value={edu.year || ""}
                          onChange={(ev) =>
                            updateEducationField(
                              eIdx,
                              "year",
                              ev.target.value
                                ? Number(ev.target.value)
                                : undefined,
                            )
                          }
                          className="px-3 py-2 border rounded"
                        />
                      </div>
                      <div className="mt-3">
                        <div className="flex items-center justify-between">
                          <h4 className="font-medium">Subjects & Marks</h4>
                          <div className="space-x-2">
                            <button
                              type="button"
                              onClick={() => addSubjectEntry(eIdx)}
                              className="text-sm text-primary hover:underline"
                            >
                              + Add Subject
                            </button>
                            {(formData.education || []).length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeEducationEntry(eIdx)}
                                className="text-sm text-red-600 hover:underline"
                              >
                                Remove Education
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="space-y-2 mt-2">
                          {(edu.subjects || []).map(
                            (sub: any, sIdx: number) => (
                              <div
                                key={sIdx}
                                className="grid grid-cols-1 md:grid-cols-4 gap-2 items-center"
                              >
                                <input
                                  type="text"
                                  placeholder="Subject name"
                                  value={sub.name || ""}
                                  onChange={(ev) =>
                                    updateSubjectEntry(
                                      eIdx,
                                      sIdx,
                                      "name",
                                      ev.target.value,
                                    )
                                  }
                                  className="px-3 py-2 border rounded"
                                />
                                <input
                                  type="text"
                                  placeholder="Marks"
                                  value={sub.marks ?? ""}
                                  onChange={(ev) =>
                                    updateSubjectEntry(
                                      eIdx,
                                      sIdx,
                                      "marks",
                                      ev.target.value
                                        ? Number(ev.target.value)
                                        : undefined,
                                    )
                                  }
                                  className="px-3 py-2 border rounded"
                                />
                                <div className="md:col-span-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      removeSubjectEntry(eIdx, sIdx)
                                    }
                                    className="text-sm text-red-600 hover:underline"
                                  >
                                    Remove Subject
                                  </button>
                                </div>
                              </div>
                            ),
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={addEducationEntry}
                    className="px-3 py-1.5 text-sm bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100"
                  >
                    + Add Education
                  </button>
                </div>
              </div>
              {}
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Experience: Previous Workplaces
                  </h3>
                  <button
                    type="button"
                    onClick={addExperienceEntry}
                    className="text-sm text-primary hover:underline"
                  >
                    + Add Experience
                  </button>
                </div>
                <div className="space-y-4">
                  {(formData.experience || []).map((exp: any, idx: number) => (
                    <div key={idx} className="border rounded-lg p-3">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input
                          value={exp.company || ""}
                          onChange={(e) =>
                            updateExperienceEntry(
                              idx,
                              "company",
                              e.target.value,
                            )
                          }
                          placeholder="Company"
                          className="px-3 py-2 border rounded"
                        />
                        <input
                          value={exp.role || ""}
                          onChange={(e) =>
                            updateExperienceEntry(idx, "role", e.target.value)
                          }
                          placeholder="Role/Position"
                          className="px-3 py-2 border rounded"
                        />
                        <input
                          value={exp.location || ""}
                          onChange={(e) =>
                            updateExperienceEntry(
                              idx,
                              "location",
                              e.target.value,
                            )
                          }
                          placeholder="Location"
                          className="px-3 py-2 border rounded"
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
                        <input
                          type="date"
                          value={exp.startDate || ""}
                          onChange={(e) =>
                            updateExperienceEntry(
                              idx,
                              "startDate",
                              e.target.value,
                            )
                          }
                          className="px-3 py-2 border rounded text-base"
                          style={{
                            WebkitAppearance: "none",
                            appearance: "none",
                          }}
                        />
                        <input
                          type="date"
                          value={exp.endDate || ""}
                          onChange={(e) =>
                            updateExperienceEntry(
                              idx,
                              "endDate",
                              e.target.value,
                            )
                          }
                          className="px-3 py-2 border rounded text-base"
                          style={{
                            WebkitAppearance: "none",
                            appearance: "none",
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => removeExperienceEntry(idx)}
                          className="text-sm text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                      <textarea
                        value={exp.description || ""}
                        onChange={(e) =>
                          updateExperienceEntry(
                            idx,
                            "description",
                            e.target.value,
                          )
                        }
                        placeholder="Description / responsibilities"
                        className="w-full mt-3 px-3 py-2 border rounded"
                        rows={2}
                      />
                    </div>
                  ))}
                </div>
              </div>
              {}

              {}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Login Credentials
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) =>
                        setFormData({ ...formData, email: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Password {selectedStaff ? "" : "*"}
                    </label>
                    <PasswordInput
                      required={!selectedStaff}
                      value={formData.password}
                      onChange={(e) =>
                        setFormData({ ...formData, password: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder={
                        selectedStaff
                          ? "Leave blank to keep current password"
                          : ""
                      }
                      minLength={6}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Referred By
                    </label>
                    <input
                      type="text"
                      value={formData.referredBy}
                      onChange={(e) =>
                        setFormData({ ...formData, referredBy: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Employment Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Staff Type *
                    </label>
                    <SearchableSelect
                      required
                      value={formData.staffType}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          staffType: e.target.value as any,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="per_day">Per Day</option>
                      <option value="per_task">Per Task</option>
                    </SearchableSelect>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Basic Salary *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.salary.basic}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          salary: {
                            ...formData.salary,
                            basic: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Allowances
                    </label>
                    <input
                      type="text"
                      value={formData.salary.allowances}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          salary: {
                            ...formData.salary,
                            allowances: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {}
              <div className="flex justify-end space-x-3 pt-6 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setShowEditModal(false);
                    setSelectedStaff(null);
                    resetForm();
                  }}
                  className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center"
                >
                  {submitting && (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  )}
                  {selectedStaff ? "Update Staff" : "Add Staff"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {}
      {attendanceModalStaff && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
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
            {attendanceLoading ? (
              <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
            ) : attendanceHistory.length === 0 ? (
              <div className="text-center py-8 text-gray-600">
                No attendance records found.
              </div>
            ) : (
              <table className="w-full text-sm border">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="p-2">Date</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Check In</th>
                    <th className="p-2">Check Out</th>
                    <th className="p-2">Working Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceHistory.map((att, idx) => (
                    <tr key={att._id || idx}>
                      <td className="p-2">
                        {new Date(att.date).toLocaleDateString("en-GB")}
                      </td>
                      <td className="p-2">{att.status}</td>
                      <td className="p-2">
                        {att.checkIn?.time
                          ? new Date(att.checkIn.time).toLocaleTimeString()
                          : "-"}
                      </td>
                      <td className="p-2">
                        {att.checkOut?.time
                          ? new Date(att.checkOut.time).toLocaleTimeString()
                          : "-"}
                      </td>
                      <td className="p-2">{att.workingHours ?? "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffManagement;
