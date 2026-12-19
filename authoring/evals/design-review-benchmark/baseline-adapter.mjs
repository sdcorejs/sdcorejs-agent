// Baseline adapter (architecture PC-010): runs the review detectors as they
// existed at commit 35917d36. It reads each needed file with `git show` into a
// fresh os.tmpdir() folder and imports it from there. A detector that did not
// exist at that commit counts as not detected.
//
// Generate the recorded baseline once, from a full clone:
//   node authoring/evals/design-review-benchmark/baseline-adapter.mjs --write
// CI never runs this file; the benchmark test only checks its hash.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { BENCHMARK_DIR, CASES_DIR, corpusSha256, fileSha256, loadCorpus, runBenchmark } from './run.mjs';

export const BASELINE_COMMIT = '35917d36';
export const BASELINE_FILE = path.join(BENCHMARK_DIR, `baseline-${BASELINE_COMMIT}.json`);
const REPO = fileURLToPath(new URL('../../../', import.meta.url));

// Files whose presence decides each capability at the baseline commit.
const DESIGN_FILES = Object.freeze([
  '_refs/design/visual-library/render-template.mjs',
  '_refs/design/visual-library/tokens.mjs',
  '_refs/design/visual-library/charts.mjs',
]);
const CRAFT_FILE = '_refs/shared/visual-craft.mjs';

function gitShow(commit, file) {
  try {
    return execFileSync('git', ['show', `${commit}:${file}`], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

/**
 * Detectors at `commit`, in the interface of run.mjs. At 35917d36 the visual
 * library has no design.json validator, theme tokens, chart renderer or
 * template renderer, so design.json cases get no detector. Craft scoring exists
 * as `scoreCraft` on the fallback scale, without surface profiles or capture
 * provenance.
 */
export async function loadBaselineDetectors({ commit = BASELINE_COMMIT } = {}) {
  const library = gitShow(commit, '_refs/design/visual-library/library.mjs');
  const designPresent = DESIGN_FILES.map((file) => gitShow(commit, file) !== null);
  if (designPresent.some(Boolean) || /export function validateDesign\b/.test(library ?? '')) {
    throw new Error(`design.json detectors exist at ${commit}; this adapter only covers ${BASELINE_COMMIT}`);
  }
  const source = gitShow(commit, CRAFT_FILE);
  if (source === null) return { id: `baseline-${commit}`, design: null, craft: null, notes: { craft: 'absent' } };
  if (/^\s*import\b/m.test(source)) throw new Error(`${CRAFT_FILE} at ${commit} has imports; extract them too`);
  const dir = mkdtempSync(path.join(os.tmpdir(), `sdcorejs-review-baseline-${commit}-`));
  let craft;
  try {
    const file = path.join(dir, 'visual-craft.mjs');
    writeFileSync(file, source);
    craft = await import(pathToFileURL(file).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (typeof craft.scoreCraftEvidence === 'function') {
    throw new Error(`scoreCraftEvidence exists at ${commit}; this adapter only covers ${BASELINE_COMMIT}`);
  }
  return {
    id: `baseline-${commit}`,
    design: null,
    craft: {
      // No surface profile, theme scale or provenance check existed: every record set is scored.
      score: ({ records }) => ({ status: 'verified', issues: craft.scoreCraft(records, { scale: craft.CRAFT_SCALE_FALLBACK }).issues }),
    },
    notes: {
      design: `absent: ${DESIGN_FILES.join(', ')} and validateDesign do not exist`,
      craft: 'scoreCraft on CRAFT_SCALE_FALLBACK; no surface profiles, theme scale or capture provenance',
    },
  };
}

/** Runs the baseline and returns the record that baseline-35917d36.json stores. */
export async function buildBaselineRecord() {
  const detectors = await loadBaselineDetectors();
  const commit = execFileSync('git', ['rev-parse', `${BASELINE_COMMIT}^{commit}`], { cwd: REPO, encoding: 'utf8' }).trim();
  return {
    schema_version: 1,
    commit,
    corpus_sha256: corpusSha256(CASES_DIR),
    adapter_sha256: fileSha256(fileURLToPath(import.meta.url)),
    runner_sha256: fileSha256(path.join(BENCHMARK_DIR, 'run.mjs')),
    detectors: detectors.notes,
    results: runBenchmark(loadCorpus(CASES_DIR), detectors),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const record = await buildBaselineRecord();
  if (process.argv.includes('--write')) writeFileSync(BASELINE_FILE, `${JSON.stringify(record, null, 2)}\n`);
  console.log(JSON.stringify(record.results.classes, null, 2));
}
