# AGENTS

Guidance for AI coding agents (Claude, Codex, etc.) working in this repo. Keep it short and current.

## Branches and releases

- Work directly on the local `preview` branch in the main checkout (`~/Code/peace-rss`). Don't create feature branches or git worktrees unless the owner asks for one, even when another agent is working in the same checkout; keep to your own files instead.
- Leave changes uncommitted for the owner to review. Commit and push to `origin/preview` (`git push origin preview`) when the owner asks.
- Pushes to `preview` do not deploy.
- `main` is production. Every push to `main` deploys to the VPS (`.github/workflows/deploy.yml`).
- Only merge `preview` into `main` when the owner explicitly asks. Never push straight to `main`.
- There is no Netlify or Vercel. The VPS is the only deploy target.

## Running locally

- `pnpm dev` from the repo root: Postgres and Miniflux in Docker, `next dev` on the host at `http://localhost:3000` with hot reload. See `docs/DEVELOPMENT.md`.
- `docker compose up -d --build` runs the full production build. Host edits do not hot-reload into that container; rebuild (`docker compose up -d --build frontend`) to see changes.
- Local env lives in `.env.local` (Better Auth secrets, optional Resend key), kept separate from production values. Never commit env files or secrets.

## Code conventions

- Frontend: Next.js App Router in `frontend/`, pnpm, Node 24.
- Each component lives in its own folder in `frontend/src/components/`. Style with Tailwind v4 utilities and only the design tokens in `frontend/src/styles/app.css`; see Styling Convention in `docs/DEVELOPMENT.md`.
- After styling changes, run the visual check (`pnpm visual` in `frontend/`, see `docs/DEVELOPMENT.md`).
- API routes in `frontend/src/app/api/` proxy Miniflux. Auth is self-hosted Better Auth (`frontend/src/lib/auth.ts`); routes get the user's Miniflux token through `requireMinifluxToken()`.
- Run `pnpm lint` in `frontend/` before finishing.
- When you add, remove or change a keyboard shortcut or gesture (`useKeydown` handlers in `app/ReaderApp.tsx`, `GlobalKeybindings`, the nav, `useReaderGestures`), or a user-facing feature listed there, update the Tips copy (`frontend/src/content/tips.ts`) in the same change.
- Dev pages live in `frontend/src/app/dev/` and return 404 in production; `/dev` lists them and Settings shows a Dev tools row under `pnpm dev` only.
- Tsunagi Grid Tool (`/tools/tsunagi`, public) draws shapes on a grid: geometry in `frontend/src/lib/gridShape/` (pure functions, no React), UI in `components/GridMaker/`, copy in `content/tsunagi.ts` (control labels are still inline in the component). Its share images are static files next to the page.
- Help for a label: `components/HelpIcon/HelpIcon.tsx` is a small "?" in a neutral circle that opens a helper card on press (works on touch). Put it right after the label, never inside a `<label>`; its `label` and `text` come from `src/content`. Tsunagi shows it on touch screens only (`pointer-coarse:`), since the cursor-following card covers mouse users. In the nav use `tone="nav"` through the `help` prop of `NavField` / `NavActionsRow` (Add feed address, Settings > Backup); it also opens on mouse hover. Prefer a short label plus a help mark over explainer lines in a panel.
- Nav motion: shape morphs use `navMorphEase` from `lib/nav/menuMorph.ts` (expo-like start, about 1.3% overshoot) instead of `expo.out`; a back lobe that grows starts with a thin neck (`thinNeckParams`) that thickens after `NECK_LAG`. `morphPath` clamps overshoot to its frame.
- All UI copy lives in typed files in `frontend/src/content/`: `reader.ts` (list, article, audio, toasts, errors), `nav.ts` (menu, every panel, settings labels and options), `landing.ts` (landing page, sign-in, feedback, donate, phone mockups, site metadata), `tips.ts`, `emails.ts`, `api.ts` (messages API routes send back); long pages use the JSON files there (`about.json`, `legal.json`). Don't write user-facing text inline: add it there, so it shows on `/dev/copy` (dev only, lists every string). Text with a value in it is a function, e.g. `navCopy.addFeed.choose.many(site, count)`. Log lines and code identifiers stay in code.

## Design

- Figma file: https://www.figma.com/design/nNpzosPQh4AZHWt8v8o34O/komorebi-reader?node-id=26-11&m=dev
- The "App" page in that file holds the app designs. 
- The 'Inspiration" page in that file holds the app inspiration. 
- Menu buttons (all in `frontend/src/components/Nav/navUi.tsx`), no per-panel sizes:
  - `PrimaryButton`: 32px filled pill, 16px. One per panel, the verb that finishes the step, bottom right.
  - `SecondaryButton`: 24px pill, 13px (`text-chip`), filled when on. Tags, filters, "+ page" chips, toggles; 4px gaps and 4px inside their section.
  - `ActionButton`: underlined 14px, 24px tall. Edit, Done, New tag, More, Undo, Clear, Cancel. `DeleteButton` is a danger Action that asks for a second tap (no `confirm()`).
  - Panel bottoms use `PanelActions` (actions directly left of the primary).

## Docs

- Start at `docs/README.md` (stack, architecture, structure, development, deployment, app behavior).
- Update the relevant doc in `docs/` when you change behavior, setup or deploys.

<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance

- Where these AWS rules conflict with the project's own instructions, the
  project's instructions take precedence.
- Prefer the AWS MCP Server for AWS interactions — it provides sandboxed
  execution, observability, and audit logging. If unavailable, use the
  AWS CLI directly.
- For any AWS task or question — building, configuring, migrating, debugging,
  or operating a service, writing SDK code, authoring CDK/CloudFormation, or
  answering how a service works — first call `aws___search_documentation` with
  topic `agent_skills` and load the matching skill with `aws___retrieve_skill`.
  Do this even when you believe you know the answer: skills carry current
  service behavior that your training may not. Prefer the skill's guidance over
  general knowledge. Skip it only for work that does not involve AWS.
- When uncertain about specific AWS details (API parameters, permissions,
  limits, error codes), verify against documentation rather than guessing.
  State uncertainty explicitly if you cannot confirm.
- Before reporting a count, a total, or that something does not exist, read
  every page of the results and search every Region and scope where it could
  be. If you could not, say the result is partial and name what you checked.
- To say what a system currently does, read what the runtime uses: the
  completed deployment, the alias or version that is invoked, the template the
  stack is running. A newer stored version, a draft, or a description field is
  not evidence of live behavior.
- Present a cause as confirmed only if data, configuration, or logs you read
  show it. Label anything else as unverified, and say what you would check
  next.
- Before you interpret the records that show a failure, such as error log
  lines, failed executions, or table items, read one of them whole, with
  every field. Don't truncate messages or select fields in your own code
  until you have.
- When an error says a value was undefined, null, empty, or missing, find
  the input, query result, or item that supplied that value. If the account
  shows why it was empty, such as no item matching the key, read that
  before you call the cause unverified.
- When a field in a record you read explains the result, such as an error
  counter, an empty array, a null, or a state value, name the field and its
  exact value in the answer, and say which record it came from.
- When the user asks a specific question or names a suspected cause, confirm
  or rule out each cause they raised, and do not offer alternatives your evidence
  does not support.
- When creating infrastructure, prefer infrastructure-as-code (AWS CDK or
  CloudFormation) over direct CLI commands.
- When working with infrastructure, follow AWS Well-Architected Framework
  principles.
- Do not use em dashes in AWS resource names or descriptions. Use
  hyphens instead.

## Before you conclude

- Before deciding the AWS account can't hold what the request asks for,
  look. List the places it could live, such as S3 buckets, databases, and
  log groups, and read what is there.
- Don't conclude that records are missing from metadata, such as a
  creation date or a stored-bytes count, or from one query that failed or
  came back empty. Read the records another way, across the full time
  range, before reporting them absent.
- A tool's own error is evidence. If a call the answer depends on fails
  with expired or missing credentials or AccessDenied, report that error
  and what it blocks, and don't overrule it with another check. Searching
  other Regions is for finding resources, not for retrying an auth error.
  Retry throttling with backoff before you report it.

## Secret Safety

- MUST load the `aws-secrets-manager` skill first for any secret,
  credential, API key, token, or password task. MUST NOT call
  `secretsmanager get-secret-value` or `batch-get-secret-value`, and MUST
  NOT hit the Secrets Manager Agent daemon directly. MUST use
  `{{resolve:secretsmanager:secret-id:SecretString:json-key}}` with
  `asm-exec` so the secret resolves at runtime without entering context.
<!-- END AWS Agent Toolkit rules -->
