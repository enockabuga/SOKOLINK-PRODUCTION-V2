import { useNavigate, useParams } from 'react-router-dom'

const titles = { customer: 'Customer dashboard', vendor: 'Vendor dashboard', rider: 'Rider dashboard', admin: 'Administration' }
const sections = ['Overview', 'Orders', 'Profile', 'Notifications']

export default function DashboardPage({ area }: { area: 'customer' | 'vendor' | 'rider' | 'admin' }) {
  const navigate = useNavigate()
  const { section } = useParams()
  const activeSection = section ?? 'overview'
  const label = section ? section.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : titles[area]

  return (
    <section className="dashboard-page">
      <aside className="dashboard-side"><h2>{titles[area]}</h2>{sections.map((item) => {
        const path = item.toLowerCase()
        const active = activeSection === path || (!section && path === 'overview')
        return <button key={item} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} onClick={() => navigate(path === 'overview' ? `/${area}` : `/${area}/${path}`)}>{item}</button>
      })}{area === 'admin' && <><button onClick={() => navigate('/admin/applications')}>Role applications</button><button onClick={() => navigate('/admin/support')}>Support queue</button><button onClick={() => navigate('/admin/super/business-information')}>Super Admin settings</button><button onClick={() => navigate('/admin/super/admin-access')}>Admin access</button></>}{area === 'customer' && <button onClick={() => navigate('/customer/support')}>Support tickets</button>}</aside>
      <div className="dashboard-main"><div className="section-heading"><div><span className="eyebrow">{area} workspace</span><h1>{label}</h1></div></div><div className="stat-grid"><article><span>Active</span><strong>{area === 'admin' ? '24' : area === 'vendor' ? '8' : '3'}</strong></article><article><span>Revenue</span><strong>{area === 'rider' ? 'KES 4,820' : 'KES 28,400'}</strong></article><article><span>Status</span><strong>On track</strong></article></div><div className="activity-card"><h3>Recent activity</h3><p>Sample data — connect Supabase to load live records.</p></div></div>
    </section>
  )
}
