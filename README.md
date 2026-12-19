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

SokoLink is a Kenya-focused multi-vendor marketplace foundation built with React, Vite, TypeScript, Supabase and Capacitor.

## Safe demo mode

The application currently runs with fictional in-browser catalogue and cart data. Supabase credentials are optional. Mock payments are explicitly labelled and cannot process live money or change production ledgers.

## Local development

```powershell
npm install
npm run dev
npm test
npm run build
```

## Supabase

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Apply `supabase/migrations/202512190001_foundation.sql`.
5. Run `supabase/seed.sql` for demo reference data.
6. Deploy Edge Functions only after configuring the project environment separately.

Never place service-role keys or M-Pesa secrets in `VITE_*` variables.

## Android

After a successful web build:

```powershell
npx cap add android
npx cap sync android
npx cap open android
```

## Deployment

Netlify configuration is provided in `netlify.toml`. Connect the repository and set the public Supabase variables only.
