import { useEffect, useState } from "react";
import { clientAPI } from "../../services/api";
import { useBranchFilter } from "../../hooks/useBranchFilter";
import { useAuth } from "../../contexts/AuthContext";

import { SearchableSelect } from "./SearchableSelect";
interface ClientDropdownProps {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  category?: "normal" | "professional" | "";
}

export const ClientDropdown = ({
  value,
  onChange,
  name = "clientId",
  required = false,
  disabled = false,
  className = "",
  placeholder = "Select Client",
  category = "",
}: ClientDropdownProps) => {
  const { user } = useAuth();
  const { appendBranchFilter, canSelectBranch } = useBranchFilter();
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchClients = async () => {
      setLoading(true);
      try {
        const branchFilter = appendBranchFilter();

        const params: any = { ...branchFilter };
        if (category) {
          params.category = category;
        }

        const response = await clientAPI.getClients(params);
        setClients(response || []);
      } catch (error) {
        console.error("Error fetching clients:", error);
        setClients([]);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchClients();
    }
  }, [user?.branchId, user?.role, category]);

  return (
    <SearchableSelect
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
      {clients.map((c) => (
        <option key={c._id} value={c._id}>
          {c.name}
          {c.category === "professional" && " (Professional)"}
          {canSelectBranch() && c.branchName && ` - ${c.branchName}`}
          {c.contactNumber && ` - ${c.contactNumber}`}
        </option>
      ))}
    </SearchableSelect>
  );
};
