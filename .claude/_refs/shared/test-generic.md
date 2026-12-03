# Generic Test Reference

> Stack-neutral fallback for plain framework applications and unknown projects.

## Contents

- [Boundary](#boundary)
- [Runner discovery](#runner-discovery)
- [Test design](#test-design)
- [Output](#output)

## Boundary

Use this ref for `plain-angular`, `plain-nestjs`, `plain-nextjs`, React, and
`general`. Do not enforce Core UI components, SDCoreJS providers, route shapes,
database libraries, locale policy, folder layout, or build-website behavior.

## Runner discovery

The existing runner is authoritative:

| Ecosystem | Signals to inspect |
|---|---|
| Node | `package.json`, lockfile, workspace config, runner config, CI |
| Python | `pyproject.toml`, `pytest.ini`, `tox.ini`, requirements, CI |
| Java | `pom.xml`, `build.gradle*`, wrapper files, CI |
| .NET | `*.sln`, `*.csproj`, `global.json`, CI |
| Go | `go.mod`, `Makefile`, CI |
| Rust | `Cargo.toml`, workspace configuration, CI |

Reuse the discovered command, cwd, helpers, factories, fixtures, cleanup, and
reporter. Do not invent a package manager or translate every project into npm.

## Test design

Choose the smallest layer that can expose the identified defect using the
[risk matrix](test-scope-and-coverage.md#risk-matrix). A run of an existing
unit case can reuse its established command and assertion.

Follow nearby naming, imports, lifecycle, and assertion style. Prefer observable
behavior over implementation details. Add retry, idempotency, performance, or
external-effect cases only when required or risk-justified. Preserve project
thresholds if they exist; never create a universal threshold.

## Output

For a direct local unit run, report the observed result with the redacted
command, cwd, owner, revision, exit code and fingerprints under the
[standalone v2 contract](test-context.md#standalone-local-unit-run).
For governed work, retain the original approved coverage matrix, v2
`test_context`, independent `test_status`, append-oriented `test_evidence`,
cleanup outcome, blockers and artifact classification.
