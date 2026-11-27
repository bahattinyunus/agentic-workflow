# Vue 3 rules

> These rules apply to Vue 3 SPA and Nuxt projects.
> All developers and agents MUST follow these rules.

---

<!-- GENERATE: CODEBASE_CONTEXT
Explanation: This section is populated by Bootstrap with manifest data.
Required manifest fields: project.name, project.description, project.structure
Example output:
## Project context

- **Project:** Analytics Dashboard
- **Framework:** Vue 3 + Vite + Pinia
- **TypeScript:** Enabled
Invariant rules:
- Config files live only inside Agentbase
- A `.claude/` directory is not created inside Codebase
- Git runs only in Codebase
-->

---

## Component conventions

- Always author components with `<script setup lang="ts">` and typed `defineProps<Props>()` / `defineEmits<Emits>()`; do not add new Options API components.
- Keep reactivity explicit: do not destructure reactive objects or Pinia stores without `storeToRefs()`.
- Avoid `v-html` on untrusted data; sanitize or render plain text interpolation to prevent XSS.
- Extract shared async state and side effects into composables (`use*.ts`) and cover them with Vitest unit tests.
