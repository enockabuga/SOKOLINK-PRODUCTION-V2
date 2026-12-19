# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
# SokoLink Marketplace

SokoLink is a Kenya-focused multi-vendor marketplace built with React, Vite, TypeScript, Supabase and Capacitor. The repository keeps browser/mobile code in `frontend/` and Supabase migrations, Edge Functions and backend configuration in `backend/`. Supabase is the connected backend; no separate Express server or privileged database key is shipped to the browser.

```mermaid
flowchart TB
  app[React web / PWA / Android frontend] --> auth[Supabase Auth]
  auth --> profiles[Profiles and approved user roles]
  profiles --> db[(Supabase PostgreSQL)]
  db --> appdata[Applications, approvals, orders, payments, audit records]
  db --> storage[Private/public Supabase Storage buckets]
  storage --> files[Avatars, product media, permits, identity documents, delivery evidence]
  app -->|public URL + anon key| auth
  app -->|RLS-protected queries and RPCs| db
```

## Demo and connected modes

Without Supabase credentials, the catalogue, cart, checkout and account forms run in demo mode. Mock payments cannot process money or change production ledgers. Public contact information and partner/payment links remain hidden until configured.

With Supabase configured, account sign-in, customer support tickets and the Super Admin business/legal pages use the connected project. Registration remains disabled until approved Terms and Privacy versions are published; registration records acceptance of those exact versions. Login and password reset redirect URLs must be added to the Supabase Auth URL allowlist.

All legal documents in source are review drafts, not effective policies. Have qualified Kenyan counsel review and approve policy text before publishing it. Do not invent company registration, contact, partner, payment or delivery details.

## Local development

Install dependencies from the repository root. Frontend source and Vite configuration live under `frontend/`; Supabase CLI commands should be run from `backend/`.

```powershell
npm install
npm run dev
npm test
npm run lint
npm run build
```

## Supabase

1. In the Supabase dashboard, open **Project Settings → API** (or **API Keys**). Copy the project URL and the public `anon`/publishable key. These are the only Supabase values that belong in the frontend; never use the `service_role` or secret key.
2. From the repository root, create the local frontend environment file and edit it:

   ```powershell
   Copy-Item frontend\.env.example frontend\.env.local
   ```

   Put the dashboard values into `frontend/.env.local`:

   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   ```

   `frontend/` is the Vite project root, so its `.env.local` is loaded when running `npm run dev` from the repository root. Restart Vite after changing environment variables. `.env.local` is ignored by Git.
3. Configure Supabase Auth callback URLs in **Authentication → URL Configuration**:

   - Set **Site URL** to your deployed Netlify site URL.
   - Add redirect URLs for local development and the production domain. Include `/customer/login`, `/customer/reset-password`, `/vendor/reset-password`, `/rider/reset-password`, and `/admin/reset-password` on both origins, for example `http://localhost:5173/customer/login` and `https://your-site.netlify.app/customer/login`.
   - To send customers directly to their dashboard after registration without sending a confirmation email, turn off **Confirm email** under **Authentication → Providers → Email**. Local Supabase uses `auth.email.enable_confirmations = false` in `backend/supabase/config.toml`. With confirmation enabled, Supabase withholds the signup session and sends its own confirmation email; the frontend cannot bypass this securely.
   - Add redirect URLs for role-specific password reset routes on local and production origins. Add any Netlify deploy-preview domains you intend to use; avoid broad wildcard entries in production.
4. Link the Supabase CLI from the backend directory and apply migrations there:

   ```powershell
   Set-Location backend
   supabase login
   supabase link --project-ref your-project-ref
   supabase db push
   ```

   `backend/supabase/migrations/` is the schema source of truth. It includes the marketplace foundation, public information/support, search, role authentication and `202612190004_persistent_user_data.sql` for profile preferences, saved addresses, application document metadata, private storage buckets, review RPCs and tightened row-level security. Review SQL changes and validate them against a non-production project before production rollout; this workspace has no live project credentials.
   The Supabase CLI is not required for frontend authentication, but database-backed features need the migrations applied to your project. Validate migration changes against a non-production project before production rollout.
5. Seed only non-production/demo reference data with `supabase/seed.sql` from `backend/`.
6. Enable TOTP MFA in Supabase Auth and require AAL2 for administrator access. The first authorized Admin or Super Admin sign-in enrolls an authenticator; later sign-ins require a fresh 6-digit code. Verify email/password and MFA settings in the Supabase project before launch.
7. Configure Edge Function secrets and deploy `public-contact`:

   ```powershell
   supabase secrets set PUBLIC_FORM_ALLOWED_ORIGINS=https://your-domain.example
   supabase secrets set PUBLIC_FORM_RATE_LIMIT_SECRET=use-a-long-random-secret
   supabase functions deploy public-contact
   ```

   The function also requires Supabase's server-side `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_ANON_KEY`. The service-role key must never be exposed in a `VITE_*` variable. The configured function accepts only the exact allowed origins; set production and preview origins deliberately. `backend/.env.example` is for backend-only local setup and contains placeholders, not usable credentials.

8. Assign the initial `SUPER_ADMIN` role through a trusted server-side process. Visit `/admin/super/business-information` or `/admin/super/legal-documents` after signing in with MFA.

Troubleshooting: restart Vite after editing `.env.local`; an `Invalid API key` response means the URL and public key do not match or the key was copied incorrectly. A PostgREST `PGRST205` response means the API is reachable but the named table is missing from its schema cache; apply the repository migrations and check that the table is exposed in the `public` schema. A redirect URL error means the current local, production or preview origin is absent from the Supabase Auth allowlist.

Customer profiles and preferences are available at `/customer/profile`; each approved role has the same shared profile under its own protected route. Profile and preference changes, archived delivery addresses, customer support and role applications are saved to Supabase. Applicants upload permits and identity documents to private Storage buckets; administrators can create short-lived signed review links and record document/application review decisions. Rider activation requires both an administrator attestation and a document marked `Verified`.

The migration creates the database foundations for public information, legal versions and acceptance, privacy/contact requests, cookie-consent records and support tickets. Super Admin tools cover business identity/contact/app links and legal version drafts/publication; `/admin/support` provides the staff ticket queue, assignment, private notes and attachment access. Broader FAQ/help publishing and footer/social/payment/partner configuration still need to be completed before those workflows are represented as operational.

Role sign-in pages are available at `/customer/login`, `/vendor/login`, `/rider/login` and `/admin/login`. Customer registration is at `/customer/register`; vendor and rider applicants must first use a customer account and submit through `/vendor/apply` or `/rider/apply`. Authorized staff review applications at `/admin/applications`. Super Admins can grant or revoke Admin access at `/admin/super/admin-access`. Application submission, role changes and admin authorization are enforced by Supabase RPCs/RLS, not by the client-side route guards alone. Test all migrations against a non-production Supabase project before rollout, and assign the initial Super Admin only through a trusted administrative process.

## Deployment and data operations

For Netlify, open **Site configuration → Environment variables → Add a variable** and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the production build context. Redeploy after saving them so Vite embeds the values in the new build. No Netlify CLI or authorized Netlify integration is included in this repository. `netlify.toml` builds from the repository root and publishes `frontend/dist`; keep that configuration unchanged. Android/Capacitor uses the same built frontend. Database backups and point-in-time recovery are controlled by the Supabase project plan and dashboard; configure and periodically test a project backup/restore procedure before storing production customer or verification data. Never put service-role keys, payment-provider secrets or identity documents in frontend variables or source control.

## Intelligent search

The header search is database-backed whenever Supabase is configured. Migration `202612190002_intelligent_search.sql` adds search indexes, public search RPC functions, featured searches and optional vendor/product search fields. The 250 ms debounced autocomplete query returns limited public products, categories and approved vendors; misspelled words use PostgreSQL trigram similarity. Recent searches remain in local browser storage.

The search results page uses the `search_products` RPC with category, subcategory, brand, county, town and price filters plus relevance and price/rating sorting. In demo mode it safely falls back to fictional catalogue data. Supabase credentials and vendor/product records are required for live marketplace search. Search RLS and RPCs must be revalidated against a live project before production use.

Never place service-role keys or M-Pesa secrets in `VITE_*` variables. Do not configure production contact details, payment methods, delivery partners or app links until the business has verified and approved them.

## Android

After a successful web build:

```powershell
npx cap add android
npx cap sync android
npx cap open android
```

## Deployment

Netlify configuration is provided in `netlify.toml`. Connect the repository and set the public Supabase variables only.
