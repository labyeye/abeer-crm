import { lazy, Suspense } from "react";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import { LocationProvider } from "./contexts/LocationContext";
import LoginPage from "./pages/LoginPage";
import DashboardLayout from "./components/layout/DashboardLayout";
import AppLoading from "./components/ui/AppLoading";
import LocationGuard from "./components/location/LocationGuard";
import FeedbackHost from "./components/ui/Feedback";
import ExportPreviewHost from "./components/ui/ExportPreviewHost";

const PublicBookingPdfPage = lazy(() => import("./pages/PublicBookingPdfPage"));
const PublicReceivePaymentPdfPage = lazy(() => import("./pages/PublicReceivePaymentPdfPage"));
const PublicDuesStatementPage = lazy(() => import("./pages/PublicDuesStatementPage"));

function AppContent() {
  const { user, loading } = useAuth();
  if (loading) {
    return <AppLoading />;
  }
  if (!user) {
    return <LoginPage />;
  }
  return (
    <LocationGuard>
      <DashboardLayout />
    </LocationGuard>
  );
}

function App() {
  if (typeof window !== "undefined") {
    const isPublicBookingPdf = window.location.pathname.startsWith(
      "/public/booking-pdf/",
    );
    const isPublicReceivePaymentPdf = window.location.pathname.startsWith(
      "/public/receive-payment-pdf/",
    );
    const isPublicDuesStatement = window.location.pathname.startsWith(
      "/public/dues-statement",
    );
    if (isPublicBookingPdf) {
      return (
        <Suspense fallback={<AppLoading />}>
          <PublicBookingPdfPage />
        </Suspense>
      );
    }
    if (isPublicReceivePaymentPdf) {
      return (
        <Suspense fallback={<AppLoading />}>
          <PublicReceivePaymentPdfPage />
        </Suspense>
      );
    }
    if (isPublicDuesStatement) {
      return (
        <Suspense fallback={<AppLoading />}>
          <PublicDuesStatementPage />
        </Suspense>
      );
    }
  }

  return (
    <AuthProvider>
      <ThemeProvider>
        <NotificationProvider>
          <LocationProvider>
            <AppContent />
            <FeedbackHost />
          <ExportPreviewHost />
          </LocationProvider>
        </NotificationProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
