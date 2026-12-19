import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'

interface CookiePreferences {
  essential: true
  functional: boolean
  analytics: boolean
  marketing: boolean
}

const STORAGE_KEY = 'sokolink-cookie-consent-v1'
const defaultPreferences: CookiePreferences = { essential: true, functional: false, analytics: false, marketing: false }

export default function CookieConsent() {
  const { i18n } = useTranslation()
  const isSwahili = i18n.language.startsWith('sw')
  const [initialState] = useState(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<CookiePreferences> & { consent_id?: string }
        if (typeof parsed.functional === 'boolean' && typeof parsed.analytics === 'boolean' && typeof parsed.marketing === 'boolean') {
          return {
            preferences: { essential: true as const, functional: parsed.functional, analytics: parsed.analytics, marketing: parsed.marketing },
            bannerOpen: false,
            storageNotice: '',
            consentId: typeof parsed.consent_id === 'string' ? parsed.consent_id : '',
          }
        }
      }
      return { preferences: null, bannerOpen: true, storageNotice: '', consentId: '' }
    } catch {
      return {
        preferences: null,
        bannerOpen: true,
        storageNotice: 'Preferences cannot be saved in this browser.',
        consentId: '',
      }
    }
  })
  const [preferences, setPreferences] = useState<CookiePreferences | null>(initialState.preferences)
  const [bannerOpen, setBannerOpen] = useState(initialState.bannerOpen)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [storageNotice, setStorageNotice] = useState(initialState.storageNotice)
  const [consentId, setConsentId] = useState(initialState.consentId)

  useEffect(() => {
    function openPreferences() {
      setPreferences((current) => current ?? defaultPreferences)
      setBannerOpen(false)
      setDialogOpen(true)
    }
    window.addEventListener('sokolink:open-cookie-preferences', openPreferences)
    return () => window.removeEventListener('sokolink:open-cookie-preferences', openPreferences)
  }, [])

  async function save(next: CookiePreferences) {
    const token = consentId || window.crypto.randomUUID()
    setConsentId(token)
    setPreferences(next)
    setBannerOpen(false)
    setDialogOpen(false)
    setStorageNotice('')
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, consent_id: token, savedAt: new Date().toISOString() }))
    } catch {
      setStorageNotice(isSwahili ? 'Chaguo hili linatumika kwa kipindi hiki pekee.' : 'This choice applies for this session only because browser storage is unavailable.')
    }
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.functions.invoke('public-contact', {
          body: { form_type: 'cookie_consent', consent_id: token, preferences: next },
        })
        if (error) {
          setStorageNotice(isSwahili ? 'Chaguo limehifadhiwa kwenye kivinjari, lakini halikusawazishwa na seva.' : 'Your choice is saved in this browser but could not be synced to the server.')
          setDialogOpen(true)
        }
      } catch {
        setStorageNotice(isSwahili ? 'Chaguo limehifadhiwa kwenye kivinjari, lakini seva haikupatikana.' : 'Your choice is saved in this browser but the server could not be reached.')
        setDialogOpen(true)
      }
    }
  }

  return (
    <>
      {bannerOpen && <aside className="cookie-banner" aria-labelledby="cookie-title">
        <div><span className="cookie-icon"><i className="bi bi-shield-lock" /></span><div><h2 id="cookie-title">{isSwahili ? 'Chaguo za vidakuzi' : 'Your privacy choices'}</h2><p>{isSwahili ? 'Hifadhi muhimu husaidia usalama na mapendeleo. Takwimu na matangazo ya hiari hubaki yamezimwa hadi uruhusu.' : 'Essential browser storage supports core site preferences. Optional analytics and marketing stay off unless you choose to enable them.'}</p>{storageNotice && <small role="status">{storageNotice}</small>}</div></div>
        <div className="cookie-actions">
          <button type="button" className="cookie-link" onClick={() => setDialogOpen(true)}>{isSwahili ? 'Badilisha' : 'Customize'}</button>
          <button type="button" className="cookie-secondary" onClick={() => { void save(defaultPreferences) }}>{isSwahili ? 'Kataa vya hiari' : 'Reject optional'}</button>
          <button type="button" className="cookie-primary" onClick={() => { void save({ essential: true, functional: true, analytics: true, marketing: true }) }}>{isSwahili ? 'Kubali vyote' : 'Accept all'}</button>
        </div>
      </aside>}
      {preferences && !bannerOpen && <button className="cookie-settings-trigger" type="button" onClick={() => setDialogOpen(true)} aria-label={isSwahili ? 'Fungua mipangilio ya vidakuzi' : 'Open cookie preferences'}><i className="bi bi-shield-check" /><span>{isSwahili ? 'Faragha' : 'Privacy'}</span></button>}
      {dialogOpen && <div className="cookie-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialogOpen(false) }}>
        <section className="cookie-dialog" role="dialog" aria-modal="true" aria-labelledby="cookie-dialog-title">
          <button className="cookie-dialog-close" type="button" onClick={() => setDialogOpen(false)} aria-label={isSwahili ? 'Funga' : 'Close'}><i className="bi bi-x-lg" /></button>
          <span className="eyebrow">{isSwahili ? 'Faragha yako' : 'Your privacy'}</span>
          <h2 id="cookie-dialog-title">{isSwahili ? 'Mipangilio ya vidakuzi' : 'Cookie preferences'}</h2>
          <p>{isSwahili ? 'Hifadhi muhimu huwa imewashwa. Hifadhi za hiari hazitumiki na kifuatiliaji chochote katika onyesho hili.' : 'Essential storage is always on. No optional tracker is configured in this demo; this panel records only your preference.'}</p>
          {storageNotice && <p className="form-availability" role="status">{storageNotice}</p>}
          <label className="cookie-option"><span><strong>{isSwahili ? 'Muhimu' : 'Essential'}</strong><small>{isSwahili ? 'Usalama na utendaji wa msingi.' : 'Security and core site operation.'}</small></span><input type="checkbox" checked disabled aria-label={isSwahili ? 'Vidakuzi muhimu vimewashwa' : 'Essential cookies enabled'} /></label>
          {(['functional', 'analytics', 'marketing'] as const).map((key) => <label className="cookie-option" key={key}><span><strong>{isSwahili ? ({ functional: 'Mapendeleo', analytics: 'Takwimu', marketing: 'Matangazo' }[key]) : ({ functional: 'Functional', analytics: 'Analytics', marketing: 'Marketing' }[key])}</strong><small>{isSwahili ? ({ functional: 'Kukumbuka mapendeleo yako.', analytics: 'Kupima matumizi ya tovuti.', marketing: 'Kubinafsisha matangazo.' }[key]) : ({ functional: 'Remembering your selected preferences.', analytics: 'Measuring how the website is used.', marketing: 'Personalizing marketing.' }[key])}</small></span><input type="checkbox" checked={preferences?.[key] ?? false} onChange={(event) => setPreferences((current) => ({ ...(current ?? defaultPreferences), [key]: event.target.checked }))} /></label>)}
          <div className="cookie-dialog-actions"><button type="button" className="cookie-secondary" onClick={() => { void save(defaultPreferences) }}>{isSwahili ? 'Kataa vya hiari' : 'Reject optional'}</button><button type="button" className="cookie-primary" onClick={() => { void save(preferences ?? defaultPreferences) }}>{isSwahili ? 'Hifadhi mapendeleo' : 'Save preferences'}</button></div>
        </section>
      </div>}
    </>
  )
}
