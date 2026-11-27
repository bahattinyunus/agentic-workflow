# Security Policy

## Supported Versions

| Version | Support |
| --- | --- |
| `3.x` (`main`) | Active |
| `< 3.0` | Unsupported |

## Reporting a Vulnerability

If you discover a security vulnerability, **please do NOT open a public issue**.

Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/bahattinyunus/agentic-workflow/security/advisories/new) with:

- A clear description of the vulnerability
- Deterministic reproduction steps
- Potential impact assessment
- Suggested remediation (if available)

## Scope

This policy covers:

- `Agentbase/bin/agentic.js`, `generate.js`, `transform.js`, `doctor.js`, `radar.js`, `worktree.js`, and `stats.js`
- Generated runtime and git hook templates (secret scanning, migration guards, codebase boundary protection)
- Bootstrap manifest validation and multi-host path-traversal protections
- Live session tracker and ANSI injection sanitization in `session-monitor.js`
