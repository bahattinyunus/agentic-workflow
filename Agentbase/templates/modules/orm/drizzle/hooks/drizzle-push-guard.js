#!/usr/bin/env node
/**
 * drizzle-push-guard.js — PreToolUse (Bash) hook
 * Blocks destructive or unversioned Drizzle schema commands.
 */
const { runGuard } = require(require('path').join(__dirname, 'shared-hook-utils.js'));
runGuard([
  {
    pattern: /drizzle-kit\s+push\b/i,
    decision: 'block',
    reason: 'drizzle-kit push is FORBIDDEN because it bypasses versioned SQL migrations. Use npx drizzle-kit generate && npx drizzle-kit migrate.',
  },
  {
    pattern: /drizzle-kit\s+drop\b/i,
    decision: 'block',
    reason: 'drizzle-kit drop is FORBIDDEN because it deletes migration history entries.',
  },
]);
