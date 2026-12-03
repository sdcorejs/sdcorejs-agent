import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('Product task pilot preserves provider history, actual G0 evidence and cumulative funding', () => {
  const suite = fileURLToPath(new URL('../../authoring/evals/product-routing/test_pilot.py', import.meta.url));
  const candidates = process.platform === 'win32'
    ? [['py', '-3'], ['python'], ['python3']]
    : [['python3'], ['python']];
  const version = 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)';
  const interpreter = candidates.find(([command, ...args]) =>
    spawnSync(command, [...args, '-c', version], { windowsHide: true }).status === 0);
  assert.ok(interpreter, 'Python 3.10 or newer is required for the offline task pilot');
  const [command, ...args] = interpreter;
  execFileSync(command, [...args, '-X', 'utf8', '-B', suite, '-v'], { stdio: 'inherit', windowsHide: true });
});
