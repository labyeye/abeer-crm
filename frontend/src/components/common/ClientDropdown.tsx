import { useEffect, useState } from 'react';
import { clientAPI } from '../../services/api';
import { useBranchFilter } from '../../hooks/useBranchFilter';
import { useAuth } from '../../contexts/AuthContext';

interface ClientDropdownProps {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  category?: 'normal' | 'professional' | '';
}

/**
 * RBAC: Client Dropdown Component
 * Automatically filters clients by branch based on user role
 * - Chairman: Sees all clients
 * - Admin: Sees only clients in their branch
 */
export const ClientDropdown = ({
  value,
  onChange,
  name = 'clientId',
  required = false,
  disabled = false,
  className = '',
  placeholder = 'Select Client',
  category = '',
}: ClientDropdownProps) => {
  const { user } = useAuth();
  const { appendBranchFilter, canSelectBranch } = useBranchFilter();
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchClients = async () => {
      setLoading(true);
      try {
        // RBAC: Auto-filter by branch for admin
        const branchFilter = appendBranchFilter();
        
        // Build params with branch filter and optional category filter
        const params: any = { ...branchFilter };
        if (category) {
          params.category = category;
        }
        
        const response = await clientAPI.getClients(params);
        setClients(response || []);
      } catch (error) {
        console.error('Error fetching clients:', error);
        setClients([]);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchClients();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.branchId, user?.role, category]);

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
      {clients.map((c) => (
        <option key={c._id} value={c._id}>
          {c.name}
          {c.category === 'professional' && ' (Professional)'}
          {canSelectBranch() && c.branchName && ` - ${c.branchName}`}
          {c.contactNumber && ` - ${c.contactNumber}`}
        </option>
      ))}
    </select>
  );
};
