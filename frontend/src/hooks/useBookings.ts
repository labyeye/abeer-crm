import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingAPI } from '../services/api';
import { useBranchFilter } from './useBranchFilter';
import { useAuth } from '../contexts/AuthContext';









export const useBookings = () => {
  const queryClient = useQueryClient();
  const { appendBranchFilter, canViewFinancials } = useBranchFilter();
  const { user } = useAuth();

  


  const fetchBookings = useQuery({
    queryKey: ['bookings', appendBranchFilter(), user?.role, user?.staffId, (user as any)?.clientId],
    queryFn: async () => {
      const branchFilter = appendBranchFilter();
      let params: any = { ...branchFilter };
      
      
      if (user?.role === 'staff' && user.staffId) {
        params.staffId = user.staffId;
      }
      
      
      if (user?.role === 'client' && (user as any).clientId) {
        params.clientId = (user as any).clientId;
      }
      
      const response = await bookingAPI.getBookings(params);
      
      
      if (user?.role === 'staff' && Array.isArray(response)) {
        return response.map((booking: any) => {
          const { 
            totalAmount, 
            advanceAmount, 
            balanceAmount, 
            payments, 
            pricing,
            ...rest 
          } = booking;
          return rest;
        });
      }
      
      return response;
    },
    enabled: !!user,
  });

  


  const fetchBooking = (bookingId: string) => {
    return useQuery({
      queryKey: ['booking', bookingId],
      queryFn: async () => {
        const response = await bookingAPI.getBooking(bookingId);
        
        
        if (user?.role === 'staff') {
          const { 
            totalAmount, 
            advanceAmount, 
            balanceAmount, 
            payments, 
            pricing,
            ...rest 
          } = response;
          return rest;
        }
        
        return response;
      },
      enabled: !!bookingId && !!user,
    });
  };

  


  const createBooking = useMutation({
    mutationFn: async (bookingData: any) => {
      
      const params = appendBranchFilter();
      const finalData = { ...bookingData, ...params };
      return bookingAPI.createBooking(finalData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });

  


  const updateBooking = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      
      if (user?.role === 'staff') {
        const { 
          totalAmount, 
          advanceAmount, 
          balanceAmount, 
          payments, 
          pricing,
          ...allowedData 
        } = data;
        return bookingAPI.updateBooking(id, allowedData);
      }
      
      return bookingAPI.updateBooking(id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });

  


  const deleteBooking = useMutation({
    mutationFn: async (bookingId: string) => {
      
      if (user?.role === 'staff' || user?.role === 'client') {
        throw new Error('Unauthorized access');
      }
      return bookingAPI.deleteBooking(bookingId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });

  return {
    bookings: fetchBookings.data,
    isLoading: fetchBookings.isLoading,
    isError: fetchBookings.isError,
    error: fetchBookings.error,
    refetch: fetchBookings.refetch,
    fetchBooking,
    createBooking,
    updateBooking,
    deleteBooking,
    canViewFinancials: canViewFinancials(),
  };
};
