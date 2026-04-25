import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: string[];
  requirePermission?: string;
  fallback?: string;
}





export default function ProtectedRoute({
  children,
  allowedRoles = [],
  requirePermission,
  fallback = "/dashboard",
}: ProtectedRouteProps) {
  const { user, hasPermission } = useAuth();

  
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to={fallback} replace />;
  }

  
  if (requirePermission && !hasPermission(requirePermission)) {
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
}
