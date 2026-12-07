import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./lib/auth";
import OfflineBanner from "./components/OfflineBanner";
import PublicLayout from "./components/PublicLayout";
import Home from "./pages/public/Home";
import Listings from "./pages/public/Listings";
import ListingDetail from "./pages/public/ListingDetail";
import TenantLogin from "./pages/tenant/TenantLogin";
import TenantPortal from "./pages/tenant/TenantPortal";
import AdminLayout, { AdminLogin } from "./pages/admin/AdminLayout";
import Dashboard from "./pages/admin/Dashboard";
import Units from "./pages/admin/Units";
import Requests from "./pages/admin/Requests";
import Handovers from "./pages/admin/Handovers";
import Tickets from "./pages/admin/Tickets";
import Tenants from "./pages/admin/Tenants";
import Reports from "./pages/admin/Reports";
import Security from "./pages/admin/Security";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <OfflineBanner />
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<Home />} />
            <Route path="listings" element={<Listings />} />
            <Route path="listings/:id" element={<ListingDetail />} />
            <Route path="tenant/login" element={<TenantLogin />} />
            <Route path="tenant" element={<TenantPortal />} />
            <Route path="admin/login" element={<AdminLogin />} />
          </Route>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="units" element={<Units />} />
            <Route path="requests" element={<Requests />} />
            <Route path="handovers" element={<Handovers />} />
            <Route path="tickets" element={<Tickets />} />
            <Route path="tenants" element={<Tenants />} />
            <Route path="reports" element={<Reports />} />
            <Route path="security" element={<Security />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
