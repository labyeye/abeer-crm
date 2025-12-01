import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: string[];
  requirePermission?: string;
  fallback?: string;
}

/**
 * RBAC: Protected Route Component
 * Restricts access to routes based on user role and permissions
 */
export default function ProtectedRoute({
  children,
  allowedRoles = [],
  requirePermission,
  fallback = "/dashboard",
}: ProtectedRouteProps) {
  const { user, hasPermission } = useAuth();

  // Not authenticated - redirect to login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Check role-based access
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to={fallback} replace />;
  }

  // Check permission-based access
  if (requirePermission && !hasPermission(requirePermission)) {
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
}
