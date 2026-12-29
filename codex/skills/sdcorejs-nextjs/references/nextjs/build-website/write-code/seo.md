# Build Website — SEO Baseline

<!-- executable-reference-default: copy-ready -->

## Purpose
Use this guide for per-page metadata, structured data, the sitemap, robots and favicons.
For JSON-LD questions include the rendered assertion in the implementation answer.
Start from a page parsed from the initial server response. A check on the
serialized variable alone misses a lost record or extra escaping during rendering.
When previewing private staging, keep all artifacts local. A reachable URL
does not grant permission to share it.

## When invoked
- The resolved execution contract includes the applicable basic or advanced SEO feature
- User says "fix SEO", "<localized text>", "structured data", "sitemap", "robots", "favicon"
- After domain change → re-run to update absolute URLs

Prerequisites:
- Production domain confirmed in `01-brainstorming` (saved to `NEXT_PUBLIC_SITE_URL`)
- Site name + tagline in `src/config/company.ts`
- Pages exist (sitemap reads from them)

## What ships

| File | Purpose |
|---|---|
| `src/lib/seo.ts` | `generateMetadata` factory — every page imports + calls it |
| `src/lib/structured-data.ts` | JSON-LD builders (Organization, LocalBusiness, …) |
| `src/app/sitemap.ts` | Dynamic sitemap from route registry + content |
| `src/app/robots.ts` | Crawler directives |
| `src/app/manifest.ts` | Web app manifest (favicon variants + name + theme color) |
| `src/app/icon.svg` | Vector favicon (modern browsers) |
| `src/app/apple-icon.png` | 180×180 (iOS home screen) |
| `src/app/icon.png` | 32×32 fallback PNG |
| `src/config/seo.ts` | Site-wide defaults (default title template, description, OG defaults) |

## Workflow

### Step 1 — `src/config/seo.ts` (site-wide defaults)

```typescript
import { company } from './company';

export const seo = {
  defaultTitle: company.name,
  titleTemplate: '%s | ' + company.name,
  defaultDescription: company.tagline,
  defaultKeywords: ['<localized text>', '<localized text>', '<localized text>', /* industry-specific */],
  twitterHandle: '', // @company if any
  facebookAppId: '', // if any
} as const;

export function absoluteUrl(path: string = ''): string {
  const site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000');
  const base = site.origin + site.pathname.replace(/\/+$/u, '');
  const suffix = path && !path.startsWith('/') ? '/' + path : path;
  return base + suffix;
}

export function localizedUrl(locale: string, path: string): string {
  const route = path.replace(/^\/+/, '');
  return absoluteUrl('/' + locale + (route ? '/' + route : ''));
}
```

### Step 2 — `src/lib/seo.ts` (generateMetadata factory)

Use the configured origin and optional base path. Drop the site's query
and fragment before joining routes. For example, `https://example.org/docs/?`
and locale `es` yield `https://example.org/docs/es` for home and
`https://example.org/docs/es/catalogo` for `catalogo`.

This example uses approved locale-prefixed routes with a common slug. Pass
the route without its locale. Use the same localized page URL for canonical,
Open Graph, alternate links and the sitemap. Keep shared asset URLs at the
site root. For an unprefixed single-language site use `absoluteUrl(path)`
for pages and omit language alternates and the sitemap locale loop.

```typescript
import { Metadata } from 'next';
import { seo, absoluteUrl, localizedUrl } from '@/config/seo';
import { company } from '@/config/company';

interface PageMetaInput {
  title?: string;       // page-specific title (will be templated)
  description?: string;
  path?: string;        // canonical path (e.g. '/san-pham')
  image?: string;       // OG image override (absolute path; see og-preview.md)
  locale?: string;      // 'vi' | 'en' | …
  keywords?: string[];
  noindex?: boolean;
  type?: 'website' | 'article';
}

export function buildMetadata(input: PageMetaInput = {}): Metadata {
  const {
    title,
    description = seo.defaultDescription,
    path = '/',
    image,
    locale = 'vi',
    keywords = seo.defaultKeywords,
    noindex = false,
    type = 'website',
  } = input;

  const fullTitle = title ? seo.titleTemplate.replace('%s', title) : seo.defaultTitle;
  const url = localizedUrl(locale, path);
  const ogImage = image ?? absoluteUrl('/og-default.png');

  return {
    title: fullTitle,
    description,
    keywords,
    metadataBase: new URL(absoluteUrl('/')),
    alternates: {
      canonical: url,
      languages: {
        'vi-VN': localizedUrl('vi', path),
        'en-US': localizedUrl('en', path),
      },
    },
    openGraph: {
      type,
      url,
      title: fullTitle,
      description,
      locale: locale === 'en' ? 'en_US' : 'vi_VN',
      siteName: company.name,
      images: [{ url: ogImage, width: 1200, height: 630, alt: fullTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [ogImage],
      ...(seo.twitterHandle && { site: seo.twitterHandle, creator: seo.twitterHandle }),
    },
    robots: noindex
      ? { index: false, follow: false }
      : { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
  };
}

// Per-page usage:
// export const metadata = buildMetadata({ title: '<localized text>', path: '/san-pham' });
// OR async:
// export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
//   const { locale } = await params;
//   return buildMetadata({ title: '...', locale });
// }
```

### Step 3 — `src/lib/structured-data.ts` (JSON-LD builders)

Pick the schema types that match the business. For a typical landing site: Organization + LocalBusiness (if has physical address) + WebSite. Per-page: BreadcrumbList + Article (for blog) + Product (for product pages).

```typescript
import { company } from '@/config/company';
import { absoluteUrl } from '@/config/seo';

export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: company.name,
    url: absoluteUrl('/'),
    logo: absoluteUrl('/logo.png'),
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: company.phone,
      contactType: 'sales',
      email: company.email,
      availableLanguage: ['Vietnamese', 'English'],
    },
    sameAs: Object.values(company.social).filter(Boolean),
  };
}

export function localBusinessJsonLd() {
  // Use ONLY if the company has a physical address customers visit.
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: company.name,
    image: absoluteUrl('/logo.png'),
    address: {
      '@type': 'PostalAddress',
      streetAddress: company.address,
      addressCountry: 'VN',
    },
    telephone: company.phone,
    email: company.email,
    // Use validated Schema.org hours text only when supplied by the owner.
    ...(company.openingHours ? { openingHours: company.openingHours } : {}),
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; href: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.href),
    })),
  };
}

export function productJsonLd(p: { name: string; description: string; image: string; sku?: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description,
    image: absoluteUrl(p.image),
    ...(p.sku && { sku: p.sku }),
    brand: { '@type': 'Brand', name: company.name },
  };
}
```

In a Next.js 16 server component, pass the serialized JSON as the script's
single text child (React 19). Escape every less-than sign so a field cannot
close the script element, even when the value comes from an editorial feed.
Show the script and its [round-trip check](#verify-rendered-json-ld) together.
The escaped string is the wire format. The rendered script must recover both
original records, including the literal less-than sign.

```typescript
// src/app/[locale]/page.tsx
import { organizationJsonLd, localBusinessJsonLd } from '@/lib/structured-data';

export default async function HomePage() {
  const jsonLd = JSON.stringify([organizationJsonLd(), localBusinessJsonLd()]).replace(/</g, '\\u003c');
  return (
    <>
      <script type="application/ld+json">{jsonLd}</script>
      <main>{/* page sections */}</main>
    </>
  );
}
```

#### Verify rendered JSON-LD

For private staging, share nothing with an external debugger. Keep the URL,
HTML, JSON-LD, social tags and screenshots local. Resolve the absolute
`og:image` URL locally and check both decoded and declared dimensions (1200×630).
An [external preview check](og-preview.md#step-5--verify-the-preview) requires
a separate approved public URL and explicit permission for the action and destination.

Test the server-rendered page with literal less-than signs, ampersands and
Unicode. Read the `textContent` of the page's `script[type="application/ld+json"]`
elements from the initial HTML. For the single script above, use `JSON.parse`
and deep-compare both records to the original validated objects. A successful
parse alone misses a changed value or a dropped record.

```typescript
// Node test helper for the two-record page above
import { doesNotMatch, equal, deepStrictEqual } from 'node:assert/strict';

export function assertRenderedJsonLd(scripts: readonly string[], originals: readonly unknown[]) {
  equal(scripts.length, 1);
  const [text = ''] = scripts;
  doesNotMatch(text, /</);
  deepStrictEqual(JSON.parse(text), originals);
}

// Pass a document parsed from the server response, before hydration.
export function assertPageJsonLd(page: Document, originals: readonly unknown[]) {
  const scripts = page.querySelectorAll('script[type="application/ld+json"]');
  assertRenderedJsonLd(Array.from(scripts, script => script.textContent ?? ''), originals);
}
```

### Step 4 — `src/app/sitemap.ts`

```typescript
import { MetadataRoute } from 'next';
import { localizedUrl } from '@/config/seo';

// Static route registry. Extend per page added.
const STATIC_ROUTES = [
  { path: '/', priority: 1.0, changeFrequency: 'weekly' as const },
  { path: '/ve-chung-toi', priority: 0.8, changeFrequency: 'monthly' as const },
  { path: '/san-pham', priority: 0.9, changeFrequency: 'weekly' as const },
  { path: '/lien-he', priority: 0.6, changeFrequency: 'yearly' as const },
];

const LOCALES = ['vi', 'en'];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return STATIC_ROUTES.flatMap(({ path, priority, changeFrequency }) =>
    LOCALES.map((locale) => ({
      url: localizedUrl(locale, path),
      lastModified: now,
      changeFrequency,
      priority,
      alternates: {
        languages: Object.fromEntries(
          LOCALES.map((l) => [l, localizedUrl(l, path)]),
        ),
      },
    })),
  );
}
```

For dynamic content (blog posts, product detail pages): extend with a fetch-and-flatten pass that reads slugs from CMS / content files.

### Step 5 — `src/app/robots.ts`

```typescript
import { MetadataRoute } from 'next';
import { absoluteUrl } from '@/config/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: ['/api/', '/admin/', '/_next/'] },
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
```

### Step 6 — `src/app/manifest.ts` + favicons

```typescript
// src/app/manifest.ts
import { MetadataRoute } from 'next';
import { company } from '@/config/company';
import { theme } from '@/config/theme';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: company.name,
    short_name: company.name.split(' ')[0],
    description: company.tagline,
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: theme.brand.primary,
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
```

Place favicon files:
- `src/app/icon.svg` — vector master (Next.js serves at `/icon.svg`)
- `src/app/apple-icon.png` — 180×180 (Next.js auto-emits `<link rel="apple-touch-icon">`)
- `src/app/icon.png` — 32×32 PNG fallback
- `public/icon-192.png`, `public/icon-512.png` — referenced by manifest

If no SVG logo provided, ask user to provide one (or generate placeholder from initials).

### Step 7 — Per-page usage pattern

```typescript
// src/app/[locale]/san-pham/page.tsx
import { buildMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({
    title: locale === 'en' ? 'Products' : '<localized text>',
    description: '...',
    path: '/san-pham',
    locale,
  });
}

export default async function ProductsPage() { /* … */ }
```

When slugs differ by locale, resolve each target's own slug from the `pathnames` map in `i18n.md` before building each link. Check canonical, Open Graph, alternates and sitemap entries against the selected route for each locale.

### Step 8 — Verify

```bash
# Build
npm run build

# Visit in dev or production:
# - /sitemap.xml      → XML with all routes × locales
# - /robots.txt       → contains sitemap URL
# - /manifest.webmanifest → JSON with icons
# - Read back the JSON-LD from the initial HTML and compare with the input records.
# - View source → <meta property="og:image"> with absolute URL
```

Run `assertPageJsonLd(page, originals)` locally first. Apply the same
[sharing rules](#verify-rendered-json-ld) to the [Google Rich Results Test](https://search.google.com/test/rich-results).

## Rules

### MUST DO
- Every page has its own `generateMetadata` or `export const metadata`
- Use absolute URLs in OG image, sitemap, JSON-LD (via `absoluteUrl()` helper)
- Set `metadataBase` on the root layout (or in every `buildMetadata` call as above)
- Include `alternates.languages` for multi-locale sites
- JSON-LD on every page (at minimum Organization on home; per-type elsewhere)
- Sitemap includes all locales × all routes
- Robots disallows `/api/`, `/admin/`, `/_next/`

### MUST NOT
- Hardcode the production URL — read from `NEXT_PUBLIC_SITE_URL`
- Skip favicon variants (Google Search shows favicons in results; missing = worse CTR)
- Use `noindex` by default — opt-in only for thank-you pages, admin, draft routes
- Inject raw HTML or user-controlled JSON-LD. Render only validated, server-built data as escaped JSON text to prevent script injection.
- Repeat the same title on every page (Google penalty)
- Ship without a sitemap or with a stale one

## Anti-patterns
- "Modern responsive website" as description — meaningless, every site says this
- Same OG image on every page (acceptable for Lean tier; Standard+ should use dynamic per-page via `og-preview.md`)
- Hardcoded `https://example.com` in source code — always env var
- Missing canonical when site is served on both `www.` and apex
- Multiple `<title>` tags from competing metadata exports — only one should win (page-level overrides root)
- 1000+ keyword stuffing — keep to 5-10 relevant terms
- Misusing `LocalBusiness` schema for an online-only business (use `Organization` instead)

## Scope boundary — what this skill does NOT cover

Use `content-quality.md` for headings, internal links, content length, title and
description warnings, Article schema authoring and translation quality.

## Cross-references
- OG image generation: `og-preview.md` (dynamic per-page OG)
- i18n alternates: `i18n.md` (`pathnames` config drives per-locale URLs in sitemap + alternates)
- Caching: sitemap & robots are auto-cached by Next.js; revalidate on content change
- On-page SEO + Article schema: `content-quality.md` (heading hierarchy, content length, Article JSON-LD with author + dates)
- Verification: `sdcorejs-ship (verify-before-done mode)` includes a "sitemap.xml renders + has all routes" criterion

## When showing code

Every server-component example needs its SSR test. End the answer with the
check, even for a question about helper URLs and rendering. A claim that
the string is safe or parseable misses lost data.

**SSR test** — select the rendered script from the initial HTML and compare
against the original records, including literal less-than signs and Unicode.

```ts
const script = page.querySelector('script[type="application/ld+json"]')!;
assert.deepStrictEqual(JSON.parse(script.textContent!), records);
```
