# Database Backup and Restore Runbook

## Before a pilot

- Confirm the selected Supabase paid plan includes automatic backups or export
  procedures suitable for the pilot.
- Record the project region, database host, backup policy and owner.
- Store the Supabase service-role key only in server secret storage.
- Never place the service-role key in Next.js browser code or `.env.example`.

## Nightly export

1. Use the Supabase dashboard export/backup feature or a controlled database dump.
2. Verify the export contains migration schema and expected row counts.
3. Save the export in an owner-controlled encrypted location.
4. Record date, operator, project version and migration revision.

## Restore test

1. Create an isolated restore project or database.
2. Apply all checked-in migrations in filename order.
3. Import the exported data.
4. Verify business, branch, sale, inventory, khata and audit totals.
5. Record restore duration and known gaps.

## Device loss

Pending IndexedDB operations can be lost if the browser profile or device
storage fails. Keep the local pending-operation export available and maintain
regular database backups. A browser cannot operate after device power loss.
