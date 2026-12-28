// Redirect exactly one import in this child process. The native test runs
// separately without this hook. Use module URLs on every host, including NTFS.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as adapter from './cleanup-workspace-native-adapter.mjs';

const engine = new URL('../../../_refs/cleanup/cleanup-engine.mjs', import.meta.url).href;
const replacement = new URL('./cleanup-workspace-native-adapter.mjs', import.meta.url).href;
let intercepted = false;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === engine && specifier === './native-file-operation.mjs') {
      intercepted = true;
      return { url: replacement, shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { runCleanupCli } = await import('../../../_refs/cleanup/cli.mjs');
hooks.deregister();
assert.equal(intercepted, true, 'Never dispatch a fixture through the native writer');
const receipt = await runCleanupCli(['workspace-apply', '--root', process.argv[2], '--input', process.argv[3]]);
assert.equal(adapter.calls, 1);
process.stdout.write(JSON.stringify(receipt));
