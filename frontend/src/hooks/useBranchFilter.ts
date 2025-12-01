import { useAuth } from '../contexts/AuthContext';

/**
 * RBAC: Branch Filter Hook
 * Returns branch filter based on user role
 * - Chairman: No filter (sees all branches)
 * - Admin: Filtered by user's branchId
 * - Staff/Client: Filtered by user's branchId
 */
export const useBranchFilter = () => {
  const { user } = useAuth();

  /**
   * Get branch filter object for API queries
   * @returns Empty object for chairman, {branch} for others
   */
  const getBranchFilter = () => {
    if (!user) return {};
    
    // Chairman sees all data across all branches
    if (user.role === 'chairman') {
      return {};
    }
    
    // Admin, Staff, Client see only their branch data
    if (user.branchId) {
      return { branch: user.branchId };
    }
    
    return {};
  };

  /**
   * Append branch filter to existing params
   * @param params Existing query parameters
   * @returns Merged parameters with branch filter
   */
  const appendBranchFilter = (params: Record<string, any> = {}) => {
    return { ...params, ...getBranchFilter() };
  };

  /**
   * Check if user should see branch selector
   * @returns true if chairman, false otherwise
   */
  const canSelectBranch = () => {
    return user?.role === 'chairman';
  };

  /**
   * Check if user can view financial data
   * @returns true if chairman or admin
   */
  const canViewFinancials = () => {
    return user?.role === 'chairman' || user?.role === 'admin';
  };

  return {
    getBranchFilter,
    appendBranchFilter,
    branchId: user?.branchId,
    canSelectBranch,
    canViewFinancials,
  };
};
