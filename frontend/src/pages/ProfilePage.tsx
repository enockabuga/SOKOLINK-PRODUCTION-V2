import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { useAppStore } from '../stores/appStore'
import { getStoredFileUrl, uploadStoredFile } from '../services/fileStorage'

interface Profile {
  id: string
  full_name: string
  phone: string | null
  locale: string
  avatar_path: string | null
}

interface Address {
  id: string
  label: string
  recipient_name: string
  recipient_phone: string
  county_code: number
  town_id: string | null
  address_line: string
  delivery_instructions: string | null
  is_default: boolean
}

interface County {
  code: number
  name: string
}

interface Town {
  id: string
  county_code: number
  name: string
}

interface Preferences {
  preferred_language: 'en' | 'sw'
  email_notifications: boolean
  sms_notifications: boolean
  push_notifications: boolean
}

const defaultPreferences: Preferences = {
  preferred_language: 'en',
  email_notifications: true,
  sms_notifications: false,
  push_notifications: true,
}

export default function ProfilePage() {
  const { i18n } = useTranslation()
  const { setLocale } = useAppStore()
  const sw = i18n.language.startsWith('sw')
  const [userId, setUserId] = useState('')
  const [email, setEmail] = useState('')
  const [newAddressCounty, setNewAddressCounty] = useState('')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [preferences, setPreferences] = useState<Preferences>(defaultPreferences)
  const [addresses, setAddresses] = useState<Address[]>([])
  const [counties, setCounties] = useState<County[]>([])
  const [towns, setTowns] = useState<Town[]>([])
  const [avatarUrl, setAvatarUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    async function loadProfile() {
      if (!supabase) {
        setLoading(false)
        return
      }
      const { data: userResult, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userResult.user) {
        setLoading(false)
        return
      }
      setUserId(userResult.user.id)
      setEmail(userResult.user.email ?? '')
      const [profileResult, preferencesResult, addressesResult, countiesResult, townsResult] = await Promise.all([
        supabase.from('profiles').select('id,full_name,phone,locale,avatar_path').eq('id', userResult.user.id).single(),
        supabase.from('user_preferences').select('preferred_language,email_notifications,sms_notifications,push_notifications').eq('user_id', userResult.user.id).maybeSingle(),
        supabase.from('user_addresses').select('id,label,recipient_name,recipient_phone,county_code,town_id,address_line,delivery_instructions,is_default').eq('user_id', userResult.user.id).is('archived_at', null).order('is_default', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('counties').select('code,name').order('name'),
        supabase.from('towns').select('id,county_code,name').order('name'),
      ])
      if (!active) return
      if (profileResult.error) throw profileResult.error
      if (preferencesResult.error) throw preferencesResult.error
      if (addressesResult.error) throw addressesResult.error
      if (countiesResult.error) throw countiesResult.error
      if (townsResult.error) throw townsResult.error
      setProfile(profileResult.data)
      setPreferences(preferencesResult.data ?? defaultPreferences)
      setAddresses(addressesResult.data ?? [])
      setCounties(countiesResult.data ?? [])
      setTowns(townsResult.data ?? [])
      if (profileResult.data.avatar_path) {
        const url = await getStoredFileUrl({ bucket_id: 'avatars', storage_path: profileResult.data.avatar_path })
        if (active) setAvatarUrl(url)
      }
      setLoading(false)
    }
    void loadProfile().catch(() => {
      if (active) {
        setError(sw ? 'Taarifa za akaunti hazikuweza kupakiwa.' : 'Your account data could not be loaded.')
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [sw])

  const availableTowns = useMemo(
    () => towns.filter((town) => String(town.county_code) === newAddressCounty),
    [towns, newAddressCounty],
  )

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !profile || !userId) return
    setSaving(true)
    setError('')
    setNotice('')
    const form = new FormData(event.currentTarget)
    const language = String(form.get('preferred_language')) === 'sw' ? 'sw' : 'en'
    try {
      const { error: profileError } = await supabase.from('profiles').update({
        full_name: String(form.get('full_name')).trim(),
        phone: String(form.get('phone')).trim() || null,
        locale: language,
      }).eq('id', userId)
      if (profileError) throw profileError
      const nextPreferences: Preferences = {
        preferred_language: language,
        email_notifications: form.get('email_notifications') === 'on',
        sms_notifications: form.get('sms_notifications') === 'on',
        push_notifications: form.get('push_notifications') === 'on',
      }
      const { error: preferencesError } = await supabase.from('user_preferences').upsert({
        user_id: userId,
        ...nextPreferences,
      })
      if (preferencesError) throw preferencesError
      setProfile((current) => current ? {
        ...current,
        full_name: String(form.get('full_name')).trim(),
        phone: String(form.get('phone')).trim() || null,
        locale: language,
      } : current)
      setPreferences(nextPreferences)
      setLocale(language)
      await i18n.changeLanguage(language)
      setNotice(sw ? 'Mipangilio yako imehifadhiwa.' : 'Your profile and preferences have been saved.')
    } catch {
      setError(sw ? 'Mipangilio haikuweza kuhifadhiwa. Jaribu tena.' : 'Your settings could not be saved. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function uploadAvatar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !profile) return
    const form = event.currentTarget
    const file = new FormData(form).get('avatar')
    if (!(file instanceof File) || !file.size) {
      setError(sw ? 'Chagua picha kwanza.' : 'Choose an image first.')
      return
    }
    setUploading(true)
    setError('')
    setNotice('')
    try {
      const savedFile = await uploadStoredFile(file, 'avatars', 'profile_avatar')
      const { error: profileError } = await supabase.from('profiles').update({ avatar_path: savedFile.storage_path }).eq('id', profile.id)
      if (profileError) throw profileError
      const url = await getStoredFileUrl(savedFile)
      setProfile((current) => current ? { ...current, avatar_path: savedFile.storage_path } : current)
      setAvatarUrl(url)
      setNotice(sw ? 'Picha ya wasifu imehifadhiwa.' : 'Your profile photo has been saved.')
      form.reset()
    } catch {
      setError(sw ? 'Picha haikuweza kuhifadhiwa. Jaribu picha nyingine.' : 'The photo could not be saved. Try another image.')
    } finally {
      setUploading(false)
    }
  }

  async function addAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !userId) return
    const formElement = event.currentTarget
    setSaving(true)
    setError('')
    setNotice('')
    const form = new FormData(formElement)
    const countyCode = Number(form.get('county_code'))
    const townId = String(form.get('town_id') ?? '')
    const { data, error: addressError } = await supabase.from('user_addresses').insert({
      user_id: userId,
      label: String(form.get('label')).trim(),
      recipient_name: String(form.get('recipient_name')).trim(),
      recipient_phone: String(form.get('recipient_phone')).trim(),
      county_code: countyCode,
      town_id: townId || null,
      address_line: String(form.get('address_line')).trim(),
      delivery_instructions: String(form.get('delivery_instructions')).trim() || null,
    }).select('id,label,recipient_name,recipient_phone,county_code,town_id,address_line,delivery_instructions,is_default').single()
    if (addressError) {
      setError(sw ? 'Anwani haikuweza kuhifadhiwa.' : 'The address could not be saved.')
      setSaving(false)
      return
    }
    setAddresses((current) => [data, ...current])
    formElement.reset()
    setNewAddressCounty('')
    setNotice(sw ? 'Anwani imehifadhiwa.' : 'Your address has been saved.')
    setSaving(false)
  }

  async function setDefaultAddress(addressId: string) {
    if (!supabase) return
    setError('')
    const { error: updateError } = await supabase.rpc('set_default_user_address', { p_address_id: addressId })
    if (updateError) {
      setError(sw ? 'Anwani chaguomsingi haikuweza kubadilishwa.' : 'The default address could not be changed.')
      return
    }
    setAddresses((current) => current.map((address) => ({ ...address, is_default: address.id === addressId })))
  }

  async function archiveAddress(addressId: string) {
    if (!supabase) return
    setError('')
    const { error: archiveError } = await supabase.from('user_addresses')
      .update({ archived_at: new Date().toISOString(), is_default: false })
      .eq('id', addressId)
      .eq('user_id', userId)
    if (archiveError) {
      setError(sw ? 'Anwani haikuweza kuondolewa.' : 'The address could not be removed.')
      return
    }
    setAddresses((current) => current.filter((address) => address.id !== addressId))
  }

  if (!isSupabaseConfigured) return <section className="profile-page"><h1>{sw ? 'Wasifu na mipangilio' : 'Profile and settings'}</h1><p role="alert">{sw ? 'Uthibitishaji wa Supabase haujasanidiwa.' : 'Supabase is not configured for this deployment.'}</p></section>

  return (
    <section className="profile-page">
      <header><span className="eyebrow">{sw ? 'Akaunti yako' : 'Your account'}</span><h1>{sw ? 'Wasifu na mipangilio' : 'Profile and settings'}</h1><p>{sw ? 'Taarifa hizi zinahifadhiwa kwa usalama na zinapatikana unapobadilisha majukumu yaliyoidhinishwa.' : 'Your information is securely saved and shared across your approved roles.'}</p></header>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-feedback" role="status">{notice}</p>}
      {loading ? <p role="status">{sw ? 'Inapakia wasifu…' : 'Loading your profile…'}</p> : profile && <>
        <form className="profile-card profile-form" onSubmit={(event) => { void saveProfile(event) }}>
          <div className="profile-avatar-row">
            {avatarUrl ? <img src={avatarUrl} alt={sw ? 'Picha ya wasifu' : 'Profile photo'} /> : <span className="profile-avatar-placeholder" aria-hidden="true"><i className="bi bi-person" /></span>}
            <label>{sw ? 'Picha ya wasifu' : 'Profile photo'}<input type="file" name="avatar" accept="image/jpeg,image/png,image/webp" form="profile-avatar-form" /></label>
            <span>{sw ? 'JPG, PNG au WebP · hadi MB 5' : 'JPG, PNG or WebP · up to 5 MB'}</span>
          </div>
          <label>{sw ? 'Jina kamili' : 'Full name'}<input name="full_name" required minLength={2} maxLength={160} defaultValue={profile.full_name} /></label>
          <label>{sw ? 'Simu' : 'Phone'}<input name="phone" type="tel" maxLength={32} defaultValue={profile.phone ?? ''} /></label>
          <label>{sw ? 'Barua pepe ya akaunti' : 'Account email'}<input type="email" value={email} readOnly aria-readonly="true" /></label>
          <label>{sw ? 'Lugha unayopendelea' : 'Preferred language'}<select name="preferred_language" defaultValue={preferences.preferred_language}><option value="en">English</option><option value="sw">Kiswahili</option></select></label>
          <fieldset className="profile-notifications"><legend>{sw ? 'Arifa' : 'Notifications'}</legend>
            <label><input type="checkbox" name="email_notifications" defaultChecked={preferences.email_notifications} /> {sw ? 'Barua pepe' : 'Email'}</label>
            <label><input type="checkbox" name="sms_notifications" defaultChecked={preferences.sms_notifications} /> SMS</label>
            <label><input type="checkbox" name="push_notifications" defaultChecked={preferences.push_notifications} /> {sw ? 'Arifa za programu' : 'App notifications'}</label>
          </fieldset>
          <button className="primary-btn" type="submit" disabled={saving}>{saving ? (sw ? 'Inahifadhi…' : 'Saving…') : (sw ? 'Hifadhi mipangilio' : 'Save settings')}</button>
        </form>
        <form id="profile-avatar-form" className="profile-avatar-upload" onSubmit={(event) => { void uploadAvatar(event) }}>
          <button className="secondary-btn" type="submit" disabled={uploading}>{uploading ? (sw ? 'Inapakia…' : 'Uploading…') : (sw ? 'Hifadhi picha' : 'Save photo')}</button>
        </form>
        <section className="profile-addresses">
          <div><h2>{sw ? 'Anwani za uwasilishaji' : 'Saved delivery addresses'}</h2><p>{sw ? 'Anwani zako huhifadhiwa kwa maagizo yajayo.' : 'Your addresses are stored for future orders.'}</p></div>
          <div className="profile-address-list">{addresses.map((address) => <article key={address.id}>
            <div><strong>{address.label}{address.is_default && <span className="address-default">{sw ? 'Chaguomsingi' : 'Default'}</span>}</strong><p>{address.recipient_name} · {address.recipient_phone}</p><p>{counties.find((county) => county.code === address.county_code)?.name}{address.town_id ? `, ${towns.find((town) => town.id === address.town_id)?.name ?? ''}` : ''} · {address.address_line}</p>{address.delivery_instructions && <small>{address.delivery_instructions}</small>}</div>
            <div className="profile-address-actions">{!address.is_default && <button type="button" onClick={() => { void setDefaultAddress(address.id) }}>{sw ? 'Weka chaguomsingi' : 'Make default'}</button>}<button type="button" onClick={() => { void archiveAddress(address.id) }}>{sw ? 'Ondoa' : 'Remove'}</button></div>
          </article>)}</div>
          <form className="profile-card profile-form" onSubmit={(event) => { void addAddress(event) }}>
            <h3>{sw ? 'Ongeza anwani' : 'Add an address'}</h3>
            <label>{sw ? 'Jina la anwani' : 'Address label'}<input name="label" required maxLength={60} placeholder="Home" /></label>
            <label>{sw ? 'Jina la mpokeaji' : 'Recipient name'}<input name="recipient_name" required maxLength={160} /></label>
            <label>{sw ? 'Simu ya mpokeaji' : 'Recipient phone'}<input name="recipient_phone" required type="tel" maxLength={32} /></label>
            <label>{sw ? 'Kaunti' : 'County'}<select name="county_code" required value={newAddressCounty} onChange={(event) => setNewAddressCounty(event.target.value)}><option value="" disabled>{sw ? 'Chagua kaunti' : 'Select a county'}</option>{counties.map((county) => <option key={county.code} value={county.code}>{county.name}</option>)}</select></label>
            <label>{sw ? 'Mji (si lazima)' : 'Town (optional)'}<select name="town_id" defaultValue="" disabled={!newAddressCounty}><option value="">{sw ? 'Chagua baadaye' : 'Select later'}</option>{availableTowns.map((town) => <option key={town.id} value={town.id}>{town.name}</option>)}</select></label>
            <label>{sw ? 'Anwani kamili' : 'Street / estate / building'}<textarea name="address_line" required minLength={5} maxLength={500} rows={3} /></label>
            <label>{sw ? 'Maelekezo ya uwasilishaji (si lazima)' : 'Delivery instructions (optional)'}<textarea name="delivery_instructions" maxLength={1000} rows={2} /></label>
            <button className="primary-btn" type="submit" disabled={saving}>{saving ? (sw ? 'Inahifadhi…' : 'Saving…') : (sw ? 'Hifadhi anwani' : 'Save address')}</button>
          </form>
        </section>
      </>}
    </section>
  )
}
