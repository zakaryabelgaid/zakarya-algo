# Belgaid Study · بلقايد ستادي

A free static revision website for C algorithms, in **French (default)**, **Arabic (RTL)** and **English**.

**Tagline:** Apprendre et réviser l'algorithmique en C. · تعلّم وراجع الخوارزميات بلغة C. · Learn and revise C algorithms.

## Stack

- [Astro 5](https://astro.build/) (static output) with MDX content collections
- Plain CSS with logical properties (one stylesheet for LTR and RTL)
- Shiki code highlighting (light + dark themes; code stays LTR on Arabic pages)
- [Pagefind](https://pagefind.app/) static search
- Self-hosted fonts via `@fontsource`: Inter, Noto Sans Arabic, JetBrains Mono
- Deployable on GitHub + Vercel

## Requirements

- Node.js **20 or newer**
- npm

## Run locally

```bash
npm install
npm run dev
```

Astro prints the local URL (usually <http://localhost:4321>). The root URL redirects to `/fr/`, `/ar/` or `/en/` depending on the browser language (or the last language chosen).

> Search only works after a production build, because Pagefind creates its index during `npm run build`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Astro dev server |
| `npm run build` | Build the static site with Astro, then index it with Pagefind |
| `npm run preview` | Preview the built site |

## Project structure

```text
belgaid-study/
├─ astro.config.mjs
├─ package.json
├─ vercel.json
├─ README.md
├─ public/
│  ├─ favicon.svg
│  └─ og-image.png
└─ src/
   ├─ config/site.ts              # site name, teacher email, GitHub URL
   ├─ i18n/
   │  ├─ ui.ts                    # all UI strings, French + Arabic
   │  └─ utils.ts                 # language detection, translations, localized paths
   ├─ content.config.ts           # lessons collection schema (Astro 5 Content Layer)
   ├─ content/lessons/
   │  ├─ fr/01-variables.mdx ... 14-complexite.mdx
   │  ├─ ar/01-variables.mdx ... 14-complexite.mdx
   │  └─ en/01-variables.mdx ... 14-complexite.mdx
   ├─ components/
   ├─ layouts/
   ├─ pages/
   │  ├─ index.astro              # language redirect + two plain links
   │  └─ [lang]/
   │     ├─ index.astro
   │     ├─ lessons/[slug].astro
   │     ├─ tips.astro
   │     └─ cheatsheet.astro
   └─ styles/global.css
```

## Deploy to GitHub + Vercel

1. Create a GitHub repository and push the project:

   ```bash
   git init
   git add .
   git commit -m "Belgaid Study"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/belgaid-study.git
   git push -u origin main
   ```

2. Go to [vercel.com](https://vercel.com), click **Add New → Project**, and import the GitHub repository.
3. Vercel detects the **Astro** preset automatically. Keep:
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
   - **Install command:** `npm install`
4. Click **Deploy**. Every `git push` to the connected branch redeploys the site automatically.
5. Optional: add a custom domain in **Project Settings → Domains**.

The included `vercel.json` enables clean URLs, trailing slashes, security headers and long-term caching for Astro assets.

The configured public URL is `https://belgaidstudy.vercel.app` and the GitHub repository is
`https://github.com/zakaryabelgaid/belgaid_study`. The Vercel project is named `belgaid_study`;
Vercel removes the underscore in the generated `vercel.app` hostname. If you rename either project, update:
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

`npm run build` runs:

```bash
astro build && pagefind --site dist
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

## License / credits

Content and code for the students of the C algorithms course. Fait avec ❤ pour mes étudiants.
