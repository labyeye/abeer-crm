import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { Shield, ChevronDown, Check } from 'lucide-react';

const RoleSwitcher: React.FC = () => {
  const { user, switchRole } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!user || !user.availableRoles || user.availableRoles.length <= 1) {
    return null; // Don't show if user doesn't have multiple roles
  }

  const handleRoleSwitch = async (newRole: string) => {
    if (newRole === user.role) {
      setIsOpen(false);
      return;
    }

    try {
      setLoading(true);
      await switchRole(newRole);
      setIsOpen(false);
      // Reload page to refresh UI with new role
      window.location.reload();
    } catch (error) {
      console.error('Failed to switch role:', error);
      alert('Failed to switch role. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getRoleLabel = (role: string) => {
    const labels: Record<string, string> = {
      staff: 'Staff',
      chairman: 'Chairman',
      company_admin: 'Company Admin',
      branch_head: 'Branch Head',
      admin: 'Admin',
    };
    return labels[role] || role;
  };

  const getRoleColor = (role: string) => {
    const colors: Record<string, string> = {
      staff: 'bg-blue-500',
      chairman: 'bg-purple-600',
      company_admin: 'bg-indigo-600',
      branch_head: 'bg-teal-600',
      admin: 'bg-orange-500',
    };
    return colors[role] || 'bg-gray-500';
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        disabled={loading}
        className={`flex items-center gap-2 px-4 py-2 rounded-lg ${getRoleColor(
          user.role
        )} text-white hover:opacity-90 transition-all shadow-md ${
          loading ? 'opacity-50 cursor-not-allowed' : ''
        }`}
      >
        <Shield className="w-4 h-4" />
        <span className="font-medium">{getRoleLabel(user.role)}</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />

          {/* Dropdown */}
          <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-200 py-2 z-50">
            <div className="px-4 py-2 border-b border-gray-100">
              <p className="text-xs text-gray-500 font-medium uppercase">
                Switch Role
              </p>
            </div>
            {user.availableRoles.map((role) => (
              <button
                key={role}
                onClick={() => handleRoleSwitch(role)}
                disabled={loading}
                className={`w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-gray-50 transition-colors ${
                  loading ? 'opacity-50 cursor-not-allowed' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-3 h-3 rounded-full ${getRoleColor(role)}`} />
                  <span className="text-sm font-medium text-gray-700">
                    {getRoleLabel(role)}
                  </span>
                </div>
                {role === user.role && (
                  <Check className="w-4 h-4 text-green-500" />
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default RoleSwitcher;
