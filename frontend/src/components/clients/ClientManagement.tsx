import React, { useState, useEffect, useCallback } from "react";
import {
  Users,
  Search,
  Loader2,
  X,
  Edit,
  Trash2,
  UserCheck,
  User,
  Plus,
  Filter,
  ChevronDown,
} from "lucide-react";
import { useNotification } from "../../contexts/NotificationContext";
import { clientAPI } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { branchAPI } from "../../services/api";
import StatCard from "../ui/StatCard";
import PasswordInput from "../ui/PasswordInput";
import ImportButton from "../ui/ImportButton";

interface Branch {
  _id: string;
  name: string;
  companyName: string;
}

interface Client {
  _id: string;
  name: string;
  email: string;
  phone: string;
  alternatePhone?: string;
  address: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  reference: {
    name: string;
    phone: string;
    relationship: string;
  };
  category: "individual" | "professional";
  status: "active" | "inactive" | "lead";
  totalBookings: number;
  totalSpent: number;
  lastBooking: string;
  rating: number;
  notes: string;
  branch: {
    _id: string;
    name: string;
  };
  createdBy: {
    _id: string;
    name: string;
  };
  aadharNumber?: string;
  panNumber?: string;
  gstNumber?: string;
}

const ClientManagement = () => {
  const { user } = useAuth();
  const isChairman = user?.role === "chairman";
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [isFormCategoryDropdownOpen, setIsFormCategoryDropdownOpen] =
    useState(false);
  const [isFormBranchDropdownOpen, setIsFormBranchDropdownOpen] =
    useState(false);
  const [isFormStatusDropdownOpen, setIsFormStatusDropdownOpen] =
    useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    alternatePhone: "",
    address: {
      street: "",
      city: "",
      state: "",
      pincode: "",
    },
    reference: {
      name: "",
      phone: "",
      relationship: "",
    },
    category: "individual" as "individual" | "professional",
    password: "",
    status: "active" as "active" | "inactive" | "lead",
    notes: "",
    aadharNumber: "",
    panNumber: "",
    gstNumber: "",
    branch: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const { addNotification } = useNotification();
  const fetchClients = useCallback(async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (isChairman) {
        if (selectedBranchFilter) params.branch = selectedBranchFilter;
      } else {
        if (user?.branchId) params.branch = user.branchId;
      }
      const response = await clientAPI.getClients(
        Object.keys(params).length ? params : undefined,
      );

      const clientData = response.data?.data || response.data || response;
      if (Array.isArray(clientData)) {
        clientData.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
        setClients(clientData);
      } else if (clientData && Array.isArray(clientData.data)) {
        clientData.data.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
        setClients(clientData.data);
      } else {
        setClients([]);
      }
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to fetch clients",
      });
      setClients([]);
    } finally {
      setLoading(false);
    }
  }, [addNotification, selectedBranchFilter, isChairman]);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  const fetchBranches = useCallback(async () => {
    try {
      const branchResponse = await branchAPI.getBranches();
      const branchesFetched =
        branchResponse?.data?.data || branchResponse?.data || [];
      setBranches(branchesFetched);
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to fetch branches",
      });
    }
  }, [addNotification]);

  useEffect(() => {
    if (isChairman) {
      fetchBranches();
    }
  }, [isChairman, fetchBranches]);

  const resetForm = () => {
    setFormData({
      name: "",
      email: "",
      phone: "",
      alternatePhone: "",
      address: {
        street: "",
        city: "",
        state: "",
        pincode: "",
      },
      reference: {
        name: "",
        phone: "",
        relationship: "",
      },
      category: "individual",
      password: "",
      status: "active",
      notes: "",
      aadharNumber: "",
      panNumber: "",
      gstNumber: "",
      branch: "",
    });
  };

  const handleAddClient = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleEditClient = (client: Client) => {
    setSelectedClient(client);
    setFormData({
      name: client.name,
      email: client.email,
      phone: client.phone,
      alternatePhone: client.alternatePhone || "",
      address: client.address,
      reference: client.reference,
      category: client.category,
      password: "",
      status: client.status,
      notes: client.notes || "",
      aadharNumber: client.aadharNumber || "",
      panNumber: client.panNumber || "",
      gstNumber: client.gstNumber || "",
      branch: client.branch?._id || "",
    });
    setShowEditModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { ...formData };
    if (!isChairman) {
      payload.branch = user?.branchId || "";
    }

    if ("company" in payload) {
      delete payload.company;
    }
    try {
      if (selectedClient) {
        await clientAPI.updateClient(selectedClient._id, payload);
        addNotification({
          type: "success",
          title: "Success",
          message: "Client updated successfully",
        });
      } else {
        await clientAPI.createClient(payload);
        addNotification({
          type: "success",
          title: "Success",
          message: "Client created successfully",
        });
      }
      fetchClients();
      setShowAddModal(false);
      setShowEditModal(false);
      setSelectedClient(null);
      resetForm();
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to save client",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClient = async (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to delete ${name}?`)) {
      try {
        await clientAPI.deleteClient(id);
        addNotification({
          type: "success",
          title: "Success",
          message: "Client deleted successfully",
        });
        fetchClients();
      } catch (error: unknown) {
        addNotification({
          type: "error",
          title: "Error",
          message:
            error instanceof Error ? error.message : "Failed to delete client",
        });
      }
    }
  };

  const filteredClients = clients.filter((client) => {
    const matchesSearch =
      client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      client.phone.includes(searchTerm) ||
      client.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      filterStatus === "all" || client.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const stats = {
    total: clients.length,
    active: clients.filter((c) => c.status === "active").length,
    leads: clients.filter((c) => c.status === "lead").length,
    individual: clients.filter((c) => c.category === "individual").length,
    professional: clients.filter((c) => c.category === "professional").length,
  };

  const getStatusBadgeClasses = (status: string) => {
    switch (status) {
      case "active":
        return "bg-emerald-500 text-white";
      case "inactive":
        return "bg-red-500 text-white";
      case "lead":
        return "bg-amber-100 text-amber-700";
      default:
        return "bg-gray-50 text-gray-700";
    }
  };

  const getCategoryBadgeClasses = (category: string) => {
    switch (category) {
      case "individual":
        return "bg-primary text-white";
      case "professional":
        return "bg-secondary text-white";
      default:
        return "bg-gray-50 text-gray-700";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <>
      <div className="space-y-6 page-animate w-full">
        {}
        {}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
              Client Management
            </h1>
            <p className="text-sm md:text-base text-gray-500 mt-1">
              Manage your client relationships and information
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ImportButton
              templateName="clients"
              columns={[
                "name",
                "phone",
                "email",
                "whatsapp",
                "street",
                "city",
                "state",
                "pincode",
                "category",
                "password",
                "branch",
              ]}
              onDone={fetchClients}
              onRow={(r) => {
                if (!r.name || !r.phone)
                  throw new Error("name and phone are required");
                const branch = isChairman
                  ? branches.find(
                      (b) => b.name.toLowerCase() === (r.branch || "").toLowerCase(),
                    )?._id
                  : user?.branchId;
                if (!branch) throw new Error("branch missing or not found");
                return clientAPI.createClient({
                  name: r.name,
                  phone: r.phone,
                  email: r.email || undefined,
                  whatsapp: r.whatsapp || r.phone,
                  address: {
                    street: r.street,
                    city: r.city,
                    state: r.state,
                    pincode: r.pincode,
                  },
                  category:
                    r.category === "professional" ? "professional" : "individual",
                  password: r.password || r.phone,
                  branch,
                  status: "active",
                });
              }}
            />
            <button
              onClick={handleAddClient}
              className="w-full md:w-auto inline-flex items-center justify-center px-5 py-2.5 bg-primary text-white rounded-xl hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-95 gap-2 font-medium"
            >
              <Plus className="w-5 h-5" />
              <span>Add Client</span>
            </button>
          </div>
        </div>

        {}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            title="Total Clients"
            value={stats.total}
            icon={Users}
            iconColor="text-white"
            color={"bg-primary"}
            gradient
          />

          <StatCard
            title="Active Clients"
            value={stats.active}
            icon={UserCheck}
            iconColor="text-white"
            color={"bg-secondary"}
            gradient
          />

          <StatCard
            title="Individual Clients"
            value={stats.individual}
            icon={User}
            iconColor="text-white"
            color={"bg-primary"}
            gradient
          />
          <StatCard
            title="Professional Clients"
            value={stats.professional}
            icon={User}
            iconColor="text-white"
            color={"bg-secondary"}
            gradient
          />
        </div>

        {}
        {}
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5 focus-within:text-primary transition-colors" />
            <input
              type="text"
              placeholder="Search clients..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none text-sm md:text-base shadow-sm"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 md:gap-3">
            <div className="hidden sm:block p-2.5 bg-gray-50 rounded-xl border border-gray-100">
              <Filter className="w-5 h-5 text-gray-500" />
            </div>

            <div className="grid grid-cols-2 sm:flex gap-2 flex-grow">
              {}
              {isChairman && (
                <div className="relative flex-1 sm:min-w-[200px]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsBranchDropdownOpen(!isBranchDropdownOpen);
                      setIsStatusDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between pl-4 pr-3 py-2.5 bg-white border ${isBranchDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                  >
                    <span className="truncate">
                      {selectedBranchFilter === ""
                        ? "All Branches"
                        : branches.find((b) => b._id === selectedBranchFilter)
                            ?.companyName || "All Branches"}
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
                            setSelectedBranchFilter("");
                            setIsBranchDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${selectedBranchFilter === "" ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                        >
                          All Branches
                        </button>
                        {branches.map((branch) => (
                          <button
                            key={branch._id}
                            onClick={() => {
                              setSelectedBranchFilter(branch._id);
                              setIsBranchDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${selectedBranchFilter === branch._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            <div className="font-medium">
                              {branch.companyName}
                            </div>
                            <div className="text-[10px] opacity-70 font-normal">
                              {branch.name}
                            </div>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {}
              <div className="relative flex-1 sm:min-w-[160px]">
                <button
                  type="button"
                  onClick={() => {
                    setIsStatusDropdownOpen(!isStatusDropdownOpen);
                    setIsBranchDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between pl-4 pr-3 py-2.5 bg-white border ${isStatusDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                >
                  <span className="truncate">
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
                      {["all", "active", "inactive", "lead"].map((status) => (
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
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {}
        {}
        <div className="md:hidden bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden divide-y divide-gray-100">
          {filteredClients.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No clients found
            </div>
          ) : (
            filteredClients.map((client) => (
              <div key={client._id} className="overflow-hidden">
                {}
                <div className="bg-primary px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-white text-sm">
                      {client.name}
                    </p>
                    <p className="text-xs text-white/70">{client.phone}</p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusBadgeClasses(client.status)}`}
                  >
                    {client.status}
                  </span>
                </div>
                {}
                <div className="p-4 hover:bg-gray-50 transition">
                  <div className="flex flex-wrap gap-2 mb-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getCategoryBadgeClasses(client.category)}`}
                    >
                      {client.category}
                    </span>
                    {client.branch?.name && (
                      <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                        {client.branch.name}
                      </span>
                    )}
                    {client.address.city && (
                      <span className="text-xs text-gray-500">
                        {client.address.city}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mb-2">{client.email}</p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleEditClient(client)}
                      className="p-2 text-primary hover:bg-primary/10 rounded-lg transition"
                      title="Edit Client"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() =>
                        handleDeleteClient(client._id, client.name)
                      }
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                      title="Delete Client"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {}
        <div className="hidden md:block overflow-x-auto bg-white rounded-xl shadow-sm border border-gray-100">
          <table className="min-w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Phone
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Email
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Category
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Branch
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  City
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-gray-500">
                    No clients found
                  </td>
                </tr>
              ) : (
                filteredClients.map((client) => (
                  <tr key={client._id} className="hover:bg-gray-50 transition">
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                      {client.name}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {client.phone}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {client.email}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getCategoryBadgeClasses(client.category)}`}
                      >
                        {client.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusBadgeClasses(client.status)}`}
                      >
                        {client.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {client.branch?.name || "-"}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {client.address.city}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleEditClient(client)}
                          className="p-1.5 text-primary hover:bg-primary/10 rounded-lg transition"
                          title="Edit Client"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() =>
                            handleDeleteClient(client._id, client.name)
                          }
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition"
                          title="Delete Client"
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

      {}
      {(showAddModal || showEditModal) && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-7xl max-h-[90vh] overflow-y-auto scrollbar-hide">
            <div className="p-6">
              <div className="flex justify-between items-center p-6 border-b border-gray-200">
                <h2 className="text-xl font-bold text-gray-900">
                  {selectedClient ? "Edit Client" : "Add New Client"}
                </h2>
                <button
                  onClick={() => {
                    setShowAddModal(false);
                    setShowEditModal(false);
                    setSelectedClient(null);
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
                    Basic Information
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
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
                        Email
                      </label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) =>
                          setFormData({ ...formData, email: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Password {selectedClient ? "" : "*"}
                      </label>
                      <PasswordInput
                        required={!selectedClient}
                        value={formData.password}
                        onChange={(e) =>
                          setFormData({ ...formData, password: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder={
                          selectedClient
                            ? "Leave blank to keep current password"
                            : ""
                        }
                        minLength={6}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={formData.phone}
                        onChange={(e) =>
                          setFormData({ ...formData, phone: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Alternate Mobile No
                      </label>
                      <input
                        type="tel"
                        value={formData.alternatePhone}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            alternatePhone: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Category *
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setIsFormCategoryDropdownOpen(
                              !isFormCategoryDropdownOpen,
                            );
                            setIsFormBranchDropdownOpen(false);
                            setIsFormStatusDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isFormCategoryDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                        >
                          <span className="truncate">
                            {formData.category === "individual"
                              ? "Individual"
                              : "Professional"}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isFormCategoryDropdownOpen ? "rotate-180" : ""}`}
                          />
                        </button>

                        {isFormCategoryDropdownOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() =>
                                setIsFormCategoryDropdownOpen(false)
                              }
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                              {[
                                { id: "individual", label: "Individual" },
                                { id: "professional", label: "Professional" },
                              ].map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    setFormData({
                                      ...formData,
                                      category: opt.id as
                                        "individual" | "professional",
                                    });
                                    setIsFormCategoryDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${formData.category === opt.id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {isChairman && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Branch *
                        </label>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setIsFormBranchDropdownOpen(
                                !isFormBranchDropdownOpen,
                              );
                              setIsFormCategoryDropdownOpen(false);
                              setIsFormStatusDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isFormBranchDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-lg transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                          >
                            <span className="truncate">
                              {formData.branch
                                ? branches.find(
                                    (b) => b._id === formData.branch,
                                  )?.companyName || "Select Branch"
                                : "Select Branch"}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isFormBranchDropdownOpen ? "rotate-180" : ""}`}
                            />
                          </button>

                          {isFormBranchDropdownOpen && (
                            <>
                              <div
                                className="fixed inset-0 z-[60]"
                                onClick={() =>
                                  setIsFormBranchDropdownOpen(false)
                                }
                              />
                              <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-[250px] overflow-y-auto scrollbar-hide">
                                {branches.map((branch) => (
                                  <button
                                    key={branch._id}
                                    type="button"
                                    onClick={() => {
                                      setFormData({
                                        ...formData,
                                        branch: branch._id,
                                      });
                                      setIsFormBranchDropdownOpen(false);
                                    }}
                                    className={`w-full text-left px-4 py-2 text-sm transition-colors ${formData.branch === branch._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                  >
                                    <div className="font-medium">
                                      {branch.companyName}
                                    </div>
                                    <div className="text-[10px] opacity-70">
                                      Branch ID: {branch._id.slice(-6)}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Aadhar Number
                      </label>
                      <input
                        type="text"
                        value={formData.aadharNumber}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            aadharNumber: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        PAN Number
                      </label>
                      <input
                        type="text"
                        value={formData.panNumber}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            panNumber: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        GST Number
                      </label>
                      <input
                        type="text"
                        value={formData.gstNumber}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            gstNumber: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Reference Name
                      </label>
                      <input
                        type="text"
                        value={formData.reference.name}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            reference: {
                              ...formData.reference,
                              name: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Reference Phone
                      </label>
                      <input
                        type="tel"
                        value={formData.reference.phone}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            reference: {
                              ...formData.reference,
                              phone: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Relationship
                      </label>
                      <input
                        type="text"
                        value={formData.reference.relationship}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            reference: {
                              ...formData.reference,
                              relationship: e.target.value,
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
                  <div className="gap-6">
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Street Address
                      </label>
                      <input
                        type="text"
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
                    <div className="grid grid-cols-3 gap-6 mt-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          City
                        </label>
                        <input
                          type="text"
                          value={formData.address.city}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              address: {
                                ...formData.address,
                                city: e.target.value,
                              },
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          State
                        </label>
                        <input
                          type="text"
                          value={formData.address.state}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              address: {
                                ...formData.address,
                                state: e.target.value,
                              },
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          PIN Code
                        </label>
                        <input
                          type="text"
                          value={formData.address.pincode}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              address: {
                                ...formData.address,
                                pincode: e.target.value,
                              },
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Login Credentials
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6"></div>
                </div>

                {}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Additional Information
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Status *
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setIsFormStatusDropdownOpen(
                              !isFormStatusDropdownOpen,
                            );
                            setIsFormCategoryDropdownOpen(false);
                            setIsFormBranchDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isFormStatusDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                        >
                          <span className="truncate">
                            {formData.status.charAt(0).toUpperCase() +
                              formData.status.slice(1)}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isFormStatusDropdownOpen ? "rotate-180" : ""}`}
                          />
                        </button>

                        {isFormStatusDropdownOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsFormStatusDropdownOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                              {[
                                { id: "active", label: "Active" },
                                { id: "inactive", label: "Inactive" },
                                { id: "lead", label: "Lead" },
                              ].map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    setFormData({
                                      ...formData,
                                      status: opt.id as
                                        "active" | "inactive" | "lead",
                                    });
                                    setIsFormStatusDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${formData.status === opt.id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Notes
                      </label>
                      <textarea
                        rows={3}
                        value={formData.notes}
                        onChange={(e) =>
                          setFormData({ ...formData, notes: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Additional notes about the client..."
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
                      setSelectedClient(null);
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
                    {selectedClient ? "Update Client" : "Add Client"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ClientManagement;
