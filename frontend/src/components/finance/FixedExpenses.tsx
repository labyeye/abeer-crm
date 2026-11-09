import { useEffect, useState, useMemo } from "react";
import { createPortal } from "react-dom";
import { fixedExpenseAPI, inventoryAPI, staffAPI } from "../../services/api";
import { Plus, Trash, X } from "lucide-react";
import { useNotification } from "../../contexts/NotificationContext";

const FixedExpenses = ({ onClose }: { onClose?: () => void }) => {
  const { addNotification } = useNotification();
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [paymentDates, setPaymentDates] = useState<Record<string, string>>({});
  const [transactionIds, setTransactionIds] = useState<Record<string, string>>(
    {},
  );

  const [form, setForm] = useState<any>({
    title: "",
    amount: "",
    recurrence: "monthly",
    startDate: "",
  });
  const [inventoryList, setInventoryList] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);

  const staffById = useMemo(() => {
    const m: Record<string, any> = {};
    staffList.forEach((s: any) => {
      const id = s._id || s.id;
      if (id) m[id] = s;
    });
    return m;
  }, [staffList]);

  const formatStaffType = (t?: string) => {
    if (!t) return "";
    return t.replace("_", " ").replace(/(^|\s)\S/g, (l) => l.toUpperCase());
  };

  useEffect(() => {
    fetchList();
    fetchInventory();
    fetchStaff();
  }, []);

  const fetchList = async () => {
    setLoading(true);
    try {
      const res = await fixedExpenseAPI.getFixedExpenses();
      const data = res.data || res || [];
      setList(Array.isArray(data) ? data : []);
    } catch (err) {
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to load fixed expenses",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchInventory = async () => {
    try {
      const res = await inventoryAPI.getInventory({ limit: 100 });
      let inv = res.data || res || [];
      if (inv && typeof inv === "object" && Array.isArray(inv.docs))
        inv = inv.docs;
      if (!Array.isArray(inv)) inv = [];
      const filtered = inv.filter((i: any) => {
        try {
          const bm = (i.buyingMethod || "").toString().toLowerCase();
          const monthly = Number(
            i.emiDetails?.monthlyAmount || i.emiDetails?.monthly || 0,
          );
          return bm === "emi" && monthly > 0;
        } catch (e) {
          return false;
        }
      });
      filtered.sort((a: any, b: any) =>
        (a.name || "").localeCompare(b.name || ""),
      );
      setInventoryList(filtered);
    } catch (err) {
      console.warn("Failed to fetch inventory for FixedExpenses", err);

      addNotification({
        type: "warning",
        title: "Inventory",
        message: "Could not load inventory for EMI scan",
      });
    }
  };

  const fetchStaff = async () => {
    try {
      const res = await staffAPI.getStaff();
      const list = (res && (res.data || res)) || [];
      setStaffList(Array.isArray(list) ? list : []);
    } catch (err) {}
  };

  const handleCreate = async () => {
    try {
      const payload: any = {
        title: form.title,
        amount: Number(form.amount),
        recurrence: form.recurrence,
        startDate: form.startDate || new Date().toISOString(),
      };
      const res = await fixedExpenseAPI.createFixedExpense(payload);
      const created = res.data || res || res;
      setList((p) => [created, ...p]);
      addNotification({
        type: "success",
        title: "Created",
        message: "Fixed expense added",
      });
      setShowForm(false);
      setForm({ title: "", amount: "", recurrence: "monthly", startDate: "" });
    } catch (err) {
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to create fixed expense",
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this fixed expense?")) return;
    try {
      await fixedExpenseAPI.deleteFixedExpense(id);
      setList((p) => p.filter((x) => x._id !== id));
      addNotification({
        type: "success",
        title: "Deleted",
        message: "Fixed expense removed",
      });
    } catch (err) {
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to delete",
      });
    }
  };

  const handleTogglePayment = async (
    fxId: string,
    paid: boolean,
    selectedDate?: string,
    transactionId?: string,
  ) => {
    try {
      const baseDate = selectedDate ? new Date(selectedDate) : new Date();

      const monthStart = new Date(
        Date.UTC(baseDate.getFullYear(), baseDate.getMonth(), 1),
      ).toISOString();

      const fx = list.find((l) => l._id === fxId) || {};
      const amountToSend =
        Number(fx.amount || fx.emiDetails?.monthlyAmount || 0) || undefined;
      await fixedExpenseAPI.markPayment(fxId, {
        month: monthStart,
        paid: paid,
        paidAt: selectedDate,
        transactionId: transactionId || undefined,
        amount: amountToSend,
      });

      addNotification({
        type: "success",
        title: "Updated",
        message: `Marked as ${paid ? "paid" : "unpaid"}`,
      });
      await fetchList();
    } catch (rawErr) {
      const err: any = rawErr || {};
      const msg =
        (err.response && err.response.data && err.response.data.message) ||
        err.message ||
        "Failed to update payment status";
      addNotification({ type: "error", title: "Error", message: msg });
    }
  };

  const isPaidThisMonth = (f: any) => {
    try {
      const now = new Date();
      const month = now.getUTCMonth();
      const year = now.getUTCFullYear();
      const p = (f.payments || []).find((pp: any) => {
        if (!pp || !pp.month) return false;
        const d = new Date(pp.month);
        return d.getUTCMonth() === month && d.getUTCFullYear() === year;
      });
      return !!(p && p.paid);
    } catch (e) {
      return false;
    }
  };

  return (
    <div className="flex flex-col h-full">
      {}
      <div className="bg-primary text-white p-4 shrink-0 flex justify-between items-center">
        <h3 className="text-xl font-bold text-white">Fixed Expenses</h3>
        <div className="flex items-center space-x-3">
          <button
            onClick={() => setShowForm(true)}
            className="bg-white text-blue-600 px-3 py-1.5 rounded text-sm font-semibold flex items-center shadow-sm hover:bg-blue-50 transition"
          >
            <Plus className="w-4 h-4 mr-1" /> Add New
          </button>
          <button
            onClick={() => onClose && onClose()}
            className="text-white hover:bg-white/10 p-1 rounded-full transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>
      </div>

      {}
      <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
        {}
        {inventoryList.length > 0 && (
          <div className="mb-6">
            <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">
              Inventory EMI Items
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {inventoryList.map((i) => (
                <div
                  key={i._id}
                  className="bg-white p-4 border border-gray-200 rounded-lg shadow-sm hover:shadow-md transition flex flex-col justify-between"
                >
                  <div className="mb-3">
                    <div className="font-semibold text-gray-800 text-lg">
                      {i.name}
                    </div>
                    <div className="text-sm text-gray-500 mt-1">
                      Monthly EMI:{" "}
                      <span className="font-medium text-gray-700">
                        ₹{i.emiDetails?.monthlyAmount}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      try {
                        await fixedExpenseAPI.createFromInventory(i._id);
                        await fetchList();
                        addNotification({
                          type: "success",
                          title: "Added",
                          message: "Fixed expense created from inventory EMI",
                        });
                      } catch (err) {
                        addNotification({
                          type: "error",
                          title: "Error",
                          message:
                            "Failed to create fixed expense from inventory",
                        });
                      }
                    }}
                    className="w-full py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition"
                  >
                    Add EMI Plan
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {}
        <div>
          <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">
            Active Fixed Expenses
          </h4>
          {loading ? (
            <div className="text-center py-8 text-gray-500">
              Loading expenses...
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
              {list.length === 0 ? (
                <div className="p-8 text-center text-gray-500">
                  No fixed expenses found. Add one to get started.
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {list.map((f) => (
                    <div
                      key={f._id}
                      className="p-4 hover:bg-gray-50 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="flex-1">
                        <div className="font-semibold text-gray-800 text-lg">
                          {f.title}
                        </div>
                        <div className="text-sm text-gray-500 mt-1 flex items-center space-x-2">
                          <span className="bg-gray-100 px-2 py-0.5 rounded text-gray-700 font-medium">
                            ₹{f.amount}
                          </span>
                          <span>•</span>
                          <span className="capitalize">{f.recurrence}</span>
                          <span>•</span>
                          <span className="capitalize">{f.source}</span>
                          {f.source === "salary"
                            ? ` (${
                                formatStaffType(
                                  staffById[f.staff]?.staffType,
                                ) || "Salary"
                              })`
                            : ""}
                        </div>
                      </div>

                      <div className="flex items-center space-x-4">
                        {}
                        <div className="flex flex-col items-end">
                          <label className="text-[10px] text-gray-400 uppercase font-bold mb-1">
                            Payment Date
                          </label>
                          <input
                            type="date"
                            value={
                              paymentDates[f._id] ||
                              new Date().toISOString().slice(0, 10)
                            }
                            onChange={(e) =>
                              setPaymentDates((p) => ({
                                ...p,
                                [f._id]: e.target.value,
                              }))
                            }
                            className="p-1.5 border border-gray-300 rounded text-sm w-36 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            style={{
                              WebkitAppearance: "none",
                              appearance: "none",
                            }}
                          />
                        </div>

                        <div className="flex flex-col items-end">
                          <label className="text-[10px] text-gray-400 uppercase font-bold mb-1">
                            Transaction ID
                          </label>
                          <input
                            type="text"
                            placeholder="Transaction ID"
                            value={
                              transactionIds[f._id] ??
                              (f.payments || []).find((pp: any) => {
                                if (!pp?.month) return false;
                                const d = new Date(pp.month);
                                const n = new Date();
                                return (
                                  d.getUTCMonth() === n.getUTCMonth() &&
                                  d.getUTCFullYear() === n.getUTCFullYear()
                                );
                              })?.transactionId ??
                              ""
                            }
                            onChange={(e) =>
                              setTransactionIds((p) => ({
                                ...p,
                                [f._id]: e.target.value,
                              }))
                            }
                            className="p-1.5 border border-gray-300 rounded text-sm w-36 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        {}
                        <div className="flex flex-col items-end">
                          <label className="text-[10px] text-gray-400 uppercase font-bold mb-1">
                            Status
                          </label>
                          <select
                            value={isPaidThisMonth(f) ? "paid" : "unpaid"}
                            onChange={(e) => {
                              const paid = e.target.value === "paid";
                              const selectedDate =
                                paymentDates[f._id] ||
                                new Date().toISOString().slice(0, 10);

                              handleTogglePayment(
                                f._id,
                                paid,
                                selectedDate,
                                transactionIds[f._id],
                              );
                            }}
                            className={`p-1.5 border rounded text-sm w-28 font-medium ${
                              isPaidThisMonth(f)
                                ? "bg-green-50 text-green-700 border-green-200 focus:ring-green-500"
                                : "bg-red-50 text-red-700 border-red-200 focus:ring-red-500"
                            }`}
                          >
                            <option value="unpaid">Unpaid</option>
                            <option value="paid">Paid</option>
                          </select>
                        </div>

                        <button
                          onClick={() => handleDelete(f._id)}
                          className="text-gray-400 hover:text-red-600 p-2 rounded-full hover:bg-red-50 transition"
                          title="Delete Expense"
                        >
                          <Trash className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showForm &&
        createPortal(
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full animate-in fade-in zoom-in duration-200">
              <div className="bg-gradient-to-r from-emerald-600 to-emerald-700 text-white p-4 rounded-t-lg flex justify-between items-center">
                <h3 className="text-lg font-bold">Add Fixed Expense</h3>
                <button
                  onClick={() => setShowForm(false)}
                  className="text-white hover:text-emerald-100 transition"
                >
                  <Plus className="w-6 h-6 rotate-45" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Title
                  </label>
                  <input
                    placeholder="e.g. Office Rent"
                    value={form.title}
                    onChange={(e) =>
                      setForm({ ...form, title: e.target.value })
                    }
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Amount
                  </label>
                  <input
                    placeholder="0.00"
                    type="text"
                    value={form.amount}
                    onChange={(e) =>
                      setForm({ ...form, amount: e.target.value })
                    }
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Recurrence
                  </label>
                  <select
                    value={form.recurrence}
                    onChange={(e) =>
                      setForm({ ...form, recurrence: e.target.value })
                    }
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) =>
                      setForm({ ...form, startDate: e.target.value })
                    }
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-base"
                    style={{ WebkitAppearance: "none", appearance: "none" }}
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={handleCreate}
                    className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition font-medium shadow-sm"
                  >
                    Save Expense
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

export default FixedExpenses;
