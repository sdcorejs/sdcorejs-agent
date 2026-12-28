# Install SDCoreJS Agent

The public npm package installs 25 skills and their shared references on explicit
request. Run from the target project's root for project scope. Use a supported
Node.js version (^22.22.3, ^24.15.0 or >=26.0.0). The examples pin version 1.2.1.

When upgrading a design project, keep your existing evidence and regenerate
the comparison with the new library. Ask the user to confirm their choice
before exporting the handoff again. If you tested a pre-release package
without a selection, regenerate its references with `packageRefs` as well.
Each reference now includes `source_editable_artifact_hash` for the HTML.

| Agent | Project scope | User scope |
| --- | --- | --- |
| Codex | `.agents/skills/` | `~/.agents/skills/` |
| Claude Code | `.claude/skills/` | `~/.claude/skills/` |
| OpenCode | `.opencode/skills/` | `~/.opencode/skills/` |

The user paths are relative to your local home directory. Project scope is
relative to the current directory. Trust the project according to your agent's
rules, restart the agent, and ask it to use `sdcorejs-explore` to summarize the
repository and its verification commands without editing files.

## Checking a Claude marketplace installation

Run these commands from the shell for an existing marketplace installation:

```sh
claude plugin list --json
claude plugin marketplace update sdcorejs
claude plugin update sdcorejs-agent@sdcorejs
```

Restart Claude Code and check the installed version again. The original Git
source tag `1.1.2` declares `0.8.0` in the marketplace and plugin manifests.
To run that exact release independently of the marketplace cache, download the
[Claude ZIP for 1.1.2](https://github.com/sdcorejs/sdcorejs-agent/releases/download/1.1.2/sdcorejs-agent-claude-1.1.2.zip)
and run `claude --plugin-dir <extracted-folder>`.

## Automatic coding guidance

The Claude plugin adds the compact Simplify rule to the initial session context,
including resumed sessions. With native skills, hosts that send descriptions to
the model expose that same rule before tool selection. A managed project
`AGENTS.md` also carries the decision directly. Read-only questions keep their
ordinary workflow. For a smoke test, ask for a small feature without naming a
skill and inspect the reads and diff for a compatible implementation used by an
existing caller.

Install the OpenCode target to load the before-code guide on the first coding
request. Project scope installs in `.opencode/skills`. User scope uses
`~/.opencode/skills`. OpenCode merges the installer-owned native configuration
with project rules, including existing top-level JSONC.

```sh
npx sdcorejs-agent@1.2.1 install --agent opencode --scope project
```

The installer takes an unused `opencode.json` or `opencode.jsonc` in that
`.opencode` directory and records its name for uninstall. If both names are in
use, the existing-config option is to install the Codex target and add
`.agents/skills/_refs/simplify/before-writing-code.md` to the project's own
`instructions` array. Use `~/.agents/skills/_refs/simplify/before-writing-code.md`
for that fallback with user scope. Preserve the other instruction entries.
[OpenCode instruction loading](https://opencode.ai/docs/rules/)

## Linux, macOS and WSL

```sh
npx sdcorejs-agent@1.2.1 list
npx sdcorejs-agent@1.2.1 install --agent codex --scope project --dry-run
npx sdcorejs-agent@1.2.1 install --agent codex --scope project
npx sdcorejs-agent@1.2.1 uninstall --agent codex --scope project
```

## PowerShell and Command Prompt

```bat
npx.cmd sdcorejs-agent@1.2.1 install --agent claude-code --scope user --dry-run
npx.cmd sdcorejs-agent@1.2.1 install --agent claude-code --scope user
npx.cmd sdcorejs-agent@1.2.1 uninstall --agent claude-code --scope user
```

## Collisions, updates and recovery

The installer prints the destination, skills, shared references and receipt.
A repeated install of the same package checks that the managed directories
are intact. Existing skills, `_refs` or links at a managed path block installation.
Use a different scope or back up and move the colliding directories before
retrying. Uninstall requires the original package version and verifies file
contents before moving anything. Back up edits before reconciling a modified
installation. For an upgrade, uninstall the original version and install the
new one. To roll back, repeat those steps in reverse.

If an interrupted command leaves a lock and a sibling staging directory, stop
other installer processes and back up both the destination and staging data
before moving files manually. Remove the stale lock only after recovery.
The installer leaves unrelated skills and project instruction files in place.

## Other adoption paths

- Claude Code can also load the separate Claude ZIP as a plugin, with its
  session hook, or use the repository marketplace. See the
  [plugin guide](PLUGIN_SUBMISSION.md).
- Codex and the ChatGPT desktop app can test the OpenAI ZIP through a local
  marketplace. Public ChatGPT directory distribution uses OpenAI review.
- Cursor documents `.cursor/skills` and `~/.cursor/skills`. GitHub Copilot CLI
  documents `.github/skills` and `~/.copilot/skills`. Gemini CLI documents
  `.gemini/skills` and `~/.gemini/skills`. Each also documents shared
  `.agents/skills` locations. These paths were researched. This release does
  not claim installer or live activation support for those hosts.

[OpenAI skills paths](https://developers.openai.com/api/reference/cli) ·
[Claude Code skills](https://code.claude.com/docs/en/skills) ·
[Cursor skills](https://cursor.com/docs/skills) ·
[Copilot CLI skills](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills) ·
[Gemini CLI skills](https://geminicli.com/docs/cli/skills/)

## Versioned plugin archives

GitHub Releases provides separate OpenAI and Claude Code ZIPs, with SHA-256
checksums. See [local testing and directory submission](PLUGIN_SUBMISSION.md)
for the OpenAI artifact. The OpenAI directory listing requires a verified
developer identity and OpenAI review.

## Existing project instructions

For existing projects, Explore can propose a bounded `AGENTS.md` block that
records SDCoreJS use and offers installation when skills are missing. It can
also propose consolidating shared `CLAUDE.md` instructions into same-scope
`AGENTS.md`, preserving human rules and Claude-specific settings. Installation
and instruction-file writes require their own scoped authorization.

For reproducible adoption, pin a reviewed commit or an available published tag.
See [adoption and compatibility](ADOPTION.md) and
[troubleshooting](TROUBLESHOOTING.md).
