import IndiaAddressFields from "../common/IndiaAddressFields";
import { PagerBar, usePager } from "../ui/Pager";
import { distinctBranchCode } from "../../utils/branchLabel";
import PageSkeleton from "../ui/PageSkeleton";
import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  Edit,
  Trash2,
  X,
  Users,
  DollarSign,
  FileText,
  Plus,
  Filter,
  ChevronDown,
  MapPin,
} from "lucide-react";
import StatCard from "../ui/StatCard";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../contexts/AuthContext";
import { branchAPI } from "../../services/api";
import LoadingSpinner from "../ui/LoadingSpinner";
import PasswordInput from "../ui/PasswordInput";
import { ACTION_BTN } from "../ui/ActionButton";

import { SearchableSelect } from "../common/SearchableSelect";
interface BranchAddress {
  street?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
}

interface Branch {
  _id: string;
  name: string;
  code: string;
  email: string;
  phone: string;
  alternateEmail?: string;
  alternatePhone?: string;
  address: BranchAddress;
  website?: string;
  industry: string;
  foundedYear?: number;
  employeeCount?: number;
  revenue?:
    | number
    | {
        total: number;
        invoices?: number;
        bookings?: number;
        quotations?: number;
      };
  gstNumber?: string;
  status: "active" | "inactive" | "suspended";
  description?: string;
  createdAt: string;
  createdBy: {
    _id: string;
    name: string;
    email: string;
  };
}

interface StatsOverview {
  totalBranches: number;
  activeBranches: number;
  inactiveBranches: number;
  avgEmployeeCount: number;
  totalRevenue: number;
}

interface Stats {
  overview: StatsOverview;
  industryBreakdown: any[];
}

const BranchManagement = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const pager = usePager([searchTerm, filterStatus]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    email: "",
    phone: "",
    alternateEmail: "",
    alternatePhone: "",
    address: {
      street: "",
      city: "",
      state: "",
      zipCode: "",
      country: "India",
    } as BranchAddress,
    website: "",
    industry: "Photography",
    foundedYear: "",
    employeeCount: "",
    revenue: "",
    description: "",
    gstNumber: "",
    password: "",
  });

  const { addNotification } = useNotification();
  const { user } = useAuth();

  const hasAccess = user && ["chairman", "admin"].includes(user.role);

  const fetchBranches = useCallback(async () => {
    try {
      setLoading(true);
      const response = await branchAPI.getBranches();
      const list =
        (response && (response.data?.data || response.data || response)) || [];
      const branchesFetched = Array.isArray(list)
        ? list
        : Array.isArray((list as any).data)
          ? (list as any).data
          : [];
      setBranches(branchesFetched as Branch[]);
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to fetch branches",
      });
    } finally {
      setLoading(false);
    }
  }, [addNotification]);

  const fetchStats = useCallback(async () => {
    try {
      const response = await branchAPI.getBranchStats();
      const data = (response && (response.data || response)) || null;
      if (data && data.overview) {
        const ov = data.overview;
        const normalized: Stats = {
          overview: {
            totalBranches: ov.totalBranches ?? 0,
            activeBranches: ov.activeBranches ?? 0,
            inactiveBranches: ov.inactiveBranches ?? 0,
            avgEmployeeCount: ov.avgEmployeeCount ?? 0,
            totalRevenue: ov.totalRevenue ?? 0,
          },
          industryBreakdown: data.industryBreakdown || data.industryStats || [],
        };
        setStats(normalized);
      } else {
        setStats(data || null);
      }
    } catch (error: unknown) {
      console.error("Failed to fetch stats:", error);
    }
  }, []);

  useEffect(() => {
    if (hasAccess) {
      fetchBranches();
      fetchStats();
    }
  }, [hasAccess, fetchBranches, fetchStats]);

  useEffect(() => {
    const handler = () => {
      if (hasAccess) {
        fetchBranches();
        fetchStats();
      }
    };
    window.addEventListener("branchesUpdated", handler);
    return () => window.removeEventListener("branchesUpdated", handler);
  }, [hasAccess, fetchBranches, fetchStats]);

  // Field-by-field checks with a hint on how the value should look.
  const validateForm = (isCreate: boolean): string | null => {
    const f = formData;
    const bad: string[] = [];
    if (!f.name.trim()) bad.push("Name is required");
    if (!f.code.trim()) bad.push("Code is required (e.g. BR001)");
    if (!f.email.trim()) bad.push("Email is required");
    else if (!/^\S+@\S+\.\S+$/.test(f.email.trim()))
      bad.push("Email is invalid, use a format like name@example.com");
    if (!f.phone.trim()) bad.push("Phone is required");
    else if (!/^\d{10}$/.test(f.phone.trim()))
      bad.push("Phone must be 10 digits, e.g. 9876543210");
    if (f.alternateEmail.trim() && !/^\S+@\S+\.\S+$/.test(f.alternateEmail.trim()))
      bad.push("Alternate email is invalid");
    if (f.alternatePhone.trim() && !/^\d{10}$/.test(f.alternatePhone.trim()))
      bad.push("Alternate phone must be 10 digits");
    if (f.website.trim() && !/^https?:\/\/.+\..+/.test(f.website.trim()))
      bad.push(
        "Website is invalid, start with http:// or https://, e.g. https://www.example.com",
      );
    if (!f.gstNumber.trim()) bad.push("GST number is required");
    else if (
      !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i.test(f.gstNumber.trim())
    )
      bad.push(
        "GST number is invalid, must be 15 characters like 22AAAAA0000A1Z5",
      );
    if (f.address.zipCode && !/^\d{6}$/.test(f.address.zipCode))
      bad.push("Zip code must be 6 digits, e.g. 800001");
    if (
      f.foundedYear &&
      (+f.foundedYear < 1900 || +f.foundedYear > new Date().getFullYear())
    )
      bad.push(
        `Founded year must be between 1900 and ${new Date().getFullYear()}`,
      );
    if (isCreate && !f.password) bad.push("Password is required");
    else if (f.password && f.password.length < 6)
      bad.push("Password must be at least 6 characters");
    return bad.length ? bad.join("; ") : null;
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validateForm(true);
    if (problem) {
      addNotification({
        type: "error",
        title: "Please fix the form",
        message: problem,
      });
      return;
    }
    try {
      const branchData = {
        ...formData,
        foundedYear: formData.foundedYear
          ? parseInt(formData.foundedYear)
          : undefined,
        employeeCount: formData.employeeCount
          ? parseInt(formData.employeeCount)
          : undefined,
        revenue: formData.revenue ? parseFloat(formData.revenue) : undefined,
      };

      await branchAPI.createBranch(branchData);
      addNotification({
        type: "success",
        title: "Success",
        message: "Branch created successfully",
      });
      setShowCreateModal(false);
      resetForm();
      fetchBranches();
      fetchStats();
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to create branch",
      });
    }
  };

  const handleUpdateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranch) return;
    const problem = validateForm(false);
    if (problem) {
      addNotification({
        type: "error",
        title: "Please fix the form",
        message: problem,
      });
      return;
    }

    try {
      const branchData = {
        ...formData,
        foundedYear: formData.foundedYear
          ? parseInt(formData.foundedYear)
          : undefined,
        employeeCount: formData.employeeCount
          ? parseInt(formData.employeeCount)
          : undefined,
        revenue: formData.revenue ? parseFloat(formData.revenue) : undefined,
      };

      await branchAPI.updateBranch(selectedBranch._id, branchData);
      addNotification({
        type: "success",
        title: "Success",
        message: "Branch updated successfully",
      });
      setShowEditModal(false);
      resetForm();
      fetchBranches();
      fetchStats();
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to update branch",
      });
    }
  };

  const handleDeleteBranch = async (branchId: string) => {
    try {
      await branchAPI.deleteBranch(branchId);
      addNotification({
        type: "success",
        title: "Success",
        message: "Branch deleted successfully",
      });
      fetchBranches();
      fetchStats();
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to delete branch",
      });
    }
  };

  const resetForm = () => {
    setFormData({
      name: "",
      code: "",
      email: "",
      phone: "",
    alternateEmail: "",
    alternatePhone: "",
      address: {
        street: "",
        city: "",
        state: "",
        zipCode: "",
        country: "India",
      },
      website: "",
      industry: "Photography",
      foundedYear: "",
      employeeCount: "",
      revenue: "",
      description: "",
      gstNumber: "",
      password: "",
    });
  };

  const getStatusBadgeClasses = (status: string) => {
    const s = (status || "").toString().toLowerCase();
    switch (s) {
      case "active":
        return "bg-emerald-500 text-white";
      case "inactive":
        return "bg-gray-50 text-gray-700";
      case "suspended":
        return "bg-red-500 text-white";
      default:
        return "bg-gray-50 text-gray-700";
    }
  };

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => {
    const { name, value } = e.target as HTMLInputElement;
    if (name.startsWith("address.")) {
      const key = name.split(".")[1];
      setFormData((prev) => ({
        ...prev,
        address: { ...prev.address, [key]: value },
      }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const openEditModal = (branch: Branch) => {
    setSelectedBranch(branch);
    setFormData({
      name: branch.name,
      code: branch.code,
      email: branch.email,
      phone: branch.phone,
      alternateEmail: branch.alternateEmail || "",
      alternatePhone: branch.alternatePhone || "",
      address: branch.address,
      website: branch.website || "",
      industry: branch.industry,
      foundedYear: branch.foundedYear?.toString() || "",
      employeeCount: branch.employeeCount?.toString() || "",
      revenue: branch.revenue
        ? typeof branch.revenue === "number"
          ? branch.revenue.toString()
          : branch.revenue.total.toString()
        : "",
      description: branch.description || "",
      gstNumber: "",
      password: "",
    });
    setShowEditModal(true);
  };

  const filteredBranches = branches.filter((branch) => {
    const matchesSearch =
      branch.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      branch.code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      branch.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      branch.phone.includes(searchTerm);

    if (filterStatus === "all") return matchesSearch;
    return matchesSearch && branch.status === filterStatus;
  });

  if (loading) return <PageSkeleton />;

  if (!hasAccess) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4">
          <p className="font-bold">Access Denied</p>
          <p>You do not have permission to view this page.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="crm-branch-page w-full mx-auto px-1 py-10">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
              Branch Management
            </h1>
            <p className="text-sm md:text-base text-gray-500 mt-1">
              Manage your organization's branches and revenue
            </p>
          </div>
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Branches"
              value={stats.overview.totalBranches}
              icon={FileText}
              iconColor="text-white"
              iconBg="bg-primary"
            />
            <StatCard
              title="Active Branches"
              value={stats.overview.activeBranches}
              icon={Users}
              iconColor="text-white"
              iconBg="bg-secondary"
            />
            <StatCard
              title="Total Revenue"
              value={`₹${Number(stats.overview.totalRevenue || 0).toLocaleString()}`}
              icon={DollarSign}
              iconColor="text-white"
              iconBg="bg-secondary"
            />
          </div>
        )}

        {/* Search and Filter */}
        <div className="crm-mobile-toolbar flex flex-row md:grid grid-cols-2 md:flex-col lg:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5 focus-within:text-primary transition-colors" />
            <input
              type="text"
              placeholder="Search branches..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none text-sm md:text-base shadow-sm"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 md:gap-3">
            <div className="relative flex-1 sm:min-w-[160px]">
              <button
                type="button"
                onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
                aria-label="Filters"
                title="Filters"
                className={`crm-icon-filter w-full flex items-center justify-between pl-4 pr-3 py-2.5 bg-white border ${isStatusDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
              >
                <Filter className="w-4 h-4 mr-2 shrink-0 text-gray-500" />
                <span className="flex-1 text-left truncate">
                  {filterStatus === "all"
                    ? "Filters"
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
                    {["all", "active", "inactive", "suspended"].map(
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
            <button
              onClick={() => setShowCreateModal(true)}
              className="w-full md:w-auto inline-flex items-center justify-center px-5 py-2.5 bg-primary text-white rounded-xl hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-95 gap-2 font-medium"
            >
              <Plus className="w-5 h-5" />
              <span>Add Branch</span>
            </button>
          </div>
        </div>

        {/* Branch Mobile Card View */}
        <div className="md:hidden bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden divide-y divide-gray-100">
          {filteredBranches.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No branches found
            </div>
          ) : (
            pager.rows(filteredBranches).map((branch) => (
              <div key={branch._id} className="overflow-hidden">
                {/* Header */}
                <div className="crm-mobile-card-heading px-4 py-3 flex items-center justify-between">
                  <div className="crm-branch-name">
                    <span className="crm-branch-pin"><MapPin size={16} aria-hidden="true" /></span>
                    <div>
                      <p className="font-bold text-white text-sm">{branch.name}</p>
                      {distinctBranchCode(branch.name, branch.code) && <p className="text-xs text-white/70">{branch.code}</p>}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${getStatusBadgeClasses(branch.status)}`}
                  >
                    {branch.status.charAt(0).toUpperCase() +
                      branch.status.slice(1)}
                  </span>
                </div>
                {/* Body */}
                <div className="p-4 hover:bg-gray-50 transition">
                  <dl className="branch-mobile-details">
                    {[
                      ["Phone", branch.phone], ["Email", branch.email],
                      ["Alternate phone", branch.alternatePhone], ["Alternate email", branch.alternateEmail],
                      ["Address", typeof branch.address === "string" ? branch.address :
                        [branch.address?.street, branch.address?.city, branch.address?.state, branch.address?.pincode, branch.address?.country].filter(Boolean).join(", ")],
                      ["Industry", branch.industry], ["GST", branch.gstNumber],
                      ["Founded", branch.foundedYear], ["Website", branch.website],
                      ["Revenue", branch.revenue !== undefined ? `₹${Number(typeof branch.revenue === "object" ? branch.revenue?.total || 0 : branch.revenue).toLocaleString("en-IN")}` : ""],
                    ].filter(([, value]) => value !== undefined && value !== null && value !== "").map(([label, value]) =>
                      <div key={String(label)}><dt>{label}</dt><dd>{String(value)}</dd></div>
                    )}
                  </dl>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEditModal(branch)}
                      className={ACTION_BTN.edit}
                      title="Edit"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteBranch(branch._id)}
                      className={ACTION_BTN.delete}
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Branch Desktop Table */}
        <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table data-native-filters className="w-full text-sm divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Branch
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Contact
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Address
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Industry
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Founded
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    GST
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Revenue
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Created By
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {pager.rows(filteredBranches).map((branch) => (
                  <tr key={branch._id} className="hover:bg-gray-50 transition">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="crm-branch-name">
                        <span className="crm-branch-pin"><MapPin size={16} aria-hidden="true" /></span>
                        <div>
                          <div className="font-semibold text-gray-900">{branch.name}</div>
                          {distinctBranchCode(branch.name, branch.code) && <div className="text-xs text-gray-500">{branch.code}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-gray-700">{branch.phone}</div>
                      <div className="text-xs text-gray-500">
                        {branch.email}
                      </div>
                      {branch.website && (
                        <div className="text-xs text-gray-500">
                          {branch.website}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-gray-700">
                        {typeof branch.address === "string"
                          ? branch.address
                          : `${branch.address.city || "-"}, ${branch.address.state || "-"}`}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-gray-700">{branch.industry}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-gray-700">
                        {branch.foundedYear || "N/A"}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-gray-700">
                        {branch.gstNumber || "-"}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-gray-700">
                        {typeof branch.revenue === "number"
                          ? `₹${branch.revenue.toLocaleString()}`
                          : branch.revenue && typeof branch.revenue === "object"
                            ? `₹${branch.revenue.total?.toLocaleString() || 0}`
                            : "-"}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-gray-700">
                        {branch.createdBy?.name || "-"}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${getStatusBadgeClasses(branch.status)}`}
                      >
                        {branch.status.charAt(0).toUpperCase() +
                          branch.status.slice(1)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEditModal(branch)}
                          className={ACTION_BTN.edit}
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteBranch(branch._id)}
                          className={ACTION_BTN.delete}
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <PagerBar pager={pager} total={filteredBranches.length} />

        {/* Create Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
            <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-7xl max-h-[90vh] overflow-y-auto">
              <div className="p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-semibold">Add New Branch</h2>
                  <button
                    onClick={() => {
                      setShowCreateModal(false);
                      resetForm();
                    }}
                    className="text-gray-500 hover:text-gray-700"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>

                <form noValidate onSubmit={handleCreateBranch} className="space-y-3">
                  {/* Form fields */}
                  <fieldset className="branch-form-section branch-details-section">
                    <legend>Branch details</legend>
                    <div className="branch-form-fields">
                    <div>
                      <label className="text-sm">Name</label>
                      <input
                        name="name"
                        required
                        value={formData.name}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Code</label>
                      <input
                        name="code"
                        required
                        value={formData.code}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Industry</label>
                      <SearchableSelect
                        name="industry"
                        required
                        value={formData.industry}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      >
                        <option>Photography</option>
                        <option>Videography</option>
                        <option>Event Planning</option>
                        <option>Wedding Services</option>
                        <option>Corporate</option>
                        <option>Other</option>
                      </SearchableSelect>
                    </div>
                    <div>
                      <label className="text-sm">Founded Year</label>
                      <SearchableSelect
                        name="foundedYear"
                        value={formData.foundedYear}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded-full"
                      >
                        <option value="">Select year</option>
                        {Array.from({ length: new Date().getFullYear() - 1899 }, (_, i) => new Date().getFullYear() - i).map(year => (
                          <option key={year} value={String(year)}>{year}</option>
                        ))}
                      </SearchableSelect>
                    </div>
                    <div>
                    <label className="text-sm">Description</label>
                    <textarea
                      rows={1}
                      name="description"
                      value={formData.description}
                      onChange={handleInputChange}
                      className="w-full mt-1 p-2 border rounded"
                    />
                    </div>
                    </div>
                  </fieldset>
                  <fieldset className="branch-form-section">
                    <legend>Contact details</legend>
                    <div className="branch-form-fields branch-contact-fields">
                    <div>
                      <label className="text-sm">Email</label>
                      <input
                        name="email"
                        required
                        type="email"
                        value={formData.email}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Phone</label>
                      <input
                        name="phone"
                        required
                        value={formData.phone}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Alternate Email</label>
                      <input
                        name="alternateEmail"
                        type="email"
                        value={formData.alternateEmail}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Alternate Phone</label>
                      <input
                        name="alternatePhone"
                        type="tel"
                        maxLength={10}
                        value={formData.alternatePhone}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Website</label>
                      <input
                        name="website"
                        value={formData.website}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    </div>
                  </fieldset>
                  <fieldset className="branch-form-section">
                    <legend>Address</legend>
                    <div className="branch-form-fields">
                    <div>
                      <label className="text-sm">Street</label>
                      <input
                        name="address.street"
                        value={formData.address?.street || ""}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <IndiaAddressFields
                      country={formData.address.country || ""}
                      onCountryChange={country => setFormData(prev => ({ ...prev, address: { ...prev.address, country } }))}
                      value={{ city: formData.address.city || "", state: formData.address.state || "", pincode: formData.address.zipCode || "" }}
                      onChange={patch => setFormData(prev => ({ ...prev, address: {
                        ...prev.address,
                        ...(patch.city !== undefined ? { city: patch.city } : {}),
                        ...(patch.state !== undefined ? { state: patch.state } : {}),
                        ...(patch.pincode !== undefined ? { zipCode: patch.pincode } : {}),
                      } }))}
                    />



                    </div>
                  </fieldset>
                  <fieldset className="branch-form-section">
                    <legend>Tax and administration</legend>
                    <div className="branch-form-fields">
                    <div>
                      <label className="text-sm">GST Number</label>
                      <input
                        name="gstNumber"
                        required
                        value={formData.gstNumber}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">
                        Password (for branch admin)
                      </label>
                      <PasswordInput
                        name="password"
                        required
                        value={formData.password}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Revenue (optional)</label>
                      <input
                        name="revenue"
                        value={formData.revenue}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    </div>
                  </fieldset>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateModal(false);
                        resetForm();
                      }}
                      className="flex-1 border border-gray-300 px-4 py-2 rounded-md hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 bg-primary text-white px-4 py-2 rounded-md hover:bg-primary-dark"
                    >
                      Create Branch
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Edit Modal */}
        {showEditModal && selectedBranch && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
            <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-2xl max-h-[70vh] overflow-y-auto">
              <div className="p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-semibold">Edit Branch</h2>
                  <button
                    onClick={() => {
                      setShowEditModal(false);
                      resetForm();
                    }}
                    className="text-gray-500 hover:text-gray-700"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>

                <form noValidate onSubmit={handleUpdateBranch} className="space-y-3">
                  {/* Form fields */}
                  <fieldset className="branch-form-section branch-details-section">
                    <legend>Branch details</legend>
                    <div className="branch-form-fields">
                    <div>
                      <label className="text-sm">Name</label>
                      <input
                        name="name"
                        required
                        value={formData.name}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Code</label>
                      <input
                        name="code"
                        required
                        value={formData.code}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Industry</label>
                      <SearchableSelect
                        name="industry"
                        required
                        value={formData.industry}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      >
                        <option>Photography</option>
                        <option>Videography</option>
                        <option>Event Planning</option>
                        <option>Wedding Services</option>
                        <option>Corporate</option>
                        <option>Other</option>
                      </SearchableSelect>
                    </div>
                    <div>
                      <label className="text-sm">Founded Year</label>
                      <SearchableSelect
                        name="foundedYear"
                        value={formData.foundedYear}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded-full"
                      >
                        <option value="">Select year</option>
                        {Array.from({ length: new Date().getFullYear() - 1899 }, (_, i) => new Date().getFullYear() - i).map(year => (
                          <option key={year} value={String(year)}>{year}</option>
                        ))}
                      </SearchableSelect>
                    </div>
                    <div>
                    <label className="text-sm">Description</label>
                    <textarea
                      rows={1}
                      name="description"
                      value={formData.description}
                      onChange={handleInputChange}
                      className="w-full mt-1 p-2 border rounded"
                    />
                    </div>
                    </div>
                  </fieldset>
                  <fieldset className="branch-form-section">
                    <legend>Contact details</legend>
                    <div className="branch-form-fields branch-contact-fields">
                    <div>
                      <label className="text-sm">Email</label>
                      <input
                        name="email"
                        required
                        type="email"
                        value={formData.email}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Phone</label>
                      <input
                        name="phone"
                        required
                        value={formData.phone}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Alternate Email</label>
                      <input
                        name="alternateEmail"
                        type="email"
                        value={formData.alternateEmail}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Alternate Phone</label>
                      <input
                        name="alternatePhone"
                        type="tel"
                        maxLength={10}
                        value={formData.alternatePhone}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Website</label>
                      <input
                        name="website"
                        value={formData.website}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    </div>
                  </fieldset>
                  <fieldset className="branch-form-section">
                    <legend>Address</legend>
                    <div className="branch-form-fields">
                    <div>
                      <label className="text-sm">Street</label>
                      <input
                        name="address.street"
                        value={formData.address?.street || ""}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <IndiaAddressFields
                      country={formData.address.country || ""}
                      onCountryChange={country => setFormData(prev => ({ ...prev, address: { ...prev.address, country } }))}
                      value={{ city: formData.address.city || "", state: formData.address.state || "", pincode: formData.address.zipCode || "" }}
                      onChange={patch => setFormData(prev => ({ ...prev, address: {
                        ...prev.address,
                        ...(patch.city !== undefined ? { city: patch.city } : {}),
                        ...(patch.state !== undefined ? { state: patch.state } : {}),
                        ...(patch.pincode !== undefined ? { zipCode: patch.pincode } : {}),
                      } }))}
                    />



                    </div>
                  </fieldset>
                  <fieldset className="branch-form-section">
                    <legend>Tax and administration</legend>
                    <div className="branch-form-fields">
                    <div>
                      <label className="text-sm">GST Number</label>
                      <input
                        name="gstNumber"
                        required
                        value={formData.gstNumber}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">
                        Password (only change to reset)
                      </label>
                      <PasswordInput
                        name="password"
                        value={formData.password}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    <div>
                      <label className="text-sm">Revenue (optional)</label>
                      <input
                        name="revenue"
                        value={formData.revenue}
                        onChange={handleInputChange}
                        className="w-full mt-1 p-2 border rounded"
                      />
                    </div>
                    </div>
                  </fieldset>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setShowEditModal(false);
                        resetForm();
                      }}
                      className="flex-1 border border-gray-300 px-4 py-2 rounded-md hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 bg-primary text-white px-4 py-2 rounded-md hover:bg-primary-dark"
                    >
                      Update Branch
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BranchManagement;
