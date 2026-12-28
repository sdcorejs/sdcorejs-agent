# Initialize a Secure NestJS Project

Read `../pack-manifest.json`, `../profile-contract.json`, and
`../core-catalog.md` first. This pack creates project/runtime wiring only; the
admin, domain module, entity, and action packs remain separate manifest nodes.

## Required inputs

- target root;
- resolved profile (`simple` or `enterprise`);
- package name and database connection identifiers;
- explicit production origins and secret references.

Reject an unknown profile, missing target root, traversal, undeclared overwrite,
or incompatible Node/NestJS/core-package range before writing.

## Package and compiler baseline

Use the [shared resolver](../../shared/greenfield.md) via
`node _refs/nestjs/generator/generate-project.mjs --profile <profile> --output <empty-directory>`.
Pass `--pins` for approved version constraints. Pass `--tenant-required` for
isolated data even for a simple CRUD feature. This requires enterprise scope.
Resolve a conflicting explicit `simple` profile with the user before writing.
Never replace an existing project with this generator. The exact Core and its
backport peer archives come from current metadata. The explicit `--golden`
fixture is for deterministic repository tests only and does not resolve or
certify current releases.


## Typed startup configuration

Validate environment configuration at startup before creating the Nest
application or connecting to external systems. Production validation rejects:

- a missing database URL, signing/key source, or required Keycloak configuration;
- credentialed CORS with a wildcard origin;
- weak, example, or inline production secrets;
- a non-positive or unbounded body limit;
- automatic synchronization or schema creation.

Expose typed configuration to application code. Redact secret values and include
only key names in validation errors.

## HTTP bootstrap

Use an explicit origin allowlist. When `credentials: true`, reject `*` and
reflect only an exact configured origin. Set a bounded global body limit and
smaller route-specific byte/row limits for import and bulk actions.

Install authentication, request context, validation, and one global error filter.
The error response is `{ code, message, data? }`; production responses exclude
stack traces, SQL, driver errors, tokens, and secrets.

## Database lifecycle

Production startup must not run `CREATE SCHEMA` or any other schema DDL.
TypeORM synchronization is disabled. Versioned migrations create schemas, tables,
constraints, indexes, and rollback behavior. The application identity receives
only runtime privileges after migrations complete.

## Generated project shape

```text
src/
  app.module.ts
  main.ts
  config/env.ts
  auth/
  errors/
  database/migrations/
  modules/
test/
```

The generator owns literal templates under `../generator/templates/common/`.
This Markdown pack explains generalization; it must not duplicate a conflicting
implementation.

## Verification

Require both checks in plans and results. Run `npm ci`, build and tests in
the generated project, then verify the same output twice.

1. Verify the installed runtime with `node _refs/nestjs/generator/verify-installed.mjs <output>`.
2. Run the independent Blueprint check with `node <blueprint>/validation/nestjs-consumer/preflight.mjs <output>` from the pinned, trusted Blueprint checkout.

Record the two outcomes separately. If either check is missing or fails,
report acceptance as blocked. Also verify these behaviors.

- invalid production configuration fails before application startup;
- wildcard credentialed CORS is rejected;
- oversized global and bulk requests are rejected;
- production bootstrap contains no schema DDL;
- `nest build` succeeds with strict TypeScript.
