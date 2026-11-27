# Drizzle ORM Detection

## Detection Signals
- `drizzle-orm` or `drizzle-kit` in `package.json` dependencies/devDependencies
- `drizzle.config.ts` or `drizzle.config.js` in project or subproject root

## Generated Assets
- `.claude/hooks/drizzle-push-guard.js` — PreToolUse Bash guard blocking `drizzle-kit push` and `drizzle-kit drop`
- `.claude/rules/drizzle-rules.md` — Drizzle schema, migration, transaction, and type-inference discipline
