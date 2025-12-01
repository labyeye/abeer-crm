import { useEffect, useState } from 'react';
import { branchAPI } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useBranchFilter } from '../../hooks/useBranchFilter';

interface BranchDropdownProps {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

/**
 * RBAC: Branch Dropdown Component
 * Only visible for chairman role
 * Auto-filled and hidden for admin/staff/client
 */
export const BranchDropdown = ({
  value,
  onChange,
  name = 'branchId',
  required = false,
  disabled = false,
  className = '',
  placeholder = 'Select Branch',
}: BranchDropdownProps) => {
  const { user } = useAuth();
  const { canSelectBranch, branchId } = useBranchFilter();
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchBranches = async () => {
      // Only fetch branches if user is chairman
      if (!canSelectBranch()) return;
      
      setLoading(true);
      try {
        const response = await branchAPI.getBranches();
        // Handle different response formats
        const branchData = response?.data || response || [];
        setBranches(Array.isArray(branchData) ? branchData : []);
      } catch (error) {
        console.error('Error fetching branches:', error);
        setBranches([]);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchBranches();
    }
  }, [user?.role]);

  // RBAC: Hide for non-chairman (use hidden input instead)
  if (!canSelectBranch()) {
    return <input type="hidden" name={name} value={branchId || ''} />;
  }

  return (
    <select
      name={name}
      value={value}
      onChange={onChange}
      required={required}
      disabled={disabled || loading}
      className={className || 'w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500'}
    >
      <option value="">{loading ? 'Loading...' : placeholder}</option>
      {Array.isArray(branches) && branches.map((b) => (
        <option key={b._id} value={b._id}>
          {b.name}
          {b.code && ` (${b.code})`}
          {b.city && ` - ${b.city}`}
        </option>
      ))}
    </select>
  );
};
