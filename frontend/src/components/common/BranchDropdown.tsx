import { useEffect, useState } from "react";
import { branchAPI } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useBranchFilter } from "../../hooks/useBranchFilter";
import SearchableSelect from "../ui/SearchableSelect";

interface BranchDropdownProps {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

export const BranchDropdown = ({
  value,
  onChange,
  name = "branchId",
  required = false,
  disabled = false,
  className = "",
  placeholder = "Select Branch",
}: BranchDropdownProps) => {
  const { user } = useAuth();
  const { canSelectBranch, branchId } = useBranchFilter();
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchBranches = async () => {
      if (!canSelectBranch()) return;

      setLoading(true);
      try {
        const response = await branchAPI.getBranches();

        const branchData = response?.data || response || [];
        setBranches(Array.isArray(branchData) ? branchData : []);
      } catch (error) {
        console.error("Error fetching branches:", error);
        setBranches([]);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchBranches();
    }
  }, [user?.role]);

  if (!canSelectBranch()) {
    return <input type="hidden" name={name} value={branchId || ""} />;
  }

  return (
    <SearchableSelect
      name={name}
      value={value}
      onChange={onChange}
      required={required}
      disabled={disabled || loading}
      className={className || undefined}
      placeholder={loading ? "Loading..." : placeholder}
      options={(Array.isArray(branches) ? branches : []).map((b) => ({
        value: b._id,
        label: `${b.name}${b.code ? ` (${b.code})` : ""}${b.city ? ` - ${b.city}` : ""}`,
      }))}
    />
  );
};
