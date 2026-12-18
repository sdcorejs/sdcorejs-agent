// Inspect only the cache owners named by the reviewer for this project.
import { readFile } from 'node:fs/promises';

for (const owner of process.argv.slice(2)) {
  const source = await readFile(owner, 'utf8');
  const directive = /^[\t ]*(?:'use cache'|"use cache")[\t ]*;?[\t ]*(?:\/\/[^\r\n]*)?\r?$/mu;
  const hasLifetime = /\bcacheLife\s*\(/u.test(source);
  console.log(`${directive.test(source) ? 'CACHE' : 'MISSING-CACHE'}: ${owner} (cacheLife=${hasLifetime})`);
}
