# Architecture

The web application is a React/Vite single-page application. Supabase owns PostgreSQL, authentication, storage and Edge Functions. The client uses public anon access and all privileged operations must be performed through authenticated Supabase functions or RLS-validated requests.

The demo store is in-memory through Zustand. It is not used for financial authorization.
