import { useEffect, useState } from "react";
import { staffAPI } from "../../services/api";
import { useBranchFilter } from "../../hooks/useBranchFilter";
import { useAuth } from "../../contexts/AuthContext";

interface StaffDropdownProps {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

/**
 * RBAC: Staff Dropdown Component
 * Automatically filters staff by branch based on user role
 * - Chairman: Sees all staff
 * - Admin: Sees only staff in their branch
 */
export const StaffDropdown = ({
  value,
  onChange,
  name = "staffId",
  required = false,
  disabled = false,
  className = "",
  placeholder = "Select Staff",
}: StaffDropdownProps) => {
  const { user } = useAuth();
  const { appendBranchFilter, canSelectBranch } = useBranchFilter();
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchStaff = async () => {
      setLoading(true);
      try {
        // RBAC: Auto-filter by branch for admin
        const params = appendBranchFilter();
        console.log("🔍 StaffDropdown - User role:", user?.role);
        console.log("📋 StaffDropdown - Params:", params);

        const response = await staffAPI.getStaff(params);
        console.log("📦 StaffDropdown - Response:", response);

        // Parse response structure
        const staffData = Array.isArray(response.data)
          ? response.data
          : response.data?.data || response.data || [];

        console.log("👥 StaffDropdown - Staff count:", staffData.length);
        setStaff(Array.isArray(staffData) ? staffData : []);
      } catch (error) {
        console.error("Error fetching staff:", error);
        setStaff([]);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchStaff();
    }
  }, [user?.branchId, user?.role]);

  return (
    <select
      name={name}
      value={value}
      onChange={onChange}
      required={required}
      disabled={disabled || loading}
      className={
        className ||
        "w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
      }
    >
      <option value="">{loading ? "Loading..." : placeholder}</option>
      {staff.map((s) => (
        <option
          key={s._id}
          value={s._id}
          disabled={s.isActive === false}
          style={s.isActive === false ? { color: "red" } : undefined}
        >
          {s.name}
          {canSelectBranch() && s.branchName && ` (${s.branchName})`}
          {s.designation && ` - ${s.designation}`}
          {s.isActive === false && " (Inactive)"}
        </option>
      ))}
    </select>
  );
};
