import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { staffAPI } from '../services/api';
import { useBranchFilter } from './useBranchFilter';
import { useAuth } from '../contexts/AuthContext';








export const useStaff = () => {
  const queryClient = useQueryClient();
  const { appendBranchFilter } = useBranchFilter();
  const { user } = useAuth();

  


  const fetchStaff = useQuery({
    queryKey: ['staff', appendBranchFilter()],
    queryFn: async () => {
      let params = appendBranchFilter();
      
      
      if (user?.role === 'staff' && user.staffId) {
        
        const response = await staffAPI.getStaffMember(user.staffId);
        return [response]; 
      }
      
      
      const response = await staffAPI.getStaff(params);
      return response;
    },
    enabled: !!user,
  });

  


  const fetchStaffMember = (staffId: string) => {
    return useQuery({
      queryKey: ['staff', staffId],
      queryFn: async () => {
        
        if (user?.role === 'staff' && user.staffId !== staffId) {
          throw new Error('Unauthorized access');
        }
        const response = await staffAPI.getStaffMember(staffId);
        return response;
      },
      enabled: !!staffId && !!user,
    });
  };

  


  const createStaff = useMutation({
    mutationFn: async (staffData: any) => {
      
      const params = appendBranchFilter();
      const finalData = { ...staffData, ...params };
      return staffAPI.createStaff(finalData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
  });

  


  const updateStaff = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      
      if (user?.role === 'staff' && user.staffId !== id) {
        throw new Error('Unauthorized access');
      }
      return staffAPI.updateStaff(id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
  });

  


  const deleteStaff = useMutation({
    mutationFn: async (staffId: string) => {
      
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
