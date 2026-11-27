# Svelte & SvelteKit rules

> These rules apply to Svelte 5 and SvelteKit projects.
> All developers and agents MUST follow these rules.

---

<!-- GENERATE: CODEBASE_CONTEXT
Explanation: This section is populated by Bootstrap with manifest data.
Required manifest fields: project.name, project.description, project.structure
Example output:
## Project context

- **Project:** Realtime Collaboration Portal
- **Framework:** SvelteKit + Svelte 5
- **TypeScript:** Enabled
Invariant rules:
- Config files live only inside Agentbase
- A `.claude/` directory is not created inside Codebase
- Git runs only in Codebase
-->

---

## Component & server conventions

- Prefer Svelte 5 runes (`$state`, `$derived`, `$props`, `$effect`) in Svelte 5 codebases instead of legacy `$:` reactive labels.
- Keep secrets, database clients, and private environment imports strictly inside `+page.server.ts`, `+layout.server.ts`, `+server.ts`, or `src/lib/server/`.
- Validate form actions and API inputs on the server before mutating state; never trust client-submitted payloads.
- Avoid `{@html ...}` on untrusted strings to prevent XSS vulnerabilities.
