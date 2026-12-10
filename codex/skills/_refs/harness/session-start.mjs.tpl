#!/usr/bin/env node

import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, '..');
const bootstrapPath = path.join(pluginRoot, 'skills', 'sdcorejs-using-skills', 'SKILL.md');
// The injected bootstrap has no base directory, so its ../../_refs/ paths become
// absolute paths under the real plugin root.
const refsRoot = `${(await realpath(pluginRoot).catch(() => pluginRoot)).replaceAll('\\', '/')}/_refs/`;
const bootstrapContent = await readFile(bootstrapPath, 'utf8').then(
  (text) => text.replaceAll('../../_refs/', refsRoot),
  () => 'Error reading sdcorejs-using-skills skill'
);

const additionalContext = [
  '<EXTREMELY_IMPORTANT>',
  'You have the sdcorejs SDLC skill pack.',
  'Before editing production code, trace callers and tests. Keep and rerun existing tests. Reuse compatible behavior in the narrowest owner.',
  'Keep a proportional review baseline for small code changes: naming/routes, effective protection, screen patterns, hardcoded assumptions, data completeness and proving tests. Project AGENTS bootstrap is opt-in; review never writes instructions.',
  '',
  "**Below is the full content of your 'sdcorejs-using-skills' bootstrap - how to find and dispatch sdcorejs skills. For all other skills, use the 'Skill' tool:**",
  '',
  bootstrapContent,
  '</EXTREMELY_IMPORTANT>',
].join('\n');

let output;
if (process.env.CURSOR_PLUGIN_ROOT) {
  output = { additional_context: additionalContext };
} else if (process.env.CLAUDE_PLUGIN_ROOT && !process.env.COPILOT_CLI) {
  output = {
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext,
    },
  };
} else {
  output = { additionalContext };
}

process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
