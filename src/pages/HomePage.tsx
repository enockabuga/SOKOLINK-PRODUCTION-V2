import { useNavigate } from 'react-router-dom'
import { categories, demoProducts } from '../data/demo'
import ProductCard from '../components/ProductCard'
import { useTranslation } from 'react-i18next'

export default function HomePage() {
  const navigate = useNavigate()
  const { t } = useTranslation()
  return (
    <>
      <section className="hero-section">
        <div><span className="eyebrow">{t('shop.eyebrow')}</span><h1>{t('shop.title')}<br /><em>{t('shop.titleSecond')}</em></h1><p>{t('shop.description')}</p><button className="primary-btn" onClick={() => navigate('/products')}>{t('shop.browse')} <i className="bi bi-arrow-right" /></button></div>
        <div className="hero-art"><div className="hero-card"><i className="bi bi-box-seam" /><b>Nationwide delivery</b><span>Tracked to your doorstep</span></div><div className="hero-sphere"><i className="bi bi-bag-heart" /></div></div>
      </section>
      <section className="category-strip">
        {categories.slice(0, 6).map((category) => <button key={category} onClick={() => navigate(`/products?category=${encodeURIComponent(category)}`)}><span>{category[0]}</span>{category}</button>)}
      </section>
      <section className="content-section">
        <div className="section-heading"><div><span className="eyebrow">{t('shop.featured')}</span><h2>{t('shop.fresh')}</h2></div><button onClick={() => navigate('/products')}>{t('shop.viewAll')} <i className="bi bi-arrow-right" /></button></div>
        <div className="product-grid">
          {demoProducts.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      </section>
    </>
  )
}
