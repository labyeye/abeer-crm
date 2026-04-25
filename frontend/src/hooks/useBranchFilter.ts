import { useAuth } from '../contexts/AuthContext';








export const useBranchFilter = () => {
  const { user } = useAuth();

  



  const getBranchFilter = () => {
    if (!user) return {};
    
    
    if (user.role === 'chairman') {
      return {};
    }
    
    
    if (user.branchId) {
      return { branch: user.branchId };
    }
    
    return {};
  };

  




  const appendBranchFilter = (params: Record<string, any> = {}) => {
    return { ...params, ...getBranchFilter() };
  };

  



  const canSelectBranch = () => {
    return user?.role === 'chairman';
  };

  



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
