# SDCoreJS Agent

The Agentic Development Life Cycle (ADLC) links requirements, approved work,
behavioral checks, handoff and reviewed feedback.

The npm package `sdcorejs-agent` contains 25 portable engineering skills,
shared references and local helpers from
[SDCoreJS](https://github.com/sdcorejs/sdcorejs-agent). The version in the
package manifest comes directly from its Git tag. `release-source.json` records
the source commit, input hash and whether this is a local preview.

## Install and activate

Run from your project root with a supported Node.js version. Replace `VERSION` with the reviewed package version:

```sh
npx sdcorejs-agent@VERSION install --agent codex --scope project --dry-run
npx sdcorejs-agent@VERSION install --agent codex --scope project
```

Use `npx.cmd` on Windows, `--agent opencode` for OpenCode with automatic
before-code instructions, `--agent claude-code` for Claude Code, or
`--scope user` for personal installation. To remove the pack, run
`uninstall` in place of `install` with the same version, agent and scope.
The CLI refuses collisions and preserves locally edited files. An npm dependency
install alone downloads assets and runs no agent setup hooks.
See the [installation guide](https://github.com/sdcorejs/sdcorejs-agent/blob/main/docs/INSTALLATION.md).
Restart the host, then confirm activation in a fresh session:

```text
Use sdcorejs-explore to summarize this repository and its verification commands.
Stay read-only and report anything you cannot verify.
```

The companion OpenAI ZIP has a root `plugin.json` for skills-only plugin
installation/submission. Public ChatGPT/Codex listing requires OpenAI scans,
publisher verification and review; possessing a ZIP is not directory approval.
See the [release guide](https://github.com/sdcorejs/sdcorejs-agent/blob/main/docs/RELEASE_PROCESS.md).

For direct implementation sessions, `sdcorejs-agent verify-ui --current observer.json < review.json` checks the review against the checkout and browser measurements saved by the observer. A trusted host can also pipe the combined `completion-input.json` to `sdcorejs-agent verify-ui`. Exit `0` means the requested completion cleared the check, `1` means delivery remains partial, and `2` indicates invalid command input. The input contract is in `skills/_refs/harness/communication-economy.md` under **Implementation completion**.

For material UI work, load `sdcorejs-agent review-ui --guide` into the implementation session once before editing. Skill-only hosts can read `skills/_refs/shared/ui-implementation-brief.md`. At the first runnable change, connect the host's browser, existing implementation session and focused tests to `sdcorejs-agent review-ui`. The JSON Lines protocol is documented under **Early UI review** in `skills/_refs/harness/communication-economy.md`. Interactive agents follow the same procedure using their own browser and editor.

## Capabilities and license

Your host supplies the model, tools and permissions. Local helpers require Node;
some optional workflows also need Python, a browser, Git or project tools.
Missing capabilities are reported rather than treated as successful checks.
Maintainer authoring packs, evaluation runtimes and credentials are not bundled.

MIT; preserve LICENSE and the third-party license/provenance files under
`skills/_refs`. Updates never authorize overwriting user-authored instructions.
