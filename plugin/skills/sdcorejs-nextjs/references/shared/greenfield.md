# New npm workspaces

Classify the exact application first. Existing source, a manifest, lockfile
or installation means brownfield. Preserve the application's package names,
imports, router, API, grants, layout and versions. Stop on ambiguity. Use
[Core discovery](../angular/core-version.md) for Angular. Never resolve new
versions as part of Review.

Choose a directory outside existing workspace roots and ancestor locks.
For an empty output (optionally containing only its own npm registry settings)
use the active npm CLI and Node. Turn off offline mode and point npm at the
approved registry. Never copy authentication settings into evidence.

- [Portal](../../../../_refs/angular/generator/init-portal.mjs) uses the standalone Core shell.
- [Site](../../../../_refs/nextjs/build-website/write-code/init-site.mjs) uses App Router.
- [Nest](../../../../_refs/nestjs/generator/generate-project.mjs) uses the selected profile.

Pass `--output <directory>` and optional `--pins '{"typescript":"<range>"}'`
with actual npm package names and semver constraints. No implicit downgrade of
a user constraint. The renderer uses [one resolver](../../../../_refs/shared/greenfield.mjs). It reads
fresh scoped registry metadata, filters deprecated releases, prereleases,
unsupported engines and incompatible adapters. It maximizes stable versions in
the order recorded in `selection.json`, starting with Core (Next itself on the
site), then the framework, runtime peers and developer tools. Peers constrain
both earlier and later choices. The first complete assignment wins. Archive
peers use the exact URL and version from the selected Core and archive.
The declared Node range is the intersection containing the current Node major.

Check `highest`, `versions`, `sources`, `pins` and the rejection examples.
Only the direct package selection is ranked. Strict npm resolution validates
the full tree including optional packages. It can reject a transitive conflict
after selection. Stop there, record the error and retry in a fresh directory
with a compatible constraint. Never bypass peer checks, select preview builds,
drop Core or claim latest from an offline cache. Golden fixtures are test inputs.
A candidate tarball belongs only in a separate compatibility experiment.

Require a real package-lock.json, clean npm ci, build and target behavior before
reporting compatibility. A generated shell has no production identity provider.
Use project-approved localized labels and providers when extending the starter.
