# Drizzle ORM rules

> These rules apply when `drizzle-orm` is active in the project.
> All developers and agents MUST follow these rules.

---

<!-- GENERATE: CODEBASE_CONTEXT
Explanation: This section is populated by Bootstrap with manifest data.
Required manifest fields: project.name, project.description, project.structure
Example output:
## Project context

- **Project:** Edge Commerce API
- **ORM:** Drizzle ORM + drizzle-kit
- **Database:** PostgreSQL
Invariant rules:
- Config files live only inside Agentbase
- A `.claude/` directory is not created inside Codebase
- Git runs only in Codebase
-->

---

## Migration discipline

1. **Never run `drizzle-kit push` in shared or production workflows.** Always generate versioned SQL migrations with `npx drizzle-kit generate` and apply them via `npx drizzle-kit migrate`.
2. **Never run `drizzle-kit drop`.** Write forward corrective migrations instead of deleting committed migration files.
3. **Inspect generated SQL files** before committing any schema change to ensure no unintended `DROP TABLE` or `DROP COLUMN` statements were emitted.

## Schema & query patterns

- Infer entity types directly from table definitions using `$inferSelect` and `$inferInsert` rather than duplicating handwritten interfaces.
- Wrap multi-table writes inside `db.transaction(async (tx) => { ... })` so partial writes never persist.
- Always parameterize dynamic filters with `eq`, `and`, `inArray`, or `sql` tagged templates; never interpolate raw strings into `sql.raw()`.
