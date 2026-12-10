/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect, useRef } from "react";
import {
  Calendar,
  Plus,
  Search,
  Clock,
  Camera,
  CheckCircle,
  Edit,
  Trash2,
  Loader2,
  X,
  IndianRupee,
  ReceiptIndianRupee,
  AlertCircle,
  FileText,
  Download,
  ChevronDown,
  Filter,
} from "lucide-react";
import { useNotification } from "../../contexts/NotificationContext";
import BookingPDFTemplate from "./BookingPDFTemplate";
import { useReactToPrint } from "react-to-print";
import { useAuth } from "../../contexts/AuthContext";
import QRCode from "qrcode";
import { buildBookingPdfData } from "./bookingPdfUtils";
import { CLEAN_QR_OPTIONS } from "../../utils/cleanQr";

import {
  bookingAPI,
  clientAPI,
  staffAPI,
  inventoryAPI,
  branchAPI,
  serviceCategoryAPI,
  whatsappAPI,
} from "../../services/api";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import WhatsAppButton, {
  BookingWhatsAppMenu,
  buildBookingOptions,
} from "../whatsapp/WhatsAppButton";
import StatCard from "../ui/StatCard";
import { ACTION_BTN } from "../ui/ActionButton";

interface Booking {
  _id: string;
  bookingNumber: string;
  client: {
    _id: string;
    name: string;
    email: string;
    phone: string;
  };
  functionDetails: {
    type: string;
    startDate: string;
    endDate: string;
    date: string;
    time: {
      start: string;
      end: string;
    };
    venue: {
      name: string;
      address: string;
    };
  };
  serviceNeeded: string;
  inventorySelection: Array<{
    _id: string;
    name: string;
    type: string;
  }>;
  assignedStaff: Array<{
    _id: string;
    name: string;
    designation: string;
  }>;
  bookingBranch: {
    _id: string;
    name: string;
    code: string;
  };
  services: string[];
  pricing: {
    subtotal?: number;
    gstAmount?: number;
    totalAmount: number;
    advanceAmount: number;
    remainingAmount?: number;
    totalReceived?: number;
    balanceAmount?: number;
    gstRate?: number;
    gstIncluded?: boolean;
    discountAmount?: number;
    manualTotal?: boolean;
    applyGST?: boolean;
  };
  status:
    | "pending"
    | "confirmed"
    | "in_progress"
    | "completed"
    | "cancelled"
    | "enquiry";
  createdAt: string;
}

interface Client {
  _id: string;
  name: string;
  email: string;
  phone: string;
}

// Monthly staff are paid a fixed salary; only per-day / per-task staff get a
// paying amount entered per booking service.
const needsBookingPay = (st?: { staffType?: string } | null) =>
  !!st && String(st.staffType || "monthly").toLowerCase() !== "monthly";

interface Staff {
  _id: string;
  name: string;
  designation: string;
  employeeId: string;
  isActive?: boolean;
  staffType?: string;
}

interface InventoryItem {
  _id: string;
  name: string;
  category: string;
  quantity: number;
}

interface Branch {
  _id: string;
  name: string;
  code: string;
}

const BookingManagement = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterBranch, setFilterBranch] = useState("all");
  const [filterClient, setFilterClient] = useState("all");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);

  type PaginatedInventory = { docs: InventoryItem[]; [key: string]: any };
  const [inventory, setInventory] = useState<
    InventoryItem[] | PaginatedInventory
  >([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [professionalClients, setProfessionalClients] = useState<Client[]>([]);
  const [inventoryCategories, setInventoryCategories] = useState<string[]>([]);
  const [inventoryCategoryFilters, setInventoryCategoryFilters] = useState<{
    [key: number]: string;
  }>({});
  const [cachedInventoryByCategory, setCachedInventoryByCategory] = useState<{
    [category: string]: InventoryItem[];
  }>({});
  const [staffDropdownStates, setStaffDropdownStates] = useState<{
    [key: number]: boolean;
  }>({});
  const [equipDropdownStates, setEquipDropdownStates] = useState<{
    [key: number]: boolean;
  }>({});

  const [showStaffOutsourceModal, setShowStaffOutsourceModal] = useState(false);
  const [staffModalIndex, setStaffModalIndex] = useState<number | null>(null);
  const [staffModalClient, setStaffModalClient] = useState<any | null>(null);
  const [staffModalName, setStaffModalName] = useState("");
  const [staffModalPhone, setStaffModalPhone] = useState("");
  const [staffModalAmount, setStaffModalAmount] = useState<number | undefined>(
    undefined,
  );

  const [showEquipOutsourceModal, setShowEquipOutsourceModal] = useState(false);
  const [equipModalIndex, setEquipModalIndex] = useState<number | null>(null);
  const [equipModalData, setEquipModalData] = useState<any | null>(null);

  const [expandedOutsourceItems, setExpandedOutsourceItems] = useState<
    Record<string, boolean>
  >({});

  const setOutsourceStaffAndForm = (index: number, nextList: any[]) => {
    setFormData((prev: any) => {
      const ss = [...(prev.servicesSchedule || [])];
      ss[index] = { ...(ss[index] || {}), outsourceStaff: nextList };
      return { ...prev, servicesSchedule: ss };
    });
  };

  const setOutsourceEquipmentAndForm = (index: number, nextList: any[]) => {
    setFormData((prev: any) => {
      const ss = [...(prev.servicesSchedule || [])];
      ss[index] = { ...(ss[index] || {}), outsourceEquipment: nextList };
      return { ...prev, servicesSchedule: ss };
    });
  };
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [showPDFModal, setShowPDFModal] = useState(false);
  const [pdfBookingData, setPdfBookingData] = useState<any>(null);
  const pdfRef = useRef<HTMLDivElement>(null);

  // Off-screen rendering for direct WhatsApp send (no modal)
  const waPdfRef = useRef<HTMLDivElement>(null);
  const [waPdfData, setWaPdfData] = useState<any>(null);
  const waPdfCallbackRef = useRef<{
    resolve: (blob: Blob) => void;
    reject: (err: Error) => void;
  } | null>(null);

  const [showGstExportModal, setShowGstExportModal] = useState(false);
  const [gstExportMonth, setGstExportMonth] = useState(new Date().getMonth());
  const [gstExportYear, setGstExportYear] = useState(new Date().getFullYear());
  const [gstExportLoading, setGstExportLoading] = useState(false);

  const [isFilterBranchDropdownOpen, setIsFilterBranchDropdownOpen] =
    useState(false);
  const [isFilterClientDropdownOpen, setIsFilterClientDropdownOpen] =
    useState(false);
  const [isFilterStatusDropdownOpen, setIsFilterStatusDropdownOpen] =
    useState(false);
  const [isFormClientDropdownOpen, setIsFormClientDropdownOpen] =
    useState(false);
  const [isFormBranchDropdownOpen, setIsFormBranchDropdownOpen] =
    useState(false);
  const [isFormStatusDropdownOpen, setIsFormStatusDropdownOpen] =
    useState(false);
  const [formServiceDropdownStates, setFormServiceDropdownStates] = useState<{
    [key: number]: boolean;
  }>({});
  const [formTypeDropdownStates, setFormTypeDropdownStates] = useState<{
    [key: number]: boolean;
  }>({});
  const [rentingFromDropdownStates, setRentingFromDropdownStates] = useState<{
    [key: string]: boolean;
  }>({});
  const [isEquipModalRentingFromOpen, setIsEquipModalRentingFromOpen] =
    useState(false);

  const [formData, setFormData] = useState({
    clientId: "",

    servicesSchedule: [
      {
        serviceCategoryId: "",
        serviceType: [] as string[],
        serviceName: "",
        event: "",
        date: "",
        startTime: "",
        endTime: "",
        venueName: "",
        venueAddress: "",
        assignedStaff: [] as string[],
        staffPayments: [] as any[],
        inventorySelection: [] as string[],
        staffOutsource: false,
        equipOutsource: false,
        outsourceStaff: [] as any[],
        outsourceEquipment: [] as any[],
        quantity: 1,
        price: undefined,
        amount: undefined,
      },
    ] as Array<{
      serviceName?: string;
      serviceCategoryId?: string;
      serviceType?: string[];
      event?: string;
      date: string;
      startTime: string;
      endTime: string;
      venueName?: string;
      venueAddress?: string;
      assignedStaff: string[];
      staffPayments?: any[];
      inventorySelection: string[];
      staffOutsource: boolean;
      equipOutsource: boolean;
      outsourceStaff: any[];
      outsourceEquipment: any[];
      quantity?: number;
      price?: number;
      amount?: number;
    }>,
    functionType: "",
    venueName: "",
    venueAddress: "",
    serviceNeeded: "",
    inventorySelection: [] as string[],
    assignedStaff: [] as string[],
    bookingBranch: "",
    services: [] as any[],
    totalAmount: 0,
    finalAmount: 0,
    applyGST: false,
    gstIncluded: true,
    gstRate: 18,
    gstAmount: 0,
    discountAmount: 0,
    manualTotal: false,
    manualFinal: false,
    advanceAmount: 0,
    status: "enquiry",
    notes: "",
    event: "",
    videoOutput: "",
    photoOutput: "",
    rawOutput: "",
    audioOutput: "",
    videoOutputEnabled: false,
    photoOutputEnabled: false,
    rawOutputEnabled: false,
    audioOutputEnabled: false,
  });
  const [submitting, setSubmitting] = useState(false);

  const { addNotification } = useNotification();

  const { user } = useAuth();

  useEffect(() => {
    const loadStaffForBranch = async () => {
      try {
        const branchId = formData.bookingBranch;
        let staffRes;
        if (branchId && branchId !== "all") {
          console.log(
            "📡 BookingManagement: loading staff for branch:",
            branchId,
          );
          staffRes = await staffAPI.getStaff({ branch: branchId });
        } else {
          console.log("📡 BookingManagement: loading all staff");
          staffRes = await staffAPI.getStaff();
        }

        const staffData = Array.isArray(staffRes?.data)
          ? staffRes.data
          : staffRes?.data?.data || staffRes?.data || [];

        if (Array.isArray(staffData)) {
          staffData.sort((a: any, b: any) =>
            (a.name || "").localeCompare(b.name || ""),
          );
        }

        console.log(
          "📦 BookingManagement: staff loaded for dropdown, count=",
          staffData.length,
        );
        setStaff(Array.isArray(staffData) ? staffData : []);
      } catch (err) {
        console.error("Failed to load staff for selected branch", err);
      }
    };

    if (user) loadStaffForBranch();
  }, [formData.bookingBranch, user]);

  useEffect(() => {
    try {
      if (user?.role === "chairman") {
        setFilterBranch("all");
      } else if (user?.branchId) {
        setFilterBranch(user.branchId);

        setFormData((prev) => ({
          ...prev,
          bookingBranch: prev.bookingBranch || user.branchId || "",
        }));
      }
    } catch {
      // intentionally empty
    }
  }, [user]);
  const fetchData = async () => {
    try {
      setLoading(true);
      let bookingsRes;
      if (user?.role === "staff") {
        console.log("🔍 Fetching bookings for staff user:", user);
        console.log("📱 Staff user ID:", user.id);
        bookingsRes = await bookingAPI.getBookingsForStaff(user.id);
        console.log("📊 Staff bookings response:", bookingsRes);
      } else {
        bookingsRes = await bookingAPI.getBookings({ limit: 10000 });
      }
      const [clientsRes, staffRes, branchesRes] = await Promise.all([
        clientAPI.getClients(),
        staffAPI.getStaff(),
        branchAPI.getBranches(),
      ]);

      console.log("📦 Staff response in BookingManagement:", staffRes);

      let inventoryRes: any = { data: { data: [] } };
      try {
        inventoryRes = await inventoryAPI.getInventory({ limit: 10000 });
        console.log("✅ Inventory fetched successfully");
      } catch (error) {
        console.log(
          "⚠️ Could not fetch inventory (might be permission issue):",
          error,
        );

        inventoryRes = { data: { data: [] } };
      }
      setBookings(
        Array.isArray(bookingsRes.data)
          ? bookingsRes.data
          : bookingsRes.data.data || [],
      );
      const allClients = Array.isArray(clientsRes.data)
        ? clientsRes.data
        : clientsRes.data.data || [];

      allClients.sort((a: any, b: any) =>
        (a.name || "").localeCompare(b.name || ""),
      );
      setClients(allClients);

      setProfessionalClients(
        allClients.filter(
          (client: any) =>
            client.category && client.category.toLowerCase() === "professional",
        ),
      );
      const fetchedStaff = Array.isArray(staffRes.data)
        ? staffRes.data
        : staffRes.data.data || [];
      fetchedStaff.sort((a: any, b: any) =>
        (a.name || "").localeCompare(b.name || ""),
      );
      setStaff(fetchedStaff);

      let fetchedInventory = Array.isArray(inventoryRes.data.data?.docs)
        ? inventoryRes.data.data.docs
        : Array.isArray(inventoryRes.data.data)
          ? inventoryRes.data.data
          : Array.isArray(inventoryRes.data)
            ? inventoryRes.data
            : [];
      if (
        !Array.isArray(fetchedInventory) &&
        inventoryRes.data?.docs &&
        Array.isArray(inventoryRes.data.docs)
      ) {
        fetchedInventory = inventoryRes.data.docs;
      }

      if (Array.isArray(fetchedInventory)) {
        fetchedInventory.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
      }
      setInventory(fetchedInventory);

      const fetchedBranches = Array.isArray(branchesRes.data)
        ? branchesRes.data
        : branchesRes.data.data || [];
      if (Array.isArray(fetchedBranches)) {
        fetchedBranches.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
      }
      setBranches(fetchedBranches);

      try {
        const statsRes: any = await inventoryAPI.getInventoryStats();
        const statsData = statsRes.data || statsRes;
        const catBreakdown =
          statsData?.data?.categoryBreakdown ||
          statsData?.categoryBreakdown ||
          [];
        const cats = Array.isArray(catBreakdown)
          ? catBreakdown.map((c: any) => c._id).filter(Boolean)
          : [];

        cats.sort((a: string, b: string) =>
          String(a).toLowerCase().localeCompare(String(b).toLowerCase()),
        );
        setInventoryCategories(cats);
      } catch (err) {
        console.warn("Could not fetch inventory categories", err);
        setInventoryCategories([]);
      }

      try {
        const catsRes: any = await serviceCategoryAPI.getCategories();
        const resolvedCats = (catsRes && (catsRes.data || catsRes)) || [];
        const catsArray = Array.isArray(resolvedCats)
          ? resolvedCats
          : resolvedCats?.data || [];
        catsArray.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
        setCategories(catsArray);
      } catch (err) {
        console.warn("Could not load service categories", err);
        setCategories([]);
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
    fetchData();
    const onCats = () => {
      (async () => {
        try {
          const catsRes: any = await serviceCategoryAPI.getCategories();
          const resolvedCats = (catsRes && (catsRes.data || catsRes)) || [];
          const catsArray = Array.isArray(resolvedCats)
            ? resolvedCats
            : resolvedCats?.data || [];
          catsArray.sort((a: any, b: any) =>
            (a.name || "").localeCompare(b.name || ""),
          );
          setCategories(catsArray);
        } catch (e) {
          console.warn("Could not refresh categories", e);
        }
      })();
    };
    const onPaymentUpdate = () => {
      fetchData();
    };
    window.addEventListener(
      "serviceCategoriesUpdated",
      onCats as EventListener,
    );
    window.addEventListener(
      "payment:updated",
      onPaymentUpdate as EventListener,
    );
    return () => {
      window.removeEventListener(
        "serviceCategoriesUpdated",
        onCats as EventListener,
      );
      window.removeEventListener(
        "payment:updated",
        onPaymentUpdate as EventListener,
      );
    };
    // fetchData is defined outside this effect and is stable; omitting it is intentional
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetForm = () => {
    setFormData({
      clientId: "",

      servicesSchedule: [
        {
          serviceCategoryId: "",
          serviceType: [] as string[],
          event: "",
          date: new Date().toISOString().split("T")[0],
          startTime: "",
          endTime: "",
          venueName: "",
          venueAddress: "",
          assignedStaff: [],
          inventorySelection: [],
          staffOutsource: false,
          equipOutsource: false,
          outsourceStaff: [],
          outsourceEquipment: [],
          quantity: 1,
          price: undefined,
          amount: undefined,
        },
      ],
      functionType: "",
      venueName: "",
      venueAddress: "",
      serviceNeeded: "",
      inventorySelection: [],
      assignedStaff: [],
      bookingBranch: user?.branchId || "",
      services: [],
      totalAmount: 0,
      finalAmount: 0,
      applyGST: false,
      gstIncluded: true,
      gstRate: 18,
      gstAmount: 0,
      discountAmount: 0,
      manualTotal: false,
      manualFinal: false,
      advanceAmount: 0,
      status: "enquiry",
      notes: "",
      event: "",
      videoOutput: "",
      photoOutput: "",
      rawOutput: "",
      audioOutput: "",
      videoOutputEnabled: false,
      photoOutputEnabled: false,
      rawOutputEnabled: false,
      audioOutputEnabled: false,
    });
  };

  const getRemainingAmount = (b: Booking | null | undefined) => {
    if (!b || !b.pricing) return 0;
    const p: any = b.pricing as any;

    if (p.remainingAmount != null) return p.remainingAmount;

    if (typeof p.totalAmount === "number")
      return p.totalAmount - (p.advanceAmount || 0);

    if (p.balanceAmount != null) return p.balanceAmount;
    return 0;
  };

  const computeSubtotalFromForm = (fd = formData) =>
    (fd.servicesSchedule || []).reduce((sum: number, s: any) => {
      const amount = Number(s.amount);
      if (!isNaN(amount) && amount > 0) return sum + amount;

      const price = Number(s.price) || 0;
      const qty = Number(s.quantity) || 1;
      return sum + price * qty;
    }, 0);

  const handleAddBooking = () => {
    resetForm();
    setShowAddModal(true);
  };

  useEffect(() => {
    try {
      const subtotal = computeSubtotalFromForm();
      const gstRate = formData.gstRate ?? 18;
      const apply = !!formData.applyGST;

      const computedGst = apply
        ? Number((subtotal * (gstRate / 100)).toFixed(2))
        : 0;

      setFormData((prev) => {
        const shouldUpdateTotal =
          !prev.manualTotal ||
          !prev.totalAmount ||
          Number(prev.totalAmount) <= 0;
        const baseTotal = shouldUpdateTotal
          ? subtotal
          : Number(prev.totalAmount || 0);
        const shouldUpdateFinal = !prev.manualFinal;
        const finalDefault = Number(
          (
            baseTotal +
            (apply && !prev.gstIncluded
              ? computedGst
              : prev.gstIncluded
                ? 0
                : computedGst) -
            (prev.discountAmount || 0) -
            (prev.advanceAmount || 0)
          ).toFixed(2),
        );
        return {
          ...prev,
          gstAmount: computedGst,
          totalAmount: shouldUpdateTotal
            ? Number(subtotal.toFixed(2))
            : prev.totalAmount,
          finalAmount: shouldUpdateFinal ? finalDefault : prev.finalAmount,
        };
      });
    } catch {
      // intentionally empty
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    formData.servicesSchedule,
    formData.gstRate,
    formData.gstIncluded,
    formData.applyGST,
    formData.discountAmount,
  ]);

  const handleEditBooking = async (booking: Booking) => {
    setSelectedBooking(booking);
    let scheduleEntries: any[] = [];
    const b: any = booking as any;
    if (
      Array.isArray(b.functionDetailsList) &&
      b.functionDetailsList.length > 0
    ) {
      const hasSingleFunctionEntry = b.functionDetailsList.length === 1;
      scheduleEntries = b.functionDetailsList.map((fd: any, i: number) => {
        const svc = Array.isArray(b.services) ? b.services[i] : null;
        return {
          serviceName:
            svc?.service ||
            svc?.serviceName ||
            fd.type ||
            b.serviceNeeded ||
            "",
          date: fd.date
            ? typeof fd.date === "string"
              ? fd.date.split("T")[0]
              : new Date(fd.date).toISOString().split("T")[0]
            : b.functionDetails?.date
              ? b.functionDetails.date.split("T")[0]
              : "",
          startTime:
            (fd.time && fd.time.start) ||
            (hasSingleFunctionEntry
              ? b.functionDetails?.time?.start || ""
              : ""),
          endTime:
            (fd.time && fd.time.end) ||
            (hasSingleFunctionEntry ? b.functionDetails?.time?.end || "" : ""),
          venueName:
            (fd.venue && fd.venue.name) ||
            (hasSingleFunctionEntry
              ? b.functionDetails?.venue?.name || ""
              : ""),
          venueAddress:
            (fd.venue && fd.venue.address) ||
            (hasSingleFunctionEntry
              ? b.functionDetails?.venue?.address || ""
              : "") ||
            "",
          assignedStaff:
            Array.isArray(fd.assignedStaff) && fd.assignedStaff.length
              ? fd.assignedStaff.map((s: any) => (s._id ? s._id : s))
              : b.assignedStaff?.map((s: any) => s._id) || [],
          inventorySelection:
            Array.isArray(fd.inventorySelection) && fd.inventorySelection.length
              ? fd.inventorySelection.map((it: any) => (it._id ? it._id : it))
              : b.inventorySelection?.map((i: any) => i._id) || [],
          quantity: svc?.quantity ?? svc?.qty ?? 1,
          price: svc?.rate ?? svc?.price ?? 0,
          amount:
            svc?.amount ??
            svc?.total ??
            (svc?.quantity ?? svc?.qty ?? 1) * (svc?.rate ?? svc?.price ?? 0),
          serviceCategoryId:
            svc?.serviceCategory || svc?.serviceCategoryId || "",
          serviceType: svc?.serviceType || svc?.type || [],

          event: fd.event || svc?.event || svc?.eventName || b.event || "",
        };
      });
    } else if (Array.isArray(booking.services) && booking.services.length > 0) {
      scheduleEntries = b.services.map((svc: any) => ({
        serviceName:
          svc.service ||
          svc.serviceName ||
          b.serviceNeeded ||
          b.functionDetails?.type ||
          "",
        date: b.functionDetails?.date
          ? b.functionDetails.date.split("T")[0]
          : "",
        startTime: b.functionDetails?.time?.start || "",
        endTime: b.functionDetails?.time?.end || "",
        venueName: b.functionDetails?.venue?.name || "",
        venueAddress: b.functionDetails?.venue?.address || "",
        assignedStaff: b.assignedStaff?.map((s: any) => s._id) || [],
        inventorySelection: b.inventorySelection?.map((i: any) => i._id) || [],
        quantity: svc.quantity ?? svc.qty ?? 1,
        price: svc.rate ?? svc.price ?? 0,
        amount:
          svc.amount ??
          svc.total ??
          (svc.quantity ?? svc.qty ?? 1) * (svc.rate ?? svc.price ?? 0),
        serviceCategoryId: svc.serviceCategory || svc.serviceCategoryId || "",
        serviceType: svc.serviceType || svc.type || [],

        event: svc.event || svc.eventName || b.event || "",
      }));
    } else {
      scheduleEntries = [
        {
          serviceName: b.serviceNeeded || b.functionDetails?.type || "",

          event:
            b.event ||
            (b.functionDetails && (b.functionDetails.event || "")) ||
            "",
          date: b.functionDetails?.date
            ? b.functionDetails.date.split("T")[0]
            : "",
          startTime: b.functionDetails?.time?.start || "",
          endTime: b.functionDetails?.time?.end || "",
          venueName: b.functionDetails?.venue?.name || "",
          venueAddress: b.functionDetails?.venue?.address || "",
          assignedStaff: b.assignedStaff?.map((s: any) => s._id) || [],
          inventorySelection:
            b.inventorySelection?.map((i: any) => i._id) || [],
          quantity: 1,
          price: 0,
          amount: 0,
          serviceCategoryId: "",
          serviceType: [],
        },
      ];
    }

    try {
      const initialFilters: { [key: number]: string } = {};
      const initialCache: { [key: string]: any[] } = {};
      const branchId =
        (booking as any).branch?._id ||
        booking.bookingBranch?._id ||
        (user && user.branchId) ||
        undefined;

      const invObjects = Array.isArray(booking.inventorySelection)
        ? booking.inventorySelection
        : [];
      for (let i = 0; i < scheduleEntries.length; i++) {
        const entry = scheduleEntries[i];
        const ids = entry.inventorySelection || [];
        if (ids && ids.length) {
          let foundCat: string | null = null;
          for (const id of ids) {
            const found = invObjects.find(
              (it: any) => String(it._id || it) === String(id),
            );
            if (found && ((found as any).category || (found as any).type)) {
              foundCat = (found as any).category || (found as any).type || null;
              break;
            }
          }
          if (foundCat) {
            initialFilters[i] = foundCat;
            if (!cachedInventoryByCategory[foundCat]) {
              try {
                const params: any = { category: foundCat };
                if (branchId) params.branch = branchId;
                const res: any = await inventoryAPI.getInventory(params);
                const invData = res.data || res;
                const docs =
                  invData.docs ||
                  invData.data ||
                  invData.items ||
                  invData ||
                  [];
                const sortedDocs = Array.isArray(docs) ? docs : [];
                sortedDocs.sort((a: any, b: any) =>
                  (a.name || "").localeCompare(b.name || ""),
                );
                initialCache[foundCat] = sortedDocs;
              } catch (err) {
                console.warn(
                  "Failed to prefetch inventory for category",
                  foundCat,
                  err,
                );
              }
            }
          }
        }
      }
      if (Object.keys(initialFilters).length)
        setInventoryCategoryFilters((prev) => ({ ...prev, ...initialFilters }));
      if (Object.keys(initialCache).length)
        setCachedInventoryByCategory((prev) => ({ ...prev, ...initialCache }));
    } catch (err) {
      console.warn(
        "Error preparing edit prefill for inventory categories",
        err,
      );
    }

    setFormData({
      clientId: booking.client._id,
      servicesSchedule: scheduleEntries.map((s, i) => {
        const fd = Array.isArray((booking as any).functionDetailsList)
          ? (booking as any).functionDetailsList[i]
          : null;

        const entryOutsourceStaff =
          fd && Array.isArray(fd.outsourceStaff)
            ? fd.outsourceStaff.map((item: any) => ({
                ...item,
                personId:
                  (typeof item?.personId === "object" && item?.personId?._id
                    ? item.personId._id
                    : item?.personId) || "",
                name: item?.name || item?.personId?.name || "",
                phone: item?.phone || item?.personId?.phone || "",
              }))
            : [];

        const entryOutsourceEquip =
          fd && Array.isArray(fd.outsourceEquipment)
            ? fd.outsourceEquipment.map((item: any) => ({
                ...item,
                rentingFromPersonId:
                  (typeof item?.rentingFromPersonId === "object" &&
                  item?.rentingFromPersonId?._id
                    ? item.rentingFromPersonId._id
                    : item?.rentingFromPersonId) || "",
                rentingFromPersonName:
                  item?.rentingFromPersonName ||
                  item?.rentingFromPersonId?.name ||
                  "",
                rentingFromPersonPhone:
                  item?.rentingFromPersonPhone ||
                  item?.rentingFromPersonId?.phone ||
                  "",
              }))
            : [];

        return {
          ...s,
          serviceCategoryId: s.serviceCategoryId || s.serviceCategory || "",
          serviceType: s.serviceType || s.type || "",
          staffPayments:
            fd && Array.isArray(fd.staffPayments)
              ? fd.staffPayments.map((p: any) => ({
                  staff: String(p?.staff?._id || p?.staff || ""),
                  name: p?.name || "",
                  amount: p?.amount ?? 0,
                }))
              : [],
          staffOutsource: entryOutsourceStaff.length > 0,
          equipOutsource: entryOutsourceEquip.length > 0,
          outsourceStaff: entryOutsourceStaff,
          outsourceEquipment: entryOutsourceEquip,
        };
      }),
      functionType: booking.functionDetails.type || "",
      venueName: booking.functionDetails.venue?.name || "",
      venueAddress: booking.functionDetails.venue?.address || "",
      serviceNeeded: booking.serviceNeeded || "",
      inventorySelection:
        booking.inventorySelection?.map((item) => item._id) || [],
      assignedStaff: booking.assignedStaff?.map((staff) => staff._id) || [],
      bookingBranch:
        (booking as any).branch?._id || booking.bookingBranch?._id || "",
      services: booking.services || [],
      totalAmount: booking.pricing.totalAmount,
      finalAmount: booking.pricing.totalAmount,
      applyGST:
        (booking.pricing as any)?.applyGST ??
        !!((booking.pricing && (booking.pricing as any).gstAmount) || false),
      gstIncluded: (booking.pricing as any)?.gstIncluded ?? true,
      gstRate: (booking.pricing as any)?.gstRate || 18,
      gstAmount: (booking.pricing as any)?.gstAmount ?? 0,
      discountAmount: (booking.pricing as any)?.discountAmount ?? 0,
      manualTotal: !!(booking.pricing as any)?.manualTotal || false,
      manualFinal: !!(booking.pricing as any)?.manualTotal || false,
      advanceAmount: booking.pricing.advanceAmount,
      status: booking.status || "enquiry",
      notes: (booking as any).notes || "",
      event: (booking as any).event || "",
      videoOutput: (booking as any).videoOutput || "",
      photoOutput: (booking as any).photoOutput || "",
      rawOutput: (booking as any).rawOutput || "",
      audioOutput: (booking as any).audioOutput || "",
      videoOutputEnabled:
        (booking as any).videoOutputEnabled ?? !!(booking as any).videoOutput,
      photoOutputEnabled:
        (booking as any).photoOutputEnabled ?? !!(booking as any).photoOutput,
      rawOutputEnabled:
        (booking as any).rawOutputEnabled ?? !!(booking as any).rawOutput,
      audioOutputEnabled:
        (booking as any).audioOutputEnabled ?? !!(booking as any).audioOutput,
    });

    setShowEditModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const scheduleList =
        formData.servicesSchedule && formData.servicesSchedule.length > 0
          ? formData.servicesSchedule
          : [
              {
                serviceCategoryId: "",
                serviceType: [] as string[],
                date: new Date().toISOString(),
                startTime: "",
                endTime: "",
                venueName: formData.venueName,
                venueAddress: formData.venueAddress,
                assignedStaff: formData.assignedStaff || [],
                inventorySelection: formData.inventorySelection || [],
                quantity: 1,
                price: undefined,
                amount: undefined,
              },
            ];

      const subtotal = computeSubtotalFromForm({
        servicesSchedule: scheduleList,
      } as any);

      const allowTopLevelVenueFallback =
        Array.isArray(scheduleList) && scheduleList.length === 1;

      const functionDetailsList = scheduleList.map((s: any) => {
        const rawDate =
          s.date && String(s.date).trim() !== ""
            ? new Date(s.date)
            : new Date();
        const validDate = isNaN(rawDate.getTime()) ? new Date() : rawDate;
        const dateISO = validDate.toISOString();

        const startDateISO =
          s.date &&
          s.startTime &&
          !isNaN(new Date(`${s.date}T${s.startTime}`).getTime())
            ? new Date(`${s.date}T${s.startTime}`).toISOString()
            : null;

        const endDateISO =
          s.date &&
          s.endTime &&
          !isNaN(new Date(`${s.date}T${s.endTime}`).getTime())
            ? new Date(`${s.date}T${s.endTime}`).toISOString()
            : null;

        return {
          type:
            formData.functionType ||
            categories.find((c: any) => c._id === s.serviceCategoryId)?.name ||
            s.serviceName ||
            formData.serviceNeeded ||
            "General Service",
          date: dateISO,
          startDate: startDateISO,
          endDate: endDateISO,
          time: {
            start: s.startTime || "",
            end: s.endTime || "",
          },
          venue: {
            name:
              s.venueName ||
              (allowTopLevelVenueFallback ? formData.venueName || "" : ""),
            address:
              s.venueAddress ||
              (allowTopLevelVenueFallback ? formData.venueAddress || "" : ""),
          },
          event: s.event || formData.event || "",
          service:
            (s as any).serviceName ||
            categories.find((c: any) => c._id === s.serviceCategoryId)?.name ||
            formData.serviceNeeded ||
            "",
          serviceType: Array.isArray(s.serviceType)
            ? s.serviceType
            : s.serviceType
              ? [s.serviceType]
              : [],
          serviceCategory: s.serviceCategoryId || s.serviceCategory || "",
          quantity: s.quantity ?? 1,
          rate: s.price ?? s.rate ?? 0,
          amount: s.amount ?? (s.quantity ?? 1) * (s.price ?? s.rate ?? 0),
          outsourceStaff: s.staffOutsource
            ? (s.outsourceStaff || []).map((o: any) => ({
                personId: o.clientId || o.personId || o._id || o.client || null,
                name: o.name || o.displayName || "",
                phone: o.phone || "",
                rentingAmount: Number(o.rentingAmount || o.amount || 0) || 0,
              }))
            : [],
          outsourceEquipment: s.equipOutsource
            ? s.outsourceEquipment || []
            : [],
          assignedStaff: !s.staffOutsource
            ? Array.isArray(s.assignedStaff)
              ? s.assignedStaff
              : []
            : [],
          staffPayments: !s.staffOutsource
            ? (Array.isArray(s.assignedStaff) ? s.assignedStaff : [])
                .filter((sid: string) =>
                  needsBookingPay(staff.find((x) => x._id === sid)),
                )
                .map((sid: string) => {
                  const p = (s.staffPayments || []).find(
                    (x: any) => x.staff === sid,
                  );
                  return {
                    staff: sid,
                    name:
                      p?.name || staff.find((x) => x._id === sid)?.name || "",
                    amount: Number(p?.amount) || 0,
                  };
                })
            : [],
          inventorySelection: !s.equipOutsource
            ? Array.isArray(s.inventorySelection)
              ? s.inventorySelection
              : []
            : [],
        };
      });

      const missingPay = (scheduleList || []).find(
        (s: any) =>
          !s.staffOutsource &&
          (Array.isArray(s.assignedStaff) ? s.assignedStaff : []).some(
            (sid: string) => {
              if (!needsBookingPay(staff.find((x) => x._id === sid)))
                return false;
              const p = (s.staffPayments || []).find(
                (x: any) => x.staff === sid,
              );
              return p === undefined || p.amount === "" || p.amount == null;
            },
          ),
      );
      if (missingPay) {
        addNotification({
          type: "error",
          title: "Paying amount required",
          message: `Enter a paying amount (0 is allowed) for every staff member selected on "${missingPay.serviceName || "the service"}".`,
        });
        return;
      }

      const invalidEntry = (scheduleList || []).find(
        (s: any) =>
          s.serviceCategoryId &&
          !(Array.isArray(s.serviceType) && s.serviceType.length > 0),
      );
      if (invalidEntry) {
        addNotification({
          type: "error",
          title: "Validation",
          message:
            "If you select a Service, please also select at least one Type.",
        });
        setSubmitting(false);
        return;
      }

      const servicesFromSchedule = scheduleList.map((s: any) => {
        return {
          service: (s as any).serviceName || "General Service",
          serviceType:
            Array.isArray(s.serviceType) && s.serviceType.length > 0
              ? s.serviceType
              : [],
          serviceCategory: s.serviceCategoryId || "",
          event: s.event || formData.event || "",
          quantity: s.quantity ?? 1,
          rate: s.price ?? 0,
          amount: s.amount ?? (s.quantity ?? 1) * (s.price ?? 0),
          description: "",
        };
      });

      const primaryFunction =
        functionDetailsList.length === 1 ? functionDetailsList[0] : null;

      const gstRateForCalc = formData.gstRate ?? 18;
      const computedGstAmount = Number(formData.gstAmount || 0);

      const baseTotal =
        Number(formData.totalAmount) > 0
          ? Number(formData.totalAmount)
          : subtotal;
      const autoGst =
        formData.applyGST && !formData.gstIncluded
          ? Number((subtotal * (gstRateForCalc / 100)).toFixed(2))
          : 0;
      const computedFinal = Number(
        (baseTotal + autoGst - (formData.discountAmount || 0)).toFixed(2),
      );
      const rawFinal =
        Number(formData.finalAmount) > 0
          ? Number(formData.finalAmount)
          : computedFinal;
      const finalTotalAmount = Math.max(0, rawFinal);

      const remainingAmount = selectedBooking
        ? Number(selectedBooking.pricing?.remainingAmount) || 0
        : Math.max(0, finalTotalAmount - (formData.advanceAmount || 0));

      const bookingData = {
        client: formData.clientId,
        branch: formData.bookingBranch,
        functionDetails: primaryFunction
          ? {
              ...primaryFunction,
              event: primaryFunction.event || formData.event || "",
              date: primaryFunction.date,
              time: primaryFunction.time,
              startDate: primaryFunction.startDate,
              endDate: primaryFunction.endDate,
            }
          : functionDetailsList[0] || functionDetailsList,
        functionDetailsList,
        serviceNeeded:
          formData.serviceNeeded ||
          (scheduleList[0] &&
            (categories.find(
              (c: any) => c._id === scheduleList[0].serviceCategoryId,
            )?.name ||
              (Array.isArray(scheduleList[0].serviceType)
                ? scheduleList[0].serviceType.join(", ")
                : (scheduleList[0] as any).serviceName || ""))) ||
          "",
        bookingBranch: formData.bookingBranch,
        status: formData.status,
        services: servicesFromSchedule,
        pricing: {
          subtotal,
          applyGST: !!formData.applyGST,
          gstRate: formData.applyGST ? formData.gstRate : 0,
          gstIncluded: !!formData.applyGST && !!formData.gstIncluded,
          gstAmount: computedGstAmount,
          discountAmount: formData.discountAmount || 0,
          manualTotal: !!formData.manualTotal,
          totalAmount: finalTotalAmount,
          finalAmount: finalTotalAmount,
          advanceAmount: formData.advanceAmount,
          remainingAmount,
        },
        notes: formData.notes,
        event: formData.event,
        videoOutput: formData.videoOutputEnabled ? formData.videoOutput : "",
        photoOutput: formData.photoOutputEnabled ? formData.photoOutput : "",
        rawOutput: formData.rawOutputEnabled ? formData.rawOutput : "",
        audioOutput: formData.audioOutputEnabled ? formData.audioOutput : "",
        videoOutputEnabled: formData.videoOutputEnabled,
        photoOutputEnabled: formData.photoOutputEnabled,
        rawOutputEnabled: formData.rawOutputEnabled,
        audioOutputEnabled: formData.audioOutputEnabled,
      };

      console.log("Booking payload:", bookingData);
      if (selectedBooking) {
        const res = await bookingAPI.updateBooking(
          selectedBooking._id,
          bookingData,
        );
        console.log("Update booking response:", res);
        addNotification({
          type: "success",
          title: "Success",
          message: "Booking updated successfully",
        });
      } else {
        const res = await bookingAPI.createBooking(bookingData);
        console.log("Create booking response:", res);
        addNotification({
          type: "success",
          title: "Success",
          message: "Booking created successfully",
        });
      }

      try {
        window.dispatchEvent(
          new CustomEvent("booking:updated", { detail: bookingData }),
        );
      } catch (e) {
        console.warn("Could not dispatch booking:updated event", e);
      }

      try {
        window.dispatchEvent(new CustomEvent("branchesUpdated"));
      } catch (e) {
        console.warn("Could not dispatch branchesUpdated event", e);
      }

      fetchData();
      setShowAddModal(false);
      setShowEditModal(false);
      setSelectedBooking(null);
      resetForm();
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to save booking",
      });
    } finally {
      setSubmitting(false);
    }
  };
  const insertScheduleEntryAfter = (index: number) => {
    setFormData((prev: any) => {
      const ss = [...(prev.servicesSchedule || [])];
      const newEntry = {
        serviceCategoryId: "",
        serviceType: [] as string[],
        event: "",
        date: new Date().toISOString().split("T")[0],
        startTime: "",
        endTime: "",
        venueName: "",
        venueAddress: "",
        assignedStaff: [],
        inventorySelection: [],
        quantity: 1,
        price: undefined,
        amount: undefined,
        staffOutsource: false,
        equipOutsource: false,
        outsourceStaff: [],
        outsourceEquipment: [],
      };
      ss.splice(index + 1, 0, newEntry);
      return { ...prev, servicesSchedule: ss };
    });
  };

  const removeScheduleEntry = (index: number) => {
    setFormData((prev: any) => ({
      ...prev,
      servicesSchedule: (prev.servicesSchedule || []).filter(
        (_: any, i: number) => i !== index,
      ),
    }));
  };

  const updateScheduleEntry = (index: number, field: string, value: any) => {
    setFormData((prev: any) => {
      const ss = [...(prev.servicesSchedule || [])];
      ss[index] = { ...ss[index], [field]: value };

      if (field === "serviceCategoryId") {
        const cat = (categories || []).find((c: any) => c._id === value);
        if (cat) {
          ss[index].serviceName = cat.name;

          if (Array.isArray(cat.types) && cat.types.length > 0) {
            ss[index].serviceType = Array.isArray(ss[index].serviceType)
              ? ss[index].serviceType
              : [];
          } else {
            ss[index].serviceType = cat.type
              ? [cat.type]
              : Array.isArray(ss[index].serviceType)
                ? ss[index].serviceType
                : [];
          }
        } else {
          ss[index].serviceName = "";
          ss[index].serviceType = [];
        }
      }

      if (field === "quantity" || field === "price") {
        const q = Number(ss[index].quantity ?? 0);
        const p = Number(ss[index].price ?? 0);
        ss[index].amount = q * p;
      }
      return { ...prev, servicesSchedule: ss };
    });
  };

  const handleStaffCheckboxChange = (
    index: number,
    client: any,
    checked: boolean,
  ) => {
    if (checked) {
      setStaffModalIndex(index);
      setStaffModalClient(client);
      setStaffModalName(client?.name || "");
      setStaffModalPhone(client?.phone || "");
      setStaffModalAmount(undefined);
      setShowStaffOutsourceModal(true);
    } else {
      const entry = (formData.servicesSchedule || [])[index];
      if (!entry) return;
      const curr = entry.outsourceStaff || [];
      const next = curr.filter((o: any) => {
        let oId;
        if (o.personId) {
          if (typeof o.personId === "object" && (o.personId as any)._id) {
            oId = (o.personId as any)._id;
          } else if (typeof o.personId === "string") {
            oId = o.personId;
          }
        }
        if (!oId) {
          oId = o.clientId || (o as any)._id || o.client;
        }
        return String(oId) !== String(client._id);
      });
      setOutsourceStaffAndForm(index, next);
    }
  };

  const handleStaffModalSave = () => {
    if (staffModalIndex === null || !staffModalClient) {
      setShowStaffOutsourceModal(false);
      return;
    }
    const idx = staffModalIndex;
    const entry = (formData.servicesSchedule || [])[idx];
    const curr = (entry && entry.outsourceStaff) || [];
    const newEntry = {
      clientId:
        staffModalClient._id || staffModalClient.clientId || staffModalClient,
      name: staffModalName,
      phone: staffModalPhone,
      rentingAmount: Number(staffModalAmount) || 0,
    };
    setOutsourceStaffAndForm(idx, [...curr, newEntry]);
    setShowStaffOutsourceModal(false);
    setStaffModalClient(null);
    setStaffModalIndex(null);
    setStaffModalName("");
    setStaffModalPhone("");
    setStaffModalAmount(undefined);
  };

  const handleStaffModalCancel = () => {
    setShowStaffOutsourceModal(false);
    setStaffModalClient(null);
    setStaffModalIndex(null);
  };

  const openEquipModalForAdd = (index: number) => {
    setEquipModalIndex(index);
    setEquipModalData({
      sku: "",
      modelNo: "",
      name: "",
      brand: "",
      qty: 1,
      rentingAmount: 0,
      rentingFromPersonId: "",
      rentingFromPersonName: "",
      rentingFromPersonPhone: "",
      email: "",
      phone: "",
      address: "",
    });
    setShowEquipOutsourceModal(true);
  };

  const handleEquipModalSave = () => {
    if (equipModalIndex === null || !equipModalData) {
      setShowEquipOutsourceModal(false);
      return;
    }
    const idx = equipModalIndex;
    const entry = (formData.servicesSchedule || [])[idx];
    const curr = (entry && entry.outsourceEquipment) || [];
    setOutsourceEquipmentAndForm(idx, [...curr, equipModalData]);
    setShowEquipOutsourceModal(false);
    setEquipModalData(null);
    setEquipModalIndex(null);
  };

  const handleEquipModalCancel = () => {
    setShowEquipOutsourceModal(false);
    setEquipModalData(null);
    setEquipModalIndex(null);
  };

  const handleDeleteBooking = async (id: string, bookingNumber: string) => {
    if (
      window.confirm(
        `Are you sure you want to delete booking ${bookingNumber}?`,
      )
    ) {
      try {
        await bookingAPI.deleteBooking(id, true);
        addNotification({
          type: "success",
          title: "Success",
          message: "Booking deleted successfully",
        });
        fetchData();
      } catch (error: unknown) {
        addNotification({
          type: "error",
          title: "Error",
          message:
            error instanceof Error ? error.message : "Failed to delete booking",
        });
      }
    }
  };

  const handleStatusUpdate = async (bookingId: string, newStatus: string) => {
    try {
      const res: any = await bookingAPI.updateBookingStatus(
        bookingId,
        newStatus,
      );
      const updatedBooking = res?.data;
      addNotification({
        type: "success",
        title: "Success",
        message: `Booking status updated to ${newStatus}`,
      });
      if (updatedBooking) {
        setBookings((prev) =>
          (prev || []).map((b) =>
            b._id === updatedBooking._id ? updatedBooking : b,
          ),
        );
      } else {
        fetchData();
      }
    } catch (error: unknown) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error
            ? error.message
            : "Failed to update booking status",
      });
    }
  };

  const sendBookingWhatsApp = async (booking: any, templateName: string) => {
    const phone =
      (booking.client as any)?.whatsapp || booking.client?.phone || "";
    const clientName = booking.client?.name || "";
    const bookingNumber = (booking as any).bookingNumber || "";
    const safeBookingNumber = bookingNumber.replace(/\//g, "-");
    const total = `₹${((booking as any).pricing?.totalAmount || 0).toLocaleString("en-IN")}`;
    const due = `₹${((booking as any).pricing?.remainingAmount || 0).toLocaleString("en-IN")}`;
    // booking_quotation: 3 params | booking_confirmation: 4 params
    const bodyParams =
      templateName === "booking_quotation"
        ? [clientName, bookingNumber, total]
        : [clientName, bookingNumber, total, due];
    const isQuotation = templateName === "booking_quotation";
    const pdfBlob = await captureBookingPdfBlobOffScreen(booking);
    return whatsappAPI.sendWithPdf({
      pdfBlob,
      filename: `${isQuotation ? "Quotation" : "Invoice"}-${safeBookingNumber}.pdf`,
      to: phone,
      recipientName: clientName,
      recipientType: "client",
      entityType: "booking",
      entityId: booking._id,
      templateName,
      bodyParams,
    });
  };

  const generatePDF = async (booking: Booking) => {
    try {
      const shareRes = await bookingAPI.getBookingPdfShareLink(booking._id);
      const publicUrl =
        shareRes?.data?.publicUrl ||
        `${window.location.origin}/public/booking-pdf/${booking._id}`;

      const qrCodeDataUrl = await QRCode.toDataURL(publicUrl, CLEAN_QR_OPTIONS);

      const pdfData = {
        ...buildBookingPdfData(booking),
        pdfPublicUrl: publicUrl,
        qrCodeDataUrl,
        // extra fields needed for WhatsApp send
        _id: booking._id,
        functionDetails: (booking as any).functionDetails,
        functionDetailsList: (booking as any).functionDetailsList,
        pricing: (booking as any).pricing,
        clientWhatsapp:
          (booking as any).client?.whatsapp ||
          (booking as any).client?.phone ||
          "",
        clientName: (booking as any).client?.name || "",
      };

      setPdfBookingData(pdfData);
      setShowPDFModal(true);
    } catch (error) {
      console.error("Failed to prepare booking PDF QR", error);
      addNotification({
        type: "error",
        title: "QR Error",
        message: "Unable to generate shareable QR for this booking PDF.",
      });
    }
  };

  const handlePrint = useReactToPrint({
    contentRef: pdfRef,
    documentTitle: `${
      pdfBookingData?.status === "enquiry" ? "Quotation" : "Invoice"
    }-${pdfBookingData?.bookingNumber}`,
  });

  // When waPdfData is set, the off-screen template renders → capture → resolve promise
  useEffect(() => {
    if (!waPdfData) return;
    let cancelled = false;
    const run = async () => {
      // Two animation frames so React fully paints the off-screen element
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => requestAnimationFrame(r));
      if (cancelled || !waPdfRef.current) {
        waPdfCallbackRef.current?.reject(new Error("Render cancelled"));
        waPdfCallbackRef.current = null;
        setWaPdfData(null);
        return;
      }
      try {
        const el = waPdfRef.current;
        const scale = window.devicePixelRatio || 1;
        const canvas = await (html2canvas as any)(el, {
          scale,
          useCORS: true,
          logging: false,
        });
        const imgData = canvas.toDataURL("image/png");
        const pdf = new jsPDF("p", "mm", "a4");
        const pageW = pdf.internal.pageSize.getWidth();
        const pageH = pdf.internal.pageSize.getHeight();
        const elW = el.offsetWidth;
        const elH = el.scrollHeight;
        const imgH = (elH * pageW) / elW;
        let y = 0;
        while (y < imgH) {
          if (y > 0) pdf.addPage();
          pdf.addImage(imgData, "PNG", 0, -y, pageW, imgH);
          y += pageH;
        }
        const blob = pdf.output("blob") as unknown as Blob;
        waPdfCallbackRef.current?.resolve(blob);
      } catch (err) {
        waPdfCallbackRef.current?.reject(err as Error);
      } finally {
        waPdfCallbackRef.current = null;
        setWaPdfData(null);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [waPdfData]);

  // Prepare booking data off-screen and return captured PDF blob
  const captureBookingPdfBlobOffScreen = (booking: any): Promise<Blob> =>
    new Promise(async (resolve, reject) => {
      try {
        const shareRes = await bookingAPI.getBookingPdfShareLink(booking._id);
        const publicUrl =
          shareRes?.data?.publicUrl ||
          `${window.location.origin}/public/booking-pdf/${booking._id}`;
        const qrCodeDataUrl = await QRCode.toDataURL(
          publicUrl,
          CLEAN_QR_OPTIONS,
        );
        const pdfData = {
          ...buildBookingPdfData(booking),
          pdfPublicUrl: publicUrl,
          qrCodeDataUrl,
          _id: booking._id,
          functionDetails: (booking as any).functionDetails,
          functionDetailsList: (booking as any).functionDetailsList,
          pricing: (booking as any).pricing,
          clientWhatsapp:
            (booking as any).client?.whatsapp ||
            (booking as any).client?.phone ||
            "",
          clientName: (booking as any).client?.name || "",
          status: (booking as any).status,
        };
        waPdfCallbackRef.current = { resolve, reject };
        setWaPdfData(pdfData);
      } catch (err) {
        reject(err);
      }
    });

  // Captures the rendered BookingPDFTemplate and returns a PDF Blob (same as download)
  const captureBookingPdfBlob = async (): Promise<Blob> => {
    if (!pdfRef.current) throw new Error("PDF not rendered");
    const el = pdfRef.current;
    const scale = window.devicePixelRatio || 1;
    const canvas = await html2canvas(el, {
      scale,
      useCORS: true,
      logging: false,
    } as any);
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    // Use the element's CSS pixel dimensions — not the scaled canvas — so proportions
    // are always correct regardless of devicePixelRatio.
    const elW = el.offsetWidth;
    const elH = el.scrollHeight;
    const imgH = (elH * pageW) / elW;
    let y = 0;
    while (y < imgH) {
      if (y > 0) pdf.addPage();
      pdf.addImage(imgData, "PNG", 0, -y, pageW, imgH);
      y += pageH;
    }
    return pdf.output("blob") as unknown as Blob;
  };

  const handleExportGST = async (format: "json" | "xls" = "json") => {
    try {
      setGstExportLoading(true);

      const round2 = (value: number) =>
        Number((Number(value || 0) || 0).toFixed(2));

      const cleanGstin = (value: any) =>
        String(value || "")
          .toUpperCase()
          .trim();

      const getStateCodeFromGstin = (value: any) => {
        const gstin = cleanGstin(value);
        if (!/^\d{2}[A-Z0-9]{13}$/.test(gstin)) return "";
        return gstin.slice(0, 2);
      };

      const formatDateDDMMYYYY = (value: any) => {
        const date = value ? new Date(value) : new Date();
        const day = String(date.getDate()).padStart(2, "0");
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const year = date.getFullYear();
        return `${day}-${month}-${year}`;
      };

      const getReturnPeriod = () => {
        const month = String(gstExportMonth + 1).padStart(2, "0");
        return `${month}${gstExportYear}`;
      };

      const sanitizeInvoiceNumber = (booking: any) =>
        String(booking?.bookingNumber || booking?._id || "")
          .replace(/\s+/g, "")
          .trim();

      const detectSellerGstin = () => {
        const fromUser =
          cleanGstin((user as any)?.gstNumber) ||
          cleanGstin((user as any)?.branch?.gstNumber) ||
          cleanGstin((user as any)?.gstin) ||
          cleanGstin((user as any)?.companyGstin) ||
          cleanGstin((user as any)?.company?.gstin);
        if (fromUser) return fromUser;

        const fromBranch = bookings
          .map(
            (b: any) =>
              cleanGstin(b?.branch?.gstNumber) ||
              cleanGstin(b?.bookingBranch?.gstNumber) ||
              cleanGstin(b?.branch?.gstin) ||
              cleanGstin(b?.bookingBranch?.gstin) ||
              cleanGstin(b?.company?.gstin),
          )
          .find((g: string) => !!g);

        return fromBranch || "10ABBCA2108A1ZX";
      };

      const sellerGstin = detectSellerGstin();
      const sellerStateCode = getStateCodeFromGstin(sellerGstin) || "10";

      const inDateRange = (bookingDateValue: any) => {
        if (!bookingDateValue) return false;
        const bookingDate = new Date(bookingDateValue);
        const startDate = new Date(
          gstExportYear,
          gstExportMonth,
          1,
          0,
          0,
          0,
          0,
        );
        const endDate = new Date(
          gstExportYear,
          gstExportMonth + 1,
          0,
          23,
          59,
          59,
          999,
        );
        return bookingDate >= startDate && bookingDate <= endDate;
      };

      const getBuyerGstin = (booking: any) =>
        cleanGstin(
          booking?.client?.gstNumber ||
            booking?.client?.gstin ||
            booking?.clientGstin ||
            booking?.gstin,
        );

      const getPosStateCode = (booking: any, buyerStateCode: string) => {
        if (buyerStateCode) return buyerStateCode;

        const rawPos =
          booking?.client?.stateCode ||
          booking?.client?.address?.stateCode ||
          booking?.functionDetails?.venue?.stateCode ||
          booking?.stateCode ||
          "";

        const posDigits = String(rawPos).replace(/\D/g, "").slice(0, 2);
        return posDigits || sellerStateCode;
      };

      const computeTaxBreakup = (booking: any, buyerStateCode: string) => {
        const pricing = booking?.pricing || {};
        const totalInvoiceValue = round2(Number(pricing.totalAmount || 0));
        const explicitGstAmount = round2(Number(pricing.gstAmount || 0));

        let gstRate = round2(Number(pricing.gstRate || 0));
        if (
          gstRate <= 0 &&
          explicitGstAmount > 0 &&
          totalInvoiceValue > explicitGstAmount
        ) {
          gstRate = round2(
            (explicitGstAmount / (totalInvoiceValue - explicitGstAmount)) * 100,
          );
        }

        if (totalInvoiceValue <= 0) {
          return null;
        }

        let taxableValue = 0;
        let totalGst = 0;

        if (gstRate > 0) {
          const inferredTaxableFromTotal = round2(
            totalInvoiceValue / (1 + gstRate / 100),
          );
          const inferredTaxFromTotal = round2(
            totalInvoiceValue - inferredTaxableFromTotal,
          );

          if (
            explicitGstAmount > 0 &&
            totalInvoiceValue > explicitGstAmount &&
            Math.abs(explicitGstAmount - inferredTaxFromTotal) <= 1
          ) {
            taxableValue = round2(totalInvoiceValue - explicitGstAmount);
            totalGst = explicitGstAmount;
          } else {
            taxableValue = inferredTaxableFromTotal;
            totalGst = inferredTaxFromTotal;
          }
        } else {
          taxableValue = totalInvoiceValue;
          totalGst = 0;
        }

        taxableValue = Math.max(0, round2(taxableValue));
        totalGst = Math.max(0, round2(totalGst));

        const isInterState = buyerStateCode
          ? buyerStateCode !== sellerStateCode
          : false;

        let igst = 0;
        let cgst = 0;
        let sgst = 0;

        if (isInterState) {
          igst = totalGst;
        } else {
          cgst = round2(totalGst / 2);
          sgst = round2(totalGst - cgst);
        }

        const recomputedTotal = round2(taxableValue + igst + cgst + sgst);
        if (Math.abs(recomputedTotal - totalInvoiceValue) > 0.01) {
          const adjustedTaxable = round2(
            totalInvoiceValue - (igst + cgst + sgst),
          );
          taxableValue = Math.max(0, adjustedTaxable);
        }

        return {
          val: totalInvoiceValue,
          txval: taxableValue,
          rt: gstRate,
          igst: round2(igst),
          cgst: round2(cgst),
          sgst: round2(sgst),
          sply_ty: isInterState ? "INTER" : "INTRA",
        };
      };

      const validBookings = bookings.filter((booking: any) => {
        const status = String(booking?.status || "").toLowerCase();
        if (status === "enquiry") return false;

        return inDateRange(booking?.createdAt);
      });

      const seenInvoiceNumbers = new Set<string>();
      const dedupedBookings = validBookings.filter((booking: any) => {
        const inum = sanitizeInvoiceNumber(booking);
        if (!inum || seenInvoiceNumbers.has(inum)) return false;
        seenInvoiceNumbers.add(inum);
        return true;
      });

      const b2bMap = new Map<string, any>();
      const b2csMap = new Map<string, any>();
      const registerRows: Record<string, string | number>[] = [];
      const HSN_SAC = "998386";

      dedupedBookings.forEach((booking: any) => {
        const buyerGstin = getBuyerGstin(booking);
        const buyerStateCode = getStateCodeFromGstin(buyerGstin);
        const pos = getPosStateCode(booking, buyerStateCode);
        const tax = computeTaxBreakup(booking, pos);
        if (!tax) return;

        // One row per service line so service name / type / qty / rate show up;
        // the invoice's tax is split across lines in proportion to line amount.
        const fdList: any[] = Array.isArray(booking?.functionDetailsList)
          ? booking.functionDetailsList
          : [];
        const svcList: any[] = Array.isArray(booking?.services)
          ? booking.services
          : [];
        let lines: any[] = svcList.map((sv: any, i: number) => {
          const fd = fdList[i] || fdList[0] || booking?.functionDetails || {};
          return {
            name: sv?.service || fd?.service || booking?.serviceNeeded || "",
            type: Array.isArray(sv?.serviceType)
              ? sv.serviceType.join(", ")
              : sv?.serviceType || "",
            description: sv?.description || "",
            qty: sv?.quantity ?? 1,
            rate: Number(sv?.rate) || 0,
            amount: Number(sv?.amount) || 0,
            fd,
          };
        });
        if (!lines.length) {
          lines = (
            fdList.length ? fdList : [booking?.functionDetails || {}]
          ).map((fd: any) => ({
            name: fd?.service || booking?.serviceNeeded || fd?.type || "",
            type: Array.isArray(fd?.serviceType)
              ? fd.serviceType.join(", ")
              : fd?.serviceType || "",
            description: "",
            qty: fd?.quantity ?? 1,
            rate: Number(fd?.rate) || 0,
            amount: Number(fd?.amount) || 0,
            fd,
          }));
        }
        const amtSum = lines.reduce((a: number, l: any) => a + l.amount, 0);
        let txLeft = tax.txval,
          cgLeft = tax.cgst,
          sgLeft = tax.sgst,
          igLeft = tax.igst;
        lines.forEach((l: any, idx: number) => {
          const last = idx === lines.length - 1;
          const share = last
            ? 1
            : amtSum > 0
              ? l.amount / amtSum
              : 1 / lines.length;
          const take = (left: number, total: number) =>
            last ? round2(left) : round2(total * share);
          const lt = take(txLeft, tax.txval);
          const lc = take(cgLeft, tax.cgst);
          const ls = take(sgLeft, tax.sgst);
          const li = take(igLeft, tax.igst);
          txLeft = round2(txLeft - lt);
          cgLeft = round2(cgLeft - lc);
          sgLeft = round2(sgLeft - ls);
          igLeft = round2(igLeft - li);
          const venue = l.fd?.venue
            ? [l.fd.venue.name, l.fd.venue.address].filter(Boolean).join(", ")
            : "";
          registerRows.push({
            "Invoice No": sanitizeInvoiceNumber(booking),
            "Invoice Date": formatDateDDMMYYYY(booking?.createdAt),
            "Client Name": booking?.client?.name || "",
            "Client Phone": booking?.client?.phone || "",
            "Client GSTIN": buyerGstin || "",
            "Invoice Type": buyerGstin ? "B2B" : "B2C",
            "Place of Supply": pos,
            "Supply Type":
              tax.sply_ty === "INTER" ? "Inter-State" : "Intra-State",
            Service: l.name,
            "Service Type": l.type,
            Quantity: l.qty,
            "Event Date": l.fd?.date ? formatDateDDMMYYYY(l.fd.date) : "",
            Venue: venue,
            "HSN/SAC": HSN_SAC,
            "Taxable Value": lt,
            "GST Rate %": tax.rt,
            CGST: lc,
            SGST: ls,
            IGST: li,
            "Total GST": round2(lc + ls + li),
            "Invoice Value": round2(lt + lc + ls + li),
            "Reverse Charge": "N",
            "Booking Status": booking?.status || "",
            "Payment Status": booking?.paymentStatus || "",
          });
        });

        if (buyerGstin) {
          const b2bEntry = b2bMap.get(buyerGstin) || {
            ctin: buyerGstin,
            inv: [],
          };

          b2bEntry.inv.push({
            inum: sanitizeInvoiceNumber(booking),
            idt: formatDateDDMMYYYY(booking?.createdAt),
            val: tax.val,
            pos,
            rchrg: "N",
            inv_typ: "R",
            itms: [
              {
                num: 1,
                itm_det: {
                  txval: tax.txval,
                  rt: tax.rt,
                  igst: tax.igst,
                  cgst: tax.cgst,
                  sgst: tax.sgst,
                  hsn_sc: HSN_SAC,
                },
              },
            ],
          });

          b2bMap.set(buyerGstin, b2bEntry);
          return;
        }

        const b2csKey = `${pos}|${tax.sply_ty}|${tax.rt}`;
        const existing = b2csMap.get(b2csKey) || {
          pos,
          sply_ty: tax.sply_ty,
          txval: 0,
          rt: tax.rt,
          igst: 0,
          cgst: 0,
          sgst: 0,
        };

        existing.txval = round2(existing.txval + tax.txval);
        existing.igst = round2(existing.igst + tax.igst);
        existing.cgst = round2(existing.cgst + tax.cgst);
        existing.sgst = round2(existing.sgst + tax.sgst);
        b2csMap.set(b2csKey, existing);
      });

      const gstData = {
        gstin: sellerGstin,
        fp: getReturnPeriod(),
        b2b: Array.from(b2bMap.values()),
        b2cs: Array.from(b2csMap.values()),
      };

      if (format === "xls") {
        const esc = (v: unknown) =>
          String(v ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
        const heads = registerRows.length ? Object.keys(registerRows[0]) : [];
        const numCols = new Set([
          "Taxable Value",
          "GST Rate %",
          "CGST",
          "SGST",
          "IGST",
          "Total GST",
          "Invoice Value",
        ]);
        const sum = (k: string) =>
          registerRows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
        const totalsRow = heads
          .map((h, i) =>
            i === 0
              ? "<td><b>TOTAL</b></td>"
              : [
                    "Taxable Value",
                    "CGST",
                    "SGST",
                    "IGST",
                    "Total GST",
                    "Invoice Value",
                  ].includes(h)
                ? `<td><b>${round2(sum(h)).toFixed(2)}</b></td>`
                : "<td></td>",
          )
          .join("");
        const html = `<html><head><meta charset="utf-8"></head><body>
<table border="1"><tr><td colspan="${heads.length || 1}"><b>GST Sales Register - ${esc(
          [
            "January",
            "February",
            "March",
            "April",
            "May",
            "June",
            "July",
            "August",
            "September",
            "October",
            "November",
            "December",
          ][gstExportMonth],
        )} ${gstExportYear} | GSTIN: ${esc(sellerGstin)}</b></td></tr>
<tr>${heads.map((h) => `<th style="background:#e5e7eb">${esc(h)}</th>`).join("")}</tr>
${registerRows
  .map(
    (r) =>
      `<tr>${heads
        .map((h) =>
          numCols.has(h)
            ? `<td>${Number(r[h] || 0).toFixed(2)}</td>`
            : `<td style="mso-number-format:'\\@'">${esc(r[h])}</td>`,
        )
        .join("")}</tr>`,
  )
  .join("")}
${registerRows.length ? `<tr>${totalsRow}</tr>` : ""}</table></body></html>`;
        const xblob = new Blob([html], { type: "application/vnd.ms-excel" });
        const xurl = URL.createObjectURL(xblob);
        const xlink = document.createElement("a");
        xlink.href = xurl;
        xlink.download = `GST_Register_${gstExportYear}-${String(gstExportMonth + 1).padStart(2, "0")}.xls`;
        document.body.appendChild(xlink);
        xlink.click();
        document.body.removeChild(xlink);
        URL.revokeObjectURL(xurl);
        addNotification({
          type: "success",
          title: "Success",
          message: `GST register exported (${seenInvoiceNumbers.size} invoices, ${registerRows.length} lines)`,
        });
        setShowGstExportModal(false);
        return;
      }

      const jsonContent = JSON.stringify(gstData, null, 2);

      const blob = new Blob([jsonContent], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;

      link.download = `GSTR1_${gstExportYear}-${String(gstExportMonth + 1).padStart(2, "0")}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      addNotification({
        type: "success",
        title: "Success",
        message: `GST data exported successfully (${seenInvoiceNumbers.size} invoices)`,
      });

      setShowGstExportModal(false);
    } catch (error) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error instanceof Error ? error.message : "Failed to export GST data",
      });
    } finally {
      setGstExportLoading(false);
    }
  };

  const filteredBookings = bookings.filter((booking) => {
    const bookingBranchId =
      (booking as any).branch?._id ||
      booking.bookingBranch?._id ||
      booking.bookingBranch ||
      "";

    const bookingClientId =
      (booking as any).client?._id ||
      (typeof (booking as any).client === "string"
        ? (booking as any).client
        : "") ||
      "";

    const bookingNumberSafe = (booking.bookingNumber || "").toString();
    const clientNameSafe =
      (booking as any).client && typeof (booking as any).client === "object"
        ? (booking as any).client.name || ""
        : clients.find((c) => c._id === (booking as any).client)?.name || "";

    const functionTypeSafe =
      (booking.functionDetails && booking.functionDetails.type) || "";

    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      q === "" ||
      bookingNumberSafe.toLowerCase().includes(q) ||
      clientNameSafe.toLowerCase().includes(q) ||
      functionTypeSafe.toLowerCase().includes(q);

    const matchesStatus =
      filterStatus === "all" || booking.status === filterStatus;
    const matchesBranch =
      filterBranch === "all" || bookingBranchId === filterBranch;
    const matchesClient =
      filterClient === "all" || bookingClientId === filterClient;

    return matchesSearch && matchesStatus && matchesBranch && matchesClient;
  });

  const stats = {
    total: bookings.length,
    pending: bookings.filter((b) => b.status === "pending").length,
    confirmed: bookings.filter((b) => b.status === "confirmed").length,
    completed: bookings.filter((b) => b.status === "completed").length,
  };

  const financialStats = {
    totalBookingAmount: bookings.reduce((sum, b) => {
      if (b.status === "enquiry") return sum;
      return sum + (b.pricing?.totalAmount || 0);
    }, 0),
    totalReceived: bookings.reduce((sum, b) => {
      if (b.status === "enquiry") return sum;
      const total = b.pricing?.totalAmount || 0;
      const remaining = b.pricing?.remainingAmount || 0;
      return sum + (total - remaining);
    }, 0),
    totalRemaining: bookings.reduce((sum, b) => {
      if (b.status === "enquiry") return sum;
      return sum + (b.pricing?.remainingAmount || 0);
    }, 0),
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
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Bookings"
            value={stats.total}
            icon={Calendar}
            iconColor="text-white"
            color={"bg-primary"}
            gradient
          />

          <StatCard
            title="Pending"
            value={stats.pending}
            icon={Clock}
            iconColor="text-white"
            color={"bg-secondary"}
            gradient
          />

          <StatCard
            title="Confirmed"
            value={stats.confirmed}
            icon={CheckCircle}
            iconColor="text-white"
            color={"bg-primary"}
            gradient
          />

          <StatCard
            title="Completed"
            value={stats.completed}
            icon={Camera}
            iconColor="text-white"
            color={"bg-secondary"}
            gradient
          />
          <StatCard
            title="Total Booking Amount"
            value={`₹${financialStats.totalBookingAmount.toLocaleString(
              "en-IN",
            )}`}
            icon={IndianRupee}
            iconColor="text-white"
            color={"bg-primary"}
          />

          <StatCard
            title="Amount Received"
            value={`₹${financialStats.totalReceived.toLocaleString("en-IN")}`}
            icon={ReceiptIndianRupee}
            iconColor="text-white"
            color={"bg-secondary"}
          />

          <StatCard
            title="Remaining Amount"
            value={`₹${financialStats.totalRemaining.toLocaleString("en-IN")}`}
            icon={AlertCircle}
            iconColor="text-white"
            color={"bg-primary"}
          />
        </div>

        {}
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 w-full sm:w-auto sm:min-w-[200px]">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                placeholder="Search bookings..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-xl text-sm shadow-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
            <div className="contents sm:flex sm:flex-row sm:items-center sm:gap-3 sm:w-auto">

              <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
                {}
                <div className="relative flex-1 sm:min-w-[160px]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFilterBranchDropdownOpen(
                        !isFilterBranchDropdownOpen,
                      );
                      setIsFilterClientDropdownOpen(false);
                      setIsFilterStatusDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isFilterBranchDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                  >
                    <Filter className="w-4 h-4 mr-2 shrink-0 text-gray-500" />
                    <span className="flex-1 text-left truncate">
                      {filterBranch === "all"
                        ? "All Branches"
                        : branches.find((b) => b._id === filterBranch)?.name ||
                          "All Branches"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isFilterBranchDropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isFilterBranchDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() => setIsFilterBranchDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-[280px] overflow-y-auto scrollbar-hide">
                        <button
                          onClick={() => {
                            setFilterBranch("all");
                            setIsFilterBranchDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterBranch === "all" ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                        >
                          All Branches
                        </button>
                        {branches.map((br) => (
                          <button
                            key={br._id}
                            onClick={() => {
                              setFilterBranch(br._id);
                              setIsFilterBranchDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterBranch === br._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            {br.name}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {}
                <div className="relative flex-1 sm:min-w-[160px]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFilterClientDropdownOpen(
                        !isFilterClientDropdownOpen,
                      );
                      setIsFilterBranchDropdownOpen(false);
                      setIsFilterStatusDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isFilterClientDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                  >
                    <span className="truncate">
                      {filterClient === "all"
                        ? "All Clients"
                        : clients.find((c) => c._id === filterClient)?.name ||
                          "All Clients"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isFilterClientDropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isFilterClientDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() => setIsFilterClientDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-[280px] overflow-y-auto scrollbar-hide">
                        <button
                          onClick={() => {
                            setFilterClient("all");
                            setIsFilterClientDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterClient === "all" ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                        >
                          All Clients
                        </button>
                        {clients.map((cl) => (
                          <button
                            key={cl._id}
                            onClick={() => {
                              setFilterClient(cl._id);
                              setIsFilterClientDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterClient === cl._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            {cl.name}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {}
              <div className="relative flex-1 sm:flex-none sm:w-full sm:min-w-[160px]">
                <button
                  type="button"
                  onClick={() => {
                    setIsFilterStatusDropdownOpen(!isFilterStatusDropdownOpen);
                    setIsFilterBranchDropdownOpen(false);
                    setIsFilterClientDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isFilterStatusDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                >
                  <span className="truncate">
                    {filterStatus === "all"
                      ? "All Status"
                      : filterStatus.charAt(0).toUpperCase() +
                        filterStatus.slice(1).replace("_", " ")}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isFilterStatusDropdownOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {isFilterStatusDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-[60]"
                      onClick={() => setIsFilterStatusDropdownOpen(false)}
                    />
                    <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                      {[
                        "all",
                        "enquiry",
                        "pending",
                        "confirmed",
                        "in_progress",
                        "completed",
                        "cancelled",
                      ].map((status) => (
                        <button
                          key={status}
                          onClick={() => {
                            setFilterStatus(status);
                            setIsFilterStatusDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterStatus === status ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                        >
                          {status === "all"
                            ? "All Status"
                            : status.charAt(0).toUpperCase() +
                              status.slice(1).replace("_", " ")}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
            {user?.role !== "staff" && (
              <>
                <button
                  onClick={() => setShowGstExportModal(true)}
                  title="Export GST Data"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl shadow-sm hover:bg-gray-50 transition-all active:scale-95 text-sm font-medium whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>GST Export</span>
                </button>
                <button
                  onClick={handleAddBooking}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-primary text-white rounded-xl hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-95 text-sm font-medium whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Booking</span>
                </button>
              </>
            )}
          </div>
        </div>

        {showGstExportModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-semibold text-gray-900">
                  Export GST Data for Tax Filing
                </h3>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">
                    Month
                  </label>
                  <select
                    value={gstExportMonth}
                    onChange={(e) => setGstExportMonth(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {[
                      "January",
                      "February",
                      "March",
                      "April",
                      "May",
                      "June",
                      "July",
                      "August",
                      "September",
                      "October",
                      "November",
                      "December",
                    ].map((m, i) => (
                      <option key={m} value={i}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">
                    Year
                  </label>
                  <select
                    value={gstExportYear}
                    onChange={(e) => setGstExportYear(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {Array.from(
                      { length: 8 },
                      (_, i) => new Date().getFullYear() - 5 + i,
                    ).map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowGstExportModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleExportGST("xls")}
                  disabled={gstExportLoading}
                  className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 gap-2 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Excel (full details)</span>
                </button>
                <button
                  onClick={() => handleExportGST("json")}
                  disabled={gstExportLoading}
                  className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 gap-2 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {gstExportLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Exporting...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>JSON for GST portal</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}


        {}
        <div className="hidden lg:block overflow-x-auto">
          <table className="min-w-full bg-white rounded-xl shadow-sm border border-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left text-sm font-semibold text-gray-700">
                  Booking Details
                </th>
                <th className="px-4 py-2 text-left text-sm font-semibold text-gray-700">
                  Client
                </th>
                {user?.role === "chairman" && (
                  <th className="px-4 py-2 text-left text-sm font-semibold text-gray-700">
                    Branch
                  </th>
                )}
                <th className="px-4 py-2 text-left text-sm font-semibold text-gray-700">
                  Status
                </th>
                <th className="px-4 py-2 text-right text-sm font-semibold text-gray-700">
                  Total
                </th>
                <th className="px-4 py-2 text-right text-sm font-semibold text-gray-700">
                  Received
                </th>
                <th className="px-4 py-2 text-right text-sm font-semibold text-gray-700">
                  Balance Due
                </th>
                <th className="px-4 py-2 text-left text-sm font-semibold text-gray-700">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredBookings
                .sort((a, b) => {
                  return (
                    new Date(b.createdAt).getTime() -
                    new Date(a.createdAt).getTime()
                  );
                })
                .map((booking) => (
                  <tr key={booking._id || booking.bookingNumber}>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {booking.bookingNumber}
                        </div>

                        {(booking.pricing as any)?.gstAmount ? (
                          <div className="text-xs text-gray-400">
                            + GST ({(booking.pricing as any).gstRate}%): ₹
                            {(
                              (booking.pricing as any).gstAmount || 0
                            ).toLocaleString("en-IN")}
                          </div>
                        ) : null}
                      </div>
                    </td>

                    <td className="px-4 py-2 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {booking.client.name}
                        </div>
                        <div className="text-sm text-gray-500">
                          {booking.client.phone}
                        </div>
                      </div>
                    </td>
                    {user?.role === "chairman" && (
                      <td className="px-4 py-2 whitespace-nowrap">
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {(booking as any).branch?.name ||
                              booking.bookingBranch?.name ||
                              "—"}
                          </div>
                        </div>
                      </td>
                    )}
                    <td className="px-4 py-2 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <span
                          className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            booking.status === "completed"
                              ? "bg-emerald-500 text-white"
                              : booking.status === "confirmed"
                                ? "bg-primary text-white"
                                : booking.status === "pending"
                                  ? "bg-secondary text-white"
                                  : booking.status === "in_progress"
                                    ? "bg-orange-500 text-white"
                                    : booking.status === "cancelled"
                                      ? "bg-red-500 text-white"
                                      : booking.status === "enquiry"
                                        ? "bg-purple-500 text-white"
                                        : "bg-gray-100 text-gray-800"
                          }`}
                        >
                          {booking.status}
                        </span>

                        {}
                        {(booking as any).paymentStatus === "completed" ? (
                          <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">
                            Paid
                          </span>
                        ) : (booking as any).paymentStatus === "partial" ? (
                          <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
                            Partial
                          </span>
                        ) : booking.status !== "enquiry" &&
                          booking.status !== "cancelled" &&
                          (booking as any).pricing?.remainingAmount ? (
                          <span className="text-sm text-gray-600">
                            Remaining: ₹
                            {Number(
                              (booking as any).pricing.remainingAmount,
                            ).toLocaleString("en-IN")}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-right">
                      {typeof booking.pricing?.totalAmount === "number" &&
                      booking.pricing.totalAmount > 0
                        ? `₹${booking.pricing.totalAmount.toLocaleString("en-IN")}`
                        : "-"}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-right">
                      {typeof booking.pricing?.totalReceived === "number" &&
                      booking.pricing.totalReceived > 0
                        ? `₹${booking.pricing.totalReceived.toLocaleString("en-IN")}`
                        : "-"}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-right text-sm text-gray-700">
                      {(() => {
                        if (
                          booking.status === "enquiry" ||
                          booking.status === "cancelled"
                        )
                          return "-";
                        const rem =
                          (booking.pricing as any).remainingAmount ??
                          (booking.pricing as any).balanceAmount;
                        if (typeof rem === "number" && rem > 0) {
                          return `₹${rem.toLocaleString("en-IN")}`;
                        }
                        return "-";
                      })()}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm font-medium">
                      <div className="flex space-x-2">
                        {user?.role === "staff" ? (
                          <div className="flex items-center space-x-2">
                            {(() => {
                              const status = booking.status;

                              if (
                                status === "completed" ||
                                status === "cancelled"
                              ) {
                                return (
                                  <button
                                    disabled
                                    className="px-3 py-1 bg-gray-200 text-gray-600 rounded"
                                  >
                                    No actions
                                  </button>
                                );
                              }

                              const transitions: {
                                [key: string]: {
                                  key: string;
                                  label: string;
                                }[];
                              } = {
                                pending: [
                                  { key: "confirmed", label: "Confirm" },
                                ],
                                confirmed: [
                                  {
                                    key: "in_progress",
                                    label: "Mark In Progress",
                                  },
                                ],
                                in_progress: [
                                  { key: "completed", label: "Complete" },
                                ],
                              };

                              const allowed = transitions[status] || [];

                              if (allowed.length === 0)
                                return (
                                  <button
                                    disabled
                                    className="px-3 py-1 bg-gray-200 text-gray-600 rounded"
                                  >
                                    No actions
                                  </button>
                                );

                              return allowed.map((t) => (
                                <button
                                  key={t.key}
                                  onClick={() => {
                                    if (
                                      !window.confirm(
                                        `Are you sure you want to ${t.label.toLowerCase()} this booking?`,
                                      )
                                    )
                                      return;
                                    handleStatusUpdate(booking._id, t.key);
                                  }}
                                  className="px-3 py-1 bg-primary text-white rounded hover:bg-blue-700"
                                >
                                  {t.label}
                                </button>
                              ));
                            })()}
                          </div>
                        ) : (
                          <>
                            <button
                              onClick={() => handleEditBooking(booking)}
                              className={ACTION_BTN.edit}
                              title="Edit Booking"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => generatePDF(booking)}
                              className={ACTION_BTN.print}
                              title="Generate PDF"
                            >
                              <FileText className="w-4 h-4" />
                            </button>
                            {/* WhatsApp dropdown — always visible on every booking row */}
                            <span className="mr-2">
                              <BookingWhatsAppMenu
                                entityId={booking._id}
                                recipientPhone={
                                  (booking.client as any)?.whatsapp ||
                                  booking.client?.phone ||
                                  ""
                                }
                                recipientName={booking.client?.name || ""}
                                options={buildBookingOptions(booking as any)}
                                captureSendFn={(t) =>
                                  sendBookingWhatsApp(booking, t)
                                }
                              />
                            </span>
                            <button
                              onClick={() =>
                                handleDeleteBooking(
                                  booking._id,
                                  booking.bookingNumber,
                                )
                              }
                              className={ACTION_BTN.delete}
                              title="Delete Booking"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {}
        <div className="lg:hidden space-y-4">
          {filteredBookings
            .sort((a, b) => {
              return (
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
              );
            })
            .map((booking) => (
              <div
                key={booking._id || booking.bookingNumber}
                className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden"
              >
                {}
                <div className="bg-primary px-4 py-3 flex justify-between items-center">
                  <span className="text-white font-bold text-sm tracking-wide">
                    {booking.bookingNumber}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full whitespace-nowrap ${
                        booking.status === "completed"
                          ? "bg-emerald-400 text-white"
                          : booking.status === "confirmed"
                            ? "bg-white/20 text-white ring-1 ring-white/40"
                            : booking.status === "pending"
                              ? "bg-secondary text-white"
                              : booking.status === "in_progress"
                                ? "bg-orange-400 text-white"
                                : booking.status === "cancelled"
                                  ? "bg-red-400 text-white"
                                  : booking.status === "enquiry"
                                    ? "bg-purple-400 text-white"
                                    : "bg-white/20 text-white"
                      }`}
                    >
                      {booking.status}
                    </span>
                    {(booking as any).paymentStatus === "completed" ? (
                      <span className="inline-flex px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-700">
                        Paid
                      </span>
                    ) : (booking as any).paymentStatus === "partial" ? (
                      <span className="inline-flex px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-100 text-amber-700">
                        Partial
                      </span>
                    ) : null}
                  </div>
                </div>

                {}
                <div className="p-4">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex-1">
                      <div className="text-sm font-semibold text-gray-900">
                        {booking.client.name}
                      </div>
                      <div className="text-xs text-gray-500">
                        {booking.client.phone}
                      </div>
                    </div>
                  </div>

                  {}
                  {user?.role === "chairman" && (
                    <div className="mb-3 pb-3 border-b border-gray-100">
                      <div className="text-xs text-gray-500">Branch</div>
                      <div className="text-sm font-medium text-gray-900">
                        {(booking as any).branch?.name ||
                          booking.bookingBranch?.name ||
                          "—"}
                      </div>
                    </div>
                  )}

                  {}
                  <div className="grid grid-cols-3 gap-3 mb-3 pb-3 border-b border-gray-100">
                    <div>
                      <div className="text-xs text-gray-500 mb-1">Total</div>
                      <div className="text-sm font-semibold text-gray-900">
                        {typeof booking.pricing?.totalAmount === "number" &&
                        booking.pricing.totalAmount > 0
                          ? `₹${booking.pricing.totalAmount.toLocaleString("en-IN")}`
                          : "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500 mb-1">Received</div>
                      <div className="text-sm font-semibold text-green-600">
                        {typeof booking.pricing?.advanceAmount === "number" &&
                        booking.pricing.advanceAmount > 0
                          ? `₹${booking.pricing.advanceAmount.toLocaleString("en-IN")}`
                          : "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500 mb-1">Balance</div>
                      <div className="text-sm font-semibold text-orange-600">
                        {booking.status !== "enquiry" &&
                        booking.status !== "cancelled" &&
                        typeof booking.pricing?.remainingAmount === "number" &&
                        booking.pricing.remainingAmount > 0
                          ? `₹${booking.pricing.remainingAmount.toLocaleString("en-IN")}`
                          : "-"}
                      </div>
                    </div>
                  </div>

                  {}
                  {(booking.pricing as any)?.gstAmount ? (
                    <div className="mb-3 text-xs text-gray-500">
                      GST ({(booking.pricing as any).gstRate}%): ₹
                      {((booking.pricing as any).gstAmount || 0).toLocaleString(
                        "en-IN",
                      )}
                    </div>
                  ) : null}

                  {}
                  <div className="flex flex-wrap gap-2">
                    {user?.role === "staff" ? (
                      <div className="flex flex-wrap gap-2 w-full">
                        {(() => {
                          const status = booking.status;
                          if (
                            status === "completed" ||
                            status === "cancelled"
                          ) {
                            return (
                              <button
                                disabled
                                className="flex-1 px-3 py-2 bg-gray-200 text-gray-600 rounded-lg text-sm"
                              >
                                No actions
                              </button>
                            );
                          }
                          const transitions: {
                            [key: string]: { key: string; label: string }[];
                          } = {
                            pending: [{ key: "confirmed", label: "Confirm" }],
                            confirmed: [{ key: "in_progress", label: "Start" }],
                            in_progress: [
                              { key: "completed", label: "Complete" },
                            ],
                          };
                          const allowed = transitions[status] || [];
                          if (allowed.length === 0)
                            return (
                              <button
                                disabled
                                className="flex-1 px-3 py-2 bg-gray-200 text-gray-600 rounded-lg text-sm"
                              >
                                No actions
                              </button>
                            );
                          return allowed.map((t) => (
                            <button
                              key={t.key}
                              onClick={() => {
                                if (
                                  !window.confirm(
                                    `Are you sure you want to ${t.label.toLowerCase()} this booking?`,
                                  )
                                )
                                  return;
                                handleStatusUpdate(booking._id, t.key);
                              }}
                              className="flex-1 px-3 py-2 bg-primary text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
                            >
                              {t.label}
                            </button>
                          ));
                        })()}
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() => handleEditBooking(booking)}
                          className={`${ACTION_BTN.edit} flex-1 gap-2 text-sm font-medium`}
                        >
                          <Edit className="w-4 h-4" />
                          Edit
                        </button>
                        <button
                          onClick={() => generatePDF(booking)}
                          className={`${ACTION_BTN.download} flex-1 gap-2 text-sm font-medium`}
                        >
                          <FileText className="w-4 h-4" />
                          PDF
                        </button>
                        <BookingWhatsAppMenu
                          entityId={booking._id}
                          recipientPhone={
                            (booking.client as any)?.whatsapp ||
                            booking.client?.phone ||
                            ""
                          }
                          recipientName={booking.client?.name || ""}
                          options={buildBookingOptions(booking as any)}
                          captureSendFn={(t) => sendBookingWhatsApp(booking, t)}
                        />
                        <button
                          onClick={() =>
                            handleDeleteBooking(
                              booking._id,
                              booking.bookingNumber,
                            )
                          }
                          className={ACTION_BTN.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
        </div>

        {filteredBookings.length === 0 && (
          <div className="text-center py-12">
            <Calendar className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No bookings found
            </h3>
            <p className="text-gray-600">
              Get started by creating your first booking.
            </p>
          </div>
        )}
      </div>

      {}
      {(showAddModal || showEditModal) && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-7xl max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-semibold">
                  {selectedBooking ? "Edit Booking" : "Add New Booking"}
                </h2>
                <button
                  onClick={() => {
                    setShowAddModal(false);
                    setShowEditModal(false);
                    setSelectedBooking(null);
                    resetForm();
                  }}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                {}
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4">
                    Client Information
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                    <div className="relative">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Client *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsFormClientDropdownOpen(
                            !isFormClientDropdownOpen,
                          );
                          setIsFormBranchDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-[9px] bg-white border ${isFormClientDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {formData.clientId
                            ? (clients || []).find(
                                (c) => c._id === formData.clientId,
                              )?.name || "Select a client"
                            : "Select a client"}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isFormClientDropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isFormClientDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() => setIsFormClientDropdownOpen(false)}
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-[300px] overflow-y-auto scrollbar-hide">
                            {(() => {
                              const bookingBranchToUse =
                                formData.bookingBranch || user?.branchId || "";
                              const visible = (clients || []).filter(
                                (client: any) => {
                                  if (!bookingBranchToUse) return true;
                                  const cb =
                                    client.branch?._id ||
                                    client.branch ||
                                    client.branchId ||
                                    "";
                                  return (
                                    String(cb) === String(bookingBranchToUse)
                                  );
                                },
                              );
                              if (visible.length === 0)
                                return (
                                  <div className="px-4 py-3 text-sm text-gray-500 text-center">
                                    No clients found for this branch
                                  </div>
                                );
                              return visible.map((client: any) => (
                                <button
                                  key={client._id}
                                  type="button"
                                  onClick={() => {
                                    setFormData({
                                      ...formData,
                                      clientId: client._id,
                                    });
                                    setIsFormClientDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${formData.clientId === client._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                >
                                  <div className="font-medium">
                                    {client.name}
                                  </div>
                                  <div className="text-[10px] opacity-70">
                                    {client.phone}
                                  </div>
                                </button>
                              ));
                            })()}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="relative">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Booking Branch *
                      </label>
                      <button
                        type="button"
                        disabled={!!user?.branchId}
                        onClick={() => {
                          setIsFormBranchDropdownOpen(
                            !isFormBranchDropdownOpen,
                          );
                          setIsFormClientDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-[9px] bg-white border ${isFormBranchDropdownOpen ? "border-primary ring-2 ring-primary/20" : user?.branchId ? "bg-gray-50 border-gray-200 cursor-not-allowed" : "border-gray-300"} rounded-lg transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {formData.bookingBranch
                            ? branches.find(
                                (b) => b._id === formData.bookingBranch,
                              )?.name || "Select branch"
                            : "Select branch"}
                        </span>
                        {!user?.branchId && (
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isFormBranchDropdownOpen ? "rotate-180" : ""}`}
                          />
                        )}
                      </button>

                      {isFormBranchDropdownOpen && !user?.branchId && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() => setIsFormBranchDropdownOpen(false)}
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-[300px] overflow-y-auto scrollbar-hide">
                            {branches.map((branch) => (
                              <button
                                key={branch._id}
                                type="button"
                                onClick={() => {
                                  setFormData({
                                    ...formData,
                                    bookingBranch: branch._id,
                                  });
                                  setIsFormBranchDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${formData.bookingBranch === branch._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                <div className="font-medium">{branch.name}</div>
                                <div className="text-[10px] opacity-70">
                                  Code: {branch.code}
                                </div>
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {}
                <div>
                  <div className="flex justify-between items-center">
                    <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4">
                      Function Details
                    </h3>
                  </div>
                  <div className="space-y-3 sm:space-y-4">
                    {(formData.servicesSchedule || []).map(
                      (entry: any, idx: number) => (
                        <div key={idx}>
                          <div className="p-3 sm:p-4 border rounded-lg bg-gray-50">
                            <div className="flex justify-between items-center mb-3">
                              <div className="font-medium text-sm sm:text-base">
                                Service #{idx + 1}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeScheduleEntry(idx)}
                                className="text-red-600 text-sm px-2 py-1 hover:bg-red-50 rounded"
                              >
                                Remove
                              </button>
                            </div>
                            {}
                            <div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
                                <div>
                                  <label className="text-sm text-gray-600 block mb-1">
                                    Service
                                  </label>
                                  <div className="relative">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFormServiceDropdownStates(
                                          (prev) => ({
                                            ...prev,
                                            [idx]: !prev[idx],
                                          }),
                                        );
                                        setFormTypeDropdownStates((prev) => ({
                                          ...prev,
                                          [idx]: false,
                                        }));
                                      }}
                                      className="w-full h-10 px-3 flex items-center justify-between border rounded text-sm bg-white hover:border-gray-400 transition-all text-left truncate"
                                    >
                                      <span>
                                        {entry.serviceCategoryId
                                          ? (categories || []).find(
                                              (c: any) =>
                                                c._id ===
                                                entry.serviceCategoryId,
                                            )?.name || "Select"
                                          : "Select"}
                                      </span>
                                      <ChevronDown
                                        className={`w-4 h-4 text-gray-400 transition-transform ${formServiceDropdownStates[idx] ? "rotate-180" : ""}`}
                                      />
                                    </button>

                                    {formServiceDropdownStates[idx] && (
                                      <>
                                        <div
                                          className="fixed inset-0 z-[60]"
                                          onClick={() =>
                                            setFormServiceDropdownStates(
                                              (prev) => ({
                                                ...prev,
                                                [idx]: false,
                                              }),
                                            )
                                          }
                                        />
                                        <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-100 rounded-lg shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-1 duration-150 max-h-[200px] overflow-y-auto">
                                          {(categories || []).map((c: any) => (
                                            <button
                                              key={c._id}
                                              type="button"
                                              onClick={() => {
                                                updateScheduleEntry(
                                                  idx,
                                                  "serviceCategoryId",
                                                  c._id,
                                                );
                                                setFormServiceDropdownStates(
                                                  (prev) => ({
                                                    ...prev,
                                                    [idx]: false,
                                                  }),
                                                );
                                              }}
                                              className={`w-full text-left px-3 py-2 text-sm transition-colors ${entry.serviceCategoryId === c._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                            >
                                              {c.name}
                                            </button>
                                          ))}
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </div>
                                <div>
                                  <label className="text-sm text-gray-600 block mb-1">
                                    Type
                                  </label>
                                  {entry.serviceCategoryId ? (
                                    (() => {
                                      const cat = (categories || []).find(
                                        (c: any) =>
                                          c._id === entry.serviceCategoryId,
                                      );
                                      if (
                                        cat &&
                                        Array.isArray(cat.types) &&
                                        cat.types.length > 0
                                      ) {
                                        return (
                                          <div className="relative">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setFormTypeDropdownStates(
                                                  (prev) => ({
                                                    ...prev,
                                                    [idx]: !prev[idx],
                                                  }),
                                                );
                                                setFormServiceDropdownStates(
                                                  (prev) => ({
                                                    ...prev,
                                                    [idx]: false,
                                                  }),
                                                );
                                              }}
                                              className="w-full h-10 px-3 flex items-center justify-between border rounded text-sm bg-white hover:border-gray-400 transition-all text-left truncate"
                                            >
                                              <span>
                                                {Array.isArray(
                                                  entry.serviceType,
                                                )
                                                  ? entry.serviceType[0] ||
                                                    "Select type"
                                                  : entry.serviceType ||
                                                    "Select type"}
                                              </span>
                                              <ChevronDown
                                                className={`w-4 h-4 text-gray-400 transition-transform ${formTypeDropdownStates[idx] ? "rotate-180" : ""}`}
                                              />
                                            </button>

                                            {formTypeDropdownStates[idx] && (
                                              <>
                                                <div
                                                  className="fixed inset-0 z-[60]"
                                                  onClick={() =>
                                                    setFormTypeDropdownStates(
                                                      (prev) => ({
                                                        ...prev,
                                                        [idx]: false,
                                                      }),
                                                    )
                                                  }
                                                />
                                                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-100 rounded-lg shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-1 duration-150 max-h-[200px] overflow-y-auto">
                                                  {cat.types.map(
                                                    (t: string, i: number) => (
                                                      <button
                                                        key={i}
                                                        type="button"
                                                        onClick={() => {
                                                          updateScheduleEntry(
                                                            idx,
                                                            "serviceType",
                                                            t ? [t] : [],
                                                          );
                                                          setFormTypeDropdownStates(
                                                            (prev) => ({
                                                              ...prev,
                                                              [idx]: false,
                                                            }),
                                                          );
                                                        }}
                                                        className={`w-full text-left px-3 py-2 text-sm transition-colors ${(Array.isArray(entry.serviceType) ? entry.serviceType[0] === t : entry.serviceType === t) ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                                      >
                                                        {t}
                                                      </button>
                                                    ),
                                                  )}
                                                </div>
                                              </>
                                            )}
                                          </div>
                                        );
                                      }
                                      return (
                                        <input
                                          type="text"
                                          value={
                                            Array.isArray(entry.serviceType)
                                              ? entry.serviceType[0] || ""
                                              : entry.serviceType || ""
                                          }
                                          onChange={(e) =>
                                            updateScheduleEntry(
                                              idx,
                                              "serviceType",
                                              e.target.value
                                                ? [e.target.value]
                                                : [],
                                            )
                                          }
                                          placeholder="Type"
                                          className="w-full h-10 px-3 border rounded text-sm focus:ring-1 focus:ring-primary outline-none"
                                        />
                                      );
                                    })()
                                  ) : (
                                    <div className="w-full h-10 px-3 flex items-center border rounded text-sm text-gray-400 bg-gray-50 cursor-not-allowed">
                                      Select service first
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <label className="text-sm text-gray-600">
                                    Event
                                  </label>
                                  <input
                                    type="text"
                                    value={entry.event || ""}
                                    onChange={(e) =>
                                      updateScheduleEntry(
                                        idx,
                                        "event",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="e.g. Wedding, Birthday, Corporate Event"
                                    className="w-full px-3 py-2 border rounded"
                                  />
                                </div>
                                <div>
                                  <label className="text-sm text-gray-600">
                                    Date
                                  </label>
                                  <input
                                    type="date"
                                    value={entry.date || ""}
                                    onChange={(e) =>
                                      updateScheduleEntry(
                                        idx,
                                        "date",
                                        e.target.value,
                                      )
                                    }
                                    className="w-full px-3 py-2 border rounded text-base"
                                    style={{
                                      WebkitAppearance: "none",
                                      appearance: "none",
                                    }}
                                  />
                                </div>
                                <div>
                                  <label className="text-sm text-gray-600">
                                    Start Time
                                  </label>
                                  <input
                                    type="time"
                                    value={entry.startTime || ""}
                                    onChange={(e) =>
                                      updateScheduleEntry(
                                        idx,
                                        "startTime",
                                        e.target.value,
                                      )
                                    }
                                    className="w-full px-3 py-2 border rounded"
                                  />
                                </div>
                                <div>
                                  <label className="text-sm text-gray-600">
                                    End Time
                                  </label>
                                  <input
                                    type="time"
                                    value={entry.endTime || ""}
                                    onChange={(e) =>
                                      updateScheduleEntry(
                                        idx,
                                        "endTime",
                                        e.target.value,
                                      )
                                    }
                                    className="w-full px-3 py-2 border rounded"
                                  />
                                </div>
                                <div>
                                  <label className="text-sm text-gray-600">
                                    Venue Name
                                  </label>
                                  <input
                                    value={entry.venueName || ""}
                                    onChange={(e) =>
                                      updateScheduleEntry(
                                        idx,
                                        "venueName",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="Enter venue name"
                                    className="w-full px-3 py-2 border rounded"
                                  />
                                </div>
                                <div>
                                  <label className="text-sm text-gray-600">
                                    Venue Address
                                  </label>
                                  <input
                                    value={entry.venueAddress || ""}
                                    onChange={(e) =>
                                      updateScheduleEntry(
                                        idx,
                                        "venueAddress",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="Enter venue address"
                                    className="w-full px-3 py-2 border rounded"
                                  />
                                </div>
                                <div className="flex flex-col mt-1">
                                  <label className="text-sm text-gray-600">
                                    Qty
                                  </label>
                                  <input
                                    type="text"
                                    min={0}
                                    value={entry.quantity ?? 0}
                                    onChange={(e) =>
                                      updateScheduleEntry(
                                        idx,
                                        "quantity",
                                        Number(e.target.value),
                                      )
                                    }
                                    className="w-24 h-11 px-2 py-1 border rounded text-sm"
                                  />
                                </div>
                                <div className="flex flex-col mt-1">
                                  <label className="text-sm text-gray-600">
                                    Price
                                  </label>
                                  <input
                                    type="text"
                                    min={0}
                                    value={
                                      typeof entry.price === "number"
                                        ? entry.price
                                        : ""
                                    }
                                    onChange={(e) =>
                                      updateScheduleEntry(
                                        idx,
                                        "price",
                                        e.target.value === ""
                                          ? undefined
                                          : Number(e.target.value),
                                      )
                                    }
                                    className="w-28 h-11 px-2 py-1 border rounded text-sm"
                                  />
                                </div>
                                <div className="flex flex-col mt-1">
                                  <label className="text-sm text-gray-600">
                                    Amount
                                  </label>
                                  <input
                                    type="text"
                                    min={0}
                                    value={
                                      typeof entry.amount === "number"
                                        ? entry.amount
                                        : ""
                                    }
                                    onChange={(e) =>
                                      updateScheduleEntry(
                                        idx,
                                        "amount",
                                        e.target.value === ""
                                          ? undefined
                                          : Number(e.target.value),
                                      )
                                    }
                                    className="w-32 h-11 px-2 py-1 border rounded text-sm"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                              <div className="mt-3">
                                <div className="flex items-center justify-between mb-2">
                                  <label className="text-sm font-medium text-gray-700">
                                    Assign Staff
                                  </label>
                                  <div className="flex items-center space-x-2">
                                    <span className="text-sm text-gray-600">
                                      Internal
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateScheduleEntry(
                                          idx,
                                          "staffOutsource",
                                          !entry.staffOutsource,
                                        )
                                      }
                                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                        entry.staffOutsource
                                          ? "bg-primary"
                                          : "bg-gray-200"
                                      }`}
                                    >
                                      <span
                                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                          entry.staffOutsource
                                            ? "translate-x-6"
                                            : "translate-x-1"
                                        }`}
                                      />
                                    </button>
                                    <span className="text-sm text-gray-600">
                                      Outsource
                                    </span>
                                  </div>
                                </div>
                                <div className="mt-2">
                                  {(() => {
                                    const conflicts = new Set<string>();
                                    const curStart =
                                      entry.date && entry.startTime
                                        ? new Date(
                                            `${entry.date}T${entry.startTime}`,
                                          )
                                        : null;
                                    const curEnd =
                                      entry.date && entry.endTime
                                        ? new Date(
                                            `${entry.date}T${entry.endTime}`,
                                          )
                                        : null;
                                    (formData.servicesSchedule || []).forEach(
                                      (other: any, j: number) => {
                                        if (j === idx) return;
                                        if (!other.date) return;
                                        if (other.date !== entry.date) return;
                                        const oStart =
                                          other.date && other.startTime
                                            ? new Date(
                                                `${other.date}T${other.startTime}`,
                                              )
                                            : null;
                                        const oEnd =
                                          other.date && other.endTime
                                            ? new Date(
                                                `${other.date}T${other.endTime}`,
                                              )
                                            : null;

                                        const overlap = (() => {
                                          if (
                                            !curStart ||
                                            !curEnd ||
                                            !oStart ||
                                            !oEnd
                                          )
                                            return true;
                                          return (
                                            curStart <= oEnd && oStart <= curEnd
                                          );
                                        })();
                                        if (
                                          overlap &&
                                          Array.isArray(other.assignedStaff)
                                        ) {
                                          other.assignedStaff.forEach(
                                            (id: string) => conflicts.add(id),
                                          );
                                        }
                                      },
                                    );

                                    const selectedStaff =
                                      entry.assignedStaff || [];
                                    const staffDropdownOpen =
                                      staffDropdownStates[idx] || false;
                                    const isOutsourceMode =
                                      entry.staffOutsource || false;
                                    const selectedOutsourceStaff =
                                      entry.outsourceStaff || [];

                                    if (isOutsourceMode) {
                                      return (
                                        <div className="relative">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setStaffDropdownStates(
                                                (prev) => ({
                                                  ...prev,
                                                  [idx]: !staffDropdownOpen,
                                                }),
                                              )
                                            }
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-left flex items-center justify-between"
                                          >
                                            <span className="text-gray-500">
                                              {selectedOutsourceStaff.length ===
                                              0
                                                ? "Select professional clients..."
                                                : `${selectedOutsourceStaff.length} professionals selected`}
                                            </span>
                                            <svg
                                              className="w-5 h-5 text-gray-400"
                                              fill="none"
                                              stroke="currentColor"
                                              viewBox="0 0 24 24"
                                            >
                                              <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M19 9l-7 7-7-7"
                                              />
                                            </svg>
                                          </button>

                                          {staffDropdownOpen && (
                                            <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                                              {professionalClients.map(
                                                (client) => {
                                                  const isSelected = (
                                                    selectedOutsourceStaff || []
                                                  ).some((o: any) => {
                                                    let oId;

                                                    if (o.personId) {
                                                      if (
                                                        typeof o.personId ===
                                                          "object" &&
                                                        o.personId._id
                                                      ) {
                                                        oId = o.personId._id;
                                                      } else if (
                                                        typeof o.personId ===
                                                        "string"
                                                      ) {
                                                        oId = o.personId;
                                                      }
                                                    }

                                                    if (!oId) {
                                                      oId = o.clientId || o._id;
                                                    }

                                                    const match =
                                                      oId === client._id;
                                                    console.log("Checking:", {
                                                      clientName: client.name,
                                                      clientId: client._id,
                                                      oId,
                                                      match,
                                                      outsourceItem: o,
                                                    });
                                                    return match;
                                                  });
                                                  return (
                                                    <label
                                                      key={client._id}
                                                      className="flex items-center px-3 py-2 hover:bg-gray-50 cursor-pointer"
                                                    >
                                                      <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={(e) =>
                                                          handleStaffCheckboxChange(
                                                            idx,
                                                            client,
                                                            e.target.checked,
                                                          )
                                                        }
                                                        className="mr-2"
                                                      />
                                                      <span className="text-sm">
                                                        {client.name} -{" "}
                                                        {client.phone}
                                                      </span>
                                                    </label>
                                                  );
                                                },
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    }

                                    return (
                                      <>
                                        <div className="relative">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setStaffDropdownStates(
                                                (prev) => ({
                                                  ...prev,
                                                  [idx]: !staffDropdownOpen,
                                                }),
                                              )
                                            }
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-left flex items-center justify-between"
                                          >
                                            <span className="text-gray-500">
                                              {selectedStaff.length === 0
                                                ? "Select crew members..."
                                                : `${selectedStaff.length} staff selected`}
                                            </span>
                                            <svg
                                              className="w-5 h-5 text-gray-400"
                                              fill="none"
                                              stroke="currentColor"
                                              viewBox="0 0 24 24"
                                            >
                                              <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M19 9l-7 7-7-7"
                                              />
                                            </svg>
                                          </button>

                                          {staffDropdownOpen && (
                                            <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                                              {staff
                                                .filter(
                                                  (s) =>
                                                    s.isActive !== false ||
                                                    selectedStaff.includes(
                                                      s._id,
                                                    ),
                                                )
                                                .map((s) => {
                                                  const hasConflict =
                                                    conflicts.has(s._id);
                                                  const isInactive =
                                                    s.isActive === false;
                                                  const disabled =
                                                    hasConflict || isInactive;
                                                  const isSelected =
                                                    selectedStaff.includes(
                                                      s._id,
                                                    );
                                                  return (
                                                    <label
                                                      key={s._id}
                                                      className={`flex items-center px-3 py-2 hover:bg-gray-50 cursor-pointer ${
                                                        disabled
                                                          ? "opacity-50 cursor-not-allowed"
                                                          : ""
                                                      }`}
                                                    >
                                                      <input
                                                        type="checkbox"
                                                        disabled={disabled}
                                                        checked={isSelected}
                                                        onChange={(e) => {
                                                          if (disabled) return;
                                                          const checked =
                                                            e.target.checked;
                                                          const list = new Set(
                                                            selectedStaff,
                                                          );
                                                          if (checked)
                                                            list.add(s._id);
                                                          else
                                                            list.delete(s._id);
                                                          updateScheduleEntry(
                                                            idx,
                                                            "assignedStaff",
                                                            Array.from(list),
                                                          );
                                                        }}
                                                        className="mr-2"
                                                      />
                                                      <span
                                                        className={`text-sm ${
                                                          isInactive
                                                            ? "line-through text-red-500"
                                                            : disabled
                                                              ? "line-through text-gray-400"
                                                              : ""
                                                        }`}
                                                      >
                                                        {s.name}
                                                        {isInactive && (
                                                          <span className="ml-2 text-xs text-red-600">
                                                            (Inactive)
                                                          </span>
                                                        )}
                                                      </span>
                                                    </label>
                                                  );
                                                })}
                                            </div>
                                          )}
                                        </div>

                                        {selectedStaff.some((sid: string) =>
                                          needsBookingPay(
                                            staff.find((x) => x._id === sid),
                                          ),
                                        ) && (
                                          <div className="mt-3 space-y-2">
                                            <div className="text-xs font-medium text-gray-600">
                                              Paying amount for this service
                                            </div>
                                            {selectedStaff.map(
                                              (sid: string) => {
                                                const st = staff.find(
                                                  (x) => x._id === sid,
                                                );
                                                if (!needsBookingPay(st))
                                                  return null;
                                                const pay = (
                                                  entry.staffPayments || []
                                                ).find(
                                                  (p: any) => p.staff === sid,
                                                );
                                                return (
                                                  <div
                                                    key={sid}
                                                    className="flex items-center gap-3"
                                                  >
                                                    <span className="flex-1 text-sm text-gray-800 truncate">
                                                      {st?.name || "Staff"}
                                                    </span>
                                                    <label className="text-xs text-gray-600">
                                                      Amount (₹)
                                                    </label>
                                                    <input
                                                      type="number"
                                                      min={0}
                                                      required
                                                      value={pay?.amount ?? ""}
                                                      onChange={(e) => {
                                                        const rest = (
                                                          entry.staffPayments ||
                                                          []
                                                        ).filter(
                                                          (p: any) =>
                                                            p.staff !== sid,
                                                        );
                                                        updateScheduleEntry(
                                                          idx,
                                                          "staffPayments",
                                                          [
                                                            ...rest,
                                                            {
                                                              staff: sid,
                                                              name:
                                                                st?.name || "",
                                                              amount:
                                                                e.target
                                                                  .value === ""
                                                                  ? ""
                                                                  : Number(
                                                                      e.target
                                                                        .value,
                                                                    ),
                                                            },
                                                          ],
                                                        );
                                                      }}
                                                      placeholder="0"
                                                      className="w-28 px-2 py-1.5 border border-gray-300 rounded-lg text-sm"
                                                    />
                                                  </div>
                                                );
                                              },
                                            )}
                                          </div>
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>
                              </div>

                              <div className="mt-3">
                                <div className="flex items-center justify-between mb-2">
                                  <label className="text-sm font-medium text-gray-700">
                                    Select Equipment
                                  </label>
                                  <div className="flex items-center space-x-2">
                                    <span className="text-sm text-gray-600">
                                      Internal
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateScheduleEntry(
                                          idx,
                                          "equipOutsource",
                                          !entry.equipOutsource,
                                        )
                                      }
                                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                        entry.equipOutsource
                                          ? "bg-primary"
                                          : "bg-gray-200"
                                      }`}
                                    >
                                      <span
                                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                          entry.equipOutsource
                                            ? "translate-x-6"
                                            : "translate-x-1"
                                        }`}
                                      />
                                    </button>
                                    <span className="text-sm text-gray-600">
                                      Outsource
                                    </span>
                                  </div>
                                </div>

                                <div className="mt-2">
                                  {(() => {
                                    let inventoryList: any[] = [];
                                    if (
                                      inventory &&
                                      typeof inventory === "object" &&
                                      "docs" in (inventory as any) &&
                                      Array.isArray((inventory as any).docs)
                                    )
                                      inventoryList = (inventory as any).docs;
                                    else if (Array.isArray(inventory))
                                      inventoryList = inventory;
                                    const selectedCategory =
                                      inventoryCategoryFilters[idx];
                                    const baseList = selectedCategory
                                      ? (
                                          cachedInventoryByCategory[
                                            selectedCategory
                                          ] || []
                                        )
                                          .concat()
                                          .filter(Boolean)
                                      : inventoryList;

                                    const filtered = baseList.filter(
                                      (it: any) => it.forBooking !== false,
                                    );

                                    const equipConflicts = new Set<string>();
                                    const curStartE =
                                      entry.date && entry.startTime
                                        ? new Date(
                                            `${entry.date}T${entry.startTime}`,
                                          )
                                        : null;
                                    const curEndE =
                                      entry.date && entry.endTime
                                        ? new Date(
                                            `${entry.date}T${entry.endTime}`,
                                          )
                                        : null;
                                    (formData.servicesSchedule || []).forEach(
                                      (other: any, j: number) => {
                                        if (j === idx) return;
                                        if (!other.date) return;
                                        if (other.date !== entry.date) return;
                                        const oStart =
                                          other.date && other.startTime
                                            ? new Date(
                                                `${other.date}T${other.startTime}`,
                                              )
                                            : null;
                                        const oEnd =
                                          other.date && other.endTime
                                            ? new Date(
                                                `${other.date}T${other.endTime}`,
                                              )
                                            : null;
                                        const overlap = (() => {
                                          if (
                                            !curStartE ||
                                            !curEndE ||
                                            !oStart ||
                                            !oEnd
                                          )
                                            return true;
                                          return (
                                            curStartE <= oEnd &&
                                            oStart <= curEndE
                                          );
                                        })();
                                        if (
                                          overlap &&
                                          Array.isArray(
                                            other.inventorySelection,
                                          )
                                        ) {
                                          other.inventorySelection.forEach(
                                            (id: string) =>
                                              equipConflicts.add(id),
                                          );
                                        }
                                      },
                                    );

                                    const selectedEquipment =
                                      entry.inventorySelection || [];
                                    const equipDropdownOpen =
                                      equipDropdownStates[idx] || false;
                                    const isEquipOutsourceMode =
                                      entry.equipOutsource || false;
                                    const selectedOutsourceEquipment =
                                      entry.outsourceEquipment || [];

                                    if (isEquipOutsourceMode) {
                                      return (
                                        <div className="space-y-4">
                                          <div className="flex justify-between items-center">
                                            <span className="text-sm font-medium">
                                              Outsource Equipment
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                openEquipModalForAdd(idx)
                                              }
                                              className="px-3 py-1 bg-secondary text-white rounded text-sm"
                                            >
                                              Add Equipment
                                            </button>
                                          </div>

                                          {selectedOutsourceEquipment.map(
                                            (equip: any, equipIdx: number) => {
                                              const isExpanded =
                                                expandedOutsourceItems[
                                                  `${idx}-${equipIdx}`
                                                ];

                                              return (
                                                <div
                                                  key={equipIdx}
                                                  className="border rounded-lg bg-gray-50 overflow-hidden"
                                                >
                                                  <div
                                                    className="flex justify-between items-center p-3 cursor-pointer hover:bg-gray-100 transition-colors"
                                                    onClick={() =>
                                                      setExpandedOutsourceItems(
                                                        (prev) => ({
                                                          ...prev,
                                                          [`${idx}-${equipIdx}`]:
                                                            !prev[
                                                              `${idx}-${equipIdx}`
                                                            ],
                                                        }),
                                                      )
                                                    }
                                                  >
                                                    <div className="flex items-center gap-2">
                                                      <svg
                                                        className={`w-4 h-4 text-gray-500 transition-transform ${
                                                          isExpanded
                                                            ? "rotate-180"
                                                            : ""
                                                        }`}
                                                        fill="none"
                                                        viewBox="0 0 24 24"
                                                        stroke="currentColor"
                                                      >
                                                        <path
                                                          strokeLinecap="round"
                                                          strokeLinejoin="round"
                                                          strokeWidth={2}
                                                          d="M19 9l-7 7-7-7"
                                                        />
                                                      </svg>
                                                      <span className="font-medium text-sm">
                                                        Equipment #
                                                        {equipIdx + 1}{" "}
                                                        {equip.name
                                                          ? `- ${equip.name}`
                                                          : ""}
                                                      </span>
                                                    </div>
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        const next = (
                                                          entry.outsourceEquipment ||
                                                          []
                                                        ).filter(
                                                          (_: any, i: number) =>
                                                            i !== equipIdx,
                                                        );
                                                        setOutsourceEquipmentAndForm(
                                                          idx,
                                                          next,
                                                        );
                                                      }}
                                                      className="text-red-600 text-sm hover:underline"
                                                    >
                                                      Remove
                                                    </button>
                                                  </div>

                                                  {isExpanded && (
                                                    <div className="p-4 border-t border-gray-200">
                                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                        <div>
                                                          <label className="text-xs text-gray-600">
                                                            SKU
                                                          </label>
                                                          <input
                                                            type="text"
                                                            value={
                                                              equip.sku || ""
                                                            }
                                                            onChange={(e) => {
                                                              const updated = [
                                                                ...selectedOutsourceEquipment,
                                                              ];
                                                              updated[
                                                                equipIdx
                                                              ] = {
                                                                ...updated[
                                                                  equipIdx
                                                                ],
                                                                sku: e.target
                                                                  .value,
                                                              };
                                                              setOutsourceEquipmentAndForm(
                                                                idx,
                                                                updated,
                                                              );
                                                            }}
                                                            className="w-full px-2 py-1 border rounded text-sm"
                                                          />
                                                        </div>
                                                        <div>
                                                          <label className="text-xs text-gray-600">
                                                            Model No
                                                          </label>
                                                          <input
                                                            type="text"
                                                            value={
                                                              equip.modelNo ||
                                                              ""
                                                            }
                                                            onChange={(e) => {
                                                              const updated = [
                                                                ...selectedOutsourceEquipment,
                                                              ];
                                                              updated[
                                                                equipIdx
                                                              ] = {
                                                                ...updated[
                                                                  equipIdx
                                                                ],
                                                                modelNo:
                                                                  e.target
                                                                    .value,
                                                              };
                                                              setOutsourceEquipmentAndForm(
                                                                idx,
                                                                updated,
                                                              );
                                                            }}
                                                            className="w-full px-2 py-1 border rounded text-sm"
                                                          />
                                                        </div>
                                                        <div>
                                                          <label className="text-xs text-gray-600">
                                                            Equipment Name
                                                          </label>
                                                          <input
                                                            type="text"
                                                            value={
                                                              equip.name || ""
                                                            }
                                                            onChange={(e) => {
                                                              const updated = [
                                                                ...selectedOutsourceEquipment,
                                                              ];
                                                              updated[
                                                                equipIdx
                                                              ] = {
                                                                ...updated[
                                                                  equipIdx
                                                                ],
                                                                name: e.target
                                                                  .value,
                                                              };
                                                              setOutsourceEquipmentAndForm(
                                                                idx,
                                                                updated,
                                                              );
                                                            }}
                                                            className="w-full px-2 py-1 border rounded text-sm"
                                                          />
                                                        </div>
                                                        <div>
                                                          <label className="text-xs text-gray-600">
                                                            Brand
                                                          </label>
                                                          <input
                                                            type="text"
                                                            value={
                                                              equip.brand || ""
                                                            }
                                                            onChange={(e) => {
                                                              const updated = [
                                                                ...selectedOutsourceEquipment,
                                                              ];
                                                              updated[
                                                                equipIdx
                                                              ] = {
                                                                ...updated[
                                                                  equipIdx
                                                                ],
                                                                brand:
                                                                  e.target
                                                                    .value,
                                                              };
                                                              setOutsourceEquipmentAndForm(
                                                                idx,
                                                                updated,
                                                              );
                                                            }}
                                                            className="w-full px-2 py-1 border rounded text-sm"
                                                          />
                                                        </div>
                                                        <div>
                                                          <label className="text-xs text-gray-600">
                                                            Quantity
                                                          </label>
                                                          <input
                                                            type="text"
                                                            min="1"
                                                            value={
                                                              equip.qty || 1
                                                            }
                                                            onChange={(e) => {
                                                              const updated = [
                                                                ...selectedOutsourceEquipment,
                                                              ];
                                                              updated[
                                                                equipIdx
                                                              ] = {
                                                                ...updated[
                                                                  equipIdx
                                                                ],
                                                                qty:
                                                                  parseInt(
                                                                    e.target
                                                                      .value,
                                                                  ) || 1,
                                                              };
                                                              setOutsourceEquipmentAndForm(
                                                                idx,
                                                                updated,
                                                              );
                                                            }}
                                                            className="w-full px-2 py-1 border rounded text-sm"
                                                          />
                                                        </div>
                                                        <div>
                                                          <label className="text-xs text-gray-600">
                                                            Renting Amount
                                                          </label>
                                                          <input
                                                            type="text"
                                                            min="0"
                                                            value={
                                                              equip.rentingAmount ||
                                                              0
                                                            }
                                                            onChange={(e) => {
                                                              const updated = [
                                                                ...selectedOutsourceEquipment,
                                                              ];
                                                              updated[
                                                                equipIdx
                                                              ] = {
                                                                ...updated[
                                                                  equipIdx
                                                                ],
                                                                rentingAmount:
                                                                  parseFloat(
                                                                    e.target
                                                                      .value,
                                                                  ) || 0,
                                                              };
                                                              setOutsourceEquipmentAndForm(
                                                                idx,
                                                                updated,
                                                              );
                                                            }}
                                                            className="w-full px-2 py-1 border rounded text-sm"
                                                          />
                                                        </div>
                                                        <div>
                                                          <label className="text-xs text-gray-600">
                                                            Renting From
                                                            (Professional)
                                                          </label>
                                                          <div className="relative">
                                                            <button
                                                              type="button"
                                                              onClick={() => {
                                                                const key = `${idx}-${equipIdx}`;
                                                                setRentingFromDropdownStates(
                                                                  (prev) => ({
                                                                    ...prev,
                                                                    [key]:
                                                                      !prev[
                                                                        key
                                                                      ],
                                                                  }),
                                                                );
                                                              }}
                                                              className={`w-full flex items-center justify-between px-2 py-1.5 bg-white border ${rentingFromDropdownStates[`${idx}-${equipIdx}`] ? "border-primary ring-1 ring-primary/20" : "border-gray-300"} rounded text-xs transition-all outline-none text-gray-700 shadow-sm hover:border-gray-400`}
                                                            >
                                                              <span className="truncate">
                                                                {equip.rentingFromPersonId
                                                                  ? professionalClients.find(
                                                                      (c) =>
                                                                        c._id ===
                                                                        (typeof equip.rentingFromPersonId ===
                                                                        "object"
                                                                          ? equip
                                                                              .rentingFromPersonId
                                                                              ?._id
                                                                          : equip.rentingFromPersonId),
                                                                    )?.name ||
                                                                    "Select professional..."
                                                                  : "Select professional..."}
                                                              </span>
                                                              <ChevronDown
                                                                className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${rentingFromDropdownStates[`${idx}-${equipIdx}`] ? "rotate-180" : ""}`}
                                                              />
                                                            </button>

                                                            {rentingFromDropdownStates[
                                                              `${idx}-${equipIdx}`
                                                            ] && (
                                                              <>
                                                                <div
                                                                  className="fixed inset-0 z-[60]"
                                                                  onClick={() =>
                                                                    setRentingFromDropdownStates(
                                                                      (
                                                                        prev,
                                                                      ) => ({
                                                                        ...prev,
                                                                        [`${idx}-${equipIdx}`]: false,
                                                                      }),
                                                                    )
                                                                  }
                                                                />
                                                                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-100 rounded shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-1 duration-150 max-h-[160px] overflow-y-auto scrollbar-hide">
                                                                  <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                      const updated =
                                                                        [
                                                                          ...selectedOutsourceEquipment,
                                                                        ];
                                                                      updated[
                                                                        equipIdx
                                                                      ] = {
                                                                        ...updated[
                                                                          equipIdx
                                                                        ],
                                                                        rentingFromPersonId:
                                                                          "",
                                                                        rentingFromPersonName:
                                                                          "",
                                                                        rentingFromPersonPhone:
                                                                          "",
                                                                        rentingFromPersonEmail:
                                                                          "",
                                                                      };
                                                                      setOutsourceEquipmentAndForm(
                                                                        idx,
                                                                        updated,
                                                                      );
                                                                      setRentingFromDropdownStates(
                                                                        (
                                                                          prev,
                                                                        ) => ({
                                                                          ...prev,
                                                                          [`${idx}-${equipIdx}`]: false,
                                                                        }),
                                                                      );
                                                                    }}
                                                                    className={`w-full text-left px-3 py-1.5 text-xs transition-colors ${!equip.rentingFromPersonId ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                                                  >
                                                                    None
                                                                  </button>
                                                                  {professionalClients.map(
                                                                    (pc) => (
                                                                      <button
                                                                        key={
                                                                          pc._id
                                                                        }
                                                                        type="button"
                                                                        onClick={() => {
                                                                          const updated =
                                                                            [
                                                                              ...selectedOutsourceEquipment,
                                                                            ];
                                                                          updated[
                                                                            equipIdx
                                                                          ] = {
                                                                            ...updated[
                                                                              equipIdx
                                                                            ],
                                                                            rentingFromPersonId:
                                                                              pc._id,
                                                                            rentingFromPersonName:
                                                                              pc.name,
                                                                            rentingFromPersonPhone:
                                                                              pc.phone,
                                                                            rentingFromPersonEmail:
                                                                              pc.email ||
                                                                              "",
                                                                          };
                                                                          setOutsourceEquipmentAndForm(
                                                                            idx,
                                                                            updated,
                                                                          );
                                                                          setRentingFromDropdownStates(
                                                                            (
                                                                              prev,
                                                                            ) => ({
                                                                              ...prev,
                                                                              [`${idx}-${equipIdx}`]: false,
                                                                            }),
                                                                          );
                                                                        }}
                                                                        className={`w-full text-left px-3 py-1.5 text-xs transition-colors ${(typeof equip.rentingFromPersonId === "object" ? equip.rentingFromPersonId?._id : equip.rentingFromPersonId) === pc._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                                                      >
                                                                        <div className="font-medium">
                                                                          {
                                                                            pc.name
                                                                          }
                                                                        </div>
                                                                        <div className="text-[9px] opacity-70">
                                                                          {
                                                                            pc.phone
                                                                          }
                                                                        </div>
                                                                      </button>
                                                                    ),
                                                                  )}
                                                                </div>
                                                              </>
                                                            )}
                                                          </div>
                                                        </div>
                                                        <div>
                                                          <label className="text-xs text-gray-600">
                                                            Email
                                                          </label>
                                                          <input
                                                            type="email"
                                                            value={
                                                              equip.email || ""
                                                            }
                                                            onChange={(e) => {
                                                              const updated = [
                                                                ...selectedOutsourceEquipment,
                                                              ];
                                                              updated[
                                                                equipIdx
                                                              ] = {
                                                                ...updated[
                                                                  equipIdx
                                                                ],
                                                                email:
                                                                  e.target
                                                                    .value,
                                                              };
                                                              setOutsourceEquipmentAndForm(
                                                                idx,
                                                                updated,
                                                              );
                                                            }}
                                                            className="w-full px-2 py-1 border rounded text-sm"
                                                          />
                                                        </div>
                                                        <div>
                                                          <label className="text-xs text-gray-600">
                                                            Phone
                                                          </label>
                                                          <input
                                                            type="tel"
                                                            value={
                                                              equip.phone || ""
                                                            }
                                                            onChange={(e) => {
                                                              const updated = [
                                                                ...selectedOutsourceEquipment,
                                                              ];
                                                              updated[
                                                                equipIdx
                                                              ] = {
                                                                ...updated[
                                                                  equipIdx
                                                                ],
                                                                phone:
                                                                  e.target
                                                                    .value,
                                                              };
                                                              setOutsourceEquipmentAndForm(
                                                                idx,
                                                                updated,
                                                              );
                                                            }}
                                                            className="w-full px-2 py-1 border rounded text-sm"
                                                          />
                                                        </div>
                                                        <div className="md:col-span-2">
                                                          <label className="text-xs text-gray-600">
                                                            Address
                                                          </label>
                                                          <textarea
                                                            value={
                                                              equip.address ||
                                                              ""
                                                            }
                                                            onChange={(e) => {
                                                              const updated = [
                                                                ...selectedOutsourceEquipment,
                                                              ];
                                                              updated[
                                                                equipIdx
                                                              ] = {
                                                                ...updated[
                                                                  equipIdx
                                                                ],
                                                                address:
                                                                  e.target
                                                                    .value,
                                                              };
                                                              setOutsourceEquipmentAndForm(
                                                                idx,
                                                                updated,
                                                              );
                                                            }}
                                                            rows={2}
                                                            className="w-full px-2 py-1 border rounded text-sm"
                                                          />
                                                        </div>
                                                      </div>
                                                    </div>
                                                  )}
                                                </div>
                                              );
                                            },
                                          )}
                                        </div>
                                      );
                                    }

                                    return (
                                      <div className="relative">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEquipDropdownStates((prev) => ({
                                              ...prev,
                                              [idx]: !equipDropdownOpen,
                                            }))
                                          }
                                          className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-left flex items-center justify-between"
                                        >
                                          <span className="text-gray-500">
                                            {selectedEquipment.length === 0
                                              ? "Select equipment..."
                                              : `${selectedEquipment.length} items selected`}
                                          </span>
                                          <svg
                                            className="w-5 h-5 text-gray-400"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                          >
                                            <path
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                              strokeWidth={2}
                                              d="M19 9l-7 7-7-7"
                                            />
                                          </svg>
                                        </button>

                                        {equipDropdownOpen && (
                                          <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                                            {filtered.map((it: any) => {
                                              const disabled =
                                                equipConflicts.has(it._id);
                                              const isSelected =
                                                selectedEquipment.includes(
                                                  it._id,
                                                );
                                              return (
                                                <label
                                                  key={it._id}
                                                  className={`flex items-center px-3 py-2 hover:bg-gray-50 cursor-pointer ${
                                                    disabled
                                                      ? "opacity-50 cursor-not-allowed"
                                                      : ""
                                                  }`}
                                                >
                                                  <input
                                                    type="checkbox"
                                                    disabled={disabled}
                                                    checked={isSelected}
                                                    onChange={(e) => {
                                                      if (disabled) return;
                                                      const checked =
                                                        e.target.checked;
                                                      const list = new Set(
                                                        selectedEquipment,
                                                      );
                                                      if (checked)
                                                        list.add(it._id);
                                                      else list.delete(it._id);
                                                      updateScheduleEntry(
                                                        idx,
                                                        "inventorySelection",
                                                        Array.from(list),
                                                      );
                                                    }}
                                                    className="mr-2"
                                                  />
                                                  <span
                                                    className={`text-sm ${
                                                      disabled
                                                        ? "line-through text-gray-400"
                                                        : ""
                                                    }`}
                                                  >
                                                    {it.name} ({it.category})
                                                  </span>
                                                </label>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })()}
                                </div>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        setInventoryCategoryFilters((prev) => ({
                                          ...prev,
                                          [idx]: "__ALL__",
                                        }));
                                        if (
                                          !cachedInventoryByCategory["__ALL__"]
                                        ) {
                                          const params: any = { limit: 10000 };
                                          if (formData.bookingBranch)
                                            params.branch =
                                              formData.bookingBranch;
                                          else if (user && user.branchId)
                                            params.branch = user.branchId;
                                          const res: any =
                                            await inventoryAPI.getInventory(
                                              params,
                                            );
                                          const invData = res.data || res;
                                          const docs =
                                            invData.docs ||
                                            invData.data ||
                                            invData.items ||
                                            invData ||
                                            [];
                                          const list = Array.isArray(docs)
                                            ? docs
                                            : [];
                                          list.sort((a: any, b: any) =>
                                            (a.name || "").localeCompare(
                                              b.name || "",
                                            ),
                                          );
                                          setCachedInventoryByCategory(
                                            (prev) => ({
                                              ...prev,
                                              ["__ALL__"]: list,
                                            }),
                                          );
                                        }
                                      } catch (err) {
                                        console.warn(
                                          "Failed to fetch full inventory for All",
                                          err,
                                        );

                                        setInventoryCategoryFilters((prev) => ({
                                          ...prev,
                                          [idx]: "",
                                        }));
                                      }
                                    }}
                                    className={`px-2 py-1 text-xs rounded ${
                                      inventoryCategoryFilters[idx] ===
                                        "__ALL__" ||
                                      !inventoryCategoryFilters[idx]
                                        ? "bg-primary text-white"
                                        : "bg-gray-100 text-gray-700"
                                    }`}
                                  >
                                    All
                                  </button>
                                  {(Array.isArray(inventoryCategories)
                                    ? inventoryCategories
                                    : []
                                  ).map((c: any) => (
                                    <button
                                      key={c}
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          setInventoryCategoryFilters(
                                            (prev) => ({
                                              ...prev,
                                              [idx]: c,
                                            }),
                                          );
                                          if (!cachedInventoryByCategory[c]) {
                                            const params: any = { category: c };

                                            if (formData.bookingBranch)
                                              params.branch =
                                                formData.bookingBranch;
                                            else if (user && user.branchId)
                                              params.branch = user.branchId;
                                            const res: any =
                                              await inventoryAPI.getInventory(
                                                params,
                                              );
                                            const invData = res.data || res;
                                            const docs =
                                              invData.docs ||
                                              invData.data ||
                                              invData.items ||
                                              invData ||
                                              [];
                                            const list = Array.isArray(docs)
                                              ? docs
                                              : [];
                                            list.sort((a: any, b: any) =>
                                              (a.name || "").localeCompare(
                                                b.name || "",
                                              ),
                                            );
                                            setCachedInventoryByCategory(
                                              (prev) => ({
                                                ...prev,
                                                [c]: list,
                                              }),
                                            );
                                          }
                                        } catch (err) {
                                          console.warn(
                                            "Failed to fetch inventory for category",
                                            c,
                                            err,
                                          );
                                        }
                                      }}
                                      className={`px-2 py-1 text-xs rounded ${
                                        inventoryCategoryFilters[idx] === c
                                          ? "bg-primary text-white"
                                          : "bg-gray-100 text-gray-700"
                                      }`}
                                    >
                                      {c}
                                    </button>
                                  ))}
                                  <div className="w-full sm:w-auto flex justify-end flex-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        insertScheduleEntryAfter(idx)
                                      }
                                      className="w-full sm:w-auto px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-700 transition-colors"
                                    >
                                      + Add
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                </div>
                <div>
                  <div className="mt-4 p-3 sm:p-4 bg-white rounded-lg border border-gray-200">
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                      <div>
                        <div className="text-xs text-gray-500">GST</div>
                        <div className="flex items-center space-x-3 mt-2">
                          <label className="text-sm">Apply GST</label>
                          <input
                            type="checkbox"
                            checked={formData.applyGST}
                            onChange={(e) => {
                              const apply = e.target.checked;
                              const subtotal = computeSubtotalFromForm();
                              const gstRate = formData.gstRate || 18;
                              const computedGst = apply
                                ? Number(
                                    (subtotal * (gstRate / 100)).toFixed(2),
                                  )
                                : 0;
                              setFormData((prev) => {
                                const baseTotal =
                                  Number(prev.totalAmount) > 0
                                    ? Number(prev.totalAmount)
                                    : subtotal;
                                const finalDefault = Number(
                                  (
                                    baseTotal +
                                    (apply && !prev.gstIncluded
                                      ? computedGst
                                      : prev.gstIncluded
                                        ? 0
                                        : computedGst) -
                                    (prev.discountAmount || 0)
                                  ).toFixed(2),
                                );
                                return {
                                  ...prev,
                                  applyGST: apply,
                                  gstAmount: computedGst,
                                  finalAmount: prev.manualFinal
                                    ? prev.finalAmount
                                    : finalDefault,
                                };
                              });
                            }}
                          />
                        </div>
                        {formData.applyGST && (
                          <div className="mt-2">
                            <div className="flex flex-col">
                              <div className="flex flex-row gap-2">
                                <input
                                  type="radio"
                                  name={`gstIncluded_${Math.random()}`}
                                  checked={formData.gstIncluded}
                                  onChange={() => {
                                    const subtotal = computeSubtotalFromForm();
                                    const gstRate = formData.gstRate || 18;

                                    const includedTotal =
                                      Number(formData.totalAmount) > 0
                                        ? Number(formData.totalAmount)
                                        : subtotal;
                                    const gstAmount = Number(
                                      (
                                        includedTotal *
                                        (gstRate / (100 + gstRate))
                                      ).toFixed(2),
                                    );
                                    const finalDefault = Number(
                                      (
                                        includedTotal -
                                        (formData.discountAmount || 0)
                                      ).toFixed(2),
                                    );
                                    setFormData((prev) => ({
                                      ...prev,
                                      applyGST: true,
                                      gstIncluded: true,
                                      gstAmount,
                                      finalAmount: prev.manualFinal
                                        ? prev.finalAmount
                                        : finalDefault,
                                    }));
                                  }}
                                />
                                <label className="text-sm">Included</label>
                              </div>

                              <div className="flex flex-row gap-2 mt-3">
                                <input
                                  type="radio"
                                  name={`gstIncluded_${Math.random()}`}
                                  checked={!formData.gstIncluded}
                                  onChange={() => {
                                    const subtotal = computeSubtotalFromForm();
                                    const gstRate = formData.gstRate || 18;
                                    const gstAmount = Number(
                                      (subtotal * (gstRate / 100)).toFixed(2),
                                    );
                                    const total = Number(
                                      (
                                        (Number(formData.totalAmount) > 0
                                          ? Number(formData.totalAmount)
                                          : subtotal) + gstAmount
                                      ).toFixed(2),
                                    );
                                    const finalDefault = Number(
                                      (
                                        total - (formData.discountAmount || 0)
                                      ).toFixed(2),
                                    );
                                    setFormData((prev) => ({
                                      ...prev,
                                      applyGST: true,
                                      gstIncluded: false,
                                      gstAmount,
                                      finalAmount: prev.manualFinal
                                        ? prev.finalAmount
                                        : finalDefault,
                                    }));
                                  }}
                                />
                                <label className="text-sm cursor-pointer">
                                  Not Included (+{formData.gstRate || 18}%)
                                </label>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="text-xs text-gray-500">Discount</div>
                        <div className="mt-2">
                          <input
                            type="text"
                            min={0}
                            value={formData.discountAmount || 0}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                discountAmount: Number(e.target.value) || 0,

                                finalAmount: prev.manualFinal
                                  ? prev.finalAmount
                                  : Number(
                                      (
                                        (Number(prev.totalAmount) > 0
                                          ? Number(prev.totalAmount)
                                          : computeSubtotalFromForm(prev)) +
                                        (prev.applyGST && !prev.gstIncluded
                                          ? Number(
                                              (
                                                computeSubtotalFromForm(prev) *
                                                (prev.gstRate / 100)
                                              ).toFixed(2),
                                            )
                                          : 0) -
                                        Number(e.target.value || 0)
                                      ).toFixed(2),
                                    ),
                              }))
                            }
                            className="w-full px-2 py-1 border rounded"
                          />
                          <div className="text-sm text-gray-500 mt-1">
                            Discount will be subtracted from final total
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-gray-500">
                          Advance Amount
                        </div>
                        <div className="mt-2">
                          <input
                            type="text"
                            min={0}
                            value={formData.advanceAmount || 0}
                            onChange={(e) => {
                              const val = Number(e.target.value || 0);
                              setFormData((prev) => {
                                const subtotal = computeSubtotalFromForm(prev);
                                const baseTotal =
                                  Number(prev.totalAmount) > 0
                                    ? Number(prev.totalAmount)
                                    : subtotal;
                                const gstRate = prev.gstRate || 18;
                                const gst =
                                  prev.applyGST && !prev.gstIncluded
                                    ? Number(
                                        (subtotal * (gstRate / 100)).toFixed(2),
                                      )
                                    : 0;

                                const recomputedFinal = Number(
                                  (
                                    baseTotal +
                                    gst -
                                    (prev.discountAmount || 0)
                                  ).toFixed(2),
                                );
                                return {
                                  ...prev,
                                  advanceAmount: val,
                                  finalAmount: prev.manualFinal
                                    ? prev.finalAmount
                                    : recomputedFinal,
                                };
                              });
                            }}
                            className="w-full px-2 py-1 border rounded"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-gray-500">GST Amount</div>
                        <div className="mt-2 text-sm text-gray-900 font-medium">
                          ₹{(formData.gstAmount || 0).toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500">
                          Final Amount
                        </div>
                        <div className="mt-2">
                          <input
                            type="text"
                            value={formData.finalAmount}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                finalAmount: Number(e.target.value || 0),
                                manualFinal: true,
                              }))
                            }
                            className="w-full px-3 py-2 border rounded"
                          />
                          <div className="text-sm text-gray-500 mt-1">
                            Editable final total after GST & discount
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="mt-6 sm:mt-8">
                  <h3 className="text-base sm:text-lg font-medium text-gray-900 mb-3 sm:mb-4">
                    Output Specifications
                  </h3>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="flex items-start space-x-3">
                      <input
                        type="checkbox"
                        id="videoOutputEnabled"
                        checked={formData.videoOutputEnabled}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            videoOutputEnabled: e.target.checked,
                            videoOutput: e.target.checked
                              ? formData.videoOutput
                              : "",
                          })
                        }
                        className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      />
                      <div className="flex-1">
                        <label
                          htmlFor="videoOutputEnabled"
                          className="text-sm font-medium text-gray-700 cursor-pointer"
                        >
                          Video Output
                        </label>
                        {formData.videoOutputEnabled && (
                          <input
                            type="text"
                            value={formData.videoOutput}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                videoOutput: e.target.value,
                              })
                            }
                            className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            placeholder="e.g. Full HD, 4K, etc."
                          />
                        )}
                      </div>
                    </div>

                    {}
                    <div className="flex items-start space-x-3">
                      <input
                        type="checkbox"
                        id="photoOutputEnabled"
                        checked={formData.photoOutputEnabled}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            photoOutputEnabled: e.target.checked,
                            photoOutput: e.target.checked
                              ? formData.photoOutput
                              : "",
                          })
                        }
                        className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      />
                      <div className="flex-1">
                        <label
                          htmlFor="photoOutputEnabled"
                          className="text-sm font-medium text-gray-700 cursor-pointer"
                        >
                          Photo Output
                        </label>
                        {formData.photoOutputEnabled && (
                          <input
                            type="text"
                            value={formData.photoOutput}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                photoOutput: e.target.value,
                              })
                            }
                            className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            placeholder="e.g. JPEG, RAW, etc."
                          />
                        )}
                      </div>
                    </div>

                    {}
                    <div className="flex items-start space-x-3">
                      <input
                        type="checkbox"
                        id="rawOutputEnabled"
                        checked={formData.rawOutputEnabled}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            rawOutputEnabled: e.target.checked,
                            rawOutput: e.target.checked
                              ? formData.rawOutput
                              : "",
                          })
                        }
                        className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      />
                      <div className="flex-1">
                        <label
                          htmlFor="rawOutputEnabled"
                          className="text-sm font-medium text-gray-700 cursor-pointer"
                        >
                          Raw Output
                        </label>
                        {formData.rawOutputEnabled && (
                          <input
                            type="text"
                            value={formData.rawOutput}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                rawOutput: e.target.value,
                              })
                            }
                            className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            placeholder="e.g. RAW files, unedited footage, etc."
                          />
                        )}
                      </div>
                    </div>

                    {}
                    <div className="flex items-start space-x-3">
                      <input
                        type="checkbox"
                        id="audioOutputEnabled"
                        checked={formData.audioOutputEnabled}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            audioOutputEnabled: e.target.checked,
                            audioOutput: e.target.checked
                              ? formData.audioOutput
                              : "",
                          })
                        }
                        className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      />
                      <div className="flex-1">
                        <label
                          htmlFor="audioOutputEnabled"
                          className="text-sm font-medium text-gray-700 cursor-pointer"
                        >
                          Audio Output
                        </label>
                        {formData.audioOutputEnabled && (
                          <input
                            type="text"
                            value={formData.audioOutput}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                audioOutput: e.target.value,
                              })
                            }
                            className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            placeholder="e.g. WAV, MP3, etc."
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Photo Selection WhatsApp — send gallery link to client */}
                {selectedBooking && (
                  <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-xl">
                    <p className="text-sm font-semibold text-green-800 mb-3">
                      Send Photo Selection Link via WhatsApp
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">
                          Gallery Link
                        </label>
                        <input
                          type="text"
                          id="wa_gallery_link"
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          placeholder="https://gallery.example.com/abc"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">
                          Access Code
                        </label>
                        <input
                          type="text"
                          id="wa_access_code"
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          placeholder="XY7K29"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">
                          Expiry Date (optional)
                        </label>
                        <input
                          type="text"
                          id="wa_expiry"
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          placeholder="31 Dec 2024"
                        />
                      </div>
                    </div>
                    <WhatsAppButton
                      entityType="photo_selection"
                      entityId={selectedBooking._id}
                      templateName="photo_selection"
                      templateDisplayName="Photo Selection Link"
                      recipientPhone={
                        (selectedBooking.client as any)?.whatsapp ||
                        selectedBooking.client?.phone ||
                        ""
                      }
                      recipientName={selectedBooking.client?.name || ""}
                      recipientType="client"
                      size="md"
                      label="Send Gallery Link"
                      variablePreview={[
                        {
                          label: "Client",
                          value: selectedBooking.client?.name || "",
                        },
                        {
                          label: "Selection Deadline",
                          value: "(from Deadline field above)",
                        },
                        {
                          label: "Gallery Link",
                          value: "(from Gallery Link field above)",
                        },
                        {
                          label: "Access Code",
                          value: "(from Access Code field above)",
                        },
                      ]}
                      components={(() => {
                        const link =
                          (
                            document.getElementById(
                              "wa_gallery_link",
                            ) as HTMLInputElement
                          )?.value || "See gallery link";
                        const code =
                          (
                            document.getElementById(
                              "wa_access_code",
                            ) as HTMLInputElement
                          )?.value || "N/A";
                        const deadline =
                          (
                            document.getElementById(
                              "wa_expiry",
                            ) as HTMLInputElement
                          )?.value || "As soon as possible";
                        return [
                          {
                            type: "body",
                            parameters: [
                              {
                                type: "text",
                                text: selectedBooking.client?.name || "",
                              },
                              { type: "text", text: deadline },
                              { type: "text", text: link },
                              { type: "text", text: code },
                            ],
                          },
                        ];
                      })()}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 mt-4 sm:mt-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Notes
                    </label>
                    <textarea
                      value={formData.notes}
                      onChange={(e) =>
                        setFormData({ ...formData, notes: e.target.value })
                      }
                      className="w-full h-20 sm:h-12 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                      rows={3}
                      placeholder="Any additional notes..."
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row justify-end items-stretch sm:items-center space-y-2 sm:space-y-0 sm:space-x-3 pt-0 sm:pt-6 border-t border-gray-200 sm:border-t-0">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setIsFormStatusDropdownOpen(
                            !isFormStatusDropdownOpen,
                          );
                          setIsFormClientDropdownOpen(false);
                          setIsFormBranchDropdownOpen(false);
                        }}
                        className={`w-full sm:w-48 h-10 flex items-center justify-between px-3 bg-white border ${isFormStatusDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {formData.status.charAt(0).toUpperCase() +
                            formData.status.slice(1).replace("_", " ")}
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
                          <div className="absolute bottom-full left-0 right-0 mb-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-bottom-2 duration-200">
                            {[
                              "enquiry",
                              "pending",
                              "confirmed",
                              "in_progress",
                              "completed",
                              "cancelled",
                            ].map((status) => (
                              <button
                                key={status}
                                type="button"
                                onClick={() => {
                                  setFormData({ ...formData, status });
                                  setIsFormStatusDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${formData.status === status ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                {status.charAt(0).toUpperCase() +
                                  status.slice(1).replace("_", " ")}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                    {selectedBooking &&
                      getRemainingAmount(selectedBooking) > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!selectedBooking) return;
                            if (
                              !window.confirm(
                                "Mark this booking as paid? This will set remaining amount to 0 and mark payment as completed.",
                              )
                            )
                              return;
                            try {
                              setSubmitting(true);
                              const currentTotal =
                                selectedBooking.pricing?.totalAmount ??
                                formData.totalAmount;
                              const currentAdvance =
                                selectedBooking.pricing?.advanceAmount ??
                                formData.advanceAmount ??
                                0;
                              const updatedPricing = {
                                subtotal:
                                  selectedBooking.pricing?.subtotal ??
                                  currentTotal,
                                totalAmount: currentTotal,
                                gstRate:
                                  (selectedBooking.pricing as any)?.gstRate ??
                                  0,
                                gstIncluded:
                                  (selectedBooking.pricing as any)
                                    ?.gstIncluded ?? false,
                                gstAmount:
                                  (selectedBooking.pricing as any)?.gstAmount ??
                                  0,
                                advanceAmount: Math.max(
                                  currentAdvance,
                                  currentTotal,
                                ),
                                remainingAmount: 0,
                              };

                              const res: any = await bookingAPI.updateBooking(
                                selectedBooking._id,
                                {
                                  paymentStatus: "completed",
                                  pricing: updatedPricing,
                                },
                              );
                              const updated = res?.data;
                              addNotification({
                                type: "success",
                                title: "Payment",
                                message: "Marked booking as paid",
                              });
                              if (updated) {
                                setBookings((prev) =>
                                  (prev || []).map((b) =>
                                    b._id === updated._id ? updated : b,
                                  ),
                                );
                              } else {
                                await fetchData();
                              }
                              setShowEditModal(false);
                              setSelectedBooking(null);
                              resetForm();
                            } catch (error: unknown) {
                              addNotification({
                                type: "error",
                                title: "Error",
                                message:
                                  error instanceof Error
                                    ? error.message
                                    : "Failed to mark as paid",
                              });
                            } finally {
                              setSubmitting(false);
                            }
                          }}
                          className="h-10 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors w-full sm:w-auto"
                        >
                          Mark as Paid
                        </button>
                      )}

                    {selectedBooking &&
                      selectedBooking.status !== "completed" && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!selectedBooking) return;
                            if (
                              !window.confirm(
                                "Mark this booking as complete? This will set booking status to completed.",
                              )
                            )
                              return;
                            try {
                              setSubmitting(true);
                              const res: any = await bookingAPI.updateBooking(
                                selectedBooking._id,
                                { status: "completed" },
                              );
                              const updated = res?.data;
                              addNotification({
                                type: "success",
                                title: "Status",
                                message: "Marked booking as completed",
                              });
                              if (updated) {
                                setBookings((prev) =>
                                  (prev || []).map((b) =>
                                    b._id === updated._id ? updated : b,
                                  ),
                                );
                              } else {
                                await fetchData();
                              }
                              setShowEditModal(false);
                              setSelectedBooking(null);
                              resetForm();
                            } catch (error: unknown) {
                              addNotification({
                                type: "error",
                                title: "Error",
                                message:
                                  error instanceof Error
                                    ? error.message
                                    : "Failed to mark as completed",
                              });
                            } finally {
                              setSubmitting(false);
                            }
                          }}
                          className="h-10 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors w-full sm:w-auto"
                        >
                          Mark as Complete
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddModal(false);
                        setShowEditModal(false);
                        setSelectedBooking(null);
                        resetForm();
                      }}
                      className="h-10 px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors w-full sm:w-auto"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-10 px-2 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 flex items-center justify-center w-full sm:w-auto"
                    >
                      {submitting && (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      )}
                      {selectedBooking ? "Update" : "Create"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {}
      {showPDFModal && pdfBookingData && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white shadow-2xl rounded-xl w-full max-w-5xl max-h-[95vh] flex flex-col">
            {}
            <div className="flex justify-between items-center px-6 py-4 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-800">
                {pdfBookingData.status === "enquiry"
                  ? "Quotation Preview"
                  : "Invoice Preview"}
              </h2>
              <div className="flex items-center space-x-3">
                <button
                  onClick={handlePrint}
                  className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all shadow-sm hover:shadow-md font-medium"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Print/Download
                </button>
                {/* Send this exact PDF via WhatsApp */}
                {pdfBookingData &&
                  (() => {
                    const clientPhone =
                      pdfBookingData.clientWhatsapp ||
                      pdfBookingData.clientPhone ||
                      "";
                    const isEnquiry = pdfBookingData.status === "enquiry";
                    const templateName = isEnquiry
                      ? "booking_quotation"
                      : "booking_confirmation";
                    const total = `₹${(pdfBookingData.pricing?.totalAmount || 0).toLocaleString("en-IN")}`;
                    const due = `₹${(pdfBookingData.pricing?.remainingAmount || 0).toLocaleString("en-IN")}`;
                    const safeBookingNumber = (
                      pdfBookingData.bookingNumber || ""
                    ).replace(/\//g, "-");
                    // booking_quotation: 3 params | booking_confirmation: 4 params
                    const bodyParams = isEnquiry
                      ? [
                          pdfBookingData.clientName || "",
                          pdfBookingData.bookingNumber || "",
                          total,
                        ]
                      : [
                          pdfBookingData.clientName || "",
                          pdfBookingData.bookingNumber || "",
                          total,
                          due,
                        ];
                    return clientPhone ? (
                      <WhatsAppButton
                        entityType="booking"
                        entityId={pdfBookingData._id}
                        templateName={templateName}
                        templateDisplayName={
                          isEnquiry
                            ? "Booking Quotation"
                            : "Booking Confirmation"
                        }
                        recipientPhone={clientPhone}
                        recipientName={pdfBookingData.clientName || ""}
                        recipientType="client"
                        size="md"
                        label="Send via WhatsApp"
                        directSend
                        sendFn={async () => {
                          const pdfBlob = await captureBookingPdfBlob();
                          return whatsappAPI.sendWithPdf({
                            pdfBlob,
                            filename: `${isEnquiry ? "Quotation" : "Invoice"}-${safeBookingNumber}.pdf`,
                            to: clientPhone,
                            recipientName: pdfBookingData.clientName || "",
                            recipientType: "client",
                            entityType: "booking",
                            entityId: pdfBookingData._id,
                            templateName,
                            bodyParams,
                          });
                        }}
                      />
                    ) : null;
                  })()}
                <button
                  onClick={() => setShowPDFModal(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors p-2 rounded-lg hover:bg-gray-100"
                  title="Close"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {}
            <div className="flex-1 overflow-auto bg-gray-50 p-6">
              <div
                className="bg-white shadow-lg rounded-lg mx-auto"
                style={{ maxWidth: "210mm" }}
              >
                <BookingPDFTemplate ref={pdfRef} data={pdfBookingData} />
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Off-screen BookingPDFTemplate for direct WhatsApp capture */}
      {waPdfData && (
        <div
          style={{
            position: "fixed",
            left: "-9999px",
            top: 0,
            width: "794px",
            opacity: 0,
            pointerEvents: "none",
            zIndex: -1,
          }}
        >
          <BookingPDFTemplate ref={waPdfRef} data={waPdfData} />
        </div>
      )}

      {}
      {showStaffOutsourceModal && staffModalClient && (
        <div className="fixed inset-0 flex items-center justify-center z-50">
          <div className="bg-white shadow-2xl shadow-black/50 rounded-lg p-6 max-w-md w-full">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Outsource Professional</h3>
              <button
                onClick={handleStaffModalCancel}
                className="text-gray-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-sm text-gray-600">
                  Selected Professional
                </label>
                <div className="mt-1 text-sm">
                  {staffModalClient.name} - {staffModalClient.phone}
                </div>
              </div>
              <div>
                <label className="text-sm text-gray-600">Name (display)</label>
                <input
                  value={staffModalName}
                  onChange={(e) => setStaffModalName(e.target.value)}
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="text-sm text-gray-600">Phone</label>
                <input
                  value={staffModalPhone}
                  onChange={(e) => setStaffModalPhone(e.target.value)}
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="text-sm text-gray-600">
                  Amount (Renting)
                </label>
                <input
                  type="text"
                  min={0}
                  value={staffModalAmount ?? ""}
                  onChange={(e) =>
                    setStaffModalAmount(
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                    )
                  }
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div className="flex justify-end space-x-2 mt-4">
                <button
                  onClick={handleStaffModalCancel}
                  className="px-3 py-2 bg-gray-100 rounded"
                >
                  Cancel
                </button>
                <button
                  onClick={handleStaffModalSave}
                  className="px-3 py-2 bg-primary text-white rounded"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {}
      {showEquipOutsourceModal && equipModalData && (
        <div className="fixed inset-0 flex items-center justify-center z-50">
          <div className="bg-white shadow-2xl shadow-black/50 rounded-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Outsource Equipment</h3>
              <button
                onClick={handleEquipModalCancel}
                className="text-gray-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-2 gap-3">
              <div>
                <label className="text-sm text-gray-600">SKU</label>
                <input
                  value={equipModalData.sku}
                  onChange={(e) =>
                    setEquipModalData({
                      ...equipModalData,
                      sku: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="text-sm text-gray-600">Model No</label>
                <input
                  value={equipModalData.modelNo}
                  onChange={(e) =>
                    setEquipModalData({
                      ...equipModalData,
                      modelNo: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="text-sm text-gray-600">Equipment Name</label>
                <input
                  value={equipModalData.name}
                  onChange={(e) =>
                    setEquipModalData({
                      ...equipModalData,
                      name: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="text-sm text-gray-600">Brand</label>
                <input
                  value={equipModalData.brand}
                  onChange={(e) =>
                    setEquipModalData({
                      ...equipModalData,
                      brand: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="text-sm text-gray-600">Quantity</label>
                <input
                  type="text"
                  min={1}
                  value={equipModalData.qty}
                  onChange={(e) =>
                    setEquipModalData({
                      ...equipModalData,
                      qty: parseInt(e.target.value) || 1,
                    })
                  }
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="text-sm text-gray-600">Renting Amount</label>
                <input
                  type="text"
                  min={0}
                  value={equipModalData.rentingAmount}
                  onChange={(e) =>
                    setEquipModalData({
                      ...equipModalData,
                      rentingAmount: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-sm text-gray-600">
                  Renting From (Professional)
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setIsEquipModalRentingFromOpen(
                        !isEquipModalRentingFromOpen,
                      )
                    }
                    className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isEquipModalRentingFromOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                  >
                    <span className="truncate">
                      {equipModalData.rentingFromPersonId
                        ? professionalClients.find(
                            (p) => p._id === equipModalData.rentingFromPersonId,
                          )?.name || "Select professional..."
                        : "Select professional..."}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isEquipModalRentingFromOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isEquipModalRentingFromOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() => setIsEquipModalRentingFromOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-100 rounded shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-1 duration-150 max-h-[200px] overflow-y-auto scrollbar-hide">
                        <button
                          type="button"
                          onClick={() => {
                            setEquipModalData({
                              ...equipModalData,
                              rentingFromPersonId: "",
                              rentingFromPersonName: "",
                              rentingFromPersonPhone: "",
                            });
                            setIsEquipModalRentingFromOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${!equipModalData.rentingFromPersonId ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                        >
                          None
                        </button>
                        {(professionalClients || []).map((pc) => (
                          <button
                            key={pc._id}
                            type="button"
                            onClick={() => {
                              setEquipModalData({
                                ...equipModalData,
                                rentingFromPersonId: pc._id,
                                rentingFromPersonName: pc.name,
                                rentingFromPersonPhone: pc.phone,
                              });
                              setIsEquipModalRentingFromOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${equipModalData.rentingFromPersonId === pc._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            <div className="font-medium">{pc.name}</div>
                            <div className="text-xs opacity-70">{pc.phone}</div>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="text-sm text-gray-600">Notes / Address</label>
                <textarea
                  value={equipModalData.address}
                  onChange={(e) =>
                    setEquipModalData({
                      ...equipModalData,
                      address: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border rounded"
                  rows={3}
                />
              </div>
            </div>
            <div className="flex justify-end space-x-2 mt-4">
              <button
                onClick={handleEquipModalCancel}
                className="px-3 py-2 bg-gray-100 rounded"
              >
                Cancel
              </button>
              <button
                onClick={handleEquipModalSave}
                className="px-3 py-2 bg-primary text-white rounded"
              >
                Add Equipment
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default BookingManagement;
