import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/layout/Layout'
import HomePage from './pages/HomePage'
import ProductsPage from './pages/ProductsPage'
import ProductPage from './pages/ProductPage'
import CartPage from './pages/CartPage'
import AuthPage from './pages/AuthPage'
import DashboardPage from './pages/DashboardPage'
import PlaceholderPage from './pages/PlaceholderPage'
import CheckoutPage from './pages/CheckoutPage'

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
        <Route path="/customer/:section?" element={<DashboardPage area="customer" />} />
        <Route path="/vendor/:section?" element={<DashboardPage area="vendor" />} />
        <Route path="/rider/:section?" element={<DashboardPage area="rider" />} />
        <Route path="/admin/:section?" element={<DashboardPage area="admin" />} />
        <Route path="/privacy" element={<PlaceholderPage title="Privacy notice" />} />
        <Route path="/terms" element={<PlaceholderPage title="Terms of use" />} />
        <Route path="/help" element={<PlaceholderPage title="Help centre" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
