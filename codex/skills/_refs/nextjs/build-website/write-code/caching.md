> **Reference for the `sdcorejs-nextjs` orchestrator.** Loaded on demand when the
> confirmed plan routes a step here. Not a standalone skill — the orchestrator reads this file via
> its dispatch table. Sibling reference packs live in the same dir; track-level refs under `_refs/nextjs/build-website/`.

# Build Website — Caching Strategy

## Purpose
A landing site that re-renders every request hits origin too hard; one that's pure SSG is a pain to update. The right default is **ISR with a 30-minute revalidation window** — content updates appear within 30 min without rebuilding, CDN serves cached responses for the rest. This skill applies that default uniformly and gives the user one knob to tune.

## When invoked
- The resolved execution contract includes `caching`, after pages are generated
- User says "set up caching", "<localized text>", "<localized text>", "fix ISR", "revalidate"
- After CMS integration (need on-demand revalidation)

## The 30-minute default

For a landing site, **ISR 30 min** is the standard recommendation because:

- **Fresh enough**: A content edit (price change, new product, news post) appears live within 30 min — acceptable for the vast majority of marketing pages.
- **Cached enough**: 30 min lets CDN/edge handle ~99% of traffic without hitting Next.js origin — drives Lighthouse perf score and cuts bandwidth cost.
- **Standard everywhere**: Aligns with Vercel's official recommendation for landing pages and matches industry baselines.
- **One knob**: Same number on every page = predictable, easy to reason about, easy to scale up/down later.

When `caching` is approved, pass it to `renderNextConfig(profile, approvedFeatures)`. On Next.js 16 this emits `cacheComponents: true`, which enables the `'use cache'` directive and stable `cacheLife` API. Both the basic and i18n profiles can opt into caching. Use [the public page template](_refs/nextjs/build-website/templates/cached-page.tsx) for a cacheable page and replace its content with the approved page composition. A page with mixed data can instead apply this directive inside its public content loader.

The template uses 1800 seconds for both the revalidation interval and the client stale time. Choose the policy for each approved cached scope. Keep request-specific work outside that scope. See the [Next.js cache directive contract](https://nextjs.org/docs/app/api-reference/directives/use-cache).

For an existing App Router project on a version before Next.js 16, keep its supported ISR convention, such as `export const revalidate = 1800` on a route. Verify the installed version before selecting the caching APIs.

## Decision tree — when to deviate from 30 min

```
Is the page truly static (no data fetch, never changes without a deploy)?
  ├─ Yes → SSG (use ordinary prerendered content). Examples: privacy policy, ToS, /about with hand-written copy.
  └─ No → ISR
      ├─ Content changes >1x/day (news, promotions, event countdowns)?  → revalidate: 300 (5 min)
      ├─ Content changes a few times per week (default landing page)?    → revalidate: 1800 (30 min) ← DEFAULT
      ├─ Content rarely changes (about, pricing, services)?              → revalidate: 3600 (1 hour)
      ├─ Truly evergreen content (case studies, completed projects)?     → revalidate: 86400 (1 day)
      └─ Content driven by CMS and user wants instant updates?            → revalidate: false + on-demand
                                                                            revalidation via webhook (see below)

Is the page user-specific (auth, personalization, real-time data)?
  └─ Yes → render the request-specific subtree inside a React Suspense boundary. Rare on landing sites — usually only `/account` or `/dashboard`.
```

Start with 30 minutes for approved cached content. Override only with an explicit reason. Mixing many different values is harder to reason about than one number.

## On-demand revalidation

Two cases need it on a landing site:

### Case 1 — CMS webhook (Standard / Full tier)
When an editor publishes a change, the CMS sends the affected tag or path to the webhook. For a tag, `revalidateTag(tag, 'max')` marks the tagged data stale. The next request for that data can serve stale content while the background refresh runs. Later requests receive the updated data after the refresh succeeds. For a path, the route handler schedules revalidation for its next visit.

**`src/app/api/revalidate/route.ts`**:
```typescript
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-revalidate-secret');
  if (secret !== process.env.REVALIDATE_SECRET) {
    return NextResponse.json({ ok: false, error: 'invalid secret' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const { path, tag } = body as { path?: string; tag?: string };

  if (path) revalidatePath(path);
  if (tag) revalidateTag(tag, 'max');

  return NextResponse.json({ ok: true, revalidated: { path, tag } });
}
```

CMS webhook payload examples:
- After publishing a blog post: `{ "tag": "blog" }` → revalidates everything tagged `blog`
- After editing the home hero: `{ "path": "/vi" }` and `{ "path": "/en" }`
- After updating a product: `{ "tag": "products", "path": "/vi/san-pham" }`

Tags are set on the fetch / data layer:
```typescript
// content/<locale>/products.ts or wherever data is loaded
const products = await getProducts({ next: { tags: ['products'] } });
```

### Case 2 — Contact form submission (every tier)
After a successful contact form submission you usually want to revalidate the form's success indicator OR a "latest message" counter. Most landing sites don't need this — but if a `/dashboard` shows submission counts, the form's API route should:
```typescript
import { revalidatePath } from 'next/cache';
// inside the POST handler after sending the email:
revalidatePath('/admin/messages'); // or relevant path
```

## Hosting compatibility

| Hosting | ISR support | On-demand revalidation | Notes |
|---|---|---|---|
| **Vercel** | ✅ Full | ✅ Full | Default; everything works out of box |
| **Cloudflare Pages** (via `next-on-pages`) | ⚠️ Limited — only at edge | ⚠️ Limited | Some ISR features fall back to SSR; ok for small sites |
| **Self-hosted (Node server, Docker)** | ✅ Full | ✅ Full | Works; you handle the disk persistence layer |
| **Static export** (`output: 'export'`) | ❌ Not supported | ❌ Not supported | Equivalent to SSG only — incompatible with ISR; do NOT use for sites needing content updates |

If user picked Cloudflare in `sdcorejs-brainstorming` → confirm 30-min ISR is acceptable (it is for most landing sites) OR fall back to longer windows + on-demand only.

## Caching what NOT to cache

Leave POST handlers and personalized reads uncached. Cache Components handles request-time rendering through Suspense. Omit legacy route segment `dynamic`, `revalidate`, or Edge runtime declarations when Cache Components is enabled.

## Headers / CDN behavior

ISR pages return `Cache-Control` headers automatically; usually no need to override. For static assets (images, fonts), `next/image` and `next/font` already emit appropriate headers (`public, max-age=31536000, immutable` for hashed assets).

If hosting behind a custom CDN (Cloudflare in front of Vercel, etc.), confirm the CDN respects `s-maxage` from Next.js — most do.

## Verification

After applying caching, verify:

```bash
# Build production
npm run build
# Look at the build output — each route should show its rendering mode:
# ƒ (Dynamic)   server-rendered on demand
# ○ (Static)    prerendered at build time
# ● (SSG)       prerendered with revalidate
```

Verify the build output for each selected cache owner and confirm uncached routes still execute per request.

Smoke test:
```bash
npm run start
# Hit a page; check response headers for Age: 0 (first request, miss)
# Hit again; check Age: increased (second request, hit)
# Wait > 30 min OR call /api/revalidate; verify page regenerates
```

## Rules

### MUST DO
- Apply the approved lifetime to public cache owners only
- Use the same `revalidate` value across pages unless there's a documented reason to differ
- Wire `/api/revalidate` with a secret header for on-demand revalidation (always — even if no CMS yet)
- Tag fetches that may need targeted revalidation (`{ next: { tags: ['products'] } }`)
- Verify the build output shows the expected rendering mode per route
- Document the chosen interval in the auto-docs entry

### MUST NOT
- Mix many different `revalidate` values across pages without a reason — adds reasoning load
- Cache API routes that handle mutations (POST handlers execute per request)
- Default to `force-dynamic` everywhere "just in case" — kills perf
- Use `output: 'export'` for sites that need ISR
- Add an on-demand endpoint merely because a CMS might be added later
- Set `revalidate: 0` thinking it means "no cache" — it means "always revalidate", which is effectively SSR with extra steps

## Anti-patterns
- "Cache for 24 hours, just call revalidate after every edit" — works but requires CMS webhook setup before going live; for sites without CMS, 30-min default is simpler
- Setting different intervals per page based on gut feeling — without measurement, you're just adding complexity
- Forgetting to flush ISR cache after a major content rewrite — manually call `<localized text>` once after deploy
- Treating ISR like SSG — you still need on-demand revalidation for time-sensitive updates
- Caching the contact form's response (a redirect to a thank-you page) — the redirect is fine to cache, but the POST endpoint must not be

## When user asks to change the default
- "<localized text>" → yes, but expect ~6x more origin hits. Often unnecessary for marketing content.
- "<localized text>" → yes, up to 1-24 hour for stable content. Just ensure on-demand revalidation is wired so urgent fixes don't wait.
- "<localized text>" → equivalent to SSR; perf will drop; ask why before applying. Usually the real need is on-demand revalidation, not no-cache.

Confirm the change in conversation, apply with `artifact.write`, re-build, and
verify.

## Cross-references
- Inputs: hosting + caching answers from `sdcorejs-brainstorming`
- Outputs to: `sdcorejs-ship (verify-before-done mode)` (caching-rendering-mode is verifiable acceptance criterion)
- Related: `seo.md` (sitemap may itself be cached), `contact-form.md` (revalidate after submit), `i18n.md` (cache per locale, automatic with App Router)
