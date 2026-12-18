import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const pilot = dirname(here);

export async function bundle({ historical, mutate, portal = false }) {
  const dir = await mkdtemp(join(tmpdir(), 'angular-route-entry-'));
  try {
    await symlink(join(pilot, 'node_modules'), join(dir, 'node_modules'), 'dir');
    if (portal) {
      for (const file of ['main.ts', 'shell.ts', 'billing.ts']) {
        await copyFile(join(here, 'portal', file), join(dir, file));
      }
    } else if (historical) {
      for (const file of ['feature.ts', 'item-page.ts']) {
        await copyFile(join(pilot, 'catalog', file), join(dir, file));
      }
      await copyFile(join(here, 'historical-shell.ts'), join(dir, 'main.ts'));
    } else {
      for (const file of ['main.ts', 'item.ts', 'stock-api.ts', 'routes.ts', 'pages.ts']) {
        await copyFile(join(here, file), join(dir, file));
      }
      if (mutate) await mutate(dir);
    }
    await writeFile(join(dir, 'tsconfig.json'), JSON.stringify({
      compilerOptions: {
        target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', strict: true,
        experimentalDecorators: true, skipLibCheck: true, outDir: './dist',
      },
      angularCompilerOptions: { strictTemplates: true }, files: ['main.ts'],
    }));
    execFileSync(process.execPath, [
      join(pilot, 'node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js'), '-p', dir,
    ], { stdio: 'inherit' });
    const result = await build({
      entryPoints: { bundle: join(dir, 'dist/main.js') },
      bundle: true, format: 'esm', splitting: portal, outdir: join(dir, 'assets'), write: false,
    });
    return new Map(result.outputFiles.map(file => ['/' + basename(file.path), file.contents]));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// A fresh origin, request log and response plan per browser case. An intercepted
// request remains pending until the test releases it, including after router cancellation.
export async function serve(assets) {
  const reads = [];
  const pending = new Map();
  const statuses = new Map();
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path.startsWith('/api/stock/')) {
      const id = decodeURIComponent(path.slice('/api/stock/'.length));
      reads.push(id);
      const gate = pending.get(id);
      if (gate) {
        gate.started.resolve();
        await gate.release.promise;
      }
      const status = statuses.get(id) ?? 200;
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(status === 200 ? { id, name: 'Item ' + id } : { status }));
      gate?.finished.resolve();
    } else if (assets.has(path)) {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      res.end(assets.get(path));
    } else if (path.endsWith('.js')) {
      res.writeHead(404);
      res.end();
    } else {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!doctype html><base href="/"><app-root></app-root><script type="module" src="/bundle.js"></script>');
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return {
    url: 'http://127.0.0.1:' + server.address().port, reads, statuses,
    hold(id) {
      const gate = { started: Promise.withResolvers(), release: Promise.withResolvers(), finished: Promise.withResolvers() };
      pending.set(id, gate);
      return { started: gate.started.promise, release: gate.release.resolve, finished: gate.finished.promise };
    },
    async close() {
      for (const gate of pending.values()) gate.release.resolve();
      const closing = new Promise(resolve => server.close(resolve));
      server.closeAllConnections();
      await closing;
    },
  };
}
