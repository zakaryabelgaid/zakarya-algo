# Zakarya Algo · زكرياء ألغو

A free static revision website for C algorithms, in **French (default)**, **Arabic (RTL)** and **English**.

**Tagline:** Apprendre et réviser l'algorithmique en C. · تعلّم وراجع الخوارزميات بلغة C. · Learn and revise C algorithms.

## Stack

- [Astro 5](https://astro.build/) with `@astrojs/vercel`; public pages are prerendered and the private admin runs on demand
- MDX content collections, plus database-backed admin overrides materialized before the build
- Plain CSS with logical properties (one stylesheet for LTR and RTL)
- Shiki code highlighting (light + dark themes; code stays LTR on Arabic pages)
- [Pagefind](https://pagefind.app/) static search
- Self-hosted fonts via `@fontsource`: Inter, Noto Sans Arabic, JetBrains Mono
- Private control center with Argon2id authentication, server-side sessions, CSRF protection, libSQL persistence and privacy-first analytics
- Deployable on GitHub + Vercel

See [docs/ADMIN.md](docs/ADMIN.md) for the control-center architecture, security model, setup and known limitations.

## Requirements

- Node.js **20 or newer**
- npm

## Run locally

```bash
npm install
npm run dev
```

Astro prints the local URL (usually <http://localhost:4321>). The root URL redirects to `/fr/`, `/ar/` or `/en/` depending on the browser language (or the last language chosen).

To run the private control center locally:

```bash
copy .env.example .env.local
npm run db:migrate
npm run db:seed
npm run admin:hash   # paste the hash into ADMIN_PASSWORD_HASH
npm run dev
```

Open `/control/` (or press **Alt + Shift + Z** on a public page). Fill the admin variables in `.env.local` first; never commit that file.

> Search only works after a production build, because Pagefind creates its index during `npm run build`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Astro dev server |
| `npm run build` | Materialize published content, build with Astro, then index `.vercel/output/static` with Pagefind |
| `npm run preview` | Preview the built site |
| `npm run db:migrate` | Apply SQL migrations |
| `npm run db:seed` | Import the existing lessons and translations |
| `npm run admin:hash` | Generate an Argon2id admin password hash locally |
| `npm test` | Unit tests |
| `npm run test:admin` | End-to-end admin auth/session/CSRF smoke test |

## Project structure

```text
zakarya-algo/
├─ astro.config.mjs
├─ package.json
├─ vercel.json
├─ README.md
├─ .env.example
├─ db/migrations/                  # admin database schema
├─ docs/ADMIN.md                   # control-center guide
├─ scripts/                        # build, migrations, seed, password hash
├─ public/
│  ├─ favicon.svg
│  ├─ og-image.png
│  └─ robots.txt
└─ src/
   ├─ config/site.ts              # site name, teacher email, GitHub URL
   ├─ i18n/
   │  ├─ ui.ts                    # UI strings: FR, AR, EN
   │  └─ utils.ts                 # language detection and localized paths
   ├─ content.config.ts           # lessons collection schema
   ├─ content/lessons/
   │  ├─ fr/ ... ar/ ... en/ ...
   ├─ components/
   ├─ layouts/                    # public + AdminLayout / AdminAuth
   ├─ lib/
   │  ├─ admin/                   # auth, sessions, CSRF, CRUD services
   │  ├─ analytics/               # collection, sanitizers, queries
   │  ├─ db/client.ts             # libSQL connection
   │  └─ markdown/simple.ts       # safe Markdown for admin content
   ├─ middleware.ts               # protects /control/*
   ├─ pages/
   │  ├─ index.astro              # language redirect + plain links
   │  ├─ fr/ ar/ en/              # thin locale routes
   │  ├─ control/                 # private admin UI
   │  └─ api/                     # admin + public analytics endpoints
   ├─ scripts/                    # browser-side admin/analytics scripts
   ├─ styles/                     # global.css + admin.css
   └─ templates/                  # shared public page templates
```

## Deploy to GitHub + Vercel

1. Create a GitHub repository and push the project:

   ```bash
   git init
   git add .
   git commit -m "Zakarya Algo"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/zakarya-algo.git
   git push -u origin main
   ```

2. Go to [vercel.com](https://vercel.com), click **Add New → Project**, and import the GitHub repository.
3. Vercel detects the **Astro** preset. Keep the preset defaults and use:
   - **Build command:** `npm run build`
   - **Install command:** `npm install`
   - The `@astrojs/vercel` adapter writes the deployment to `.vercel/output`.
4. Add the production environment variables from `.env.example` (database and admin secrets) in **Project Settings → Environment Variables**. See [docs/ADMIN.md](docs/ADMIN.md).
5. Click **Deploy**. Every `git push` to the connected branch redeploys automatically.
6. Optional: add a custom domain in **Project Settings → Domains**.

The included `vercel.json` enables clean URLs, trailing slashes, security headers and long-term caching for Astro assets. A discreet `/_control/` entry redirects to the private login at `/control/`.

The configured public URL is `https://zakarya-algo.vercel.app` and the GitHub repository is
`https://github.com/zakaryabelgaid/zakarya-algo`. The Vercel project is named `zakarya-algo`.
If you rename either project, update:
- `site` in `astro.config.mjs` (used by the sitemap and canonical URLs)
- `url` and `github` in `src/config/site.ts`

## Add a lesson

Lessons are content files, not hand-written routes.

1. Copy an existing set, for example:
   - `src/content/lessons/fr/14-complexite.mdx`
   - `src/content/lessons/ar/14-complexite.mdx`
   - `src/content/lessons/en/14-complexite.mdx`
2. Rename all three files (for example `15-mon-sujet.mdx`) and edit the frontmatter in each:
   ```yaml
   ---
   slug: mon-sujet        # same in all languages
   order: 15             # position in the curriculum
   year: 2               # 1 or 2
   semester: null        # 1, 2, or null for year 2
   title: "Mon sujet"    # translated
   description: "..."   # translated, used for SEO
   minutes: 30
   ---
   ```
3. Translate the text in the Arabic and English files. **Keep code blocks, trace tables and exercise solutions identical in all three files**; code comments are in English so they work for every language.
4. The new lesson appears automatically in the home page cards, the sidebar, previous/next navigation, sitemap and search index after the next build.

### Lesson content format

The lessons are MDX. Each exercise uses the `Exercise` component with named slots:

````mdx
<Exercise n="1" level="easy" type="write">
  <div slot="statement">Exercise statement…</div>
  <div slot="hint">Hint…</div>
  <div slot="solution">
    ```c
    // solution
    ```
  </div>
  <div slot="explanation">Short explanation…</div>
</Exercise>
````

Levels: `easy`, `medium`, `hard`. Types: `write`, `predict`, `bug`.

Use the `Callout` component for notes:

```mdx
<Callout type="tip">…</Callout>
<Callout type="trap">…</Callout>
```

Available types: `note`, `tip`, `warning`, `trap`.

## Change the teacher email

Edit **one** file: `src/config/site.ts`.

```ts
export const site = {
  // ...
  email: "zakarya.belgaid@gmail.com",
};
```

The email is used by the **Ask me** button (navbar and floating button) and the footer copy-email button.

## Search

`npm run build` runs `scripts/build.mjs`:

```text
materialize published admin overrides
→ astro build
→ pagefind --site .vercel/output/static
```

Pagefind indexes only the main lesson/page content (marked with `data-pagefind-body`) and ignores the navbar, sidebar and footer. Search works in French, Arabic and English because the site declares the page language on `<html lang>`.

## Progress

Exercise checkboxes are saved in `localStorage` under `bs:progress:v1`, for example:

```json
{ "variables": ["e1", "e3"] }
```

Progress bars appear in the sidebar, on the home cards and on each lesson. The footer has a **Reset my progress** button.

Other storage keys:

- `bs:theme` — light/dark theme
- `bs:lang` — last chosen language (`fr`, `ar` or `en`)

## Private control center

The owner-only admin is available at `/control/` or through the hidden **Alt + Shift + Z** shortcut. It includes authentication, analytics, lesson/resource/tip/cheat-sheet management, version history and activity logging.

Full setup, security notes and current limitations: **[docs/ADMIN.md](docs/ADMIN.md)**.

## License / credits

Content and code for the students of the C algorithms course.
