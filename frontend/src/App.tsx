import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/layout/Layout'
import HomePage from './pages/HomePage'
import ProductsPage from './pages/ProductsPage'
import ProductPage from './pages/ProductPage'
import CartPage from './pages/CartPage'
import AuthPage from './pages/AuthPage'
import DashboardPage from './pages/DashboardPage'
import CheckoutPage from './pages/CheckoutPage'
import LegalPage from './pages/legal/LegalPage'
import AboutUsPage from './pages/AboutUsPage'
import ContactUsPage from './pages/ContactUsPage'
import FAQPage from './pages/FAQPage'
import HelpCentrePage from './pages/HelpCentrePage'
import AccessibilityPage from './pages/AccessibilityPage'
import SupportTicketsPage from './pages/SupportTicketsPage'
import SuperAdminPage from './pages/admin/SuperAdminPage'
import SupportQueuePage from './pages/admin/SupportQueuePage'
import RoleGate from './components/auth/RoleGate'
import RoleApplicationPage from './pages/RoleApplicationPage'
import RoleApplicationsPage from './pages/admin/RoleApplicationsPage'
import AdminAccessPage from './pages/admin/AdminAccessPage'
import ProfilePage from './pages/ProfilePage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/products/:slug" element={<ProductPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
        <Route path="/reset-password" element={<AuthPage mode="reset" />} />
        <Route path="/customer/login" element={<AuthPage mode="login" role="CUSTOMER" />} />
        <Route path="/customer/register" element={<AuthPage mode="register" role="CUSTOMER" />} />
        <Route path="/customer/forgot-password" element={<AuthPage mode="forgot" role="CUSTOMER" />} />
        <Route path="/customer/reset-password" element={<AuthPage mode="reset" role="CUSTOMER" />} />
        <Route path="/vendor/login" element={<AuthPage mode="login" role="VENDOR" />} />
        <Route path="/vendor/forgot-password" element={<AuthPage mode="forgot" role="VENDOR" />} />
        <Route path="/vendor/reset-password" element={<AuthPage mode="reset" role="VENDOR" />} />
        <Route path="/vendor/apply" element={<RoleApplicationPage role="VENDOR" />} />
        <Route path="/rider/login" element={<AuthPage mode="login" role="RIDER" />} />
        <Route path="/rider/forgot-password" element={<AuthPage mode="forgot" role="RIDER" />} />
        <Route path="/rider/reset-password" element={<AuthPage mode="reset" role="RIDER" />} />
        <Route path="/rider/apply" element={<RoleApplicationPage role="RIDER" />} />
        <Route path="/admin/login" element={<AuthPage mode="login" role="ADMIN" />} />
        <Route path="/admin/forgot-password" element={<AuthPage mode="forgot" role="ADMIN" />} />
        <Route path="/admin/reset-password" element={<AuthPage mode="reset" role="ADMIN" />} />
        <Route path="/about-us" element={<AboutUsPage />} />
        <Route path="/contact-us" element={<ContactUsPage />} />
        <Route path="/help-centre" element={<HelpCentrePage />} />
        <Route path="/faq" element={<FAQPage />} />
        <Route path="/terms-and-conditions" element={<LegalPage />} />
        <Route path="/privacy-policy" element={<LegalPage />} />
        <Route path="/cookie-policy" element={<LegalPage />} />
        <Route path="/refund-policy" element={<LegalPage />} />
        <Route path="/cancellation-policy" element={<LegalPage />} />
        <Route path="/delivery-policy" element={<LegalPage />} />
        <Route path="/vendor-agreement" element={<LegalPage />} />
        <Route path="/rider-agreement" element={<LegalPage />} />
        <Route path="/acceptable-use-policy" element={<LegalPage />} />
        <Route path="/prohibited-products" element={<LegalPage />} />
        <Route path="/payment-policy" element={<LegalPage />} />
        <Route path="/intellectual-property" element={<LegalPage />} />
        <Route path="/community-guidelines" element={<LegalPage />} />
        <Route path="/data-protection" element={<LegalPage />} />
        <Route path="/dispute-resolution" element={<LegalPage />} />
        <Route path="/accessibility" element={<AccessibilityPage />} />
        <Route path="/customer/support" element={<RoleGate role="CUSTOMER"><SupportTicketsPage /></RoleGate>} />
        <Route path="/customer/profile" element={<RoleGate role="CUSTOMER"><ProfilePage /></RoleGate>} />
        <Route path="/vendor/profile" element={<RoleGate role="VENDOR"><ProfilePage /></RoleGate>} />
        <Route path="/rider/profile" element={<RoleGate role="RIDER"><ProfilePage /></RoleGate>} />
        <Route path="/admin/profile" element={<RoleGate role="ADMIN"><ProfilePage /></RoleGate>} />
        <Route path="/admin/super/business-information" element={<RoleGate role="ADMIN"><SuperAdminPage tab="business" /></RoleGate>} />
        <Route path="/admin/super/legal-documents" element={<RoleGate role="ADMIN"><SuperAdminPage tab="legal" /></RoleGate>} />
        <Route path="/admin/super/admin-access" element={<RoleGate role="ADMIN"><AdminAccessPage /></RoleGate>} />
        <Route path="/admin/applications" element={<RoleGate role="ADMIN"><RoleApplicationsPage /></RoleGate>} />
        <Route path="/admin/support" element={<RoleGate role="ADMIN"><SupportQueuePage /></RoleGate>} />
        <Route path="/terms" element={<Navigate to="/terms-and-conditions" replace />} />
        <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
        <Route path="/help" element={<Navigate to="/help-centre" replace />} />
        <Route path="/customer/:section?" element={<RoleGate role="CUSTOMER"><DashboardPage area="customer" /></RoleGate>} />
        <Route path="/vendor/:section?" element={<RoleGate role="VENDOR"><DashboardPage area="vendor" /></RoleGate>} />
        <Route path="/rider/:section?" element={<RoleGate role="RIDER"><DashboardPage area="rider" /></RoleGate>} />
        <Route path="/admin/:section?" element={<RoleGate role="ADMIN"><DashboardPage area="admin" /></RoleGate>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
