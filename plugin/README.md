# SDCoreJS Agent for Claude Code

The Agentic Development Life Cycle (ADLC) links requirements, approved work,
behavioral checks, handoff and reviewed feedback.

This plugin bundles 25 engineering skills for planning, implementation, testing
and review. In a repository checkout, run `claude --plugin-dir ./plugin`.
For a release archive, extract it and run `claude --plugin-dir <extracted-folder>`.
At session start the bundled hook introduces the pack.
Ask Claude Code to use `sdcorejs-explore` for a read-only repository summary.
The shared references travel with the skills. Optional local helpers may
require Node.js or project tooling. See the [installation guide](https://github.com/sdcorejs/sdcorejs-agent/blob/main/docs/INSTALLATION.md).

Read [release notes](./CHANGELOG.md) for changes in this copy. Report a problem with the affected skill and plugin version in [GitHub Issues](https://github.com/sdcorejs/sdcorejs-agent/issues).

The [quality results](https://github.com/sdcorejs/sdcorejs-agent#measured-skill-quality) identify the tested revision, model scores and known limitations.
