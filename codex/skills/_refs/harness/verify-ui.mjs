import { readFileSync } from 'node:fs';
import { isatty } from 'node:tty';
import { isDeepStrictEqual } from 'node:util';
import { evaluateImplementationCompletion } from './communication-economy.mjs';

const usage = 'Usage: sdcorejs-agent verify-ui [--current observer.json] < completion-input.json';

function readObject(file) {
  const record = JSON.parse(readFileSync(file, 'utf8'));
  if (record === null || typeof record !== 'object' || Array.isArray(record)) throw new TypeError();
  return record;
}

export function runUiVerification(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(usage);
    return 0;
  }
  const separateObserver = args.length === 2 && args[0] === '--current' && args[1] !== '';
  if ((args.length && !separateObserver) || isatty(0)) {
    console.error(usage);
    return 2;
  }
  try {
    const request = readObject(0);
    if (separateObserver) {
      if (Object.hasOwn(request, 'current') || Object.hasOwn(request, 'changedPaths')) {
        console.error('With --current, the observer file supplies the checkout, changed paths and captures.');
        return 2;
      }
      request.current = readObject(args[1]);
      const approved = request.current.validation_map ?? [];
      if (Object.hasOwn(request, 'validation_map') && !isDeepStrictEqual(request.validation_map, approved)) {
        console.error('With --current, the observer file supplies the approved validation map.');
        return 2;
      }
      request.validation_map = approved;
    }
    const receipt = evaluateImplementationCompletion({ requestedStatus: 'complete', ...request });
    console.log(JSON.stringify(receipt));
    return receipt.status === 'complete' ? 0 : 1;
  } catch {
    // JSON parser errors can quote private values from the input.
    console.error('Invalid UI completion input. Supply readable JSON objects for the request and any observer file.');
    return 2;
  }
}

if (import.meta.main) {
  process.exitCode = runUiVerification(process.argv.slice(2));
}
