import React, { useState, useEffect, useRef } from "react";
import {
  Package,
  Search,
  Camera,
  Monitor,
  Mic,
  Lightbulb,
  HardDrive,
  AlertTriangle,
  CheckCircle,
  MapPin,
  Calendar,
  Edit,
  Trash2,
  X,
  Loader2,
  CreditCard,
  Banknote,
  CircleSlash,
  IndianRupee,
  ChevronDown,
} from "lucide-react";
import StatCard from "../ui/StatCard";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../contexts/AuthContext";
import { inventoryAPI, branchAPI } from "../../services/api";
import InventoryPDFTemplate from "./InventoryPDFTemplate";

interface InventoryItem {
  _id: string;
  name: string;
  sku: string;
  category: string;
  subcategory?: string;
  brand: string;
  model?: string;
  description?: string;
  condition: string;
  location: {
    warehouse: string;
    shelf?: string;
    bin?: string;
  };
  branch: {
    _id: string;
    name: string;
    code: string;
  };
  buyingMethod: "cash" | "emi";
  emiDetails?: {
    months: number;
    downPayment: number;
    monthlyAmount: number;
  };
  quantity: number;
  minQuantity: number;
  maxQuantity?: number;
  unit: string;
  purchasePrice: number;
  sellingPrice?: number;
  supplier: {
    name: string;
    contact?: string;
    email?: string;
    phone?: string;
  };
  purchaseDate: string;
  warrantyExpiry?: string;
  status: string;
  tags?: string[];
  notes?: string;
  forBooking?: boolean;
  createdAt: string;
}

interface Branch {
  _id: string;
  name: string;
  code: string;
}

const InventoryManagement = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterBranch, setFilterBranch] = useState("all");
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(10);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [inventoryOverview, setInventoryOverview] = useState<any>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    sku: "",
    category: "Camera",
    subcategory: "",
    brand: "",
    model: "",
    description: "",
    condition: "New",
    location: {
      warehouse: "",
      shelf: "",
      bin: "",
    },
    branch: "",
    buyingMethod: "cash" as "cash" | "emi",
    emiDetails: {
      months: 0,
      downPayment: 0,
      monthlyAmount: 0,
    },
    quantity: "",
    minQuantity: "",
    maxQuantity: "",
    unit: "Piece",
    purchasePrice: "",
    sellingPrice: "",
    supplier: {
      name: "",
      contact: "",
      email: "",
      phone: "",
    },
    warrantyExpiry: "",
    status: "Active",
    tags: "",
    notes: "",
    forBooking: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [, setAllInventory] = useState<InventoryItem[]>([]);
  const printRef = useRef<HTMLDivElement | null>(null);

  const [isFilterCategoryOpen, setIsFilterCategoryOpen] = useState(false);
  const [isFilterStatusOpen, setIsFilterStatusOpen] = useState(false);
  const [isFilterBranchOpen, setIsFilterBranchOpen] = useState(false);
  const [isModalCategoryOpen, setIsModalCategoryOpen] = useState(false);
  const [isModalConditionOpen, setIsModalConditionOpen] = useState(false);
  const [isModalBranchOpen, setIsModalBranchOpen] = useState(false);
  const [isModalBuyingMethodOpen, setIsModalBuyingMethodOpen] = useState(false);
  const [isModalUnitOpen, setIsModalUnitOpen] = useState(false);
  const [isModalStatusOpen, setIsModalStatusOpen] = useState(false);
  const [selectedInventoryForPDF, setSelectedInventoryForPDF] = useState<
    InventoryItem[] | null
  >(null);

  const { addNotification } = useNotification();
  const { user } = useAuth();

  const hasAccess =
    user && ["chairman", "admin", "manager"].includes(user.role);

  const viewingBranchId =
    user && user.role !== "chairman"
      ? user.branchId
      : filterBranch && filterBranch !== "all"
        ? filterBranch
        : null;
  const printBranch = viewingBranchId
    ? branches.find((b) => b._id === viewingBranchId) || null
    : null;

  const fetchData = async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (user && user.role !== "chairman") {
        if (user.branchId) params.branch = user.branchId;
      } else {
        if (filterBranch && filterBranch !== "all")
          params.branch = filterBranch;
      }

      const reqParams = {
        ...(Object.keys(params).length ? params : {}),
        page,
        limit,
      };
      const [inventoryRes, branchesRes] = await Promise.all([
        inventoryAPI.getInventory(reqParams),
        branchAPI.getBranches(),
      ]);

      const invData = inventoryRes.data || inventoryRes;
      const docs =
        invData.docs || invData.data || invData.items || invData || [];
      const inventoryItems = Array.isArray(docs) ? docs : [];
      inventoryItems.sort((a: any, b: any) =>
        (a.name || "").localeCompare(b.name || ""),
      );
      setInventory(inventoryItems);

      setTotalPages(invData.totalPages || invData.pages || 1);

      setBranches(branchesRes.data?.data || branchesRes.data || []);

      try {
        const statsRes = await inventoryAPI.getInventoryStats();
        const statsData = statsRes.data || statsRes;
        setInventoryOverview(statsData.overview || statsData);
      } catch (err) {
        console.warn("Failed to fetch inventory stats", err);
        setInventoryOverview(null);
      }
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to fetch data",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasAccess) {
      fetchData();
    }
  }, [
    hasAccess,
    page,
    limit,
    filterBranch,
    filterCategory,
    filterStatus,
    searchTerm,
  ]);

  useEffect(() => {
    setPage(1);
  }, [filterBranch, filterCategory, filterStatus, searchTerm, limit]);

  const resetForm = () => {
    setFormData({
      name: "",
      sku: "",
      category: "Camera",
      subcategory: "",
      brand: "",
      model: "",
      description: "",
      condition: "New",
      location: {
        warehouse: "",
        shelf: "",
        bin: "",
      },
      branch: "",
      buyingMethod: "cash",
      emiDetails: {
        months: 0,
        downPayment: 0,
        monthlyAmount: 0,
      },
      quantity: "",
      minQuantity: "",
      maxQuantity: "",
      unit: "Piece",
      purchasePrice: "",
      sellingPrice: "",
      supplier: {
        name: "",
        contact: "",
        email: "",
        phone: "",
      },
      warrantyExpiry: "",
      status: "Active",
      tags: "",
      notes: "",
      forBooking: true,
    });
  };

  const handleCreateItem = () => {
    resetForm();

    if (user && user.role !== "chairman") {
      setFormData((fd) => ({ ...fd, branch: user.branchId || "" }));
    }
    setShowCreateModal(true);
  };

  const handleExportData = async () => {
    try {
      const params: any = { page: 1, limit: 100000 };
      if (user && user.role !== "chairman") {
        if (user.branchId) params.branch = user.branchId;
      } else if (filterBranch && filterBranch !== "all") {
        params.branch = filterBranch;
      }

      const res = await inventoryAPI.getInventory(params);
      const invData = res.data || res;
      const docs =
        invData.docs || invData.data || invData.items || invData || [];
      const items = Array.isArray(docs) ? docs : [];
      setAllInventory(items);
      setSelectedInventoryForPDF(items);

      console.log("[Inventory Export] items fetched:", items.length);
    } catch (err) {
      addNotification({
        type: "error",
        title: "Export Failed",
        message:
          err instanceof Error ? err.message : "Failed to fetch inventory",
      });
    }
  };

  const handleEditItem = (item: InventoryItem) => {
    setSelectedItem(item);
    setFormData({
      name: item.name,
      sku: item.sku,
      category: item.category,
      subcategory: item.subcategory || "",
      brand: item.brand,
      model: item.model || "",
      description: item.description || "",
      condition: item.condition,
      location: {
        warehouse: item.location.warehouse,
        shelf: item.location.shelf || "",
        bin: item.location.bin || "",
      },
      branch: item.branch?._id || "",
      buyingMethod: item.buyingMethod,
      emiDetails: {
        months: item.emiDetails?.months || 0,
        downPayment: item.emiDetails?.downPayment || 0,
        monthlyAmount: item.emiDetails?.monthlyAmount || 0,
      },
      quantity: item.quantity.toString(),
      minQuantity: item.minQuantity.toString(),
      maxQuantity: item.maxQuantity?.toString() || "",
      unit: item.unit,
      purchasePrice: item.purchasePrice.toString(),
      sellingPrice: item.sellingPrice?.toString() || "",
      supplier: {
        name: item.supplier.name,
        contact: item.supplier.contact || "",
        email: item.supplier.email || "",
        phone: item.supplier.phone || "",
      },
      warrantyExpiry: item.warrantyExpiry
        ? item.warrantyExpiry.split("T")[0]
        : "",
      status: item.status,
      tags: item.tags?.join(", ") || "",
      notes: item.notes || "",
      forBooking: item.forBooking !== undefined ? item.forBooking : true,
    });
    setShowEditModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const itemData = {
        name: formData.name,
        sku: formData.sku,
        category: formData.category,
        subcategory: formData.subcategory || undefined,
        brand: formData.brand,
        model: formData.model || undefined,
        description: formData.description || undefined,
        condition: formData.condition,
        location: {
          warehouse: formData.location.warehouse,
          shelf: formData.location.shelf || undefined,
          bin: formData.location.bin || undefined,
        },
        branch: formData.branch,
        buyingMethod: formData.buyingMethod,
        emiDetails:
          formData.buyingMethod === "emi"
            ? {
                months: Number(formData.emiDetails.months),
                downPayment: Number(formData.emiDetails.downPayment),
                monthlyAmount: Number(formData.emiDetails.monthlyAmount),
              }
            : undefined,
        quantity: Number(formData.quantity),
        minQuantity: Number(formData.minQuantity),
        maxQuantity: formData.maxQuantity
          ? Number(formData.maxQuantity)
          : undefined,
        unit: formData.unit,
        purchasePrice: Number(formData.purchasePrice),
        sellingPrice: formData.sellingPrice
          ? Number(formData.sellingPrice)
          : undefined,
        supplier: {
          name: formData.supplier.name,
          contact: formData.supplier.contact || undefined,
          email: formData.supplier.email || undefined,
          phone: formData.supplier.phone || undefined,
        },
        warrantyExpiry: formData.warrantyExpiry || undefined,
        status: formData.status,
        tags: formData.tags
          ? formData.tags
              .split(",")
              .map((tag) => tag.trim())
              .filter((tag) => tag)
          : undefined,
        notes: formData.notes || undefined,
        forBooking:
          typeof formData.forBooking === "boolean" ? formData.forBooking : true,
      };

      if (selectedItem) {
        await inventoryAPI.updateInventoryItem(
          selectedItem._id,
          itemData as any,
        );
        addNotification({
          type: "success",
          title: "Success",
          message: "Inventory item updated successfully",
        });
      } else {
        await inventoryAPI.createInventoryItem(itemData as any);
        addNotification({
          type: "success",
          title: "Success",
          message: "Inventory item created successfully",
        });
      }

      fetchData();
      setShowCreateModal(false);
      setShowEditModal(false);
      setSelectedItem(null);
      resetForm();
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error
            ? error.message
            : "Failed to save inventory item",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteItem = async (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to delete ${name}?`)) {
      try {
        await inventoryAPI.deleteInventoryItem(id);
        addNotification({
          type: "success",
          title: "Success",
          message: "Inventory item deleted successfully",
        });
        fetchData();
      } catch (error: unknown) {
        addNotification({
          type: "error",
          title: "Error",
          message:
            error instanceof Error
              ? error.message
              : "Failed to delete inventory item",
        });
      }
    }
  };

  const filteredInventory = inventory.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.brand.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory =
      filterCategory === "all" || item.category === filterCategory;
    const matchesStatus =
      filterStatus === "all" || item.status === filterStatus;
    const matchesBranch =
      filterBranch === "all" || item.branch?._id === filterBranch;
    return matchesSearch && matchesCategory && matchesStatus && matchesBranch;
  });

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "Camera":
        return <Camera className="w-5 h-5" />;
      case "Lens":
        return <Camera className="w-5 h-5" />;
      case "Lighting":
        return <Lightbulb className="w-5 h-5" />;
      case "Audio":
        return <Mic className="w-5 h-5" />;
      case "Tripod":
        return <Monitor className="w-5 h-5" />;
      case "Accessories":
        return <HardDrive className="w-5 h-5" />;
      case "Props":
        return <Package className="w-5 h-5" />;
      case "Software":
        return <HardDrive className="w-5 h-5" />;
      default:
        return <Package className="w-5 h-5" />;
    }
  };

  const getStockStatus = (item: InventoryItem) => {
    if (item.quantity === 0) {
      return { status: "Out of Stock", color: "text-red-600 bg-red-100" };
    } else if (item.quantity <= item.minQuantity) {
      return { status: "Low Stock", color: "text-yellow-600 bg-yellow-100" };
    } else {
      return { status: "In Stock", color: "text-green-600 bg-green-100" };
    }
  };

  if (!hasAccess) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <AlertTriangle className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Access Denied
          </h3>
          <p className="text-gray-600">
            You don't have permission to access inventory management.
          </p>
        </div>
      </div>
    );
  }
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
        {/* Header */}

        {/* Viewing badge: shows which branch is being viewed */}
        {(() => {
          const viewingBranchId =
            user && user.role !== "chairman"
              ? user.branchId
              : filterBranch && filterBranch !== "all"
                ? filterBranch
                : null;
          const viewingBranch = viewingBranchId
            ? branches.find((b) => b._id === viewingBranchId)
            : null;
          return viewingBranch ? (
            <div className="bg-blue-50 border-l-4 border-blue-500 p-3 rounded-lg">
              <div className="text-sm text-gray-700">
                Viewing:{" "}
                <span className="font-semibold text-blue-900">
                  {viewingBranch.name} ({viewingBranch.code || ""})
                </span>
              </div>
            </div>
          ) : null;
        })()}

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            title="Total Pieces"
            value={
              inventoryOverview
                ? inventoryOverview.totalQuantity ||
                  inventoryOverview.totalQty ||
                  0
                : inventory.reduce((s, it) => s + (Number(it.quantity) || 0), 0)
            }
            icon={Package}
            iconColor="text-white"
            color="bg-primary"
          />

          <StatCard
            title="In Stock"
            value={
              inventoryOverview
                ? inventoryOverview.totalItems -
                  (inventoryOverview.lowStockItems || 0) -
                  (inventoryOverview.outOfStockItems || 0)
                : inventory.filter((item) => item.quantity > item.minQuantity)
                    .length
            }
            icon={CheckCircle}
            iconColor="text-white"
            color="bg-secondary"
          />

          <StatCard
            title="Out of Stock"
            value={
              inventoryOverview
                ? inventoryOverview.outOfStockItems || 0
                : inventory.filter((item) => item.quantity === 0).length
            }
            icon={CircleSlash}
            iconColor="text-white"
            color="bg-secondary"
          />

          <StatCard
            title="Inventory Value"
            value={`₹${
              inventoryOverview
                ? Number(inventoryOverview.totalValue || 0).toLocaleString(
                    "en-IN",
                  )
                : inventory
                    .reduce(
                      (s, it) =>
                        s +
                        (Number(it.quantity) || 0) *
                          (Number(it.purchasePrice) || 0),
                      0,
                    )
                    .toLocaleString("en-IN")
            }`}
            icon={IndianRupee}
            iconColor="text-white"
            color="bg-primary"
          />
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleCreateItem}
            className="inline-flex items-center px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-700 transition-all shadow-sm hover:shadow-md font-medium"
          >
            Add Item
          </button>
          <button
            onClick={handleExportData}
            className="inline-flex items-center px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-all shadow-sm hover:shadow-md font-medium"
          >
            Export Data
          </button>
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-600">
            Page {page} of {totalPages}
          </div>
          <div className="flex space-x-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1 bg-gray-100 rounded disabled:opacity-50"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages || 1, p + 1))}
              disabled={page >= (totalPages || 1)}
              className="px-3 py-1 bg-gray-100 rounded disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>

        {/* Search and Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search inventory..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div className="relative w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsFilterCategoryOpen(!isFilterCategoryOpen)}
              className={`w-full sm:w-[180px] flex items-center justify-between px-3 py-2 bg-white border ${
                isFilterCategoryOpen
                  ? "border-blue-500 ring-2 ring-blue-500/20"
                  : "border-gray-300"
              } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
            >
              <span className="truncate">
                {filterCategory === "all" ? "All Categories" : filterCategory}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                  isFilterCategoryOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {isFilterCategoryOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setIsFilterCategoryOpen(false)}
                />
                <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-60 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterCategory("all");
                      setIsFilterCategoryOpen(false);
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 border-b border-gray-50"
                  >
                    All Categories
                  </button>
                  {[
                    "Camera",
                    "Lens",
                    "Lighting",
                    "Audio",
                    "Tripod",
                    "Accessories",
                    "Props",
                    "Software",
                    "Other",
                  ].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setFilterCategory(cat);
                        setIsFilterCategoryOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                        filterCategory === cat
                          ? "bg-blue-50 text-blue-600 font-bold"
                          : "text-gray-600 hover:bg-gray-50"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="relative w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsFilterStatusOpen(!isFilterStatusOpen)}
              className={`w-full sm:w-[180px] flex items-center justify-between px-3 py-2 bg-white border ${
                isFilterStatusOpen
                  ? "border-blue-500 ring-2 ring-blue-500/20"
                  : "border-gray-300"
              } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
            >
              <span className="truncate">
                {filterStatus === "all" ? "All Status" : filterStatus}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                  isFilterStatusOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {isFilterStatusOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setIsFilterStatusOpen(false)}
                />
                <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterStatus("all");
                      setIsFilterStatusOpen(false);
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 border-b border-gray-50"
                  >
                    All Status
                  </button>
                  {[
                    "Active",
                    "Inactive",
                    "Under Maintenance",
                    "Discontinued",
                  ].map((stat) => (
                    <button
                      key={stat}
                      type="button"
                      onClick={() => {
                        setFilterStatus(stat);
                        setIsFilterStatusOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                        filterStatus === stat
                          ? "bg-blue-50 text-blue-600 font-bold"
                          : "text-gray-600 hover:bg-gray-50"
                      }`}
                    >
                      {stat}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="relative w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsFilterBranchOpen(!isFilterBranchOpen)}
              className={`w-full sm:w-[180px] flex items-center justify-between px-3 py-2 bg-white border ${
                isFilterBranchOpen
                  ? "border-blue-500 ring-2 ring-blue-500/20"
                  : "border-gray-300"
              } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
            >
              <span className="truncate">
                {filterBranch === "all"
                  ? "All Branches"
                  : branches.find((b) => b._id === filterBranch)?.name ||
                    filterBranch}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                  isFilterBranchOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {isFilterBranchOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setIsFilterBranchOpen(false)}
                />
                <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-60 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterBranch("all");
                      setIsFilterBranchOpen(false);
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 border-b border-gray-50"
                  >
                    All Branches
                  </button>
                  {branches.map((branch) => (
                    <button
                      key={branch._id}
                      type="button"
                      onClick={() => {
                        setFilterBranch(branch._id);
                        setIsFilterBranchOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                        filterBranch === branch._id
                          ? "bg-blue-50 text-blue-600 font-bold"
                          : "text-gray-600 hover:bg-gray-50"
                      }`}
                    >
                      {branch.name} ({branch.code || ""})
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Inventory Mobile Card View */}
        <div className="md:hidden bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden divide-y divide-gray-100">
          {filteredInventory.length === 0 ? (
            <div className="text-center py-12">
              <Package className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="font-medium text-gray-900">No items found</p>
              <p className="text-sm text-gray-600">
                Add your first inventory item to get started.
              </p>
            </div>
          ) : (
            filteredInventory.map((item) => {
              const stockStatus = getStockStatus(item);
              return (
                <div key={item._id} className="overflow-hidden">
                  {/* Header */}
                  <div className="bg-primary px-4 py-3 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center flex-shrink-0">
                      {getCategoryIcon(item.category)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-white text-sm truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-white/70">
                        {item.brand} {item.model} · SKU: {item.sku}
                      </p>
                    </div>
                    <span
                      className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full flex-shrink-0 ${stockStatus.color}`}
                    >
                      {stockStatus.status}
                    </span>
                  </div>
                  {/* Body */}
                  <div className="p-4 hover:bg-gray-50 transition">
                    <div className="space-y-1 mb-3 text-xs text-gray-600">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Branch</span>
                        <span>
                          {item.branch ? `${item.branch.name}` : "No Branch"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Stock</span>
                        <span className="font-medium">
                          {item.quantity} {item.unit} (min: {item.minQuantity})
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Price</span>
                        <span className="font-medium text-gray-900">
                          ₹{Number(item.purchasePrice).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Method</span>
                        <span className="flex items-center gap-1">
                          {item.buyingMethod === "emi" ? (
                            <CreditCard className="w-3 h-3 text-blue-500" />
                          ) : (
                            <Banknote className="w-3 h-3 text-green-500" />
                          )}
                          {item.buyingMethod.toUpperCase()}
                          {item.buyingMethod === "emi" &&
                            item.emiDetails &&
                            ` · ${item.emiDetails.months}mo`}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEditItem(item)}
                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                        title="Edit"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteItem(item._id, item.name)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={async () => {
                          const newVal = !item.forBooking;
                          try {
                            const payload = {
                              ...item,
                              forBooking: newVal,
                            } as any;
                            await inventoryAPI.updateInventoryItem(
                              item._id,
                              payload,
                            );
                            addNotification({
                              type: "success",
                              title: "Updated",
                              message: `Visibility for booking set to ${newVal ? "Yes" : "No"}`,
                            });
                            fetchData();
                          } catch (err) {
                            addNotification({
                              type: "error",
                              title: "Error",
                              message: "Failed to update visibility",
                            });
                          }
                        }}
                        className={`text-xs px-3 py-1.5 rounded-lg font-medium ${item.forBooking ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-700"}`}
                      >
                        {item.forBooking ? "For Booking" : "Hidden"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Inventory Desktop Table */}
        <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-max w-full divide-y divide-gray-100">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Item Details
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Branch & Location
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Stock & Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Purchase Info
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    EMI Details
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {filteredInventory.map((item) => {
                  const stockStatus = getStockStatus(item);
                  return (
                    <tr key={item._id} className="hover:bg-gray-50 transition">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10">
                            <div className="h-10 w-10 rounded-lg bg-gray-100 flex items-center justify-center">
                              {getCategoryIcon(item.category)}
                            </div>
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900">
                              {item.name}
                            </div>
                            <div className="text-sm text-gray-500">
                              {item.brand} {item.model}
                            </div>
                            <div className="text-xs text-gray-400">
                              SKU: {item.sku}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {item.branch
                              ? `${item.branch.name} (${item.branch.code || ""})`
                              : "No Branch"}
                          </div>
                          <div className="text-sm text-gray-500">
                            <MapPin className="w-3 h-3 inline mr-1" />
                            {item.location.warehouse}
                          </div>
                          {item.location.shelf && (
                            <div className="text-xs text-gray-400">
                              Shelf: {item.location.shelf}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {item.quantity} {item.unit}
                          </div>
                          <span
                            className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${stockStatus.color}`}
                          >
                            {stockStatus.status}
                          </span>
                          <div className="text-xs text-gray-400 mt-1">
                            Min: {item.minQuantity}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            ₹
                            {Number(item.purchasePrice).toLocaleString("en-IN")}
                          </div>
                          <div className="text-sm text-gray-500">
                            {item.supplier.name}
                          </div>
                          <div className="text-xs text-gray-400">
                            <Calendar className="w-3 h-3 inline mr-1" />
                            {new Date(item.purchaseDate).toLocaleDateString(
                              "en-GB",
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div>
                          <div className="flex items-center text-sm font-medium text-gray-900">
                            {item.buyingMethod === "emi" ? (
                              <CreditCard className="w-4 h-4 mr-1 text-blue-500" />
                            ) : (
                              <Banknote className="w-4 h-4 mr-1 text-green-500" />
                            )}
                            {item.buyingMethod.toUpperCase()}
                          </div>
                          {item.buyingMethod === "emi" && item.emiDetails && (
                            <div className="text-xs text-gray-500">
                              <div>{item.emiDetails.months} months</div>
                              <div>
                                ₹
                                {Number(
                                  item.emiDetails.monthlyAmount,
                                ).toLocaleString("en-IN")}
                                /month
                              </div>
                              <div>
                                Down: ₹
                                {Number(
                                  item.emiDetails.downPayment,
                                ).toLocaleString("en-IN")}
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex space-x-2">
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => handleEditItem(item)}
                              className="text-blue-600 hover:text-blue-900"
                              title="Edit"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() =>
                                handleDeleteItem(item._id, item.name)
                              }
                              className="text-red-600 hover:text-red-900"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={async () => {
                                // optimistic toggle
                                const newVal = !item.forBooking;
                                try {
                                  const payload = {
                                    ...item,
                                    forBooking: newVal,
                                  } as any;
                                  await inventoryAPI.updateInventoryItem(
                                    item._id,
                                    payload,
                                  );
                                  addNotification({
                                    type: "success",
                                    title: "Updated",
                                    message: `Visibility for booking set to ${
                                      newVal ? "Yes" : "No"
                                    }`,
                                  });
                                  fetchData();
                                } catch (err) {
                                  addNotification({
                                    type: "error",
                                    title: "Error",
                                    message: "Failed to update visibility",
                                  });
                                }
                              }}
                              className={`text-sm px-2 py-1 rounded ${
                                item.forBooking
                                  ? "bg-green-100 text-green-700"
                                  : "bg-gray-100 text-gray-700"
                              }`}
                              title={
                                item.forBooking
                                  ? "Hide from booking picker"
                                  : "Show in booking picker"
                              }
                            >
                              {item.forBooking ? "For Booking" : "Hidden"}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {filteredInventory.length === 0 && (
          <div className="hidden md:block text-center py-12">
            <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No items found
            </h3>
            <p className="text-gray-600">
              Get started by adding your first inventory item.
            </p>
          </div>
        )}
      </div>

      {/* Hidden PDF Template for Printing — render only when selectedInventoryForPDF is set, matching ReceivePayment pattern */}
      {selectedInventoryForPDF && (
        <div style={{ display: "none" }}>
          <div ref={printRef as any}>
            <InventoryPDFTemplate
              items={selectedInventoryForPDF}
              branch={printBranch}
            />
          </div>
        </div>
      )}

      {/* Create/Edit Modal */}
      {(showCreateModal || showEditModal) && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-7xl max-h-[90vh] overflow-y-auto scrollbar-hide">
            <div className="p-6">
              <div className="flex justify-between items-center p-6 border-b border-gray-200">
                <h2 className="text-xl font-bold text-gray-900">
                  {selectedItem
                    ? "Edit Inventory Item"
                    : "Add New Inventory Item"}
                </h2>
                <button
                  onClick={() => {
                    setShowCreateModal(false);
                    setShowEditModal(false);
                    setSelectedItem(null);
                    resetForm();
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Show assigned branch when editing an existing item */}
              {selectedItem && (
                <div className="px-6 pt-4 pb-2 text-sm text-gray-700">
                  Assigned Branch:{" "}
                  <span className="font-medium text-gray-900">
                    {selectedItem.branch?.name
                      ? `${selectedItem.branch.name} (${
                          selectedItem.branch.code || ""
                        })`
                      : branches.find((b) => b._id === formData.branch)?.name
                        ? `${
                            branches.find((b) => b._id === formData.branch)
                              ?.name
                          } (${
                            branches.find((b) => b._id === formData.branch)
                              ?.code || ""
                          })`
                        : "Unassigned"}
                  </span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="p-6 space-y-6">
                {/* Basic Information */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Basic Information
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Item Name *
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
                        SKU *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.sku}
                        onChange={(e) =>
                          setFormData({ ...formData, sku: e.target.value })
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
                          onClick={() =>
                            setIsModalCategoryOpen(!isModalCategoryOpen)
                          }
                          className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${
                            isModalCategoryOpen
                              ? "border-blue-500 ring-2 ring-blue-500/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                        >
                          <span className="truncate">
                            {formData.category || "Select Category"}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                              isModalCategoryOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isModalCategoryOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsModalCategoryOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-60 overflow-y-auto">
                              {[
                                "Camera",
                                "Lens",
                                "Lighting",
                                "Audio",
                                "Tripod",
                                "Accessories",
                                "Props",
                                "Software",
                                "Other",
                              ].map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => {
                                    setFormData({ ...formData, category: cat });
                                    setIsModalCategoryOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                    formData.category === cat
                                      ? "bg-blue-50 text-blue-600 font-bold"
                                      : "text-gray-600 hover:bg-gray-50"
                                  }`}
                                >
                                  {cat}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Brand *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.brand}
                        onChange={(e) =>
                          setFormData({ ...formData, brand: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Model
                      </label>
                      <input
                        type="text"
                        value={formData.model}
                        onChange={(e) =>
                          setFormData({ ...formData, model: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Condition *
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setIsModalConditionOpen(!isModalConditionOpen)
                          }
                          className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${
                            isModalConditionOpen
                              ? "border-blue-500 ring-2 ring-blue-500/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                        >
                          <span className="truncate">
                            {formData.condition || "Select Condition"}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                              isModalConditionOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isModalConditionOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsModalConditionOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                              {[
                                "New",
                                "Like New",
                                "Excellent",
                                "Good",
                                "Fair",
                                "Poor",
                              ].map((cond) => (
                                <button
                                  key={cond}
                                  type="button"
                                  onClick={() => {
                                    setFormData({
                                      ...formData,
                                      condition: cond,
                                    });
                                    setIsModalConditionOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                    formData.condition === cond
                                      ? "bg-blue-50 text-blue-600 font-bold"
                                      : "text-gray-600 hover:bg-gray-50"
                                  }`}
                                >
                                  {cond}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Location & Branch */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Location & Branch
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Warehouse *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.location.warehouse}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            location: {
                              ...formData.location,
                              warehouse: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Shelf
                      </label>
                      <input
                        type="text"
                        value={formData.location.shelf}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            location: {
                              ...formData.location,
                              shelf: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Bin
                      </label>
                      <input
                        type="text"
                        value={formData.location.bin}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            location: {
                              ...formData.location,
                              bin: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Branch
                      </label>
                      {user && user.role === "chairman" ? (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setIsModalBranchOpen(!isModalBranchOpen)
                            }
                            className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${
                              isModalBranchOpen
                                ? "border-blue-500 ring-2 ring-blue-500/20"
                                : "border-gray-300"
                            } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                          >
                            <span className="truncate">
                              {formData.branch
                                ? branches.find(
                                    (b) => b._id === formData.branch,
                                  )?.name || "Select Branch"
                                : "Select Branch"}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                                isModalBranchOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                          {isModalBranchOpen && (
                            <>
                              <div
                                className="fixed inset-0 z-[60]"
                                onClick={() => setIsModalBranchOpen(false)}
                              />
                              <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-60 overflow-y-auto">
                                {branches.map((branch) => (
                                  <button
                                    key={branch._id}
                                    type="button"
                                    onClick={() => {
                                      setFormData({
                                        ...formData,
                                        branch: branch._id,
                                      });
                                      setIsModalBranchOpen(false);
                                    }}
                                    className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                      formData.branch === branch._id
                                        ? "bg-blue-50 text-blue-600 font-bold"
                                        : "text-gray-600 hover:bg-gray-50"
                                    }`}
                                  >
                                    {branch.name} ({branch.code || ""})
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <input
                          type="text"
                          readOnly
                          value={
                            branches.find((b) => b._id === formData.branch)
                              ?.name
                              ? `${
                                  branches.find(
                                    (b) => b._id === formData.branch,
                                  )?.name
                                } (${
                                  branches.find(
                                    (b) => b._id === formData.branch,
                                  )?.code || ""
                                })`
                              : ""
                          }
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-50"
                          placeholder="Your branch"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Purchase Information */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Purchase Information
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Buying Method *
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setIsModalBuyingMethodOpen(!isModalBuyingMethodOpen)
                          }
                          className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${
                            isModalBuyingMethodOpen
                              ? "border-blue-500 ring-2 ring-blue-500/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                        >
                          <span className="truncate capitalize">
                            {formData.buyingMethod === "emi" ? "EMI" : "Cash"}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                              isModalBuyingMethodOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isModalBuyingMethodOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsModalBuyingMethodOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                              {[
                                { id: "cash", label: "Cash" },
                                { id: "emi", label: "EMI" },
                              ].map((method) => (
                                <button
                                  key={method.id}
                                  type="button"
                                  onClick={() => {
                                    setFormData({
                                      ...formData,
                                      buyingMethod: method.id as "cash" | "emi",
                                    });
                                    setIsModalBuyingMethodOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                    formData.buyingMethod === method.id
                                      ? "bg-blue-50 text-blue-600 font-bold"
                                      : "text-gray-600 hover:bg-gray-50"
                                  }`}
                                >
                                  {method.label}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Purchase Price *
                      </label>
                      <input
                        type="text"
                        required
                        min="0"
                        step="0.01"
                        value={formData.purchasePrice}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            purchasePrice: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  {formData.buyingMethod === "emi" && (
                    <div className="mt-4">
                      <h4 className="text-md font-medium text-gray-800 mb-3">
                        EMI Details
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Number of Months *
                          </label>
                          <input
                            type="text"
                            required={formData.buyingMethod === "emi"}
                            min="1"
                            value={formData.emiDetails.months}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                emiDetails: {
                                  ...formData.emiDetails,
                                  months: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Down Payment *
                          </label>
                          <input
                            type="text"
                            required={formData.buyingMethod === "emi"}
                            min="0"
                            step="0.01"
                            value={formData.emiDetails.downPayment}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                emiDetails: {
                                  ...formData.emiDetails,
                                  downPayment: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Monthly Amount *
                          </label>
                          <input
                            type="text"
                            required={formData.buyingMethod === "emi"}
                            min="0"
                            step="0.01"
                            value={formData.emiDetails.monthlyAmount}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                emiDetails: {
                                  ...formData.emiDetails,
                                  monthlyAmount: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Stock Information */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Stock Information
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Quantity *
                      </label>
                      <input
                        type="text"
                        required
                        min="0"
                        value={formData.quantity}
                        onChange={(e) =>
                          setFormData({ ...formData, quantity: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Min Quantity *
                      </label>
                      <input
                        type="text"
                        required
                        min="0"
                        value={formData.minQuantity}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            minQuantity: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Max Quantity
                      </label>
                      <input
                        type="text"
                        min="0"
                        value={formData.maxQuantity}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            maxQuantity: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Unit *
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setIsModalUnitOpen(!isModalUnitOpen)}
                          className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${
                            isModalUnitOpen
                              ? "border-blue-500 ring-2 ring-blue-500/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                        >
                          <span className="truncate">
                            {formData.unit || "Select Unit"}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                              isModalUnitOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isModalUnitOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsModalUnitOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-60 overflow-y-auto">
                              {[
                                "Piece",
                                "Set",
                                "Box",
                                "Case",
                                "Roll",
                                "Meter",
                                "Foot",
                                "Other",
                              ].map((u) => (
                                <button
                                  key={u}
                                  type="button"
                                  onClick={() => {
                                    setFormData({ ...formData, unit: u });
                                    setIsModalUnitOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                    formData.unit === u
                                      ? "bg-blue-50 text-blue-600 font-bold"
                                      : "text-gray-600 hover:bg-gray-50"
                                  }`}
                                >
                                  {u}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Supplier Information */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Supplier Information
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Supplier Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.supplier.name}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            supplier: {
                              ...formData.supplier,
                              name: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Supplier Phone
                      </label>
                      <input
                        type="tel"
                        value={formData.supplier.phone}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            supplier: {
                              ...formData.supplier,
                              phone: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Supplier Email
                      </label>
                      <input
                        type="email"
                        value={formData.supplier.email}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            supplier: {
                              ...formData.supplier,
                              email: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Status *
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setIsModalStatusOpen(!isModalStatusOpen)
                          }
                          className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${
                            isModalStatusOpen
                              ? "border-blue-500 ring-2 ring-blue-500/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                        >
                          <span className="truncate">
                            {formData.status || "Select Status"}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                              isModalStatusOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isModalStatusOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsModalStatusOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                              {[
                                "Active",
                                "Inactive",
                                "Under Maintenance",
                                "Discontinued",
                              ].map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => {
                                    setFormData({ ...formData, status: st });
                                    setIsModalStatusOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                    formData.status === st
                                      ? "bg-blue-50 text-blue-600 font-bold"
                                      : "text-gray-600 hover:bg-gray-50"
                                  }`}
                                >
                                  {st}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Additional Information */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Additional Information
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Description
                      </label>
                      <textarea
                        rows={3}
                        value={formData.description}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            description: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Tags (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={formData.tags}
                        onChange={(e) =>
                          setFormData({ ...formData, tags: e.target.value })
                        }
                        placeholder="e.g., professional, rental, fragile"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Notes
                      </label>
                      <textarea
                        rows={2}
                        value={formData.notes}
                        onChange={(e) =>
                          setFormData({ ...formData, notes: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Booking Visibility
                      </label>
                      <div className="flex items-center">
                        <input
                          id="forBooking"
                          type="checkbox"
                          checked={!!formData.forBooking}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              forBooking: e.target.checked,
                            })
                          }
                          className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                        />
                        <label
                          htmlFor="forBooking"
                          className="ml-2 text-sm text-gray-700"
                        >
                          Available for Booking (will appear in Booking
                          equipment picker)
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Submit Buttons */}
                <div className="flex justify-end space-x-3 pt-6 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateModal(false);
                      setShowEditModal(false);
                      setSelectedItem(null);
                      resetForm();
                    }}
                    className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center"
                  >
                    {isSubmitting && (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    )}
                    {selectedItem ? "Update Item" : "Create Item"}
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

export default InventoryManagement;
