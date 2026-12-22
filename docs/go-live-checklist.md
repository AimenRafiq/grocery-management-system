# Go-Live Checklist

## Security

- [ ] Supabase URL and anon key are configured.
- [ ] Service-role key exists only in server secret storage.
- [ ] Cross-business RLS tests have passed.
- [ ] Cross-branch RLS tests have passed.
- [ ] Cashier cannot access owner-only reports or manager actions.
- [ ] Audit log contains actor, action, entity, timestamp and reason.

## Financial

- [ ] Sale, payment and stock ledgers reconcile.
- [ ] Retried sales create no duplicate inventory or sale records.
- [ ] Khata debit and credit balances reconcile.
- [ ] Return stock restock/damage policy is confirmed.
- [ ] Shift expected and counted cash reconcile.

## Reliability

- [ ] Restore procedure was tested on an isolated database.
- [ ] Pending sales survive refresh and sync once after reconnect.
- [ ] Export and recovery of pending operations was tested.
- [ ] Device power and browser-storage failure limitations are disclosed.

## Operations

- [ ] Owner approves the pilot scope.
- [ ] No real provider credential is enabled before sandbox and commercial review.
- [ ] No FBR or provincial tax compliance claim is made.
- [ ] Backup owner and on-call operator are named.

## Remaining production risks

- No live Supabase project or credentials were available during local build.
- Cross-tenant integration tests require a running Supabase project.
- Real JazzCash, Easypaisa, Raast or tax-provider credentials are not enabled.
- Paid backup/hosting and monitoring are required for mission-critical use.
