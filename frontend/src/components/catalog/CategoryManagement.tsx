import { categoryBadgeClass } from "../../utils/badgeTone";
import { PagerBar, usePager } from "../ui/Pager";
import PageSkeleton from "../ui/PageSkeleton";
import { Edit, Trash2, Plus, X, Info } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useNotification } from "../../contexts/NotificationContext";
import { serviceCategoryAPI } from "../../services/api";
import RecordDetailsModal from "../ui/RecordDetailsModal";
import { ACTION_BTN } from "../ui/ActionButton";

const CategoryManagement: React.FC = () => {
  const { addNotification } = useNotification();
  const [categories, setCategories] = useState<any[]>([]);
  const pager = usePager([]);
  const [name, setName] = useState("");
  const [typeInput, setTypeInput] = useState("");
  const [types, setTypes] = useState<string[]>([]);
  const [showBulk, setShowBulk] = useState(false);
  const [bulkInput, setBulkInput] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [details, setDetails] = useState<any>(null);
  const closeForm = () => {
    setFormOpen(false); setEditingId(null); setName(""); setTypes([]);
    setTypeInput(""); setBulkInput(""); setShowBulk(false);
  };

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const res = await serviceCategoryAPI.getCategories();
      setCategories(res?.data || res || []);
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: err.message || "Failed to load categories",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const handleAddOrUpdate = async () => {
    if (!name.trim())
      return addNotification({
        type: "error",
        title: "Validation",
        message: "Name required",
      });
    try {
      const normalized = types.map((t) => t.trim()).filter(Boolean);
      const deduped = Array.from(new Set(normalized));
      const payload = { name: name.trim(), types: deduped };
      if (editingId) {
        await serviceCategoryAPI.updateCategory(editingId, payload);
        addNotification({
          type: "success",
          title: "Updated",
          message: "Category updated",
        });
      } else {
        await serviceCategoryAPI.createCategory(payload);
        addNotification({
          type: "success",
          title: "Added",
          message: "Category added",
        });
      }
      setName("");
      setTypeInput("");
      setTypes([]);
      setEditingId(null);
      closeForm();
      fetchCategories();
      try {
        window.dispatchEvent(new CustomEvent("serviceCategoriesUpdated"));
      } catch (e) {}
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: err.message || "Failed to add",
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this category?")) return;
    try {
      await serviceCategoryAPI.deleteCategory(id);
      addNotification({
        type: "success",
        title: "Deleted",
        message: "Category deleted",
      });
      fetchCategories();
      try {
        window.dispatchEvent(new CustomEvent("serviceCategoriesUpdated"));
      } catch (e) {}
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: err.message || "Failed to delete",
      });
    }
  };

  return (
    <div className="space-y-6 page-animate">
      {}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
          Category Management
        </h1>
        <p className="text-sm md:text-base text-gray-500 mt-1">
          Manage service categories and types
        </p>
      </div>

      <div className="crm-toolbar-add-source flex justify-end">
        <button type="button" data-crm-toolbar-add className="crm-service-add" onClick={() => setFormOpen(true)}>
          <Plus size={16}/> Add Service
        </button>
      </div>
      {formOpen && <div className="crm-record-overlay" onMouseDown={closeForm}>
      <section role="dialog" aria-modal="true" aria-label="Service category" className="crm-record-modal crm-service-form" onMouseDown={e => e.stopPropagation()}>
        <header>
          <div><small>Service categories</small><h2>{editingId ? "Edit Service" : "Add Service"}</h2></div>
          <button type="button" onClick={closeForm} aria-label="Close"><X size={18}/></button>
        </header>
        <div className="crm-record-content">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Service Name
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter service name"
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Add Types
            </label>
            <input
              value={typeInput}
              onChange={(e) => setTypeInput(e.target.value)}
              placeholder="Add type and press Enter (comma for multiple)"
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const raw = typeInput;
                  if (!raw) return;
                  const parts = raw
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  if (parts.length) {
                    setTypes((prev) => [...prev, ...parts]);
                    setTypeInput("");
                  }
                }
              }}
              onPaste={(e) => {
                const paste = (
                  e.clipboardData || (window as any).clipboardData
                ).getData("text");
                if (paste && paste.includes(",")) {
                  e.preventDefault();
                  const parts = paste
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  if (parts.length) setTypes((prev) => [...prev, ...parts]);
                }
              }}
            />
          </div>
        </div>

        {types.length > 0 && (
          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Selected Types
            </label>
            <div className="flex flex-wrap gap-2">
              {types.map((t, i) => (
                <span
                  key={i}
                  className="inline-flex items-center px-3 py-1.5 bg-primary-100 text-primary-700 rounded-full text-sm font-medium"
                >
                  {t}
                  <button
                    onClick={() =>
                      setTypes((prev) => prev.filter((x) => x !== t))
                    }
                    className="ml-2 text-primary-600 hover:text-primary-800"
                  >
                    &times;
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 mt-6">
          <button
            onClick={handleAddOrUpdate}
            className="px-5 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium"
          >
            {editingId ? "Update Category" : "Add Category"}
          </button>
          {editingId && (
            <button
              onClick={() => {
                setEditingId(null);
                setName("");
                setTypes([]);
                setTypeInput("");
              }}
              className="px-5 py-2.5 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition font-medium"
            >
              Cancel
            </button>
          )}
          <button
            onClick={() => setShowBulk((prev) => !prev)}
            className="px-5 py-2.5 bg-secondary-600 text-white rounded-lg hover:bg-secondary-700 transition font-medium"
          >
            {showBulk ? "Close Bulk" : "Add Many Types"}
          </button>
        </div>
        {showBulk && (
          <div className="mt-4 p-4 bg-secondary-50 border border-secondary-200 rounded-lg">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Bulk Add Types
            </label>
            <textarea
              value={bulkInput}
              onChange={(e) => setBulkInput(e.target.value)}
              placeholder="Paste types here (one per line or comma separated)"
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-secondary-500 h-32"
            />
            <div className="mt-3 flex space-x-2">
              <button
                onClick={() => {
                  if (!bulkInput) return;
                  const parts = bulkInput
                    .split(/[,\n]+/)
                    .map((s) => s.trim())
                    .filter(Boolean);
                  if (parts.length) setTypes((prev) => [...prev, ...parts]);
                  setBulkInput("");
                  setShowBulk(false);
                }}
                className="px-4 py-2 bg-secondary-600 text-white rounded-lg hover:bg-secondary-700 transition"
              >
                Add All
              </button>
              <button
                onClick={() => {
                  setBulkInput("");
                  setShowBulk(false);
                }}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        </div>
      </section>
      </div>}

      {details && <RecordDetailsModal title="Service details" name={details.name} createdBy={details.createdBy} createdAt={details.createdAt} onClose={() => setDetails(null)}/>}
      <div className="category-list bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="category-list-heading p-4 bg-gray-50 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">
            All Categories
          </h3>
        </div>
        {loading ? (
          <PageSkeleton variant="table" />
        ) : categories.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <p>No categories found. Add your first category above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Service Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Types
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {pager.rows(categories).map((c) => (
                  <tr key={c._id} className="hover:bg-gray-50 transition">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="font-semibold text-gray-900">
                        {c.name}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {(Array.isArray(c.types)
                          ? c.types
                          : c.type
                            ? [c.type]
                            : []
                        ).map((type, idx) => (
                          <span
                            key={idx}
                            className={categoryBadgeClass(type)}
                          >
                            {type}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-3">
                        <button type="button" className={ACTION_BTN.view} title="Service details" onClick={() => setDetails(c)}><Info size={16}/></button>
                        <button
                          onClick={() => {
                            setFormOpen(true);
                            setShowBulk(false);
                            setEditingId(c._id);
                            setName(c.name || "");
                            setTypes(
                              Array.isArray(c.types)
                                ? c.types
                                : c.type
                                  ? [c.type]
                                  : [],
                            );
                            setTypeInput("");
                          }}
                          className={ACTION_BTN.edit}
                          title="Edit Category"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(c._id)}
                          className={ACTION_BTN.delete}
                          title="Delete Category"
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
        )}
        <PagerBar pager={pager} total={categories.length} />
      </div>
    </div>
  );
};

export default CategoryManagement;
