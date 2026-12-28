import { parseArgs } from 'node:util';
import { resolve, join } from 'node:path';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { selectPortalStack } from './table-contract.mjs';
import { ensureNewTarget, writeFiles, writeSelection } from '../../shared/greenfield.mjs';

export async function initPortal({ output, pins = {}, sampleTable = false, coreArchive, coreSha256 }) {
  const target = resolve(output);
  ensureNewTarget(target);
  const { selection, archive, integrity } = await selectPortalStack({ target, pins, sampleTable, coreArchive, coreSha256 });
  const template = name => readFileSync(new URL('../templates/portal/' + name + '.tpl', import.meta.url), 'utf8');
  const sample = sampleTable ? {
    'src/app/products.ts': template('products.ts').replace('__TABLE_SEARCH_KEY__', selection.tableContract.key),
    'src/app/products.html': template('products.html'),
  } : {};
  const render = name => template(name).replace(/\/\/ #sample([\s\S]*?)\/\/ #end/gu, sampleTable ? '$1' : '');
  writeFiles(target, {
    'package.json': {
      name: 'portal', private: true, version: '0.0.0', engines: { node: selection.engine },
      scripts: { start: 'ng serve', build: 'ng build --configuration production', 'build-dev': 'ng build --configuration development' },
      dependencies: selection.dependencies, devDependencies: selection.devDependencies,
    },
    'angular.json': {
      version: 1, cli: { analytics: false },
      projects: { portal: { projectType: 'application', root: '', sourceRoot: 'src', architect: {
        build: { builder: '@angular/build:application', options: {
          browser: 'src/main.ts', index: 'src/index.html', outputPath: 'dist/portal', tsConfig: 'tsconfig.json',
          styles: ['node_modules/@sdcorejs/angular/assets/scss/sd-core.scss', 'src/styles.scss'],
          stylePreprocessorOptions: { includePaths: ['node_modules'] },
          assets: [{ glob: '**/*', input: 'public' }],
        }, configurations: {
          production: { optimization: true, outputHashing: 'all', aot: true },
          development: { optimization: false, sourceMap: true },
        }, defaultConfiguration: 'production' },
        serve: { builder: '@angular/build:dev-server', options: { buildTarget: 'portal:build:development' } },
      } } },
    },
    'tsconfig.json': {
      compilerOptions: { strict: true, module: 'preserve', target: 'ES2022', isolatedModules: true, skipLibCheck: true,
        experimentalDecorators: true, types: [] },
      angularCompilerOptions: { strictTemplates: true, strictInjectionParameters: true }, files: ['src/main.ts'],
    },
    'src/main.ts': template('main.ts'),
    'src/app/app.component.ts': render('app.component.ts'),
    'src/app/app.routes.ts': render('app.routes.ts'),
    'src/app/configurations/layout.configuration.ts': template('layout.configuration.ts'),
    'src/index.html': '<!doctype html><html lang="en"><head><base href="/"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Portal</title></head><body><app-root></app-root></body></html>\n',
    'src/styles.scss': 'html, body, app-root { display: block; height: 100%; margin: 0; }\napp-products { display: block; height: 100%; }\n',
    'public/.gitkeep': '',
    '.gitignore': 'node_modules/\ndist/\n.angular/\n',
    ...sample,
  });
  copyFileSync(new URL('../assets/logo.png', import.meta.url), join(target, 'public/logo.png'));
  if (archive) writeFileSync(join(target, 'core-review.tgz'), archive, { flag: 'wx' });
  writeSelection(target, selection, integrity);
  return selection;
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { output: { type: 'string' }, pins: { type: 'string' }, 'sample-table': { type: 'boolean' },
    'core-archive': { type: 'string' }, 'core-sha256': { type: 'string' } } });
  const selection = await initPortal({ output: values.output, pins: JSON.parse(values.pins ?? '{}'), sampleTable: values['sample-table'],
    coreArchive: values['core-archive'], coreSha256: values['core-sha256'] });
  console.log(JSON.stringify(selection.versions));
}
