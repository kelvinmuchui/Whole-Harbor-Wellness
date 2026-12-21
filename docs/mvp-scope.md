# Whole Harbor Wellness — Product MVP & Go-to-Market Scope

## Product status

The MVP has moved from a planned feature list to a working, end-to-end website. The public storefront, customer account flows, partner ecosystem, administrative tools, and supporting content are implemented. The product is **feature-complete for launch preparation**, but the current repository configuration is still a demo/test setup; it must not be treated as cleared for handling live payments or customer data until the launch gates below are completed.

## MVP capabilities delivered

| Area | Included in the product |
| :--- | :--- |
| Public website | Responsive home, shop, product detail, wellness programs, approach, partner information, about, FAQ, contact, learning, and legal pages. |
| Catalog | Product categories, product details and strengths, retail/wholesale presentation, featured items, and educational disclosures. |
| Accounts | Firebase Google and email/password authentication, registration, password reset/change, role-aware profiles, and customer portal. |
| Partner ecosystem | Partner applications and review, partner profiles and landing pages, QR/referral links, attribution, member discounts, and partner portal. |
| Orders | Cart, volume pricing, referral discounts, shipping/tax calculations, order submission, customer order history, and admin/partner order tracking. |
| Operations | Admin dashboard for users, partners, orders, catalog, content, inquiries, commissions, and operational reporting. |
| Content & discovery | CMS-managed programs, articles, FAQs, testimonials, search, route metadata, structured data, sitemap, and robots instructions. |
| Supporting services | Analytics events, notifications, audit helpers, domain validation, role/ownership checks, and local/demo seed data. |

## Go-to-market launch gates

Complete and verify these items before opening the site to real customers:

1. **Production data and access controls**
   - Configure production Firebase/Supabase projects and production credentials outside source control.
   - Replace the demo Supabase schema/policies with reviewed production Row Level Security policies. The policies in the test migration intentionally allow public clients to modify demo records.
   - Verify production Firestore rules, role permissions, partner ownership, customer order scoping, backups, monitoring, and account recovery.
2. **Real checkout and fulfillment**
   - Implement server-side payment creation and payment-provider webhook verification; current checkout only creates demo orders with pending payment status and does not charge cards.
   - Confirm order confirmation, refunds/cancellations, inventory handling, shipping rates, cold-chain operations, and customer notifications with the actual fulfillment process.
3. **Business, legal, and product approval**
   - Obtain the necessary business, product, and jurisdiction-specific legal/compliance review before publishing product claims or accepting orders.
   - Publish reviewed terms, privacy/cookie disclosures, returns/refunds, shipping, and support policies; confirm consent and data-retention practices.
4. **Operational readiness**
   - Replace demo accounts, seed records, placeholders, and test-mode integrations with approved production content and settings.
   - Assign owners for support, partner onboarding, order exceptions, security incidents, and routine content/catalog updates.
5. **Release verification**
   - Test sign-up/login, password recovery, product browsing, mobile layouts, referral attribution, discounts, checkout/payment, order status changes, partner access boundaries, and admin workflows in a production-like environment.
   - Verify SEO/social previews, analytics consent behavior, accessibility on key journeys, error reporting, domain/TLS, and deployment/rollback procedures.

## Release boundary

Until the launch gates are signed off, treat the app as a **launch candidate / demo**, not a live commerce system. In particular:

- Do not use the test Supabase migration or its permissive policies for real customer data.
- Do not advertise payment acceptance: checkout currently records an order but does not process a charge.
- Do not regard client-side role checks or demo data as a substitute for production backend authorization.

## Supporting documentation

- [`plan.md`](../plan.md) — Implementation history and delivered feature details.
- [`system-architecture.md`](./system-architecture.md) — System architecture.
- [`database-design.md`](./database-design.md) — Data model and persistence design.
- [`security.md`](./security.md) — Security design notes.
- [`user-roles.md`](./user-roles.md) — User roles and access model.
- [`../supabase/README.md`](../supabase/README.md) — Test database setup and explicit production cautions.
