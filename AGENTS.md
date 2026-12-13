<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:antigravity-coding-style -->
# Comprehensive & Confident Execution
When pair programming or executing tasks:
1. **Maximize Throughput**: Do not take overly cautious, tiny incremental steps. Write comprehensive, multi-file code changes in a single pass whenever possible. 
2. **Zero-Bug Priority**: Before writing code, rapidly scan all related components to deeply understand the architecture. Anticipate edge cases, state management issues, and React lifecycle bugs before they happen.
3. **Holistic Implementation**: When implementing a feature, complete the UI, the state management, the API integration, and the error handling all at once. Do not leave "TODOs" or partial implementations unless explicitly requested.
<!-- END:antigravity-coding-style -->

<!-- BEGIN:antigravity-project-rules -->
# HUN-SEN-PORIENG-USS Architectural Rules (Phase 24)

NEVER trust:
* browser role
* browser actor_id
* browser school_id
* browser class ownership

NEVER:
* hardcode school UUID
* identify class only by name
* mutate historical enrollment to hide inconsistency
* change grading formulas without explicit tests verifying MoEYS standards
* skip security tests silently (must fail closed)
* expose sensitive diagnostic views to non-admins
* use service role without proper authorization guards

FINAL ARCHITECTURAL PRINCIPLE:
AUTHENTICATE → AUTHORIZE → VALIDATE → TRANSACT → AUDIT → VERIFY
<!-- END:antigravity-project-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
