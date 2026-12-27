# Generated project evidence for sdcorejs-agent #161, #160, #162 and #163

[Implementation](https://github.com/sdcorejs/sdcorejs-agent/commit/f380a4f0302c5d2ec5dca03545b3cf6ae1eba271) · [Draft PR #164](https://github.com/sdcorejs/sdcorejs-agent/pull/164) · [Direct HEAD jobs](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52072978307) · [Repository CI](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52072978303)

This snapshot contains only generated evidence for `f380a4f0302c5d2ec5dca03545b3cf6ae1eba271`. It is independent of the implementation branch. All fixture data is synthetic.

## Commands and results

- [Windows suites](windows-tests.json), [new automated cases](contract-tests.txt), [identity and registry](identity.json), [independent audit scope](audit-identity.json), [handoff checks](checks.json) and [CI summary](ci-results.json).
- The direct jobs ran on ubuntu-24.04, x64, Node 24.19.0 and npm 10.9.2. Set npm_execpath to the active npm-cli.js. Run `node scripts/verify-project-output.mjs <profile> <fresh-absolute-root> <absolute-blueprint-checkout>` from the Agent root. The profiles are angular, nextjs, simple and enterprise. See [the source](https://github.com/sdcorejs/sdcorejs-agent/blob/f380a4f0302c5d2ec5dca03545b3cf6ae1eba271/scripts/verify-project-output.mjs) for exact flags and step order.
- Use Blueprint [b78ae149](https://github.com/sdcorejs/sdcorejs-blueprint/commit/b78ae149071b4f0581f4323bc76bc20dd791fa2c). Install its independent checker with `npm --prefix <bp>/validation/nestjs-consumer ci --ignore-scripts --include=optional`. [Additional preflights and adoption checks](blueprint-26/receipt.json) ran with [6f57a67f](https://github.com/sdcorejs/sdcorejs-blueprint/commit/6f57a67f4a9ed0b9477f52a814c79bb3d86c3b23).
- Selection files record ranking, direct pins, highest stable versions, rejection examples, Node constraints and backport URLs. The installer used the original lock. Receipt files retain its SHA-256. An upstream contact notice may be represented by a deprecation flag in the evidence copy. No version, integrity or source URL is changed. [Isolated strict-peer probe](angular/strict-peer-probe.json) records why builder 22.3.2 was excluded with npm 10.9.2.
- Test counts for generated NestJS applications use in-memory repositories and fixture identities. No live identity provider, physical device, independent field application, model provider, PostgreSQL isolation or production readiness is certified.
- [Project decision](nextjs/applied.json), [untrusted decision](nextjs/rejected.json), [bootstrap](nextjs/bootstrap.json) and [bounded edit with rollback](nextjs/brownfield.json). The approved owner is a fixture. Only the catalog requirement is adopted. Thirteen groups remain uncovered. The Pages Router fixture is synthetic.

| Profile | Command exits | Selection | Install evidence | Further checks |
|---|---|---|---|---|
| enterprise | [receipt](enterprise/receipt.json) | [versions](enterprise/selection.json) | [manifest](enterprise/package.json) · [lock](enterprise/package-lock.json) | [instances](enterprise/runtime.json) · [preflight](enterprise/preflight.json) · [Windows](enterprise/windows.json) |
| nextjs | [receipt](nextjs/receipt.json) | [versions](nextjs/selection.json) | [manifest](nextjs/package.json) · [lock](nextjs/package-lock.json) | [captures](nextjs/ui) |
| simple | [receipt](simple/receipt.json) | [versions](simple/selection.json) | [manifest](simple/package.json) · [lock](simple/package-lock.json) | [instances](simple/runtime.json) · [preflight](simple/preflight.json) · [Windows](simple/windows.json) |
| angular | [receipt](angular/receipt.json) | [versions](angular/selection.json) | [manifest](angular/package.json) · [lock](angular/package-lock.json) | [captures](angular/ui) |

## Interpretation

The four output jobs succeeded at the exact implementation SHA. Repository CI used the same Git tree on a PR test merge. Eight jobs passed, including Skills and E2E and the three release preview platforms. The [site audit](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52072978303/job/161011811029) failed. The same four high-severity entries reproduce on the original site lock at ca6c7c0c. The PR has no site changes. No CI thresholds were changed.

[First failing test runs](red-tests.json) precede each implementation. The passing suites cover all four changes. SkillEvaluator Tier 1 groups passed for five skills. The environment health check was incomplete as detailed in the audit record. Draft review only. The independent brownfield application in #163 AC3 remains unverified.

## Unreleased Core trial

The Windows trial used the [tarball from Core #239](https://github.com/sdcorejs/sdcorejs-angular/issues/239#issuecomment-8114597162) as a local archive named `candidate.tgz` outside the sample. Verify its 7,388,921 bytes and SHA-256 `1e83a74ed2e2611e75be5c7babc17653a24d1f6c8f8be3fdf75c30889e60888c` before running the commands in the [trial receipt](candidate-239/candidate.json). Its lock integrity matches the archive. [Trial manifest](candidate-239/package.json) and [trial lock](candidate-239/package-lock.json) are separate from the released Angular product.

- With the source unchanged, version 22.3.16 installed, then production compilation failed twice with TS2353. Its installed declaration accepts `filter.search`, where 22.3.14 uses `filter.quickSearch`.
- In a second fresh copy only, rename that property in `src/app/products.ts` and rerun the production build and unchanged browser script. See [the probe](candidate-239/probe.json). The candidate images show that adapted copy. The released host and the probe both await localization. No standalone library fix, automated migration or npm release is implied.

## Browser states

Chromium 161.0.8219.4. Desktop 1280×720 and emulated Pixel 7 at 412×839. Each DOM receipt includes the accessible snapshot and current focus. Keyboard activation uses Enter. The released Angular host waits for localization before rendering. Home and catalog in Next.js use the production build.

| Surface | State | Desktop | Emulated Pixel 7 |
|---|---|---|---|
| angular | 01-direct | [PNG](angular/ui/desktop-01-direct.png) · [DOM](angular/ui/desktop-01-direct.json) | [PNG](angular/ui/Pixel-7-01-direct.png) · [DOM](angular/ui/Pixel-7-01-direct.json) |
| angular | 02-focus | [PNG](angular/ui/desktop-02-focus.png) · [DOM](angular/ui/desktop-02-focus.json) | [PNG](angular/ui/Pixel-7-02-focus.png) · [DOM](angular/ui/Pixel-7-02-focus.json) |
| angular | 03-next | [PNG](angular/ui/desktop-03-next.png) · [DOM](angular/ui/desktop-03-next.json) | [PNG](angular/ui/Pixel-7-03-next.png) · [DOM](angular/ui/Pixel-7-03-next.json) |
| angular | 04-previous | [PNG](angular/ui/desktop-04-previous.png) · [DOM](angular/ui/desktop-04-previous.json) | [PNG](angular/ui/Pixel-7-04-previous.png) · [DOM](angular/ui/Pixel-7-04-previous.json) |
| angular | 05-filter | [PNG](angular/ui/desktop-05-filter.png) · [DOM](angular/ui/desktop-05-filter.json) | [PNG](angular/ui/Pixel-7-05-filter.png) · [DOM](angular/ui/Pixel-7-05-filter.json) |
| angular | 06-ascending | [PNG](angular/ui/desktop-06-ascending.png) · [DOM](angular/ui/desktop-06-ascending.json) | [PNG](angular/ui/Pixel-7-06-ascending.png) · [DOM](angular/ui/Pixel-7-06-ascending.json) |
| angular | 07-descending | [PNG](angular/ui/desktop-07-descending.png) · [DOM](angular/ui/desktop-07-descending.json) | [PNG](angular/ui/Pixel-7-07-descending.png) · [DOM](angular/ui/Pixel-7-07-descending.json) |
| angular | 08-combined | [PNG](angular/ui/desktop-08-combined.png) · [DOM](angular/ui/desktop-08-combined.json) | [PNG](angular/ui/Pixel-7-08-combined.png) · [DOM](angular/ui/Pixel-7-08-combined.json) |
| angular | 09-detail | [PNG](angular/ui/desktop-09-detail.png) · [DOM](angular/ui/desktop-09-detail.json) | [PNG](angular/ui/Pixel-7-09-detail.png) · [DOM](angular/ui/Pixel-7-09-detail.json) |
| angular | 10-back | [PNG](angular/ui/desktop-10-back.png) · [DOM](angular/ui/desktop-10-back.json) | [PNG](angular/ui/Pixel-7-10-back.png) · [DOM](angular/ui/Pixel-7-10-back.json) |
| nextjs | catalog | [PNG](nextjs/ui/desktop-catalog.png) · [DOM](nextjs/ui/desktop-catalog.json) | [PNG](nextjs/ui/Pixel-7-catalog.png) · [DOM](nextjs/ui/Pixel-7-catalog.json) |
| nextjs | focus | [PNG](nextjs/ui/desktop-focus.png) · [DOM](nextjs/ui/desktop-focus.json) | [PNG](nextjs/ui/Pixel-7-focus.png) · [DOM](nextjs/ui/Pixel-7-focus.json) |
| nextjs | home | [PNG](nextjs/ui/desktop-home.png) · [DOM](nextjs/ui/desktop-home.json) | [PNG](nextjs/ui/Pixel-7-home.png) · [DOM](nextjs/ui/Pixel-7-home.json) |
| adapted trial | 01-direct | [PNG](candidate-239/ui/desktop-01-direct.png) · [DOM](candidate-239/ui/desktop-01-direct.json) | [PNG](candidate-239/ui/Pixel-7-01-direct.png) · [DOM](candidate-239/ui/Pixel-7-01-direct.json) |
| adapted trial | 02-focus | [PNG](candidate-239/ui/desktop-02-focus.png) · [DOM](candidate-239/ui/desktop-02-focus.json) | [PNG](candidate-239/ui/Pixel-7-02-focus.png) · [DOM](candidate-239/ui/Pixel-7-02-focus.json) |
| adapted trial | 03-next | [PNG](candidate-239/ui/desktop-03-next.png) · [DOM](candidate-239/ui/desktop-03-next.json) | [PNG](candidate-239/ui/Pixel-7-03-next.png) · [DOM](candidate-239/ui/Pixel-7-03-next.json) |
| adapted trial | 04-previous | [PNG](candidate-239/ui/desktop-04-previous.png) · [DOM](candidate-239/ui/desktop-04-previous.json) | [PNG](candidate-239/ui/Pixel-7-04-previous.png) · [DOM](candidate-239/ui/Pixel-7-04-previous.json) |
| adapted trial | 05-filter | [PNG](candidate-239/ui/desktop-05-filter.png) · [DOM](candidate-239/ui/desktop-05-filter.json) | [PNG](candidate-239/ui/Pixel-7-05-filter.png) · [DOM](candidate-239/ui/Pixel-7-05-filter.json) |
| adapted trial | 06-ascending | [PNG](candidate-239/ui/desktop-06-ascending.png) · [DOM](candidate-239/ui/desktop-06-ascending.json) | [PNG](candidate-239/ui/Pixel-7-06-ascending.png) · [DOM](candidate-239/ui/Pixel-7-06-ascending.json) |
| adapted trial | 07-descending | [PNG](candidate-239/ui/desktop-07-descending.png) · [DOM](candidate-239/ui/desktop-07-descending.json) | [PNG](candidate-239/ui/Pixel-7-07-descending.png) · [DOM](candidate-239/ui/Pixel-7-07-descending.json) |
| adapted trial | 08-combined | [PNG](candidate-239/ui/desktop-08-combined.png) · [DOM](candidate-239/ui/desktop-08-combined.json) | [PNG](candidate-239/ui/Pixel-7-08-combined.png) · [DOM](candidate-239/ui/Pixel-7-08-combined.json) |
| adapted trial | 09-detail | [PNG](candidate-239/ui/desktop-09-detail.png) · [DOM](candidate-239/ui/desktop-09-detail.json) | [PNG](candidate-239/ui/Pixel-7-09-detail.png) · [DOM](candidate-239/ui/Pixel-7-09-detail.json) |
| adapted trial | 10-back | [PNG](candidate-239/ui/desktop-10-back.png) · [DOM](candidate-239/ui/desktop-10-back.json) | [PNG](candidate-239/ui/Pixel-7-10-back.png) · [DOM](candidate-239/ui/Pixel-7-10-back.json) |

[SHA-256 manifest](SHA256SUMS) covers the archived files. For rollback, revert the dependent implementation commits in reverse order, regenerate the mirrors and run the same checks. Discard new test directories without touching existing customer workspaces.
