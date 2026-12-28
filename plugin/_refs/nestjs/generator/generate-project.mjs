#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContract, resolveProfile } from './lib/contract.mjs';
import { assertSafeOutputBoundary, assertWithin, prepareOutput } from './lib/fs-safety.mjs';
import { ensureNewTarget, resolveStack, writeSelection } from '../../shared/greenfield.mjs';
import { renderTree } from './lib/render.mjs';

const generatorRoot = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const options = { profile: null, output: null, outputRoot: null, force: false, readOnly: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--force') options.force = true;
    else if (arg === '--golden') options.golden = true;
    else if (arg === '--tenant-required') options.tenantRequired = true;
    else if (arg === '--pins') options.pins = JSON.parse(argv[++index]);
    else if (arg === '--read-only') options.readOnly = true;
    else if (arg === '--profile' || arg === '--auth-mode' || arg === '--output' || arg === '--output-root') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
      options[arg.slice(2).replace(/-([a-z])/gu, (_, letter) => letter.toUpperCase())] = value;
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!options.output) throw new Error('--output is required');
  return options;
}

export async function generateProject(rawOptions) {
  const contract = await loadContract();
  const resolvedProfile = resolveProfile(contract, rawOptions.profile, rawOptions.authMode, rawOptions.tenantRequired);
  const output = path.resolve(rawOptions.output);
  const outputRoot = path.resolve(rawOptions.outputRoot || path.dirname(output));
  assertWithin(outputRoot, output, 'output');
  await assertSafeOutputBoundary(outputRoot, output);
  ensureNewTarget(output);
  if (rawOptions.golden && rawOptions.pins) throw Error('Golden fixtures do not accept project pins');
  const selection = rawOptions.golden
    ? JSON.parse(await readFile(new URL('./golden.json', import.meta.url), 'utf8'))
    : await resolveStack('nestjs', { target: output, pins: rawOptions.pins });
  const { jose, ...runtime } = selection.dependencies;
  if (!jose) throw Error('Missing required OIDC verifier dependency');
  await prepareOutput(output);

  const values = {
    NODE_ENGINE: selection.engine,
    JOSE_VERSION: jose,
    OTHER_DEPENDENCIES: Object.entries(runtime).map(([name, version]) =>
      JSON.stringify(name) + ': ' + JSON.stringify(version)).join(',\n    '),
    DEV_DEPENDENCIES: JSON.stringify(selection.devDependencies, null, 2).replaceAll('\n', '\n  '),
    PROFILE: resolvedProfile.name,
    PACKAGE_NAME: `sdcorejs-golden-${resolvedProfile.name}`,
  };
  const flags = {
    ENTERPRISE: resolvedProfile.name === 'enterprise',
    SIMPLE: resolvedProfile.name === 'simple',
    MUTATIONS: !rawOptions.readOnly,
    READ_ONLY: rawOptions.readOnly,
  };

  const common = await renderTree({
    templateRoot: path.join(generatorRoot, 'templates', 'common'),
    outputRoot: output,
    values,
    flags,
  });
  const profile = await renderTree({
    templateRoot: path.join(generatorRoot, 'templates', resolvedProfile.name),
    outputRoot: output,
    values,
    flags,
  });
  if (!rawOptions.golden) writeSelection(output, selection);
  return {
    versions: selection.versions,
    profile: resolvedProfile.name,
    output,
    readOnly: rawOptions.readOnly,
    files: [...new Set([...common, ...profile, ...(rawOptions.golden ? [] : ['package-lock.json', 'selection.json'])])].sort(),
  };
}

if (import.meta.main) {
  generateProject(parseArgs(process.argv.slice(2)))
    .then((result) => process.stdout.write(`${JSON.stringify(result)}\n`))
    .catch((error) => {
      process.stderr.write(`${error.stack || error.message}\n`);
      process.exitCode = 1;
    });
}
