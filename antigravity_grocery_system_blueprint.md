# Pakistan Grocery & Supermarket Management System

## Antigravity Development Blueprint --- Phase-by-Phase Implementation

**Project stack:** Next.js (React + TypeScript) · Supabase PostgreSQL ·
Supabase Auth · Tailwind CSS\
**Deployment target for prototype:** Vercel Hobby (optional)\
**Primary market:** Pakistani kiryana stores, grocery shops, and
small-to-medium supermarkets\
**Scope rule:** **No AI features or AI-powered functionality anywhere in
this project.**

------------------------------------------------------------------------

## 1. Instructions to Antigravity

Act as a senior full-stack engineer and product designer. Build this
project incrementally, phase by phase, following this document as the
product specification.

### Non-negotiable working rules

1.  **Do not build the entire application in one pass.** Complete one
    phase, run checks, show what changed, and wait for approval before
    starting the next phase.
2.  Before coding, inspect the repository and report its current
    structure. Do not overwrite existing work without explaining why.
3.  Use the requested stack: Next.js App Router, React, TypeScript,
    Supabase PostgreSQL and Supabase Auth.
4.  Keep the code modular, typed, maintainable and accessible. Avoid
    unnecessary dependencies and paid services.
5.  Do not add AI, machine learning, LLM calls, chatbots, AI
    forecasting, AI anomaly detection, OCR, or AI-generated
    recommendations. **The product must have no AI scope.** Use
    transparent, deterministic business rules and ordinary SQL
    calculations only.
6.  Do not claim a feature works until it has been implemented and
    tested. Do not use fake buttons, dead links, placeholder forms
    presented as finished features, or hard-coded dashboard metrics.
7.  Use database migrations for schema changes. Never make production
    schema changes manually without a migration.
8.  Never expose the Supabase service-role key or other secrets in
    browser code. Use environment variables and server-side access where
    privileged operations are required.
9.  Enforce authorization on the server and with PostgreSQL Row Level
    Security (RLS). Hiding a button is not authorization.
10. Use Pakistani context: PKR, Asia/Karachi timezone, Urdu and English
    labels, local payment methods, local tax-provider boundaries, and
    Pakistani address/phone formats.
11. Build for low-cost hardware and modest connectivity. Keep screens
    fast, touch-friendly, and usable at common laptop/desktop widths and
    Android tablet widths.
12. At the end of each phase, provide: completed items, changed files,
    migration names, test results, known limitations, and the exact next
    phase. Do not silently skip acceptance criteria.

### Phase completion protocol

For each phase:

-   Read the relevant requirements in this document.
-   Implement only that phase and any prerequisite fixes.
-   Run formatting, linting, type-checking, tests, and a production
    build where applicable.
-   Test authorization and error states, not only the happy path.
-   Summarize the work and stop for approval.

If a requirement conflicts with a free-tier limit, security, or a
platform limitation, explain the trade-off and propose the lowest-cost
safe alternative before proceeding.

------------------------------------------------------------------------

## 2. Product vision and problems to solve

Build a practical grocery management system that helps shop owners run
the business, not merely print bills or report tax data.

The uploaded research brief identifies these market problems:

  -----------------------------------------------------------------------
  Current drawback                    Product response
  ----------------------------------- -----------------------------------
  Compliance-first tools focus on tax Prioritize billing, inventory,
  reporting instead of helping owners margins, cash visibility,
  run profitable shops.               purchasing and owner reports.

  Multiple POS terminals can be       Centralized owner/admin dashboard,
  difficult to oversee.               branch and terminal records,
                                      role-based access and consolidated
                                      reporting.

  Returns and corrections can be      Controlled returns, credit notes,
  difficult to manage.                reversals and immutable audit
                                      history.

  Cloud-only systems fail with weak   Local-first POS workflow with
  internet.                           IndexedDB queue, clear sync status
                                      and conflict handling.

  Sync/recovery can be fragile.       Idempotent sync, retry queue,
                                      conflict review and visible sync
                                      diagnostics.

  Systems are costly and complex.     Simple workflows, limited
                                      dependencies and
                                      free-tier-conscious architecture.

  Interfaces are English-heavy and    English/Urdu interface, optional
  built for trained cashiers.         Roman Urdu helper labels, large
                                      touch targets and keyboard
                                      shortcuts.

  Khata is informal or an             Native customer credit ledger, due
  afterthought.                       dates, limits, payments and
                                      statements.

  Provincial tax support is           Configurable tax profiles and a
  inconsistent.                       replaceable integration adapter; no
                                      unsupported claim of live
                                      compliance.

  Merchants fear loss of control or   Clear permissions, transparent
  tax scrutiny.                       audit logs, exportable records and
                                      honest privacy messaging.

  Reports do not explain stock/cash   Deterministic margin, expiry,
  problems.                           dead-stock, stock movement and cash
                                      summaries.
  -----------------------------------------------------------------------

### Product principles

-   **Business-first:** billing, stock, cash and customer balances are
    the daily core.
-   **Offline-tolerant:** the cashier can continue selected operations
    during temporary internet loss.
-   **Transparent:** every sensitive adjustment has a reason, actor and
    timestamp.
-   **Simple:** common cashier actions should take as few steps as
    practical.
-   **Pakistan-ready:** PKR, Urdu, khata, JazzCash, Easypaisa, Raast and
    configurable provincial tax profiles.
-   **No AI:** all reports, alerts and suggestions must be explainable
    formulas or explicit user-configured rules.

### Important offline clarification

A web application cannot continue operating if the device itself loses
power. "Offline-first" means the application can continue working on a
powered device when the internet connection is unavailable. Recommend a
UPS or device battery for power interruptions. Do not promise that cloud
synchronization happens while the device is off.

------------------------------------------------------------------------

## 3. User roles and access model

Implement role-based access from the beginning.

  -----------------------------------------------------------------------
  Role                                Typical access
  ----------------------------------- -----------------------------------
  Platform Admin                      Platform-level configuration and
                                      support access, if a multi-tenant
                                      SaaS mode is enabled later. No
                                      routine access to merchant
                                      financial data.

  Business Owner                      Full access to their business,
                                      branches, users, reports, settings
                                      and audit history.

  Branch Manager                      Assigned branch operations, staff
                                      oversight, approvals and branch
                                      reports.

  Cashier                             POS, own shift, permitted customer
                                      lookup and sale history. No
                                      unrestricted cost or profit access.

  Inventory/Purchase Staff            Products, stock counts, receiving
                                      and purchase workflows according to
                                      permissions.

  Accountant                          Financial reports, khata, expenses
                                      and reconciliation; no unrestricted
                                      user administration.
  -----------------------------------------------------------------------

### Authorization rules

-   Every business-owned record must include a `business_id`.
-   Branch-scoped records must also include a `branch_id` where
    appropriate.
-   A user must never read or mutate another business's records.
-   Staff access must be limited to assigned branches and explicit
    permissions.
-   High-risk actions require a manager/owner approval workflow.
-   Record the actor, action, entity, timestamp and reason for sensitive
    changes.
-   Use RLS policies as a database security boundary, not as a
    substitute for server-side validation.
-   Test cross-business and cross-branch access explicitly.

------------------------------------------------------------------------

## 4. UX direction and color system

Create a clean, calm, modern retail interface. It should feel
trustworthy and practical, not flashy or crowded.

### Suggested color palette

  Purpose          Color             Hex
  ---------------- ----------------- -----------
  Primary brand    Deep evergreen    `#176B52`
  Primary hover    Dark evergreen    `#11543F`
  Accent           Warm amber        `#F2B544`
  App background   Soft off-white    `#F7F8F5`
  Surface/cards    White             `#FFFFFF`
  Main text        Charcoal          `#202923`
  Muted text       Slate             `#66736B`
  Borders          Soft grey-green   `#DCE4DE`
  Success          Green             `#23865B`
  Warning          Amber             `#B7791F`
  Error            Muted red         `#C2413B`

Use colors consistently and ensure accessible text contrast. Do not use
color alone to communicate status; pair it with text or icons.

### Layout and interaction requirements

-   Responsive sidebar navigation for desktop and collapsible navigation
    for tablets.
-   Clear page title, primary action and breadcrumb where useful.
-   Large, high-contrast POS controls and a prominent product
    search/barcode field.
-   Keep the checkout total and payment action visually easy to find.
-   Use readable typography and generous spacing.
-   Provide loading, empty, success, validation and error states.
-   Use confirmation dialogs for destructive or financial actions.
-   Support keyboard navigation and visible focus indicators.
-   Use Urdu-capable fonts and test right-to-left layout. English should
    remain available.
-   Do not translate product codes, barcode values or numeric
    identifiers.
-   Provide a language toggle: English / اردو. Roman Urdu may be offered
    as helper copy, not as the only translation.
-   Use reusable design tokens and components rather than page-specific
    styling.

------------------------------------------------------------------------

## 5. Main application areas

### A. Authentication and business onboarding

-   Sign in and sign out using Supabase Auth.
-   Password reset.
-   Create a business profile and first branch.
-   Invite staff and assign roles.
-   Business settings: name, logo, address, phone, currency (PKR),
    timezone (Asia/Karachi), language and receipt settings.
-   Do not allow a newly registered user to access data until business
    membership and role assignment are established.

### B. Point of Sale (POS)

MVP requirements:

-   Search by product name, SKU or barcode.
-   Barcode scanner support through keyboard-emulated scanner input.
-   Add/remove items, change quantity and select supported units.
-   Cart subtotal, discount, tax (when configured), paid amount and
    balance.
-   Cash payment first; record other payment methods as configured.
-   Hold and recall a cart.
-   Complete a sale with a unique receipt/invoice number.
-   Print a thermal receipt and provide an A4-friendly receipt view.
-   Open and close cashier shifts; record opening cash, cash sales, cash
    refunds, expected cash and counted cash.
-   Returns and exchanges with reason and manager approval rules.
-   Prevent duplicate sale creation during retries using idempotency
    keys.
-   Show offline/online and pending-sync indicators.

Do not silently decrement inventory twice if a cashier retries a sale
submission.

### C. Product catalogue and inventory

-   Product name, SKU, barcode, category, brand (optional), tax profile,
    active status and product image (optional).
-   Multiple units per product (e.g. carton, dozen, piece, kg) with
    explicit conversion factors.
-   Purchase cost and selling price with controlled price history.
-   Stock on hand by branch and storage location if enabled.
-   Stock adjustments with reason and audit event.
-   Stocktake/count workflow.
-   Batch/lot tracking and expiry dates for relevant products.
-   Near-expiry and expired stock views.
-   Wastage, damage and shrinkage recording.
-   Reorder point and minimum-stock alerts using simple thresholds.
-   Stock movement ledger; do not rely only on a mutable quantity field.

### D. Purchasing and suppliers

MVP/basic version:

-   Supplier directory and contact details.
-   Record a goods receipt and its line items.
-   Update stock through a posted receipt transaction.
-   Track supplier payable balance where enabled.
-   Supplier returns and purchase history.

Later phase:

-   Purchase orders, approval, partial receiving, supplier price history
    and branch transfers.

### E. Digital khata and customer accounts

-   Customer directory with name, phone and optional address.
-   Credit sale records linked to the original sale.
-   Credit limit and due date.
-   Record partial or full customer payments.
-   Customer ledger with debit, credit, running balance and reference.
-   Customer statement view and printable export.
-   Overdue and due-soon lists.
-   Manual reminder action; WhatsApp/SMS integration is a later optional
    phase and must not be assumed free.
-   Never edit a posted ledger entry in place. Use a reversal/correction
    entry with a reason.

### F. Payments

Design a payment-method registry. Initial methods can include:

-   Cash
-   Card
-   Bank transfer
-   JazzCash
-   Easypaisa
-   Raast QR

For the MVP, staff may record a digital payment as received after
checking the provider/bank confirmation. Do not claim automatic
settlement reconciliation or direct provider integration until the
relevant APIs, credentials and commercial terms are verified.

Support split payments in the data model and checkout workflow when the
core POS is stable.

### G. Owner dashboard and reporting

Show only real database-backed metrics:

-   Sales today and selected date range.
-   Cash received and digital payments recorded.
-   Cash expected in active/closed shifts.
-   Outstanding customer khata.
-   Low-stock products.
-   Near-expiry stock and expiry loss.
-   Best-selling products by quantity/revenue.
-   Gross margin based on recorded cost snapshots.
-   Returns, voids, discounts and cash variance.
-   Sales by cashier and branch, subject to permissions.

Use deterministic SQL queries and ordinary formulas. Do not use AI or
machine learning. Clearly label estimates and explain the calculation.

### H. Web admin panel

The admin panel is a first-class requirement, not an afterthought.

Provide an `/admin` area with role-protected navigation:

1.  **Overview:** business health, sales summaries, pending sync count,
    low stock, expiry and cash variance.
2.  **Businesses/Branches:** business profile, branch list, branch
    settings and terminal records.
3.  **Users & Roles:** invite staff, assign roles, deactivate accounts
    and manage branch access.
4.  **Products & Categories:** catalogue, barcodes, units, prices and
    import/export.
5.  **Inventory:** stock levels, batches, expiry, adjustments, transfers
    and stocktake.
6.  **Sales & Returns:** sale search, receipt view, return requests,
    void approvals and credit notes.
7.  **Purchases & Suppliers:** supplier records, goods received,
    supplier returns and payables.
8.  **Customers & Khata:** customer ledger, limits, due dates, payments
    and statements.
9.  **Payments & Shifts:** payment methods, shift reconciliation and
    cash variance.
10. **Reports:** sales, margin, inventory, expiry, staff, branch and
    ledger reports.
11. **Tax Settings:** configurable tax profiles and integration status;
    do not imply certification.
12. **Audit Log:** searchable history of sensitive actions.
13. **Settings:** language, receipt, timezone, numbering, business
    profile and data export.

Admin actions must be permission-checked on the server and database.
Sensitive actions must capture a reason and create an audit event.

------------------------------------------------------------------------

## 6. Technical architecture

### Recommended baseline

-   Next.js App Router with TypeScript.
-   React components and server components by default; client components
    only where interaction/state requires them.
-   Tailwind CSS and a small accessible component library (choose one
    only after checking repository dependencies).
-   Supabase PostgreSQL for relational data.
-   Supabase Auth for authentication.
-   Supabase Storage only for small optional assets such as logos; avoid
    storing receipts or large files unnecessarily.
-   Zod (or an equivalent single validation library) for input
    validation.
-   React Hook Form only where it materially simplifies complex forms.
-   IndexedDB for local POS cache and pending offline operations.
-   A small service worker/PWA layer only after the online workflow is
    stable.
-   SQL migrations checked into version control.

Do not introduce Redis, paid queues, paid analytics, a separate
database, or a complex microservice architecture for the MVP.

### Suggested project structure

Adapt to the existing repository if one exists; do not force this exact
structure if it makes the project less clear.

``` text
src/
  app/
    (auth)/
      login/
      reset-password/
    (app)/
      dashboard/
      pos/
      products/
      inventory/
      purchases/
      suppliers/
      customers/
      khata/
      sales/
      reports/
      settings/
    admin/
      overview/
      users/
      branches/
      products/
      inventory/
      sales/
      customers/
      reports/
      audit-log/
      settings/
    api/
  components/
    ui/
    layout/
    forms/
    tables/
    pos/
    dashboard/
  features/
    auth/
    businesses/
    branches/
    users/
    products/
    inventory/
    sales/
    payments/
    customers/
    khata/
    purchasing/
    reporting/
    audit/
    offline-sync/
  lib/
    supabase/
    auth/
    permissions/
    validation/
    formatting/
    offline/
  types/
  styles/
supabase/
  migrations/
  seed.sql
tests/
```

### Data model --- initial entities

Design normalized tables and constraints. Exact columns should be
proposed and reviewed before migration.

-   `profiles`
-   `businesses`
-   `business_members`
-   `branches`
-   `terminals`
-   `categories`
-   `products`
-   `product_barcodes`
-   `product_units`
-   `price_history`
-   `inventory_balances` (derived/cache only, reconciled to ledger)
-   `inventory_movements`
-   `inventory_batches`
-   `suppliers`
-   `purchase_receipts`
-   `purchase_receipt_items`
-   `customers`
-   `sales`
-   `sale_items`
-   `sale_payments`
-   `sale_returns`
-   `sale_return_items`
-   `customer_ledger_entries`
-   `cashier_shifts`
-   `cash_movements`
-   `payment_methods`
-   `tax_profiles`
-   `audit_logs`
-   `offline_sync_operations` (only if server-side operation tracking is
    needed)

### Database design rules

-   Use UUID primary keys for internal entities.
-   Use `numeric`, not floating-point, for money and quantities where
    precision matters.
-   Store money in PKR with explicit precision; never use JavaScript
    floating-point arithmetic as the authoritative financial
    calculation.
-   Store timestamps in UTC; render in `Asia/Karachi`.
-   Store sale-line snapshots of product name, SKU, unit, unit price,
    discount, tax and cost basis so historical receipts/reports do not
    change when the product is edited.
-   Use database transactions for posting a sale, its payments and
    inventory movements.
-   Use unique constraints for invoice numbers within the correct
    business/branch scope.
-   Use idempotency keys for operations that may be retried from offline
    devices.
-   Use soft-deactivation for products and users where historical
    references must remain intact.
-   Do not hard-delete financial transactions.
-   Keep a stock movement ledger and customer ledger; correct mistakes
    with compensating entries.
-   Add indexes for business, branch, timestamps, product lookup,
    barcode, invoice number and ledger queries.
-   Avoid excessive indexes because they increase storage and write
    costs.
-   Define RLS policies for every exposed table.
-   Never expose service-role credentials to the client.

### Offline-first strategy

Implement this progressively, not as a risky first-day feature.

1.  Cache the minimum product catalogue, units, prices, tax settings and
    user/branch permissions required for the active terminal.
2.  Store pending sale commands in IndexedDB with a unique operation ID
    and locally generated display reference.
3.  Display an obvious pending-sync state; never tell the cashier a
    cloud invoice is finalized until the server confirms it.
4.  On reconnection, send queued operations in order using idempotency
    keys.
5.  The server validates current permissions, price/tax rules and stock
    policy before posting.
6.  Return a durable server invoice number and sync status.
7.  If data conflicts, do not silently overwrite. Show a recoverable
    conflict/review state.
8.  Preserve a local export/recovery path for pending operations.
9.  Test browser refresh, tab closure, connection loss, duplicate retry
    and partial sync.
10. Document that data on a device can still be lost if the
    device/storage fails; offline mode is not a substitute for backup.

For the MVP, define a clear stock policy for offline sales (for example,
allow sales with a warning and reconcile negative stock, or block sales
when cached stock is insufficient). Do not invent a universal policy;
make it a business setting and document the default.

------------------------------------------------------------------------

## 7. Free-tier constraints and cost discipline

Free tiers change. Verify current limits in the provider dashboards and
official pricing pages before deployment and again before launch. The
following is a planning baseline, not a service-level guarantee.

### Supabase Free --- planning limits checked for this blueprint

-   2 active free projects.
-   500 MB database size per project.
-   50,000 monthly active users.
-   5 GB uncached egress and 5 GB cached egress.
-   1 GB file storage.
-   500,000 Edge Function invocations.
-   2 million Realtime messages and 200 peak Realtime connections.
-   Free projects may be paused after one week of low activity.
-   Free plan does not include automatic database backups or
    point-in-time recovery.
-   Free support is community support.

Sources: - Supabase pricing: https://supabase.com/pricing - Supabase
billing quotas:
https://supabase.com/docs/guides/platform/billing-on-supabase - Free
Postgres FAQ:
https://supabase.com/kb/faqs/platform/free-postgres-for-side-projects

### Vercel Hobby --- if used for hosting

-   Free Hobby tier includes 100 GB fast data transfer.
-   1,000,000 function invocations are listed in the current Hobby
    allowance.
-   5,000 image transformations are listed in the current allowance.
-   Hobby function maximum duration is 300 seconds.
-   Hobby has usage limits and is not a production SLA.

Sources: - https://vercel.com/docs/plans/hobby -
https://vercel.com/docs/limits

### Engineering decisions to stay within free tiers

-   Use one Supabase project for development/demo initially; avoid
    creating unnecessary projects.
-   Use a local Supabase CLI project for development when practical.
-   Keep product images optional and compressed; use small thumbnails.
-   Do not store PDFs, receipt images or CCTV video in Supabase Storage.
-   Do not implement CCTV upload/recording in the MVP.
-   Avoid Realtime subscriptions for every table. Use normal queries,
    pagination and manual refresh; use Realtime only for a clearly
    justified small feature.
-   Avoid frequent polling. Use sensible refresh intervals and refresh
    after mutations.
-   Paginate transaction and audit tables; never fetch an entire
    business history at once.
-   Select only required columns; avoid returning large joined payloads.
-   Add indexes for measured query patterns, but avoid indexing every
    column.
-   Use SQL views or carefully designed aggregate queries for
    dashboards; avoid recomputing huge reports on every page render.
-   Cache low-risk catalogue/configuration reads where appropriate;
    never cache authorization decisions across users.
-   Use Storage only for small assets. Keep backups/exports in an
    owner-controlled location until a proper paid backup plan exists.
-   Do not rely on free-tier project uptime for a live shop. Supabase
    may pause an inactive free project and free plan lacks automatic
    backups.
-   Add a usage checklist to the admin/developer documentation and
    review database size, egress, storage and function usage regularly.

### Production warning

A supermarket's sales and inventory are business-critical. A free-tier
prototype is appropriate for development, demonstration and controlled
testing, but it should not be represented as a reliable production
system without an appropriate paid hosting/database plan, backups,
monitoring, support and recovery procedures. Before real shops depend on
it, plan a paid Supabase tier or another properly backed-up Postgres
host and verify the hosting terms.

------------------------------------------------------------------------

## 8. Tax and compliance integration boundary

The research brief specifically warns that production FBR integration
may require licensing/certification and that Tier-1 integration
requirements must be checked.

Therefore:

-   Build a `TaxProvider`/adapter boundary so the application is not
    tightly coupled to one vendor.
-   Implement local tax profiles and calculation configuration only
    after requirements are confirmed.
-   For a student project, prototype or demo, use sandbox/mock provider
    responses clearly labelled as non-production.
-   Store request/response references and integration status without
    exposing secrets.
-   Provide retry handling, idempotency, failure queue and audit trail
    when a real provider is connected.
-   Design returns/credit notes as first-class flows.
-   Do not claim FBR certification, live submission, legal compliance or
    provincial tax coverage without verified credentials, licensing,
    testing and professional review.
-   Confirm the applicable rules separately for FBR, SRB, PRA, KPRA and
    BRA before enabling a jurisdiction.

------------------------------------------------------------------------

## 9. Phased development roadmap

Do not move to the next phase until the current phase passes its
acceptance checklist and receives approval.

### Phase 0 --- Repository inspection and project foundation

**Goal:** establish a clean, runnable project without implementing
business workflows.

Tasks: 1. Inspect repository, package manager, existing code and current
build status. 2. Confirm Next.js App Router and TypeScript setup;
initialize only if missing. 3. Configure linting, formatting, strict
TypeScript and environment variable validation. 4. Install and configure
Tailwind CSS and the selected accessible UI primitives. 5. Create the
color tokens, typography, spacing and responsive shell. 6. Add
`.env.example` with variable names only. 7. Configure Supabase
client/server helpers without committing secrets. 8. Add README with
local run instructions. 9. Add a basic health/status page and
error/loading patterns.

Acceptance criteria: - App starts locally. - Lint, type-check and
production build pass. - No secret is committed. - Responsive shell
renders on desktop and tablet. - Color tokens and base components are
reusable.

### Phase 1 --- Authentication, tenant model and admin foundation

**Goal:** secure business accounts and establish the admin panel shell.

Tasks: 1. Configure Supabase Auth. 2. Create initial migrations for
profiles, businesses, memberships and branches. 3. Implement onboarding
for creating a business and first branch. 4. Implement role and branch
assignment. 5. Add RLS policies and server-side permission helpers. 6.
Build protected application and `/admin` layouts. 7. Build admin
Overview shell, Users & Roles, Branches and Settings screens. 8. Add
audit log infrastructure for user/role and settings changes. 9. Seed
development data through a safe seed script.

Acceptance criteria: - Users can sign in/out and reset passwords. - A
user can access only their own business. - Staff can access only
assigned branches. - Admin pages reject unauthorized roles on the
server. - Cross-tenant RLS tests pass. - Audit events are recorded for
sensitive admin actions.

### Phase 2 --- Product catalogue and inventory foundation

**Goal:** manage products, barcodes, units and stock safely.

Tasks: 1. Create categories, products, barcodes and product-unit tables.
2. Implement product CRUD with validation and deactivation. 3. Implement
SKU/barcode lookup. 4. Implement unit conversion with explicit
conversion factors. 5. Create inventory movement ledger and branch
balances. 6. Implement stock receipt/adjustment with reason and audit
trail. 7. Add stock list, low-stock view and stocktake workflow. 8.
Build admin Products and Inventory pages. 9. Add import/export only with
validation, preview and error reporting.

Acceptance criteria: - Product lookup by barcode and name works. - Unit
conversions are tested. - Stock changes create ledger entries. - Users
cannot change stock without permission. - Stock balance can be
reconciled from movement history. - No historical sale/purchase
references break when a product is deactivated.

### Phase 3 --- POS and cashier shifts

**Goal:** deliver a fast online-first checkout flow.

Tasks: 1. Build POS screen with barcode input, search and cart. 2. Add
quantity, unit, discount and configured tax handling. 3. Implement sale
posting as a database transaction. 4. Add payment records and cash
payment workflow. 5. Add invoice numbering and receipt view/print. 6.
Implement hold/recall cart. 7. Implement cashier shift open/close and
cash reconciliation. 8. Add manager approval for voids and exceptional
discounts. 9. Add sale search and receipt view in admin. 10. Add
idempotency protection for duplicate submissions.

Acceptance criteria: - A cashier can complete a sale end-to-end. - Sale,
sale items, payments and stock movements commit atomically. - Retrying a
request does not create duplicate sales. - Receipt totals match stored
financial values. - Cashier cannot access owner-only margin reports. -
Shift reconciliation shows expected and counted cash.

### Phase 4 --- Customers, khata, returns and supplier basics

**Goal:** support the core Pakistani grocery-shop workflows.

Tasks: 1. Build customer directory. 2. Implement credit sale and
customer ledger. 3. Add due dates, credit limits and partial payments.
4. Build customer statement and overdue list. 5. Implement returns and
exchanges with approval and compensating stock/ledger entries. 6. Build
supplier directory and goods-received workflow. 7. Track supplier
payable entries if included in the agreed MVP. 8. Add admin pages for
customers, khata, returns and suppliers.

Acceptance criteria: - Credit sale creates a correct customer balance. -
Partial payment updates the balance correctly. - Ledger history is
immutable; corrections use reversal entries. - Returns reference the
original sale and require a reason. - Return stock handling follows an
explicit restock/damaged policy. - Supplier receipt updates inventory
exactly once.

### Phase 5 --- Offline-first POS and sync recovery

**Goal:** make cashier workflows resilient to temporary internet loss.

Tasks: 1. Add PWA manifest and service worker only where supported and
useful. 2. Cache the minimum catalogue and terminal configuration. 3.
Persist cart drafts and pending sale commands in IndexedDB. 4. Add
explicit online/offline and pending-sync indicators. 5. Implement
ordered sync with idempotency keys. 6. Implement server validation and
conflict states. 7. Add retry/backoff and a manual sync/retry control.
8. Add a local pending-operations export/recovery mechanism. 9. Test
browser refresh, duplicate retry, network flapping and partial failure.
10. Document device power and local-storage failure limitations.

Acceptance criteria: - Cashier can create a pending sale while internet
is disconnected. - Pending sales survive page refresh on the same
browser/device. - Reconnection syncs each operation once. - Duplicate
retry does not duplicate sale or stock movement. - Conflicts are visible
and recoverable; they are never silently overwritten. - The interface
clearly distinguishes locally queued sales from server-confirmed
invoices.

### Phase 6 --- Owner dashboard, reports, expiry and operational controls

**Goal:** help owners understand shop performance using transparent
calculations.

Tasks: 1. Build sales, payment and shift summaries. 2. Add margin
reports using cost snapshots and clearly stated formulas. 3. Add
low-stock and reorder-point alerts using fixed thresholds. 4. Add
batch/expiry tracking and near-expiry/expired views. 5. Add
wastage/shrinkage tracking. 6. Add dead-stock and supplier price-change
reports using deterministic date/quantity comparisons. 7. Add branch and
cashier comparisons where multi-branch is enabled. 8. Add audit log
search and export. 9. Add cash variance and exception reports.

Acceptance criteria: - Every metric has a documented calculation. -
Reports respect business, branch and role permissions. - Date filters
use Asia/Karachi display boundaries and correct UTC query ranges. -
Expiry and margin reports are tested with sample data. - No AI, ML,
natural-language assistant or opaque recommendation is introduced.

### Phase 7 --- Promotions, purchasing depth and multi-branch

**Goal:** expand beyond the MVP after core operations are stable.

Tasks: 1. Add purchase orders and approval. 2. Add partial goods
receiving and supplier returns. 3. Add supplier price history. 4. Add
branch stock transfers with dispatch/receipt confirmation. 5. Add
promotion rules such as bundle, category discount and buy-X-get-Y. 6.
Add price-change approval workflow. 7. Add supplier-funded promotion
tracking if required. 8. Add consolidated multi-branch reports. 9. Add
terminal management and centralized oversight.

Acceptance criteria: - Transfers have dispatch and receipt records. -
Promotion rules are deterministic, tested and explainable. - Price
changes preserve history and approval. - Branch users cannot access
unassigned branches. - Consolidated reports reconcile with branch
totals.

### Phase 8 --- Payment integrations and tax-provider adapter

**Goal:** connect external payment/tax providers only when credentials
and requirements are available.

Tasks: 1. Verify official API documentation, sandbox access, fees and
commercial requirements for each provider. 2. Implement one provider at
a time behind an adapter. 3. Add signed/webhook verification where
provider supports it. 4. Add reconciliation references and settlement
status. 5. Implement FBR sandbox integration only if the project has
valid access. 6. Keep provincial tax profiles configurable and
provider-specific. 7. Add retry queue, failure status and audit events.
8. Document manual fallback for provider downtime.

Acceptance criteria: - No credentials are committed. - Webhook
signatures are verified where applicable. - Payment/tax events are
idempotent. - Failed submissions are visible and retryable. - Sandbox is
clearly distinguished from production. - No certification or compliance
claim is made without evidence.

### Phase 9 --- QA, hardening and launch readiness

**Goal:** determine whether the system is safe to pilot.

Tasks: 1. Add unit tests for money, tax, unit conversion, stock and
ledger calculations. 2. Add integration tests for sale, return, khata
payment and purchase receipt transactions. 3. Add end-to-end tests for
sign-in, cashier sale, return, admin user management and offline sync.
4. Test RLS with multiple businesses and roles. 5. Test keyboard, touch,
Urdu text, RTL layout and responsive views. 6. Test low-bandwidth
behavior and error recovery. 7. Add structured server logs without
sensitive personal/financial data. 8. Add database backup/export and
restore runbook appropriate to the selected paid/free tier. 9. Review
dependency vulnerabilities and secrets. 10. Create demo seed data and
user documentation. 11. Produce a go-live checklist and list of
remaining risks.

Acceptance criteria: - Critical flows pass automated and manual tests. -
No known cross-tenant access issue remains. - Financial totals and
ledgers reconcile. - Restore procedure has been tested. - Usage and
backup limitations are disclosed. - Owner approves the pilot scope.

------------------------------------------------------------------------

## 10. Testing requirements

At minimum, write tests for:

### Financial correctness

-   Decimal money arithmetic and rounding.
-   Split payments and change due.
-   Discounts and tax calculation.
-   Sale totals and receipt snapshots.
-   Partial khata payment and outstanding balance.
-   Return/refund accounting.
-   Shift expected cash vs counted cash.

### Inventory correctness

-   Unit conversions.
-   Sale stock deduction.
-   Return restock/damaged handling.
-   Goods receipt.
-   Adjustment and stocktake.
-   Duplicate sync and idempotency.
-   Batch expiry calculations.

### Security

-   Cross-business data access denied.
-   Unassigned branch access denied.
-   Cashier cannot perform manager-only void/discount actions.
-   Service-role key absent from client bundle.
-   Admin API routes verify role on the server.
-   Audit records cannot be altered by ordinary users.

### UX and reliability

-   Empty/loading/error states.
-   Barcode scanner input.
-   Tablet responsive layout.
-   Urdu and RTL rendering.
-   Offline queue persistence and reconnect behavior.
-   Browser refresh and interrupted sync recovery.

------------------------------------------------------------------------

## 11. Environment variables

Create `.env.example` with placeholders only. The exact variables depend
on the chosen Supabase SSR/client setup, but commonly include:

``` env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

Rules: - `NEXT_PUBLIC_` variables are public by definition. -
Service-role key is server-only and must never be imported into client
components. - Validate required environment variables at startup. -
Never paste real keys into source files, documentation, screenshots or
commits.

------------------------------------------------------------------------

## 12. Explicitly out of scope

Do not implement these unless the product owner changes the scope in
writing:

-   AI forecasting or AI reorder suggestions.
-   AI anomaly detection.
-   OCR or AI supplier invoice scanning.
-   Natural-language/AI assistant.
-   AI price recommendations or competitor intelligence.
-   AI chatbot or AI customer support.
-   CCTV video capture, storage or AI camera analysis.
-   Native Android/iOS apps in the initial build.
-   Full e-commerce marketplace or public customer storefront.
-   Automated WhatsApp/SMS sending before provider and cost approval.
-   Live FBR/provincial tax submission before licensing, credentials and
    sandbox verification.
-   Guaranteed operation during device power loss.
-   Claims that free-tier hosting is suitable for mission-critical
    production.

Simple threshold-based alerts, SQL reports, fixed promotion rules and
explicit reorder-point calculations are allowed because they are
deterministic, explainable and not AI.

------------------------------------------------------------------------

## 13. First task for Antigravity

Start with **Phase 0 only**.

Before changing files: 1. Inspect the repository and report its current
state. 2. Identify missing prerequisites and any existing implementation
worth preserving. 3. Propose the exact Phase 0 file changes and
dependencies. 4. Wait for approval if the repository contains existing
work that would be overwritten or if a major architecture choice is
unclear.

Then implement Phase 0, run all checks, report the results and stop. Do
not begin Phase 1 until Phase 0 is approved.

------------------------------------------------------------------------

## 14. Source brief and platform references

### Product research source

The uploaded document, *Supermarket & Grocery System for Pakistan:
Market Gaps, Drawbacks and Feature Roadmap* (research brief dated
November 25, 2026), is the source for the market drawbacks and feature
priorities summarized in this blueprint.

Key source sections: - Pages 1--2: market position, compliance-first
design, infrastructure, cost, language, khata, tax and trust gaps. -
Pages 2--3: recommended improvements and core POS/inventory/pricing
features. - Pages 4--5: customer credit, payments, compliance, security,
owner tools, AI feature ideas, platform integrations and suggested
phases.

The source brief includes AI feature ideas in its roadmap. They are
intentionally excluded here in accordance with the project owner's
explicit instruction that this project must have no AI scope.

### Platform references

Check these official pages again before deployment because quotas and
plan terms can change:

-   Supabase pricing: https://supabase.com/pricing
-   Supabase billing and quotas:
    https://supabase.com/docs/guides/platform/billing-on-supabase
-   Supabase free Postgres FAQ:
    https://supabase.com/kb/faqs/platform/free-postgres-for-side-projects
-   Vercel Hobby plan: https://vercel.com/docs/plans/hobby
-   Vercel limits: https://vercel.com/docs/limits

**Final product rule:** build a reliable, transparent grocery POS and
management system with a useful admin panel. Keep it simple, secure,
offline-tolerant, Pakistan-focused and entirely free of AI
functionality.
