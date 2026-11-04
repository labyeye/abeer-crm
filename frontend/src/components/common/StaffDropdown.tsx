import { useEffect, useState } from "react";
import { staffAPI } from "../../services/api";
import { useBranchFilter } from "../../hooks/useBranchFilter";
import { useAuth } from "../../contexts/AuthContext";
import SearchableSelect from "../ui/SearchableSelect";

interface StaffDropdownProps {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

export const StaffDropdown = ({
  value,
  onChange,
  name = "staffId",
  required = false,
  disabled = false,
  className = "",
  placeholder = "Select crew",
}: StaffDropdownProps) => {
  const { user } = useAuth();
  const { appendBranchFilter, canSelectBranch } = useBranchFilter();
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchStaff = async () => {
      setLoading(true);
      try {
        const params = appendBranchFilter();
        console.log("🔍 StaffDropdown - User role:", user?.role);
        console.log("📋 StaffDropdown - Params:", params);

        const response = await staffAPI.getStaff(params);
        console.log("📦 StaffDropdown - Response:", response);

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
    <SearchableSelect
      name={name}
      value={value}
      onChange={onChange}
      required={required}
      disabled={disabled || loading}
      className={className || undefined}
      placeholder={loading ? "Loading..." : placeholder}
      options={staff.map((s) => ({
        value: s._id,
        disabled: s.isActive === false,
        label: `${s.name}${canSelectBranch() && s.branchName ? ` (${s.branchName})` : ""}${s.designation ? ` - ${s.designation}` : ""}${s.isActive === false ? " (Inactive)" : ""}`,
      }))}
    />
  );
};
