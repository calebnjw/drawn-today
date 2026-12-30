<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Feature branches and worktrees

Before starting each new feature, create a dedicated Git worktree with a new branch based on the latest `main` unless the user specifies another base. Make and test all feature changes in that worktree. Reuse it for follow-up work on the same feature and leave other checkouts untouched.

## Component reuse

Check `src/components` and `src/components/ui` before building a control. Reuse or extend an existing component when its behavior fits. Keep shared controls small and give them clear props. Keep page-specific copy and layout in the feature that uses them.
