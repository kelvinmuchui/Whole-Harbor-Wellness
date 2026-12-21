# Whole Harbor Wellness — Project Context

## What this project is

Whole Harbor Wellness is a React single-page application for a wellness product storefront, customer account area, partner portal, and administrator console. It presents catalog and educational content, accepts order requests, and supports partner attribution and administration.

The site is not currently a complete payment or clinical-care platform. Product, shipping, laboratory, and health-related statements must be verified by the business and reviewed by qualified compliance counsel before production use.

## Architecture

- **Client and routes:** Vite, React, and TypeScript. `src/App.tsx` maps browser paths to views and provides the shared navigation, drawers, and modals.
- **Views and components:** `src/views/` contains storefront and portal pages; `src/components/` contains shared navigation, dialogs, and UI.
- **State:** `src/context/AuthContext.tsx` manages Firebase Authentication sessions and profile/role state. `src/context/CartContext.tsx` manages the cart, referral attribution, and displayed order totals.
- **Data access:** `src/services/dbService.ts` uses Supabase `whw_records` when configured; it also contains Firestore and local-storage fallbacks. Supabase records are JSONB documents keyed by collection and record ID.
- **Database:** `supabase/migrations/` contains schema and row-level security changes. `prisma/schema.prisma` describes a relational model but is not the active browser data layer.
- **Server code:** `server/` and `validators/` contain domain and validation helpers; they are not currently exposed as a deployed HTTP API.
- **Demo configuration:** Development can use seeded demo personas. Demo credentials live in a dynamically imported development-only module and are excluded from production assets; the MFA code is not rendered in the sign-in UI. Production builds force demo mode off, and the Supabase migration protects demo rows unless the database's private `demo_mode_enabled` setting is explicitly enabled.

## Changes implemented in this pass

- Corrected cart quantity controls to apply `-1` and `+1` deltas and added accessible button names.
- Added a not-found page for unknown and incomplete product, partner, article, and CMS routes.
- Added `Suspense` loading boundaries for lazy-loaded route views and the admin/partner consoles.
- Replaced the duplicate generated Tailwind CSS block with the existing Tailwind import.
- Generated WebP variants for the public PNG artwork and updated source/seed references. Original PNGs remain in place to keep older stored media URLs working.
- Made platform settings persist through the existing CMS data layer and connected the announcement, shipping threshold, and checkout notice to those settings.
- Aligned the perks copy and displayed free-shipping threshold with the configured order calculation.
- Corrected the contact form's initial department and anchor target; removed unsupported HIPAA/TLS assurances and advised users not to submit sensitive records.
- Changed checkout language and analytics to describe an order request, not a completed or paid checkout.
- Expanded the Supabase record collection migration, aligned the admin email allowlist, restricted notification creation to admins or the intended recipient, and made demo-row access opt-in at the database level.
- Regenerated `supabase/seed.sql` from current local seed data, including CMS pages and media assets and excluding temporary Googleusercontent image links.

## Verification

- `npm run lint` — TypeScript check.
- `npm run build` — production Vite build; views are split into route chunks. The Firebase vendor chunk remains larger than 500 kB.
- `npm run db:generate-seed` — regenerates the Supabase demo seed.
- Browser smoke checks were run against the local Vite server for the home page, lazy-loaded Learn view, contact intake anchor/default, and incomplete route fallback.

## Remaining production work

- **Payments:** Checkout currently stores a pending order request only. No card/Bitcoin payment, capture, refund, or payment webhook is implemented.
- **Backend enforcement:** Browser code still writes records directly. Monetary totals, order state transitions, and payout workflows need trusted server-side validation and transactions before accepting real payments.
- **Authentication and schema migration:** Firebase Authentication and compatibility fallbacks remain active. Supabase Auth and normalized PostgreSQL tables have not been migrated or deployed.
- **Database deployment:** Apply all Supabase migrations to the intended project. Keep `whw_app_settings.demo_mode_enabled` false in production; enable it only for a dedicated demo/test database.
- **Operational setup:** Production requires payment, email/notification, storage, backup, monitoring, and access-control configuration. Do not treat the current browser-only order request as a paid sale.
- **Compliance:** No HIPAA/BAA claim is made by this application. Any regulated-data workflow requires the relevant contracts, controls, and independent review.

To enable public demo-row access for a dedicated test database only, run the following with a trusted database administrator:

```sql
update public.whw_app_settings
set setting_value = 'true', updated_at = now()
where setting_key = 'demo_mode_enabled';
```

Leave the value `false` in every production project.
