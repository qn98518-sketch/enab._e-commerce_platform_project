<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Web folder structure

Always follow [the web folder guide](README.md) for new and changed files. Keep Next.js routes and layouts in app/. Put each feature's UI, logic, feature styles and data under features/<feature>/. Reuse an existing feature folder when possible. Put shared browser infrastructure in lib/, global CSS in styles/ and public assets in public/. Use @/ for imports across folders and relative imports within a folder. Update the guide, affected scripts and data import paths when moving files. Keep public URLs stable and run the web build and relevant browser checks.
