import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import InstallPrompt from "./components/InstallPrompt";
import UpdateBanner from "./components/UpdateBanner";
import { DocumentPreviewProvider } from "./components/documents/DocumentPreview";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import { STAFF_NAV, TENANT_NAV } from "./config/navigation";
import { lazy, Suspense } from "react";
import { refreshApp } from "./utils/appUpdate";

// Pages load only when first opened, so the app starts much faster. If a page
// file is missing because a newer version went live, refresh once into the
// new version instead of showing a broken screen.
function lazyPage(load) {
  return lazy(() =>
    load().catch((err) => {
      let recent = false;
      try {
        recent = Date.now() - Number(sessionStorage.getItem("rf_chunk_reload_at") || 0) < 600000;
        if (!recent) sessionStorage.setItem("rf_chunk_reload_at", String(Date.now()));
      } catch {}
      if (recent || !navigator.onLine) throw err;
      refreshApp();
      return new Promise(() => {});
    })
  );
}

const Features = lazyPage(() => import("./pages/Features"));
const PaymentSuccessPreview = lazyPage(() => import("./pages/dev/PaymentSuccessPreview"));
const Register = lazyPage(() => import("./pages/Register"));
const ForgotPassword = lazyPage(() => import("./pages/ForgotPassword"));
const AcceptInvite = lazyPage(() => import("./pages/AcceptInvite"));
const ResetPassword = lazyPage(() => import("./pages/ResetPassword"));
const StaffDashboard = lazyPage(() => import("./pages/dashboard/staff/Dashboard"));
const Properties = lazyPage(() => import("./pages/dashboard/staff/Properties"));
const PropertyDetail = lazyPage(() => import("./pages/dashboard/staff/PropertyDetail"));
const Tenants = lazyPage(() => import("./pages/dashboard/staff/Tenants"));
const PropertyTenants = lazyPage(() => import("./pages/dashboard/staff/PropertyTenants"));
const TenantDetail = lazyPage(() => import("./pages/dashboard/staff/TenantDetail"));
const PaymentLedger = lazyPage(() => import("./pages/dashboard/staff/PaymentLedger"));
const Documents = lazyPage(() => import("./pages/dashboard/staff/Documents"));
const History = lazyPage(() => import("./pages/dashboard/staff/History"));
const Accounts = lazyPage(() => import("./pages/dashboard/staff/Accounts"));
const Reports = lazyPage(() => import("./pages/dashboard/staff/Reports"));
const StaffMaintenance = lazyPage(() => import("./pages/dashboard/staff/Maintenance"));
const StaffNotices = lazyPage(() => import("./pages/dashboard/staff/Notices"));
const StaffHouseRules = lazyPage(() => import("./pages/dashboard/staff/HouseRules"));
const Complaints = lazyPage(() => import("./pages/dashboard/staff/Complaints"));
const Secretaries = lazyPage(() => import("./pages/dashboard/staff/Secretaries"));
const PayoutSetup = lazyPage(() => import("./pages/dashboard/staff/PayoutSetup"));
const Subscription = lazyPage(() => import("./pages/dashboard/staff/Subscription"));
const Support = lazyPage(() => import("./pages/dashboard/staff/Support"));
const TenantDashboard = lazyPage(() => import("./pages/dashboard/tenant/Dashboard"));
const TenantPayments = lazyPage(() => import("./pages/dashboard/tenant/Payments"));
const TenantMaintenance = lazyPage(() => import("./pages/dashboard/tenant/Maintenance"));
const TenantNotices = lazyPage(() => import("./pages/dashboard/tenant/Notices"));
const TenantHouseRules = lazyPage(() => import("./pages/dashboard/tenant/HouseRules"));
const TenantComplaints = lazyPage(() => import("./pages/dashboard/tenant/Complaints"));
const Settings = lazyPage(() => import("./pages/dashboard/Settings"));
const AdminLogin = lazyPage(() => import("./pages/admin/AdminLogin"));
const AdminDashboard = lazyPage(() => import("./pages/admin/AdminDashboard"));

function PageLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-site-cream" role="status" aria-label="Loading">
      <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#EFE6D6] border-t-brand-700" />
    </div>
  );
}

const STAFF_ROLES = ["landlord", "secretary"];

export default function App() {
  return (
    <AuthProvider>
      <DocumentPreviewProvider>
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/features" element={<Features />} />
        {/* Pricing page removed from the public site; old links go home. */}
        <Route path="/pricing" element={<Navigate to="/" replace />} />
        {process.env.NODE_ENV === "development" && (
          <Route path="/dev/payment-success" element={<PaymentSuccessPreview />} />
        )}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/accept-invite" element={<AcceptInvite />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        <Route
          path="/dashboard/staff"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <StaffDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/properties"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Properties />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/properties/:id"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <PropertyDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/tenants"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Tenants />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/properties/:propertyId/tenants"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <PropertyTenants />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/tenants/:id"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <TenantDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/payments"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <PaymentLedger />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/maintenance"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <StaffMaintenance />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/notices"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <StaffNotices />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/house-rules"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <StaffHouseRules />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/documents"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Documents />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/stores"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Accounts key="stores" mode="stores" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/accounts"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Accounts key="general" mode="general" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/accounts/property"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Accounts key="property" mode="property" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/reports"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Reports />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/history"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <History />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/complaints"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Complaints />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/secretaries"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Secretaries />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/subscription"
          element={
            <ProtectedRoute role="landlord">
              <Subscription />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/payout-setup"
          element={
            <ProtectedRoute role="landlord">
              <PayoutSetup />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/support"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Support />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/staff/settings"
          element={
            <ProtectedRoute role={STAFF_ROLES}>
              <Settings navItems={STAFF_NAV} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard/tenant"
          element={
            <ProtectedRoute role="tenant">
              <TenantDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/tenant/payments"
          element={
            <ProtectedRoute role="tenant">
              <TenantPayments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/tenant/maintenance"
          element={
            <ProtectedRoute role="tenant">
              <TenantMaintenance />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/tenant/notices"
          element={
            <ProtectedRoute role="tenant">
              <TenantNotices />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/tenant/house-rules"
          element={
            <ProtectedRoute role="tenant">
              <TenantHouseRules />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/tenant/complaints"
          element={
            <ProtectedRoute role="tenant">
              <TenantComplaints />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/tenant/settings"
          element={
            <ProtectedRoute role="tenant">
              <Settings navItems={TENANT_NAV} />
            </ProtectedRoute>
          }
        />

        <Route path="/admin/login" element={<AdminLogin />} />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute role="superadmin">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      </DocumentPreviewProvider>
      <InstallPrompt />
      <UpdateBanner />
    </AuthProvider>
  );
}
