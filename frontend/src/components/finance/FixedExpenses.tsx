import PageSkeleton from "../ui/PageSkeleton";
import { PagerBar, usePager } from "../ui/Pager";
import { useEffect, useState, useMemo } from "react";
import { fixedExpenseAPI, inventoryAPI, staffAPI } from "../../services/api";
import { Plus, Trash, X, Wallet } from "lucide-react";
import { useNotification } from "../../contexts/NotificationContext";
import { ACTION_BTN } from "../ui/ActionButton";

import { SearchableSelect } from "../common/SearchableSelect";
const FixedExpenses = ({ onClose }: { onClose?: () => void }) => {
  const { addNotification } = useNotification();
  const [list, setList] = useState<any[]>([]);
  const pager = usePager([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [paymentDates, setPaymentDates] = useState<Record<string, string>>({});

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

  const availableEmiItems = inventoryList.filter(item =>
    !list.some(plan => String(plan.inventory?._id || plan.inventory || "") === String(item._id))
  );

  return (
    <div className="fixed-expenses-panel">
      {}
      <header className="fixed-expenses-header">
        <div className="fixed-expenses-heading">
          <span className="fixed-expenses-icon"><Wallet size={21} /></span>
          <div><h3>Fixed Expenses</h3><p>Manage recurring costs and monthly payments</p></div>
        </div>
        <div className="fixed-expenses-actions">
          <button type="button" onClick={() => setShowForm(true)} className="fixed-expenses-add">
            <Plus size={16} /> Add New
          </button>
          <button type="button" onClick={onClose} className="fixed-expenses-close" aria-label="Close fixed expenses">
            <X size={20} />
          </button>
        </div>
      </header>
      <div className="fixed-expenses-body">
        {}
        {availableEmiItems.length > 0 && (
          <div className="mb-6">
            <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">
              Inventory EMI Items
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {availableEmiItems.map((i) => (
                <div
                  key={i._id}
                  className="fixed-emi-card"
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
                    className="fixed-emi-add"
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
            <PageSkeleton variant="table" />
          ) : (
            <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
              {list.length === 0 ? (
                <div className="p-8 text-center text-gray-500">
                  No fixed expenses found. Add one to get started.
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {pager.rows(list).map((f) => (
                    <div
                      key={f._id}
                      className="fixed-expense-row"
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

                      <div className="fixed-expense-controls">
                        {}
                        <div className="fixed-expense-field">
                          <label className="fixed-expense-label">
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
                            className="fixed-expense-control"
                          />
                        </div>

                        {}
                        <div className="fixed-expense-field">
                          <label className="fixed-expense-label">
                            Status
                          </label>
                          <select
                            aria-label={`Payment status for ${f.title}`}
                            value={isPaidThisMonth(f) ? "paid" : "unpaid"}
                            onChange={(e) => handleTogglePayment(f._id, e.target.value === "paid",
                              paymentDates[f._id] || new Date().toISOString().slice(0, 10))}
                            className={`fixed-expense-control fixed-expense-status ${isPaidThisMonth(f) ? "is-paid" : "is-unpaid"}`}
                          >
                            <option value="unpaid">Unpaid</option>
                            <option value="paid">Paid</option>
                          </select>
                        </div>

                        <button
                          onClick={() => handleDelete(f._id)}
                          className={ACTION_BTN.delete}
                          title="Delete Expense"
                        >
                          <Trash className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <PagerBar pager={pager} total={list.length} />
            </div>
          )}
        </div>
      </div>

      {showForm && (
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
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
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
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Recurrence
                </label>
                <SearchableSelect
                  value={form.recurrence}
                  onChange={(e) =>
                    setForm({ ...form, recurrence: e.target.value })
                  }
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                  <option value="one-time">One-time</option>
                </SearchableSelect>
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
        </div>
      )}
    </div>
  );
};

export default FixedExpenses;
