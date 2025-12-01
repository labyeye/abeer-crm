import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { clientAPI } from '../services/api';
import { useBranchFilter } from './useBranchFilter';
import { useAuth } from '../contexts/AuthContext';

/**
 * RBAC: Client Management Hook
 * Automatically filters clients by branch based on user role
 * - Chairman: Sees all clients across all branches
 * - Admin: Sees only clients in their branch
 * - Staff: Sees clients in their branch
 * - Client: Sees only their own profile
 */
export const useClients = (category?: string) => {
  const queryClient = useQueryClient();
  const { appendBranchFilter } = useBranchFilter();
  const { user } = useAuth();

  /**
   * Fetch clients list with automatic branch filtering
   */
  const fetchClients = useQuery({
    queryKey: ['clients', appendBranchFilter(), category],
    queryFn: async () => {
      // RBAC: Client can only see their own profile
      if (user?.role === 'client' && (user as any).clientId) {
        const response = await clientAPI.getClient((user as any).clientId);
        return [response]; // Return as array for consistency
      }
      
      const branchFilter = appendBranchFilter();
      let params: any = { ...branchFilter };
      
      // Add category filter if provided
      if (category) {
        params.category = category;
      }
      
      // For chairman/admin/staff, fetch all clients (filtered by branch for non-chairman)
      const response = await clientAPI.getClients(params);
      return response;
    },
    enabled: !!user,
  });

  /**
   * Fetch single client
   */
  const fetchClient = (clientId: string) => {
    return useQuery({
      queryKey: ['client', clientId],
      queryFn: async () => {
        // RBAC: Client can only fetch their own profile
        if (user?.role === 'client' && (user as any).clientId !== clientId) {
          throw new Error('Unauthorized access');
        }
        const response = await clientAPI.getClient(clientId);
        return response;
      },
      enabled: !!clientId && !!user,
    });
  };

  /**
   * Create new client
   */
  const createClient = useMutation({
    mutationFn: async (clientData: any) => {
      // RBAC: Auto-fill branchId for admin
      const params = appendBranchFilter();
      const finalData = { ...clientData, ...params };
      return clientAPI.createClient(finalData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
  });

  /**
   * Update client
   */
  const updateClient = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      // RBAC: Client can only update their own profile
      if (user?.role === 'client' && (user as any).clientId !== id) {
        throw new Error('Unauthorized access');
      }
      return clientAPI.updateClient(id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
  });

  /**
   * Delete client
   */
  const deleteClient = useMutation({
    mutationFn: async (clientId: string) => {
      // RBAC: Only chairman/admin can delete
      if (user?.role === 'staff' || user?.role === 'client') {
        throw new Error('Unauthorized access');
      }
      return clientAPI.deleteClient(clientId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
  });

  return {
    clients: fetchClients.data,
    isLoading: fetchClients.isLoading,
    isError: fetchClients.isError,
    error: fetchClients.error,
    refetch: fetchClients.refetch,
    fetchClient,
    createClient,
    updateClient,
    deleteClient,
  };
};
