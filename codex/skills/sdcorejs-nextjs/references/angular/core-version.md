# Core UI package identity

- packageName: `@sdcorejs/angular`
- packageNameLegacy: `@sd-angular/core`

## Existing applications

Run `node _refs/angular/core-docs-fetch.mjs --cwd <app> --inspect` first.
Use only this local probe for identity. Skip `--list` until the manifest,
importer and installation agree and documentation discovery is in scope.
Read the
nearest app manifest, source imports, scoped registry configuration, Angular
major, resolved lock and installed metadata. Verify any user-level registry
overrides with the active package manager. Never print authentication settings.
Do not borrow a sibling's hoisted package, a range minimum or a registry tag as
proof. Report inconsistencies and missing evidence. For other lock formats verify
the importer and exact resolution with that package manager.

Treat `version`, `installedVersion` and `locked` as observations.
A null `generationVersion` means the evidence is incomplete or inconsistent.
If local and importer versions disagree, name the conflict and stop. Neither
version is a recommended target, including for a future install. Verify the
workspace, importer, active lock and owner-approved intent read-only. Recheck
after reconciliation. Never reinstall or rewrite the lock during review.

These names have independent release histories. Preserve the installed package,
version, import prefixes and Angular line. Never infer matching APIs, migrate a
project or run greenfield selection during Review. If both are declared, resolve
usage with the owner before generation.

**No Core UI package installed** and no target evidence means plain Angular.
Use the generic harness unless installation or migration is explicitly approved.

## Documentation evidence

Use `--cwd <app> --require-installed --exact-version --list` for exact discovery.
The shared catalog is indexed by version. A match alone cannot identify an
independent package. Report missing or mismatched docs. Inspect the actual
package exports and declarations with `--cwd <app> --installed-api <subpath> --print`
and run a focused behavior check in an isolated copy before consulting nearby
docs as suggestions. Record unresolved behavior. Never invent or rewrite an API.
Review uses local inspection only. Network discovery caches outside the project.

## New portal

See `_refs/angular/write-code/init-portal.md`. The shared resolver supplies the exact stable version at creation time. Golden inputs live under `generator/fixtures/` only.
