import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import AuthPage from '../../src/pages/AuthPage'
import i18n from '../../src/lib/i18n'

function renderLogin(role: 'CUSTOMER' | 'VENDOR' | 'RIDER' | 'ADMIN') {
  const path = `/${role.toLowerCase()}/login`
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path={path} element={<AuthPage mode="login" role={role} />} /></Routes>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

function renderCustomerRegistration() {
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/customer/register']}>
        <Routes><Route path="/customer/register" element={<AuthPage mode="register" role="CUSTOMER" />} /></Routes>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

describe('role login pages', () => {
  it('renders synchronized role choices with the active role marked', () => {
    for (const role of ['CUSTOMER', 'VENDOR', 'RIDER', 'ADMIN'] as const) {
      const markup = renderLogin(role)
      expect(markup).toContain('Choose your account type')
      expect(markup).toContain('aria-current="page"')
      for (const otherRole of ['customer', 'vendor', 'rider', 'admin']) {
        expect(markup).toContain(`href="/${otherRole}/login"`)
      }
    }
  })

  it('shows role-specific application and customer registration options without admin registration', () => {
    expect(renderLogin('VENDOR')).toContain('Apply for vendor access')
    expect(renderLogin('RIDER')).toContain('Apply for rider access')
    expect(renderLogin('CUSTOMER')).toContain('Create a free customer account')
    const adminMarkup = renderLogin('ADMIN')
    expect(adminMarkup).toContain('Multi-factor authentication is required')
    expect(adminMarkup).not.toContain('Create a free customer account')
  })

  it('provides email, password visibility, and persistent-session controls', () => {
    const markup = renderLogin('CUSTOMER')
    expect(markup).toContain('type="email"')
    expect(markup).toContain('name="password"')
    expect(markup).toContain('Remember me')
    expect(markup).toContain('Show password')
    expect(markup).toContain('Forgot password?')
  })

  it('requires an email address for customer registration', () => {
    const markup = renderCustomerRegistration()
    expect(markup).toContain('type="email"')
    expect(markup).toContain('name="identity"')
    expect(markup).toContain('name="full_name"')
    expect(markup).toContain('name="password"')
    expect(markup).toContain('At least 8 characters')
    expect(markup.match(/type="checkbox"/g)).toHaveLength(2)
    expect(markup).not.toMatch(/type="checkbox"[^>]*disabled/)
  })
})
