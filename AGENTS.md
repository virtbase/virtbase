# Virtbase Development Guide

> **Note:** `CLAUDE.md` is a symlink to `AGENTS.md`. They are the same file.

## Codebase structure

### Monorepo Overview

This is a bun monorepo containing the Virtbase web app and related packages.

```
virtbase/
├── apps/               # Published apps (website)
├── packages/           # Internal packages with shared logic
│   └── content/        # MDX for the public site (no code)
└── tooling/            # Shared tools for development (tsconfig, tailwind)
```

### README files

Before editing or creating files in any subdirectory (e.g., `packages/*`, `apps/*`), read all `README.md` files in the directory path from the repo root up to and including the target file's directory. This helps identify any local patterns, conventions, and documentation.

**Example:** Before editing `packages/api/src/router/some-file.ts`, read:

- `packages/README.md` (if exists)
- `packages/api/README.md` (if exists)
- `packages/api/src/README.md` (if exists)
- `packages/api/src/router/README.md` (if exists - closest to target file)

## Linting and Types

```bash
bun check              # Lint and format (editor rule set)
bun check:ci           # As CI runs it: adds the type-aware rules (~15 s)
bun check:write        # Auto-fix lint issues
bun typecheck          # TypeScript type checking
bun run boundaries     # Architecture layer rules (turbo boundaries)
bun run fmt:md         # Format Markdown (dprint)
bun run lint:knip      # Unused files, exports and dependencies
bun run lint:sherif    # Workspace package.json consistency
bun run lint:typos     # Spelling (needs the typos binary)
bun run verify         # The gates above, plus the affected typecheck and tests
```

`biome.json` leaves out `noFloatingPromises`, `noMisusedPromises` and
`noImportCycles`: they need type inference and a scan of the whole module
graph, which kept the editor's language server above 1.8 GB. `biome.ci.json`
extends it with those rules, and CI runs `bun check:ci`. There is one Biome
configuration for the whole repository: a nested one resolves override paths
from its own directory, so the boundary rules below would silently miss its
package.

Everything runs on Bun, Next.js included: the `with-env` scripts pass `--bun`,
so a `#!/usr/bin/env node` binary never falls back to Node, and Vercel runs the
functions on Bun through `bunVersion` in `apps/web/vercel.json`. V8 flags such
as `--max-old-space-size` have no effect.

Next traces a function's files with Node's export conditions, but Bun resolves
the `bun` condition first. A server-external package whose `exports` has a
`bun` entry therefore ships without the file Bun loads, and fails at runtime
with `Cannot find module`. `outputFileTracingIncludes` in
`apps/web/next.config.ts` adds those files back; `jose`, reached through
`@vercel/oidc`, is the case today. The includes never reach the proxy's
function. A package the proxy loads has to be bundled instead, through
`transpilePackages`: `@sentry/nextjs` is one, and without it the build passes
but every request fails.

## Testing

```bash
bun run test           # every package, through turbo (cached)
bun run test:coverage  # what CI runs
bun run e2e            # Playwright
```

Use `bun run test`, not `bun test`: each package's script sets its own
`.env.test`, `bunfig.toml` and isolation flags.

- **Isolation.** A package whose tests use `mock.module` runs every test file
  in a fresh global (`--isolate`, or `--parallel=N`, which implies it). Module
  mocks are process-wide in Bun and otherwise leak into the files that run
  after them. Add the flag to a package's `test` script as soon as one of its
  tests mocks a module.
- **Databases.** `createTestDb()` restores an in-memory PGlite from a snapshot
  of the schema. The snapshot is built once and cached in
  `packages/db/.cache/test-db/`, keyed by the schema sources and `bun.lock`;
  delete that directory to force a rebuild.
- **Fixtures.** IDs in `packages/api/src/testing/fixtures.ts` must use the
  prefixes in `packages/db/src/utils/create-id.ts`; tRPC output validation
  rejects anything else, which surfaces as an empty list in E2E.
- **E2E.** CI runs Playwright against a production build (`next build`, then
  `next start`) with two workers. Locally, `bun run e2e` starts `next dev`, or
  reuses a server that is already running.

## Architecture layering

Imports point downward only. The rules are enforced by `bun run boundaries`,
not by convention: every workspace carries a tag in its `turbo.json`, and the
`boundaries` section of the root `turbo.json` lists which tags each tag may
depend on. The rules that concern single files rather than packages are
`noRestrictedImports` overrides in `biome.json`: test helpers stay out of
shipped code, integrations do not read `@virtbase/db/schema`, and `auth`,
`email` and `db` import nothing named after a provider.

| Layer          | Packages                                     | May import                                 |
| -------------- | -------------------------------------------- | ------------------------------------------ |
| 0 Foundation   | `validators`, `utils`                        | nothing internal                           |
| 1 Platform     | `db`, `auth`, `email`, `ui`, `config`, `pdf` | layer 0                                    |
| 2 Ports        | `ports`                                      | layer 0 only — interfaces, no runtime deps |
| 3 Domain       | _(not yet extracted)_                        | layers 0–2                                 |
| 4 Integrations | `integration-sdk`, `integration-*`           | layers 0–2                                 |
| 5 Composition  | `api`, `apps/*`                              | everything                                 |

### Adding an integration

An integration is a plug-in that implements one or more capability ports from
`@virtbase/ports`. It must never import `@virtbase/api`, an app, or another
integration.

1. Create `packages/integration-<name>/` depending on `@virtbase/ports` and
   `@virtbase/integration-sdk`.
2. Default-export `defineIntegration({ id, name, description, category,
   settings, secrets, provides, webhooks, health })`. Each entry in `provides`
   is a factory that receives the parsed settings and secrets and returns a port
   implementation. `category` groups it on the admin hub; the optional `icon`,
   `author`, `website` and `docsUrl` fill in its detail page.
3. Register it in `packages/api/src/integrations/index.ts` — the composition
   root and the only file that knows both an integration and a port.
4. Consume it as a capability: `await integrations.resolve("dns")`. Never import
   the integration package from a router or workflow.

`packages/integration-powerdns` is the smallest reference implementation;
`packages/integration-discord` shows webhooks and port consumption;
`packages/integration-stripe` shows a provider whose UI surface deliberately
stays outside its port.

### Webhooks

Entries in `webhooks` are mounted at `/api/integrations/<id>/<path>` by
`apps/web/src/app/api/integrations/[integration]/[...path]/route.ts`. The
handler receives the untouched `Request` — the dispatcher must never read the
body, because signature verification depends on the exact bytes, and verifying
is the integration's job. Unknown, disabled, misconfigured and unknown-path all
return the same 404.

### Consuming ports

Integrations use capabilities as well as provide them:
`await ctx.ports.require("serverManagement")`. This is how
`@virtbase/integration-discord` manages servers without depending on
`@virtbase/api`.

### Message extraction

`MESSAGE_SOURCE_PATHS` in `apps/web/src/i18n/source-paths.ts` lists the
directories next-intl scans; `next.config.ts` passes it as
`experimental.srcPath`. An integration package that renders translated strings
must be added there or its whole namespace silently disappears from
`apps/web/src/i18n/messages/en.po` — including when a package is renamed.
`src/i18n/__tests__/source-paths.test.ts` fails for a `useExtracted` or
`getExtracted` call outside the list, and for an entry that holds no call.

Integration name, description and field labels are translated through the
optional `localize()` hook, which resolves its own translator:

```ts
localize: async () => {
  const t = await getExtracted();
  return { name: t("PowerDNS"), fields: { apiKey: { label: t("API key") } } };
},
```

It takes no translator argument on purpose — the extractor only sees literals at
a `getExtracted`/`useExtracted` call site and cannot follow a `t` passed as a
parameter. `name` and `description` on the definition stay untranslated and are
used in logs and health output. `localize()` needs a Next request
context; when it is unavailable the registry falls back to the declared text
rather than failing.

## Website content

Public prose lives in `packages/content`, a workspace package that holds MDX and
no code. `apps/web/src/lib/collections.ts` points `fumadocs-mdx` at it, which
compiles each collection into imports at build time; nothing ever imports the
package by name. It is a workspace rather than a plain directory so Turborepo
tracks it — `@virtbase/web` depends on it, so editing an MDX file invalidates the
web build and typecheck caches. Compiler options that apply to every document are
in `apps/web/source.config.ts`.

The collections, each loaded in `apps/web/src/lib/source.ts`:

| Collection     | Files                               | URL                             |
| -------------- | ----------------------------------- | ------------------------------- |
| `marketing`    | `marketing/<locale>/index.mdx`      | `/<locale>`                     |
| `marketing`    | `marketing/<locale>/<slug>.mdx`     | `/<locale>/<slug>`              |
| `legal`        | `legal/<locale>/<slug>.mdx`         | `/<locale>/legal/<slug>`        |
| `helpArticles` | `help/articles/<locale>/<slug>.mdx` | `/<locale>/help/article/<slug>` |
| `glossary`     | `glossary/<locale>/<id>.mdx`        | `/<locale>/help/glossary#<id>`  |
| `authors`      | `authors/<locale>/<slug>.mdx`       | `/<locale>/authors/<slug>`      |

Locales are **directories**, not filename suffixes, so Fumadocs is configured
with `parser: "dir"`.

The home page is `marketing/<locale>/index.mdx`. Its prose is MDX rather than
next-intl messages. Anything backed by live data — plans, prices, specs — stays
a component and is never copied into MDX, or it goes stale.

### Marketing blocks

The components a marketing document may use are registered in
`apps/web/src/ui/mdx/marketing-components.tsx`. Nothing else is in scope.

| Block                          | Body                    | Notes                                 |
| ------------------------------ | ----------------------- | ------------------------------------- |
| `<Hero>`                       | `#` heading + paragraph | `h1` is rendered unanchored           |
| `<Offers />`                   | —                       | plans and prices from the database    |
| `<OperatingSystems />`         | —                       | distro logos                          |
| `<Features>` / `<Feature>`     | prose                   | `title`, `demo`, optional `href`      |
| `<Advantages>` / `<Advantage>` | prose                   | `title`, `icon`, optional `href`      |
| `<Faq>` / `<Question>`         | prose                   | `title`; also emits `FAQPage` JSON-LD |

Two conventions hold across the blocks:

- **Short labels are attributes, prose is the body.** A heading or a question is
  a `title` attribute; everything longer is Markdown inside the block, so it can
  carry links and emphasis. `FAQSection` flattens answer Markdown with
  `toPlainText` for the structured data, so an answer is never written twice.
- **`icon` and `demo` are names, not components.** MDX picks from a fixed map so
  a document cannot import arbitrary React.

Links inside MDX carry their own locale prefix (`/de/legal/privacy`), matching
the help and legal articles. The `href` attribute on a block is different — it
goes through `IntlLink` and must stay unprefixed (`/help/article/...`).

A new block also needs a Markdown form in
`apps/web/src/ui/mdx/markdown-components.tsx` and its name in
`markdown-component-names.ts`; a test fails for a document that uses a
component missing from that list, which would otherwise reach agents as raw
JSX.

### Markdown for agents

Every public content page is also served as Markdown, by
`app/llms.mdx/[locale]/[[...slug]]/route.ts`, from
`features/markdown/page-markdown.ts`. Two ways lead there:

- **`Accept: text/markdown`.** The proxy rewrites when `isMarkdownPreferred()`
  says so, after the not-found check. The rewrite runs ahead of the CDN cache,
  so HTML and Markdown are cached under different keys.
- **`.md` appended to the URL** (`/en.md`, `/de/help/article/x.md`), mapped by
  a rewrite in `next.config.ts`. The proxy never sees these paths, so the route
  answers unknown pages with its own 404.

Documents render through `getText("processed")` with `output: "function"`, so
each MDX component writes its own Markdown; `<Offers />` becomes a live price
table. Checkout, contact and upsell have no Markdown form and stay HTML. Pages
announce their Markdown with `<link rel="alternate" type="text/markdown">`
(`markdownUrl` in `constructMetadata`), and `/llms.txt` plus
`/<locale>/llms.txt` index them all.

`packages/content` depends on `fumadocs-core` although it holds no code: the
compiled MDX imports `fumadocs-core/server`, resolved from the document's own
directory.

### Legal PDFs

Every legal page is also served as a PDF at `/<locale>/legal/<slug>.pdf`.
`apps/web/scripts/legal-pdfs.ts` renders them with `@virtbase/pdf` (Typst
through typst.ts) into `apps/web/public/` before `next build`, so they are
static files: the compiler is a 50 MB native module and never runs in a
function, and the same file can be attached to an email. They are gitignored
and listed as outputs of the web build in Turborepo, so a cache hit restores
them.

A page with `pdf: <template>` in its frontmatter, such as the supplier
information, is the short text around a PDF-only document; the PDF is then the
template from `packages/pdf/typst/documents/` rather than the page. See
`packages/content/README.md` and `packages/pdf/README.md`.

### Locales and the fallback

`source.ts` builds each collection twice. The exported loaders keep the default
`fallbackLanguage`, so a document with no file for the requested locale serves
the source locale instead of a 404. A second, private set of loaders sets
`fallbackLanguage: null`, and `getDocumentLocales()` reads those — it is the
only way to ask which translations really exist, because `getPages()` on a
loader with a fallback reports every locale whether or not the file is there.

`hreflang` and the sitemap must use `getDocumentLocales()`. Advertising a locale
that silently serves English is worse than advertising nothing.

### Not-found responses

With Cache Components the static shell, and with it the status code, is sent
before a page runs. A `notFound()` in a page or layout therefore renders the 404
UI with HTTP 200 and a `noindex` tag - a soft 404. Real 404s are decided in the
proxy, before anything renders:

- `lib/middleware/utils/missing-content.ts` checks a locale-prefixed public path
  against `lib/content-documents.ts`, which lists the files through
  `import.meta.glob` without loading them. The proxy must not import
  `lib/source.ts`: that evaluates the frontmatter of every document.
- `rewriteToNotFound()` rewrites to `/`, the one path no route matches, so Next
  answers with `global-not-found.tsx` and a 404. Adding an `app/page.tsx` would
  break every 404 on the site.
- The URL structure itself lives in `lib/public-routes.ts`:
  `matchPublicRoute()` turns a path into a typed route, `publicPath()` turns it
  back. The not-found check, the Markdown served to agents and the sitemap all
  read it, so a new kind of page is added there once.
- A new static folder under `(public)/[locale]` must be listed in
  `ROUTED_SEGMENTS` there, or the proxy treats it as a missing marketing page.
  A test fails until it is.
- The admin console uses the same rewrite for signed-in non-admins, reading the
  session itself when Better Auth's cookie cache has expired.

## Configuration platform

Integration configuration lives in Postgres, not in the environment.

- `integration_installations` holds the enabled flag and non-secret settings.
- `integration_secrets` holds AES-256-GCM ciphertext. Each installation has its
  own data key, wrapped with the bootstrap `CONFIG_ENCRYPTION_KEY`, so rotating
  that key rewraps one short string per installation and touches no ciphertext.
- `settings` holds application settings keyed by dotted namespace.

`DbConfigSource` is the only source. An integration with no row is off — there
is no environment fallback, and no `env` hint on field descriptors. Configure
integrations in the admin console; a fresh database therefore starts with
everything disabled, which includes local development after a reset.

Without `CONFIG_ENCRYPTION_KEY` there is no way to read a stored secret, so
`DisabledConfigSource` reports every integration as off and logs a warning. The
application still boots and serves. Generate a key with
`openssl rand -base64 32`.

Some credentials are still read from the environment because application code
outside the registry reads them directly: `STRIPE_SECRET_KEY` and
`STRIPE_WEBHOOK_SECRET` (the module-level client, checkout, the webhook route)
and the four `ANONPAY_*` variables (checkout and the webhook route). Those
consumers have to move behind a port before the variables can go.

Discord no longer has any. Its application id, bot token and public key live in
the configuration store, and what used to be two hand-run registration scripts
is now `onEnable` plus `health` — see `packages/integration-discord/README.md`.
`DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` remain, but they belong to
better-auth's social login rather than to the integration.

The admin console has a hub at `/admin.virtbase.com/integrations`, grouped by
category, and a detail page at `/integrations/<id>` with the enable switch,
health, and the configuration form. Forms are generated from each integration's
field descriptors, so a new setting needs no form code.

Secrets are write-only: the page shows which keys are set and never their
values, and a blank field means "leave unchanged". Integrations marked
`internal` — capabilities the platform provides rather than plug-ins anyone
installs — are hidden from the hub.

`/api/cron/check-integration-health` probes every enabled integration and stores
the result, so the status shown in admin is not just whatever the last person to
press "Check now" saw. Cron schedules live in `apps/web/vercel.json`.

## The abuse desk

Abuse reports arrive from an alerting stack, from AbuseIPDB, from `abuse@` and
from operators. All four are normalised into one `InboundSignal`, attributed to
a customer, run past `abuse_rules`, and turned into a case that can lock the
customer's servers and block further orders until it settles.

`packages/api/src/abuse/README.md` is the reference. The four things worth
knowing before touching any of it:

- **Attribution reads the allocation table as it stood at `occurred_at`**, not
  now. A late report about a reallocated address must not land on whoever holds
  it today, and a case whose attribution is stale never enforces automatically.
- **Enforcement is graduated and reversible** — throttle, isolate, power off —
  and every level stores what it replaced, because a release has to restore the
  customer's own firewall policy rather than a default. `terminate` hands over
  to the existing `terminates_at` lifecycle and is operator-only.
- **A lock is re-asserted, not applied once.** The customer's own API can undo
  it, so `/api/cron/reconcile-abuse-locks` checks the real hypervisor state and
  counts the drift.
- **Nothing untrusted enforces.** A rule has to opt a source in with
  `trusted_source`; assisted triage emits no signal at all, so no rule can ever
  act on it. On a fresh database every case lands in `triage` and waits for a
  person.

Notifications are a general facility rather than an abuse feature:
`packages/api/src/notifications` dispatches to email, Discord and signed
webhooks, routed by key glob and severity through `notification_targets`.
Abuse is its first caller; orders, nodes and IPAM are the intended next ones.

## Server backups

A backup is a Proxmox `vzdump` task. `servers.backups.create` starts it and
stores a row with the task's UPID; the archive's `volid`, size and finish time
are only known afterwards, so the row starts out unsettled
(`finished_at IS NULL`).

Settling that row is `reconcileServerBackup()` in `packages/api/src/backups`,
and it is the only place that writes a terminal state. It runs from three
callers:

- `servers.backups.status.get`, polled by the backups page,
- `servers.backups.create` and `.delete`, before they act on the backup state,
- `/api/cron/reconcile-server-backups`, every ten minutes.

The cron is what makes the rest safe. An unsettled row blocks every further
backup of its server and can be neither deleted nor restored, so a backup that
is only ever reconciled by a browser is a backup that strands the moment the
customer closes the tab. Reconciliation is therefore total: every branch either
settles the backup or leaves it for the next run, and a task that can no longer
be resolved at all is marked as failed once it is older than
`BACKUP_STALE_AFTER_HOURS`. Proxmox failures are reported to Sentry and
swallowed - an unreachable node must never fail the caller.

`failed_at` implies there is no archive on the node: a hard `vzdump` error
writes none, and an exit status of `WARNINGS: n` is treated as a success as
long as the archive carrying the backup's id is on the storage. Deleting a
failed backup therefore only drops the row.

## Guest operating system

The operating system Virtbase shows for a server is read out of the guest, not
taken from the template it was provisioned with. A customer is free to install
something else over the template, or to install a completely different system
from a custom ISO, and neither shows up anywhere else.

`servers.detected_os_*` holds the last successful reading of the guest's
`os-release`, through `guest-get-osinfo` on the `qemu-guest-agent`.
`packages/api/src/guest-os` owns all of it.

**Precedence.** `resolveServerOperatingSystem()` answers detection first, then
the mounted ISO, then the template, then nothing. Detection wins even when it
is old: during a reinstall the agent stops answering, and holding the last
known system until the new one announces itself is less wrong than flipping the
logo to an installer that may never finish.

**A failed probe never overwrites.** `detected_os_at` means _last successful
observation_. A stopped server, an uninstalled agent, a guest still booting -
all of them write nothing, so the last known system stays on screen instead of
the row blanking out. The only things that clear the columns are the workflows
that replace a server's disk (`change-template`, `restore-server-backup`, via
`CLEARED_OPERATING_SYSTEM`), where the old value is known to be wrong rather
than merely old.

**Freshness comes from uptime, not a timer.** Proxmox cannot tell us a guest
rebooted, but `status.current` reports `uptime`, so a boot later than the last
successful reading means the server may have been reinstalled since -
`isDetectionStale()`. The status endpoint is already polled every five seconds,
so checking there catches a reinstall within a minute without a second poller.
A Redis guard (`once()`, 60s) keeps that to one probe per server per minute,
and doubles as the retry cadence while the agent is still coming up.
`/api/cron/detect-guest-os` sweeps the servers nobody has open, which is what
the Discord bot and the admin console read.

**The logo is never guest-supplied.** `OPERATING_SYSTEMS` in
`@virtbase/utils` maps an `os-release` ID - or, for a template or an ISO, free
text - onto a slug, a label and a path under
`apps/web/public/assets/static/distros`. A customer controls only the _name_,
which is `PRETTY_NAME` out of a file inside their own server: untrusted text,
sanitised by `sanitizeGuestOsName()` before it is stored and escaped again at
any sink that renders markup, such as a Discord embed field.

The catalog is also what the Discord emoji manifest is built from, so the bot's
logos and the dashboard's cannot drift. Adding a distribution means adding a
catalog entry, dropping `<slug>.svg` next to the others, and re-running
`bun -F @virtbase/integration-discord rasterize-emojis`.

`bun script dev/verify-guest-os` proves the whole path against the local
cluster: it builds a Debian guest from a template that deliberately claims
AlmaLinux, boots it, and checks that what ends up in the database and on screen
is Debian.

## Secrets and Env Safety

Always treat environment variable values as sensitive unless they are known test-mode flags.

- Never print or paste secret values (tokens, API keys, cookies) in chat responses, commits, or shared logs.
- Mirror CI env **names and modes** exactly, but do not inline literal secret values in commands.
- If a required secret is missing locally, stop and ask the user rather than inventing placeholder credentials.
- Never commit local secret files; if documenting env setup, use placeholder-only examples.
- When sharing command output, summarize and redact sensitive-looking values.

## Commit and PR Style

- Do NOT add "Generated with Claude Code" or co-author footers to commits or PRs
- Keep commit messages concise and descriptive
- PR descriptions should focus on what changed and why
- Do NOT mark PRs as "ready for review" (`gh pr ready`) - leave PRs in draft mode and let the user decide when to mark them ready

## Task Decomposition and Verification

- **Split work into smaller, individually verifiable tasks.** Before starting, break the overall goal into incremental steps where each step produces a result that can be checked independently.
- **Verify each task before moving on to the next.** After completing a step, confirm it works correctly (e.g., run relevant tests, check types, build, or manually inspect output). Do not proceed to the next task until the current one is verified.
- **Choose the right verification method for each change.** This may include running unit tests, integration tests, type checking, linting, building the project, or inspecting runtime behavior depending on what was changed.
- **When unclear how to verify a change, ask the user.** If there is no obvious test or verification method for a particular change, ask the user how they would like it verified before moving on.

The pre-commit hook runs lint-staged, configured in the root `package.json`: it
adds the licence header to new source files (`tooling/gates`), runs Biome on
the staged files and dprint on staged Markdown. Commit messages are checked
by commitlint, configured in the same file. Tests, types, boundaries and the
type-aware lint rules run in CI; `bun run verify` runs them locally.
