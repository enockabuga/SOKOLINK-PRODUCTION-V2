import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import LegalPage from '../../src/pages/legal/LegalPage'
import i18n from '../../src/lib/i18n'

function renderPolicy(path: string) {
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="*" element={<LegalPage />} /></Routes>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('legal policy routes', () => {
  it('resolves policy slugs from the URL and labels drafts as not in effect', () => {
    const markup = renderPolicy('/terms-and-conditions')
    expect(markup).toContain('Terms and Conditions')
    expect(markup).toContain('DRAFT — NOT IN EFFECT')
  })

  it('shows privacy request controls only on the privacy policy route', () => {
    expect(renderPolicy('/privacy-policy')).toContain('Make a privacy request')
    expect(renderPolicy('/cookie-policy')).not.toContain('Make a privacy request')
  })
})
