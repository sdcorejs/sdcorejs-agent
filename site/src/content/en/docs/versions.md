---
slug: versions
title: Versions and evidence
description: Identify your installed version, look up each skill’s source and check the available test evidence.
---

## Which version do these docs cover?

The install examples use **1.1.6**. There are 25 public skills. Each skill page links to its canonical file at commit `fc63cf00b5b72125fb2a54a2256caeede8903954`. Internal authoring tools are excluded from the catalog.

## Check your installation

- **npm** — Compare the installer version with the [npm package](https://www.npmjs.com/package/sdcorejs-agent). The public package is assembled from a tag. The root Node workspace is for maintainers.
- **Claude Code** — Run `claude plugin list --json`. If it still shows `0.8.0`, follow the [marketplace cache instructions](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/docs/INSTALLATION.md#checking-a-claude-marketplace-installation). The historical 1.1.2 source tag declared 0.8.0, while its released ZIP reported 1.1.2.
- **Attached repositories** — Compare the recorded project commit with the tag or revision you approved. For ZIPs, checksums and release notes, see [GitHub Releases](https://github.com/sdcorejs/sdcorejs-agent/releases).

## Which evidence layers are available?

The repository provides deterministic contract tests, Full E2E for a prepared environment and a format for live-agent evidence. These are validation capabilities; the docs do not claim that every layer ran on your machine or host.

- A passing validator/offline fixture proves the case that ran, not current provider/model compatibility.
- A screenshot proves a capture at that time, not keyboard or screen-reader behavior.
- Agent-host support needs transcripts/tool versions and attestation from the current session.
- Model identifiers, pricing and provider API behavior need current verification when they are part of your scope.

The site makes no quantitative claims about token/cost savings, speed or success rate. Recipes are illustrative examples, not verified execution demos.

## Primary sources

- [README & installation](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/README.md)
- [AGENTS.md & routing/scope](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/AGENTS.md)
- [System registry & artifact roots](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/_refs/shared/system-registry.json)
- [AI-agent engines/capability manifest](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/_refs/ai-agent/manifest.json)
- [Validation posture](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/VALIDATION.md)
- [Real-agent evidence format](https://github.com/sdcorejs/sdcorejs-agent/blob/be80059ddf6a09cbe177967283723ec9684e2f55/docs/REAL_AGENT_VALIDATION.md)

## When updating the docs

Select an explicit revision, read canonical source and check commands/paths before editing prose. Update inventory and references together, run build/link checks, then inspect responsive and keyboard behavior. Do not change source-link hashes without reviewing content against the new version.
