import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { clientAPI } from '../services/api';
import { useBranchFilter } from './useBranchFilter';
import { useAuth } from '../contexts/AuthContext';









export const useClients = (category?: string) => {
  const queryClient = useQueryClient();
  const { appendBranchFilter } = useBranchFilter();
  const { user } = useAuth();

  


  const fetchClients = useQuery({
    queryKey: ['clients', appendBranchFilter(), category],
    queryFn: async () => {
      
      if (user?.role === 'client' && (user as any).clientId) {
        const response = await clientAPI.getClient((user as any).clientId);
        return [response]; 
      }
      
      const branchFilter = appendBranchFilter();
      let params: any = { ...branchFilter };
      
      
      if (category) {
        params.category = category;
      }
      
      
      const response = await clientAPI.getClients(params);
      return response;
    },
    enabled: !!user,
  });

  


  const fetchClient = (clientId: string) => {
    return useQuery({
      queryKey: ['client', clientId],
      queryFn: async () => {
        
        if (user?.role === 'client' && (user as any).clientId !== clientId) {
          throw new Error('Unauthorized access');
        }
        const response = await clientAPI.getClient(clientId);
        return response;
      },
      enabled: !!clientId && !!user,
    });
  };

  


  const createClient = useMutation({
    mutationFn: async (clientData: any) => {
      
      const params = appendBranchFilter();
      const finalData = { ...clientData, ...params };
      return clientAPI.createClient(finalData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
  });

  


  const updateClient = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      
      if (user?.role === 'client' && (user as any).clientId !== id) {
        throw new Error('Unauthorized access');
      }
      return clientAPI.updateClient(id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
  });

  


  const deleteClient = useMutation({
    mutationFn: async (clientId: string) => {
      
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
