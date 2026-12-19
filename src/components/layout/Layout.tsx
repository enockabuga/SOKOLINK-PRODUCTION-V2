import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAppStore } from '../../stores/appStore'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

export default function Layout() {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const { cartCount, locale, setLocale } = useAppStore()
  const [search, setSearch] = useState('')

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = search.trim()
    navigate(query ? `/products?q=${encodeURIComponent(query)}` : '/products')
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => navigate('/')} aria-label="Go home">
          <span className="brand-mark"><i className="bi bi-bag-check-fill" /></span><span>SokoLink</span>
        </button>
        <form className="search-wrap" role="search" onSubmit={submitSearch}>
          <i className="bi bi-search" /><input aria-label="Search products" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('nav.searchPlaceholder')} />
          <button type="submit">{t('nav.search')}</button>
        </form>
        <div className="top-actions">
          <button className="icon-btn" onClick={() => navigate('/cart')} aria-label={`Cart, ${cartCount()} items`} title="Cart"><i className="bi bi-cart3" /><span className="cart-badge">{cartCount()}</span></button>
          <button className="locale-btn" onClick={() => { const next = locale === 'en' ? 'sw' : 'en'; setLocale(next); i18n.changeLanguage(next) }}>{locale.toUpperCase()}</button>
          <button className="login-btn d-none d-md-inline" onClick={() => navigate('/login')}>{t('nav.login')}</button>
        </div>
      </header>
      <nav className="interface-nav" aria-label="Marketplace interfaces">
        <div className="location d-none d-lg-flex"><i className="bi bi-geo-alt" /> Nairobi</div>
        <div className="interface-links">
          <NavLink to="/products">{t('nav.shop')}</NavLink>
          <NavLink to="/admin">{t('nav.admin')}</NavLink><NavLink to="/rider">{t('nav.rider')}</NavLink><NavLink to="/vendor">{t('nav.vendor')}</NavLink><NavLink to="/customer">{t('nav.customer')}</NavLink>
        </div>
      </nav>
      <main><Outlet /></main>
      <footer className="footer"><div><strong>SokoLink</strong><p>{t('footer.tagline')}</p></div><div><button onClick={() => navigate('/privacy')}>{t('footer.privacy')}</button><button onClick={() => navigate('/terms')}>{t('footer.terms')}</button><button onClick={() => navigate('/help')}>{t('footer.help')}</button></div></footer>
    </div>
  )
}
