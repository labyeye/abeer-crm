import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { staffAPI } from '../services/api';
import { useBranchFilter } from './useBranchFilter';
import { useAuth } from '../contexts/AuthContext';

/**
 * RBAC: Staff Management Hook
 * Automatically filters staff by branch based on user role
 * - Chairman: Sees all staff across all branches
 * - Admin: Sees only staff in their branch
 * - Staff: Sees only their own profile
 */
export const useStaff = () => {
  const queryClient = useQueryClient();
  const { appendBranchFilter } = useBranchFilter();
  const { user } = useAuth();

  /**
   * Fetch staff list with automatic branch filtering
   */
  const fetchStaff = useQuery({
    queryKey: ['staff', appendBranchFilter()],
    queryFn: async () => {
      let params = appendBranchFilter();
      
      // RBAC: Staff can only see their own profile
      if (user?.role === 'staff' && user.staffId) {
        // For staff role, we'll fetch only their own data
        const response = await staffAPI.getStaffMember(user.staffId);
        return [response]; // Return as array for consistency
      }
      
      // For chairman/admin, fetch all staff (filtered by branch for admin)
      const response = await staffAPI.getStaff(params);
      return response;
    },
    enabled: !!user,
  });

  /**
   * Fetch single staff member
   */
  const fetchStaffMember = (staffId: string) => {
    return useQuery({
      queryKey: ['staff', staffId],
      queryFn: async () => {
        // RBAC: Staff can only fetch their own profile
        if (user?.role === 'staff' && user.staffId !== staffId) {
          throw new Error('Unauthorized access');
        }
        const response = await staffAPI.getStaffMember(staffId);
        return response;
      },
      enabled: !!staffId && !!user,
    });
  };

  /**
   * Create new staff member
   */
  const createStaff = useMutation({
    mutationFn: async (staffData: any) => {
      // RBAC: Auto-fill branchId for admin
      const params = appendBranchFilter();
      const finalData = { ...staffData, ...params };
      return staffAPI.createStaff(finalData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
  });

  /**
   * Update staff member
   */
  const updateStaff = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      // RBAC: Staff can only update their own profile
      if (user?.role === 'staff' && user.staffId !== id) {
        throw new Error('Unauthorized access');
      }
      return staffAPI.updateStaff(id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
  });

  /**
   * Delete staff member
   */
  const deleteStaff = useMutation({
    mutationFn: async (staffId: string) => {
      // RBAC: Only chairman/admin can delete
      if (user?.role === 'staff') {
        throw new Error('Unauthorized access');
      }
      return staffAPI.deleteStaff(staffId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
  });

  return {
    staff: fetchStaff.data,
    isLoading: fetchStaff.isLoading,
    isError: fetchStaff.isError,
    error: fetchStaff.error,
    refetch: fetchStaff.refetch,
    fetchStaffMember,
    createStaff,
    updateStaff,
    deleteStaff,
  };
};
