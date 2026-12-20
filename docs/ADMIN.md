# Zakarya Algo Control Center

Private, owner-only administration for the Zakarya Algo website.

## 1. Architecture

- **Astro 5 + `@astrojs/vercel`** with `output: "server"`.
- Public pages are explicitly prerendered (`export const prerender = true`): home, lessons, tips, cheat sheet, 404 and the root language redirect.
- Admin pages (`/control/*`) and API endpoints (`/api/admin/*`, `/api/analytics/`) render on demand as Vercel Functions.
- The public site keeps its MDX content collections. Published admin edits are materialized into `src/content-build/lessons` before the Astro build.
- Persistence uses **libSQL**: a local SQLite file in development and a remote libSQL/Turso database in production. The same SQL schema runs on both.
- Admin authentication is server-side: Argon2id password verification, database-backed sessions, HttpOnly cookies, CSRF tokens, same-origin checks and login rate limiting.

The public pages remain fast because only the private control center and the small analytics endpoint run on demand.

## 2. Database

Schema: `db/migrations/001_init.sql` and `002_analytics_value.sql`.

Main tables:

| Area | Tables |
|---|---|
| Auth | `admin_sessions`, `login_attempts` |
| Lessons | `lessons`, `lesson_translations`, `exercises` |
| Educational pages | `study_tips`, `cheatsheet_sections`, `resources` |
| Configuration | `settings` |
| Audit / recovery | `content_versions`, `activity_log` |
| Analytics | `analytics_events` |

Commands:

```bash
npm run db:migrate
npm run db:seed
```

`db:seed` imports the 14 lessons and their FR/AR/EN translations from the existing MDX files. It never overwrites existing rows. It also seeds the external Messabihi resource when the resources table is empty.

## 3. Environment variables

Copy `.env.example` to `.env.local` for development. In production, add the values in **Vercel → Project → Settings → Environment Variables** and redeploy.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` / `TURSO_DATABASE_URL` | yes in production | Remote libSQL/Turso URL. Local: `file:.data/zakarya.db`. The Vercel Turso integration supplies `TURSO_DATABASE_URL`. |
| `DATABASE_AUTH_TOKEN` / `TURSO_AUTH_TOKEN` | for remote DB | libSQL/Turso auth token. The Vercel Turso integration supplies `TURSO_AUTH_TOKEN`. |
| `ADMIN_USERNAME` | yes | Owner login name |
| `ADMIN_PASSWORD_HASH` | yes | Argon2id PHC hash generated locally |
| `ADMIN_SESSION_SECRET` | yes | At least 32 random characters; HMAC for session/CSRF/IP hashes |
| `ADMIN_SESSION_TTL_SECONDS` | optional | Absolute session lifetime (default 28800) |
| `ADMIN_SESSION_IDLE_SECONDS` | optional | Idle timeout (default 7200) |
| `ANALYTICS_HASH_SECRET` | recommended | HMAC key for anonymous analytics IDs |
| `VERCEL_DEPLOY_HOOK_URL` | optional | Rebuild the public site after publishing |

Never put these values in the repository or in browser code. The admin fails closed when the authentication variables are missing.

## 4. Password setup

```bash
npm run admin:hash
```

The script asks for the password twice with hidden input and prints only the Argon2id PHC hash. Put that value in `ADMIN_PASSWORD_HASH`.

## 5. Access

- Hidden keyboard entry on public pages: **Alt + Shift + Z**.
- Direct private routes: `/control/` (and the discreet `/_control/` entry, which redirects there).
- The shortcut does not authenticate anyone; it only opens the login page. It is ignored while typing in an input, textarea, select or content-editable element.
- Admin pages are marked `noindex, nofollow` and are excluded from the sitemap and Pagefind.

## 6. Content workflow

1. Edit a lesson translation in **Lessons**.
2. Save it as a draft or publish the translation.
3. Publish the lesson itself.
4. If `VERCEL_DEPLOY_HOOK_URL` is configured, publishing triggers a rebuild. Otherwise, the next push/deployment applies it.
5. During the build, `scripts/materialize-lessons.mjs` copies the source content and applies only published database overrides. A translation appears publicly only when **both** the lesson and translation are published.
6. Tips, resources, settings and extra cheat-sheet sections are read from the database at build time with safe fallbacks to the source content.

The database is the durable source of administrative edits; deployment storage is never used for persistence.

## 7. Admin sections

| Section | Current capability |
|---|---|
| Overview | Real analytics metrics, content counts, recent activity |
| Analytics | Date filters, daily traffic, lessons, pages, languages, devices, browsers, acquisition, searches, exercise interactions, CSV export |
| Lessons | List/filter/paginate, create, edit metadata, FR/AR/EN MDX editor, publish/unpublish, archive/restore, duplicate, version history and restore |
| Exercises | Index of exercises parsed from lesson MDX with filters; editing is done in the owning lesson |
| Study Tips | Full CRUD for language-specific sections and list items |
| Cheat Sheet | CRUD for extra reference sections rendered as safe Markdown |
| Resources | Full CRUD for external links with FR/AR/EN text, attribution, order and activation |
| Content History | Snapshots of lesson/resource/setting changes with restore |
| Activity Log | Append-only administrative action log |
| Settings | Supported public settings and configuration-presence diagnostics |

## 8. Analytics and privacy

- First-party collection only; no third-party analytics SDK.
- No raw IP addresses, no full user-agent storage and no fingerprinting.
- Anonymous visitor/session identifiers are random cookies hashed with an HMAC before storage.
- Coarse device and browser categories only.
- Search terms are normalized and truncated; no form contents or identities are collected.
- Exercise events are labeled as **interactions**, not as proof that a student solved an exercise correctly.
- Analytics starts when the deployed site first receives visits. No historical data is invented.

## 9. Security

- Argon2id password hashes.
- Random session token in an HttpOnly cookie; only its HMAC is stored.
- `__Host-` cookies in production, `Secure`, `SameSite=Lax`.
- Session rotation on login, idle and absolute expiry, logout invalidation.
- CSRF token on every state-changing admin request.
- Same-origin / `Sec-Fetch-Site` validation.
- Login lockout after repeated failures, keyed by a hashed IP.
- Generic authentication errors.
- Zod validation on API input.
- Output escaping in Astro and the safe Markdown renderer.
- Admin and API responses are `no-store`; admin routes are `noindex`.
- No secrets in client bundles, API errors or activity logs.

## 10. Testing

```bash
npm test          # unit tests: Markdown escaping, analytics sanitizers
npm run test:admin # end-to-end auth/session/CSRF smoke test against a temporary DB
npm run build     # production build + Pagefind index
```

The smoke test starts a real Astro dev server with a temporary database, logs in through `/api/admin/login/`, checks cookie/session behavior, verifies a dashboard render, checks CSRF rejection/acceptance, exports analytics CSV, logs out and confirms the session is invalidated.

## 11. Vercel deployment

1. Push to the GitHub repository.
2. Vercel detects Astro and runs `npm run build`.
3. Add the production environment variables in Vercel.
4. Redeploy after changing environment variables.
5. Configure a deploy hook and set `VERCEL_DEPLOY_HOOK_URL` if publishing from the admin should rebuild the public site automatically.

Project settings used: Astro preset, `npm run build`, Node.js 22.x.

## 12. Known limitations

- A remote libSQL/Turso database and the admin environment variables must be configured before the control center can log in in production. Without them the admin fails closed.
- Exercise editing is done through the lesson MDX editor; there is not yet a separate form-based exercise field editor.
- The lesson editor provides source editing, not a rendered live MDX preview. The public page is the preview after publishing.
- Core cheat-sheet tables are template-managed; the admin manages extra cheat-sheet sections.
- Import/backup of full content as JSON is not implemented yet. Analytics CSV export and version restore are available.
- There is no student account system; progress remains browser-local as documented on the public site.
- The analytics dashboard is first-party and aggregate-oriented; it does not attempt cross-device student identification.
