import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../stores/appStore'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'

interface PublicSetting {
  setting_key: string
  value: Record<string, unknown>
}

interface SocialLink {
  platform: string
  url: string
}

interface PublicPartner {
  id: string
  name: string
  partner_type: string
}

interface PaymentMethod {
  id: string
  display_name: string
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const linkColumns = [
  {
    key: 'company', title: { en: 'Company', sw: 'Kampuni' },
    links: [
      { en: 'About us', sw: 'Kuhusu sisi', to: '/about-us' },
      { en: 'Our mission and vision', sw: 'Dhamira na maono yetu', to: '/about-us#mission' },
      { en: 'How it works', sw: 'Jinsi inavyofanya kazi', to: '/about-us#how-it-works' },
      { en: 'Service coverage', sw: 'Maeneo ya huduma', to: '/about-us#coverage' },
      { en: 'Accessibility', sw: 'Upatikanaji', to: '/accessibility' },
      { en: 'Contact us', sw: 'Wasiliana nasi', to: '/contact-us' },
    ],
  },
  {
    key: 'customer', title: { en: 'Customer service', sw: 'Huduma kwa wateja' },
    links: [
      { en: 'Help Centre', sw: 'Kituo cha msaada', to: '/help-centre' },
      { en: 'Frequently asked questions', sw: 'Maswali yanayoulizwa mara kwa mara', to: '/faq' },
      { en: 'My account', sw: 'Akaunti yangu', to: '/customer/login' },
      { en: 'Order history and tracking', sw: 'Historia na ufuatiliaji wa oda', to: '/customer/login?returnTo=%2Fcustomer%2Forders' },
      { en: 'Returns and refunds', sw: 'Marejesho na fidia', to: '/refund-policy' },
      { en: 'Order cancellation', sw: 'Kughairi oda', to: '/cancellation-policy' },
      { en: 'Delivery information', sw: 'Taarifa za usafirishaji', to: '/delivery-policy' },
      { en: 'Report a problem', sw: 'Ripoti tatizo', to: '/contact-us?category=order' },
      { en: 'Report fraud', sw: 'Ripoti ulaghai', to: '/contact-us?category=fraud' },
      { en: 'Submit a complaint', sw: 'Wasilisha malalamiko', to: '/dispute-resolution' },
    ],
  },
  {
    key: 'partners', title: { en: 'Sell and deliver', sw: 'Uza na usafirishe' },
    links: [
      { en: 'Vendor sign in', sw: 'Ingia kama muuzaji', to: '/vendor/login' },
      { en: 'Vendor agreement', sw: 'Mkataba wa muuzaji', to: '/vendor-agreement' },
      { en: 'Rider sign in', sw: 'Ingia kama msafirishaji', to: '/rider/login' },
      { en: 'Rider agreement', sw: 'Mkataba wa msafirishaji', to: '/rider-agreement' },
      { en: 'Logistics and business enquiries', sw: 'Maswali ya usafirishaji na biashara', to: '/contact-us?category=partnership' },
    ],
  },
  {
    key: 'legal', title: { en: 'Policies and legal', sw: 'Sera na sheria' },
    links: [
      { en: 'Terms and Conditions', sw: 'Vigezo na Masharti', to: '/terms-and-conditions' },
      { en: 'Privacy Policy', sw: 'Sera ya Faragha', to: '/privacy-policy' },
      { en: 'Cookie Policy', sw: 'Sera ya Vidakuzi', to: '/cookie-policy' },
      { en: 'Refund and Return Policy', sw: 'Sera ya Marejesho na Fidia', to: '/refund-policy' },
      { en: 'Cancellation Policy', sw: 'Sera ya Kughairi', to: '/cancellation-policy' },
      { en: 'Delivery and Shipping', sw: 'Usafirishaji', to: '/delivery-policy' },
      { en: 'Vendor Agreement', sw: 'Mkataba wa Muuzaji', to: '/vendor-agreement' },
      { en: 'Rider Agreement', sw: 'Mkataba wa Msafirishaji', to: '/rider-agreement' },
      { en: 'Payment and Settlement', sw: 'Malipo na Makazi', to: '/payment-policy' },
      { en: 'Acceptable Use', sw: 'Matumizi Yanayokubalika', to: '/acceptable-use-policy' },
      { en: 'Prohibited Products', sw: 'Bidhaa Zilizopigwa Marufuku', to: '/prohibited-products' },
      { en: 'Data Protection', sw: 'Ulinzi wa Data', to: '/data-protection' },
      { en: 'Intellectual Property', sw: 'Haki Miliki', to: '/intellectual-property' },
      { en: 'Dispute Resolution', sw: 'Utatuzi wa Migogoro', to: '/dispute-resolution' },
    ],
  },
]

const identityFallback = {
  name: 'SokoLink',
  description: 'Our marketplace connects customers with independent vendors and delivery partners across Kenya, making shopping, selling and delivery more accessible, convenient and transparent.',
  country: 'Kenya',
}
const copyrightYear = new Date().getFullYear()

function safeWebUrl(value: unknown) {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : ''
  } catch {
    return ''
  }
}

export default function Footer() {
  const { i18n } = useTranslation()
  const { locale, setLocale } = useAppStore()
  const [settings, setSettings] = useState<Record<string, Record<string, unknown>>>({})
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([])
  const [partners, setPartners] = useState<PublicPartner[]>([])
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([])
  const [settingsError, setSettingsError] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return
    let active = true
    async function loadPublicSettings() {
      const [settingsResult, socialResult, partnerResult, paymentResult] = await Promise.all([
        supabase!.from('business_settings').select('setting_key,value').eq('is_public', true),
        supabase!.from('social_media_links').select('platform,url').eq('is_enabled', true).order('display_order'),
        supabase!.from('business_partners').select('id,name,partner_type').eq('is_approved', true).eq('is_public', true).order('display_order'),
        supabase!.from('payment_method_settings').select('id,display_name').eq('is_enabled', true).order('display_order'),
      ])
      if (!active) return
      if (settingsResult.error || socialResult.error || partnerResult.error || paymentResult.error) {
        setSettingsError(true)
        return
      }
      const nextSettings: Record<string, Record<string, unknown>> = {}
      for (const row of (settingsResult.data ?? []) as PublicSetting[]) nextSettings[row.setting_key] = row.value
      setSettings(nextSettings)
      setSocialLinks((socialResult.data ?? []) as SocialLink[])
      setPartners((partnerResult.data ?? []) as PublicPartner[])
      setPaymentMethods((paymentResult.data ?? []) as PaymentMethod[])
    }
    void loadPublicSettings()
    return () => { active = false }
  }, [])

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  const identity = { ...identityFallback, ...(settings.marketplace_identity ?? {}) }
  const contact = settings.public_contact ?? {}
  const application = settings.application_links ?? {}
  const name = typeof identity.name === 'string' ? identity.name : identityFallback.name
  const description = typeof identity.description === 'string' ? identity.description : identityFallback.description
  const phone = typeof contact.customer_support_phone === 'string' ? contact.customer_support_phone : ''
  const email = typeof contact.customer_support_email === 'string' ? contact.customer_support_email : ''
  const whatsapp = typeof contact.whatsapp_number === 'string' ? contact.whatsapp_number : ''
  const address = typeof contact.office_address === 'string' ? contact.office_address : ''
  const hours = typeof contact.operating_hours === 'string' ? contact.operating_hours : ''
  const playUrl = safeWebUrl(application.google_play_url)
  const apkUrl = safeWebUrl(application.android_apk_url)
  const isSwahili = locale === 'sw'
  const socialIcons: Record<string, string> = {
    facebook: 'bi-facebook', instagram: 'bi-instagram', tiktok: 'bi-tiktok',
    x: 'bi-twitter-x', linkedin: 'bi-linkedin', youtube: 'bi-youtube',
    whatsapp: 'bi-whatsapp', telegram: 'bi-telegram',
  }

  async function installApp() {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  function changeLanguage() {
    const next = locale === 'en' ? 'sw' : 'en'
    setLocale(next)
    void i18n.changeLanguage(next)
  }

  return (
    <footer className="corporate-footer">
      <section className="footer-highlights" aria-label="Marketplace service information">
        <article><span><i className="bi bi-lock" /></span><div><h2>{isSwahili ? 'Malipo yanayoonekana' : 'Clear payment choices'}</h2><p>{isSwahili ? 'Onyesho hili halikusanyi pesa; njia halisi huonyeshwa zikiwashwa.' : 'This demo collects no money; live methods appear only when enabled.'}</p></div></article>
        <article><span><i className="bi bi-shop-window" /></span><div><h2>{isSwahili ? 'Biashara huru' : 'Independent businesses'}</h2><p>{isSwahili ? 'Wauzaji wanawajibika kwa bidhaa na matangazo yao.' : 'Vendors remain responsible for their own products and listings.'}</p></div></article>
        <article><span><i className="bi bi-truck" /></span><div><h2>{isSwahili ? 'Chaguo za usafirishaji' : 'Delivery options'}</h2><p>{isSwahili ? 'Chaguo na makadirio huonyeshwa kabla ya kuthibitisha.' : 'Available options and estimates are shown before checkout.'}</p></div></article>
        <article><span><i className="bi bi-headset" /></span><div><h2>{isSwahili ? 'Kituo cha msaada' : 'Help when you need it'}</h2><p>{isSwahili ? 'Tafuta majibu au tuma swali kwa timu.' : 'Search common answers or send the team an enquiry.'}</p><Link to="/help-centre">{isSwahili ? 'Tembelea kituo cha msaada' : 'Visit Help Centre'} <i className="bi bi-arrow-right" /></Link></div></article>
      </section>

      <div className="footer-main">
        <section className="footer-brand-column">
          <Link className="footer-brand" to="/"><span className="brand-mark"><i className="bi bi-bag-check-fill" /></span><strong>{name}</strong></Link>
          <p>{description}</p>
          <p className="footer-country"><i className="bi bi-geo-alt" /> {identity.country === 'Kenya' ? (isSwahili ? 'Kenya' : 'Kenya') : String(identity.country)}</p>
          {socialLinks.some((item) => safeWebUrl(item.url)) && <nav className="footer-socials" aria-label={isSwahili ? 'Mitandao ya kijamii' : 'Social media'}>{socialLinks.filter((item) => safeWebUrl(item.url)).map((item) => <a key={item.platform} href={safeWebUrl(item.url)} target="_blank" rel="noreferrer" aria-label={item.platform} title={item.platform}><i className={`bi ${socialIcons[item.platform.toLowerCase()] ?? 'bi-globe2'}`} /></a>)}</nav>}
        </section>

        <nav className="footer-columns" aria-label={isSwahili ? 'Viungo vya tovuti' : 'Website links'}>
          {linkColumns.map((column) => <section key={column.key}><h2>{column.title[isSwahili ? 'sw' : 'en']}</h2><ul>{column.links.map((item) => <li key={item.to}><Link to={item.to}>{item[isSwahili ? 'sw' : 'en']}</Link></li>)}</ul></section>)}
        </nav>

        <section className="footer-contact"><h2>{isSwahili ? 'Wasiliana nasi' : 'Contact information'}</h2>
          {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}><i className="bi bi-telephone" />{phone}</a>}
          {whatsapp && <a href={`https://wa.me/${whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"><i className="bi bi-whatsapp" />WhatsApp</a>}
          {email && <a href={`mailto:${email}`}><i className="bi bi-envelope" />{email}</a>}
          {address && <p><i className="bi bi-geo-alt" />{address}</p>}
          {hours && <p><i className="bi bi-clock" />{hours}</p>}
          {!phone && !whatsapp && !email && !address && <p className="footer-contact-note">{settingsError ? (isSwahili ? 'Maelezo ya mawasiliano hayapatikani kwa sasa.' : 'Public contact details are unavailable right now.') : (isSwahili ? 'Tumia fomu salama ya mawasiliano.' : 'Use the secure contact form; no direct contact details are configured.')}</p>}
          <Link className="footer-contact-link" to="/contact-us">{isSwahili ? 'Fungua fomu ya mawasiliano' : 'Open contact form'} <i className="bi bi-arrow-right" /></Link>
        </section>
      </div>

      <section className="footer-platform-row">
        <div><h2>{isSwahili ? 'Njia za malipo' : 'Payment methods'}</h2>{paymentMethods.length ? <ul>{paymentMethods.map((method) => <li key={method.id}>{method.display_name}</li>)}</ul> : <p>{isSwahili ? 'Hakuna njia ya malipo ya moja kwa moja iliyowashwa.' : 'No live payment methods are configured; demo checkout does not collect money.'}</p>}</div>
        <div><h2>{isSwahili ? 'Usafirishaji' : 'Delivery services'}</h2>{partners.length ? <ul>{partners.map((partner) => <li key={partner.id}>{partner.name}</li>)}</ul> : <p>{isSwahili ? 'Huduma hutegemea eneo na chaguo linaloonyeshwa.' : 'Availability depends on the options shown for an order; no external partner is endorsed here.'}</p>}</div>
        <div><h2>{isSwahili ? 'Programu ya simu' : 'Mobile app'}</h2><div className="footer-app-links">
          {installPrompt && <button type="button" onClick={() => { void installApp() }}><i className="bi bi-download" />{isSwahili ? 'Sakinisha programu' : 'Install web app'}</button>}
          {playUrl && <a href={playUrl} target="_blank" rel="noreferrer"><i className="bi bi-google-play" />Google Play</a>}
          {apkUrl && <a href={apkUrl} target="_blank" rel="noreferrer"><i className="bi bi-android2" />Android APK</a>}
          {!installPrompt && !playUrl && !apkUrl && <p>{isSwahili ? 'Hakuna kiungo cha programu kilichochapishwa.' : 'No published app download link is configured.'}</p>}
        </div></div>
        <div className="footer-region"><h2>{isSwahili ? 'Lugha na eneo' : 'Language and region'}</h2><button type="button" onClick={changeLanguage}>{locale === 'en' ? 'English' : 'Kiswahili'} · {locale === 'en' ? 'Kiswahili' : 'English'} <i className="bi bi-arrow-repeat" /></button><p><i className="bi bi-geo-alt" /> Kenya · KES</p></div>
      </section>

      <div className="footer-bottom">
        <p>© {copyrightYear} {name}. {isSwahili ? 'Haki zote zimehifadhiwa.' : 'All rights reserved.'}</p>
        <nav aria-label={isSwahili ? 'Viungo vya kisheria' : 'Legal links'}>
          <Link to="/terms-and-conditions">{isSwahili ? 'Masharti' : 'Terms'}</Link>
          <Link to="/privacy-policy">{isSwahili ? 'Faragha' : 'Privacy'}</Link>
          <button type="button" onClick={() => window.dispatchEvent(new Event('sokolink:open-cookie-preferences'))}>{isSwahili ? 'Vidakuzi' : 'Cookie preferences'}</button>
          <Link to="/accessibility">{isSwahili ? 'Upatikanaji' : 'Accessibility'}</Link>
        </nav>
      </div>
    </footer>
  )
}
