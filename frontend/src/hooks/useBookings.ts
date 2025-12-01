import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingAPI } from '../services/api';
import { useBranchFilter } from './useBranchFilter';
import { useAuth } from '../contexts/AuthContext';

/**
 * RBAC: Booking Management Hook
 * Automatically filters bookings by branch and user role
 * - Chairman: Sees all bookings with full financial data
 * - Admin: Sees branch bookings with full financial data
 * - Staff: Sees only assigned bookings WITHOUT financial data
 * - Client: Sees only their own bookings
 */
export const useBookings = () => {
  const queryClient = useQueryClient();
  const { appendBranchFilter, canViewFinancials } = useBranchFilter();
  const { user } = useAuth();

  /**
   * Fetch bookings list with automatic role-based filtering
   */
  const fetchBookings = useQuery({
    queryKey: ['bookings', appendBranchFilter(), user?.role, user?.staffId, (user as any)?.clientId],
    queryFn: async () => {
      const branchFilter = appendBranchFilter();
      let params: any = { ...branchFilter };
      
      // RBAC: Staff sees only assigned bookings
      if (user?.role === 'staff' && user.staffId) {
        params.staffId = user.staffId;
      }
      
      // RBAC: Client sees only their bookings
      if (user?.role === 'client' && (user as any).clientId) {
        params.clientId = (user as any).clientId;
      }
      
      const response = await bookingAPI.getBookings(params);
      
      // RBAC: Remove financial data for staff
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

  /**
   * Fetch single booking
   */
  const fetchBooking = (bookingId: string) => {
    return useQuery({
      queryKey: ['booking', bookingId],
      queryFn: async () => {
        const response = await bookingAPI.getBooking(bookingId);
        
        // RBAC: Remove financial data for staff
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

  /**
   * Create new booking
   */
  const createBooking = useMutation({
    mutationFn: async (bookingData: any) => {
      // RBAC: Auto-fill branchId for admin
      const params = appendBranchFilter();
      const finalData = { ...bookingData, ...params };
      return bookingAPI.createBooking(finalData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });

  /**
   * Update booking
   */
  const updateBooking = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      // RBAC: Staff cannot update financial fields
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

  /**
   * Delete booking
   */
  const deleteBooking = useMutation({
    mutationFn: async (bookingId: string) => {
      // RBAC: Only chairman/admin can delete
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
