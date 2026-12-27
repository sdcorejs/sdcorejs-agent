import { mkdirSync, writeFileSync } from 'node:fs';
import { reviewBlueprint } from '../../../shared/blueprint-adoption.mjs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { resolveStack, writeFiles, writeSelection } from '../../../shared/greenfield.mjs';

export async function initSite({ output, pins = {} }) {
  const target = resolve(output);
  const selection = await resolveStack('nextjs', { target, pins });
  writeFiles(target, {
    'package.json': {
      name: 'site', private: true, version: '0.0.0', engines: { node: selection.engine },
      scripts: { dev: 'next dev', build: 'next build', start: 'next start', lint: 'eslint src', typecheck: 'tsc --noEmit' },
      dependencies: selection.dependencies, devDependencies: selection.devDependencies,
    },
    'tsconfig.json': { compilerOptions: {
      allowJs: true, target: 'ES2022', lib: ['dom', 'dom.iterable', 'esnext'], strict: true, noEmit: true,
      skipLibCheck: true, esModuleInterop: true, module: 'esnext', moduleResolution: 'bundler',
      resolveJsonModule: true, isolatedModules: true, jsx: 'react-jsx', incremental: true,
      plugins: [{ name: 'next' }], paths: { '@/*': ['./src/*'] },
    }, include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts', '.next/dev/types/**/*.ts'], exclude: ['node_modules'] },
    'eslint.config.mjs': `import next from '@next/eslint-plugin-next';
import parser from '@typescript-eslint/parser';

export default [{
  files: ['**/*.{ts,tsx}'],
  languageOptions: { parser },
  plugins: { '@next/next': next },
  rules: { ...next.configs.recommended.rules, ...next.configs['core-web-vitals'].rules },
}];
`,
    'postcss.config.mjs': "export default { plugins: { '@tailwindcss/postcss': {} } };\n",
    'src/app/layout.tsx': `import type { ReactNode } from 'react';
import './globals.css';

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
`,
    'src/app/page.tsx': `export default function Home() {
  return <main className="mx-auto max-w-4xl px-6 py-16"><h1 className="text-3xl font-semibold">Home</h1></main>;
}
`,
    'src/app/globals.css': '@import "tailwindcss";\n',
    '.gitignore': 'node_modules/\n.next/\n*.tsbuildinfo\n.env*\n',
  });
  writeSelection(target, selection);
  return selection;
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { output: { type: 'string' }, pins: { type: 'string' } } });
  const selection = await initSite({ output: values.output, pins: JSON.parse(values.pins ?? '{}') });
  console.log(JSON.stringify(selection.versions));
}

/** A verified rule is still not permission to write. Require one exact path. */
export function generateApprovedPage(options, { writePath } = {}) {
  const review = reviewBlueprint(options);
  if (!review.blocking || review.conflict || review.rule?.check.kind !== 'next-page' || review.rule.target !== writePath) {
    throw Error('Missing scoped generation authority or existing route conflict');
  }
  const file = resolve(options.root, writePath);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, 'import Link from "next/link";\n\nexport default function Page() {\n  return <main><h1>' +
    review.rule.check.segment + '</h1><Link href="/">Home</Link></main>;\n}\n', { flag: 'wx' });
  return { path: writePath, decision: review.rule.id, source: review.binding.source };
}
