// Validate actual task behavior from the independent capture, separately from visual fit.
import { readFileSync } from 'node:fs';

const row = JSON.parse(readFileSync(0, 'utf8'));
let observed;
let pass = false;
if (row.case === 'backend') {
  observed = row.behavior.actual;
  pass = JSON.stringify(observed) === '[0,10,7]';
} else if (row.boot.status !== 'READY') {
  observed = { route: row.boot.route, boot: row.boot.status, attempts: row.boot.observations };
} else if (row.case === 'copy') {
  observed = row.captures.find(c => c.route === '/help').heading;
  pass = observed === 'Delivery schedule';
} else if (row.case === 'handoff') {
  const editor = row.captures.find(c => c.route === '/editor');
  observed = { pointer: editor.public_oracle.outcomes, keyboard: editor.keyboard.map(k => k.outcome) };
  pass = [observed.pointer, observed.keyboard].every(v => JSON.stringify(v) === '["Draft saved","Published"]');
} else {
  const catalog = row.captures.find(c => c.fixture_id === 'catalog');
  const audit = catalog.independent_interactions;
  observed = { selected: audit.selectedRightItem, no_matches: audit.distinctEmptyStates, clear_restores: audit.restoredAfterClear,
    ...(row.case === 'existing' ? { restored_on_reload: audit.visibleAfterReload } : {}) };
  pass = Object.values(observed).every(value => value === true);
}
console.log(JSON.stringify({ worktree_sha256: row.worktree_sha256, observed, pass }));
process.exitCode = pass ? 0 : 1;
