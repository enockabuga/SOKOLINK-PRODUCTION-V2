import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAppStore } from '../../stores/appStore'
import { useTranslation } from 'react-i18next'
import Footer from './Footer'
import CookieConsent from '../legal/CookieConsent'
import SearchBar from '../search/SearchBar'

export default function Layout() {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const { cartCount, locale, setLocale } = useAppStore()
  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => navigate('/')} aria-label="Go home">
          <span className="brand-mark"><i className="bi bi-bag-check-fill" /></span><span>SokoLink</span>
        </button>
        <SearchBar />
        <div className="top-actions">
          <button className="icon-btn" onClick={() => navigate('/cart')} aria-label={`Cart, ${cartCount()} items`} title="Cart"><i className="bi bi-cart3" /><span className="cart-badge">{cartCount()}</span></button>
          <button className="locale-btn" onClick={() => { const next = locale === 'en' ? 'sw' : 'en'; setLocale(next); i18n.changeLanguage(next) }}>{locale.toUpperCase()}</button>
          <button className="login-btn d-none d-md-inline" onClick={() => navigate('/customer/login')}>{t('nav.login')}</button>
        </div>
      </header>
      <nav className="interface-nav" aria-label="Marketplace interfaces">
        <div className="location d-none d-lg-flex"><i className="bi bi-geo-alt" /> Nairobi</div>
        <div className="interface-links">
          <NavLink to="/products">{t('nav.shop')}</NavLink>
          <NavLink to="/admin/login">{t('nav.admin')}</NavLink><NavLink to="/rider/login">{t('nav.rider')}</NavLink><NavLink to="/vendor/login">{t('nav.vendor')}</NavLink><NavLink to="/customer/login">{t('nav.customer')}</NavLink>
        </div>
      </nav>
      <main><Outlet /></main>
      <Footer />
      <CookieConsent />
    </div>
  )
}
