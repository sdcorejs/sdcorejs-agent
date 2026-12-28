---
slug: quickstart
title: Install and run a first check
description: Choose an installation path, keep the references with the skills and check activation in a fresh agent session.
section: Get started
numbered: true
installStep: 2
next:
  - /docs/workflows/
  - /docs/recipes/feature/
  - /docs/troubleshooting/
---

## Pick your agent

Claude Code has a plugin. Codex and OpenCode have a native npm installer. Cursor and GitHub Copilot can use an attached repository. For versioned ZIPs, user-wide installs or removal, see the [installation guide](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/docs/INSTALLATION.md).

## Install the skills

Keep `_refs` with the skills. Merge the project guidance you need with your existing `AGENTS.md`, `CLAUDE.md` or rules. For OpenCode, use `--agent opencode` with the npm installer. On Windows use `npx.cmd`. [Commands for each agent](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/README.md#install).

## Check in a new session

Restart the agent, open your project and run this read-only prompt before asking it to write code.

```text
Use sdcorejs-explore to summarize this repository and its verification commands.
Stay read-only and report anything you cannot verify.
```

> [!NOTE]
> An instruction file on disk does not establish that the host loaded it. Check the response in the new session.

- The agent uses Explore in read-only mode.
- It cites sources in the repository.
- It distinguishes commands it found from commands it ran.
