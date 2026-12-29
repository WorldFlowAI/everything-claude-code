---
name: database-migrations
description: Safe zero-downtime database schema migrations, expand-and-contract rollouts, index safety, rollbacks, and data backfills across PostgreSQL, Prisma, Supabase, and Alembic.
tags: [database, migrations, postgres, prisma, alembic, sql]
stack: [database, backend]
triggers: [migration, schema, alembic, prisma, postgres, sql, index, backfill]
---

# Database Migrations

Zero-downtime schema evolution patterns that prevent table locks, broken deploys, and irreversible data loss.

## When to Use

- Adding, altering, or dropping columns, tables, constraints, or indexes
- Writing Prisma, Alembic, Drizzle, SQLx, or raw SQL migration scripts
- Backfilling large tables in production

## Expand-and-Contract Rule (Zero-Downtime)

Never rename or drop a column in a single deployment while old application code is still running:

1. **Expand**: Add the new column/table as nullable (or with a safe default). Deploy dual-write code.
2. **Backfill**: Migrate existing rows in bounded batches (e.g. 1,000–5,000 rows per transaction with short pauses).
3. **Switch**: Update application reads to use the new column/table.
4. **Contract**: Drop the legacy column/table in a subsequent release once zero readers remain.

## Index & Lock Safety

- In PostgreSQL, create large indexes with `CREATE INDEX CONCURRENTLY` (outside a transaction block) to avoid blocking writes.
- Add `NOT NULL` constraints with `CHECK (... IS NOT NULL) NOT VALID` followed by `VALIDATE CONSTRAINT` to avoid long `ACCESS EXCLUSIVE` locks.
- Always pair every migration with an explicit verification query and rollback plan.
