# PostgreSQL role-isolation cutover

Rehearse this runbook on a restored disposable database before touching a
target. Never place passwords or full connection URLs in shell history, logs,
or this repository.

## Credentials and configuration

Provision LOGIN principals in the deployment secret manager, then grant each
principal one NOLOGIN capability role created by `00-create-group-roles.sql`:

- API/workers: `interviewly_runtime`
- catalog intake: `interviewly_importer`
- trusted review commands: `interviewly_reviewer`
- migration job: `interviewly_migrator`

The migration connection must assume `interviewly_owner` so new objects retain
a stable owner rather than a rotating login principal.

- `DATABASE_URL` is the runtime credential.
- `MIGRATION_DATABASE_URL` is available only to deployment tooling.
- `REVIEW_DATABASE_URL` is available only to the future trusted review module.
- Catalog apply still requires explicit `--database-url`.

The review actor ID must come from the authenticated server principal. Database
capability does not prove human identity and cannot prevent actor spoofing by a
compromised trusted process.

## Backup, ownership and grants

1. Stop API/workers and verify quiescence.
2. Record migration status, counts and identifier fingerprints.
3. Create a timestamped custom-format backup and SHA-256 checksum.
4. Restore and verify it in a uniquely named disposable database.
5. Run, as the existing owner:

```text
psql ... -f prisma/roles/00-create-group-roles.sql
psql ... -f prisma/roles/10-transfer-application-ownership.sql
```

The ownership script is an allowlist. Never replace it with an unbounded
`REASSIGN OWNED BY postgres`.

Run migrations through `MIGRATION_DATABASE_URL`, then:

```text
pnpm exec prisma migrate deploy
psql ... -f prisma/roles/20-grant-application-privileges.sql
psql ... -f prisma/roles/30-verify-role-isolation.sql
```

Default privileges intentionally grant nothing to application roles. Every new
migration must grant access to new runtime-facing objects explicitly.

## Smoke tests and cutover

Verify Auth/session rotation, CV/JD CRUD, matching, interview evaluation,
dashboard reads, Question listing and bookmarking under runtime credentials.
Verify UserRole UPDATE, DDL and trigger disabling fail. Test importer apply and
idempotency only on disposable fixtures. Verify valid review transitions work,
while content/rubric edits and ReviewEvent UPDATE/DELETE fail.

Update runtime secrets while services remain stopped. Start one API instance,
run smoke tests, then enable workers. Monitor permission errors and reconnects.

If compatibility fails, stop services and restore the previous runtime
credential; do not add emergency blanket grants. For ownership or migration
failure, restore the verified backup into a replacement database. Do not edit
migration history or retry partial DDL blindly. Remove the old owner credential
from API/worker environments after successful cutover.
