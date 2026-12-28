import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

TOOLS = Path(__file__).resolve().parents[3] / '_refs' / 'cleanup'

class ToolsTest(unittest.TestCase):
    def run_tool(self, name, *args):
        p = subprocess.run([sys.executable, '-I', '-S', '-B', str(TOOLS/name), *map(str,args)], capture_output=True, text=True)
        self.assertEqual(p.returncode,0,p.stderr)
        if '--out' in args:
            return json.loads(Path(args[args.index('--out')+1]).read_text(encoding='utf-8'))
        return json.loads(p.stdout)

    def test_inventory_size_and_outer_modules(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); nm=root/'app'/'node_modules'; (nm/'a'/'node_modules').mkdir(parents=True)
            (nm/'a'/'x').write_bytes(b'a'*123)
            (nm/'a'/'node_modules'/'y').write_bytes(b'b'*456)
            data=self.run_tool('storage_inventory.py','--root',root)
            self.assertEqual(data['logical_bytes'],579)
            self.assertEqual(len(data['candidates']),1)
            self.assertEqual(data['candidates'][0]['kind'],'node_modules')
            self.assertEqual(data['candidates'][0]['logical_bytes'],579)
            self.assertEqual(data['status'],'complete')

    def test_exclusion_and_explicit_partial_coverage(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); (root/'keep').mkdir(); (root/'keep'/'x').write_bytes(b'x'*900)
            (root/'a').write_bytes(b'123')
            data=self.run_tool('storage_inventory.py','--root',root,'--exclude',root/'keep')
            self.assertEqual(data['logical_bytes'],3)
            self.assertEqual(data['status'],'partial')
            self.assertTrue(data['excluded'])
            self.assertTrue((root/'keep'/'x').exists())

    def test_partial_candidate_cannot_look_like_empty_complete_cache(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)/'npm-cache'; root.mkdir(); (root/'payload').write_bytes(b'x'*100)
            data=self.run_tool('storage_inventory.py','--root',root,'--max-seconds','0.0000001')
            self.assertEqual(data['candidates'][0].get('coverage'),'partial')

    def test_no_tiny_file_cap_and_budget_is_partial(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            for i in range(5005): (root/str(i)).write_bytes(b'x')
            data=self.run_tool('storage_inventory.py','--root',root)
            self.assertEqual(data['files'],5005)
            self.assertEqual(data['logical_bytes'],5005)
            self.assertEqual(data['status'],'complete')
            data=self.run_tool('storage_inventory.py','--root',root,'--max-seconds','0.0000001')
            self.assertTrue(data['budget_exhausted'])
            self.assertEqual(data['status'],'partial')

    def test_cache_candidate_is_exact_not_parent_and_hardlink_is_logical(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); (root/'.angular'/'cache').mkdir(parents=True)
            (root/'.angular'/'cache'/'a').write_bytes(b'x'*20)
            (root/'.angular'/'fixture.txt').write_bytes(b'y'*7)
            os.link(root/'.angular'/'cache'/'a',root/'hardlink')
            data=self.run_tool('storage_inventory.py','--root',root)
            self.assertEqual(data['logical_bytes'],47)
            self.assertEqual(data['candidates'][0]['kind'],'.angular/cache')
            self.assertEqual(data['candidates'][0]['logical_bytes'],20)
            self.assertIn('hardlinks',data['measurement'])

    def test_modules_visible_inside_package_cache_without_nested_double_count(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)/'npm-cache'; nested=root/'_npx'/'id'/'node_modules'/'a'/'node_modules'
            nested.mkdir(parents=True); (nested/'x').write_bytes(b'x'*50)
            data=self.run_tool('storage_inventory.py','--root',root)
            self.assertEqual(len(data.get('dependency_roots',[])),1)
            self.assertEqual(data['dependency_roots'][0]['logical_bytes'],50)
            self.assertEqual(len(data['candidates']),1)
            self.assertEqual(data['candidates'][0]['kind'],'npm-cache')

    @unittest.skipUnless(os.name=='nt','Windows junction fixture')
    def test_junction_not_followed(self):
        with tempfile.TemporaryDirectory() as t, tempfile.TemporaryDirectory() as out:
            root=Path(t); outside=Path(out); (outside/'secret').write_bytes(b'x'*1000)
            p=subprocess.run(['powershell','-NoProfile','-Command',
                "New-Item -ItemType Junction -Path '"+str(root/'alias')+"' -Target '"+out+"' | Out-Null"],capture_output=True,text=True)
            self.assertEqual(p.returncode,0,p.stderr)
            data=self.run_tool('storage_inventory.py','--root',root)
            self.assertEqual(data['logical_bytes'],0)
            self.assertEqual(data['skipped_reparse_count'],1)
            self.assertTrue((outside/'secret').exists())

    def module_fixture(self, root):
        package={'dependencies':{'x':'1.0.0'},'engines':{'node':'>=22.12'},'packageManager':'npm@10.9.7'}
        entry={'version':'1.0.0','resolved':'https://registry.npmjs.org/x/-/x-1.0.0.tgz','integrity':'sha512-abc'}
        lock={'lockfileVersion':3,'packages':{'':package,'node_modules/x':entry}}
        (root/'node_modules').mkdir()
        (root/'package.json').write_text(json.dumps(package))
        (root/'package-lock.json').write_text(json.dumps(lock))
        (root/'node_modules'/'.package-lock.json').write_text(json.dumps(lock))
        return package,lock

    def test_module_recovery_evidence_and_no_mutation(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); self.module_fixture(root)
            before={str(p):p.read_bytes() for p in root.rglob('*') if p.is_file()}
            data=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertTrue(data['recovery_metadata_matches'])
            self.assertEqual(data['node_requirement'],'>=22.12')
            self.assertEqual(data['package_manager'],'npm@10.9.7')
            self.assertFalse(data['delete_authorized'])
            self.assertEqual(before,{str(p):p.read_bytes() for p in root.rglob('*') if p.is_file()})

    def test_project_npm_config_is_never_opened_by_the_inspector(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); self.module_fixture(root)
            (root/'.npmrc').write_text('registry=https://fixture.invalid/\n')
            # Observe file opens in the child process, including reads used only for hashing.
            probe="""import os, runpy, sys
def guard(event, args):
    if event == 'open' and isinstance(args[0], str) and os.path.basename(args[0]) == '.npmrc':
        raise AssertionError('inspector opened project npm configuration')
sys.addaudithook(guard)
sys.argv = sys.argv[1:]
runpy.run_path(sys.argv[0], run_name='__main__')
"""
            p=subprocess.run([sys.executable,'-I','-S','-B','-c',probe,str(TOOLS/'inspect_npm.py'),
                              '--workspace',str(root)],capture_output=True,text=True)
            self.assertEqual(p.returncode,0,p.stderr)
            self.assertIn('project-npm-config-needs-review',json.loads(p.stdout)['holds'])

    def test_project_npm_config_holds_recipe_and_preserves_lock_diagnostics(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); self.module_fixture(root)
            settings=root/'.npmrc'
            settings.write_text('legacy-peer-deps=true\n')
            before=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertNotIn(str(settings),before['config_hashes'])
            self.assertIn('project-npm-config-needs-review',before['holds'])
            self.assertFalse(before['recovery_metadata_matches'])
            self.assertFalse(before['delete_authorized'])
            self.assertIsNone(before['reinstall_command_template'])
            settings.write_text('registry=https://fixture.invalid/\n')
            self.assertEqual(before,self.run_tool('inspect_npm.py','--workspace',root))
            installed=root/'node_modules'/'.package-lock.json'
            lock=json.loads(installed.read_text())
            lock['packages']['node_modules/x']['version']='2.0.0'
            installed.write_text(json.dumps(lock))
            drift=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertIn('installed-lock-drift',drift['holds'])
            self.assertIn('project-npm-config-needs-review',drift['holds'])

    def test_project_npm_config_alias_cannot_be_read_as_a_version_file(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); self.module_fixture(root)
            settings=root/'.npmrc'
            settings.write_text('22.22.3\n')
            os.link(settings,root/'.nvmrc')
            data=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertFalse(data['recovery_metadata_matches'])
            self.assertIsNone(data['reinstall_command_template'])
            self.assertNotIn('.nvmrc',data)
            self.assertNotIn(str(root/'.nvmrc'),data['config_hashes'])

    def test_recovery_input_linked_outside_the_workspace_is_not_hashed(self):
        for name in ('.nvmrc','package.json','node_modules/.package-lock.json'):
            with self.subTest(name=name), tempfile.TemporaryDirectory() as t:
                root=Path(t)/'project'
                root.mkdir()
                self.module_fixture(root)
                target=root/name
                if not target.exists(): target.write_text('22.22.3\n')
                os.link(target,Path(t)/'external-settings')
                data=self.run_tool('inspect_npm.py','--workspace',root)
                self.assertIn('unsafe-recovery-input-identity',data['holds'])
                self.assertNotIn(str(target),data['config_hashes'])
                self.assertFalse(data['recovery_metadata_matches'])
                self.assertIsNone(data['reinstall_command_template'])

    def test_project_npm_config_unavailable_metadata_blocks_recovery(self):
        import runpy
        from unittest.mock import patch
        inspect=runpy.run_path(str(TOOLS/'inspect_npm.py'))['inspect']
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); self.module_fixture(root)
            (root/'.npmrc').touch()
            with patch.object(Path,'lstat',side_effect=PermissionError('fixture')):
                data=inspect(root)
            self.assertIn('project-npm-config-unverified',data['holds'])
            self.assertFalse(data['recovery_metadata_matches'])
            self.assertIsNone(data['reinstall_command_template'])
            self.assertEqual(data['config_hashes'],{})

    def test_manager_settings_hold_recovery_without_blocking_unrelated_dotfiles(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); self.module_fixture(root)
            (root/'.eslintrc').touch()
            (root/'.nvmrc').write_text('22.22.3\n')
            self.assertTrue(self.run_tool('inspect_npm.py','--workspace',root)['recovery_metadata_matches'])
            for name in ('.NPMRC','.yarnrc','.yarnrc.yml','.pnpmrc'):
                with self.subTest(name=name):
                    settings=root/name
                    settings.write_text('fixture-only\n')
                    data=self.run_tool('inspect_npm.py','--workspace',root)
                    self.assertFalse(data['recovery_metadata_matches'])
                    self.assertIsNone(data['reinstall_command_template'])
                    self.assertNotIn(str(settings),data['config_hashes'])
                    self.assertEqual(data['.nvmrc'],'22.22.3')
                    settings.unlink()

    def test_unreadable_workspace_listing_cannot_prove_absent_settings(self):
        import runpy
        from unittest.mock import patch
        inspect=runpy.run_path(str(TOOLS/'inspect_npm.py'))['inspect']
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); self.module_fixture(root)
            with patch.object(os,'scandir',side_effect=PermissionError('fixture')):
                data=inspect(root)
            self.assertIn('project-npm-config-unverified',data['holds'])
            self.assertFalse(data['recovery_metadata_matches'])
            self.assertIsNone(data['reinstall_command_template'])
            self.assertEqual(data['config_hashes'],{})

    def test_inspector_rejects_linked_inventory_code_before_import(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); self.module_fixture(root)
            helper=root/'inspect_npm.py'
            helper.write_bytes((TOOLS/helper.name).read_bytes())
            sibling=root/'storage_inventory.py'
            sibling.write_text("raise AssertionError('linked module executed')\n")
            os.link(sibling,root/'alias.py')
            p=subprocess.run([sys.executable,'-I','-S','-B',str(helper),'--workspace',str(root)],
                             capture_output=True,text=True)
            self.assertNotEqual(p.returncode,0)
            self.assertIn('UNSAFE_STORAGE_INVENTORY',p.stderr)
            self.assertNotIn('linked module executed',p.stderr)

    def test_inspector_refuses_shadow_package_and_foreign_preloaded_module(self):
        import runpy
        from types import ModuleType
        from unittest.mock import patch
        before=sys.path.copy()
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            for name in ('inspect_npm.py','storage_inventory.py'):
                (root/name).write_bytes((TOOLS/name).read_bytes())
            foreign=ModuleType('storage_inventory')
            foreign.__file__=str(root/'foreign.py')
            with patch.dict(sys.modules,storage_inventory=foreign):
                with self.assertRaisesRegex(ImportError,'UNSAFE_STORAGE_INVENTORY'):
                    runpy.run_path(str(root/'inspect_npm.py'))
            self.assertEqual(sys.path,before)
            shadow=root/'storage_inventory'
            shadow.mkdir()
            (shadow/'__init__.py').write_text("raise AssertionError('shadow package executed')\n")
            p=subprocess.run([sys.executable,'-I','-S','-B',str(root/'inspect_npm.py'),'--help'],
                             capture_output=True,text=True)
            self.assertNotEqual(p.returncode,0)
            self.assertIn('UNSAFE_STORAGE_INVENTORY',p.stderr)
            self.assertNotIn('shadow package executed',p.stderr)

    def test_inspector_does_not_load_adjacent_standard_library_shadows(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            self.module_fixture(root)
            for name in ('inspect_npm.py','storage_inventory.py'):
                (root/name).write_bytes((TOOLS/name).read_bytes())
            for name in ('ctypes.py','heapq.py','math.py','shutil.py'):
                (root/name).write_text("raise AssertionError('unexpected peer import')\n")
            data=self.run_tool(root/'inspect_npm.py','--workspace',root)
            self.assertTrue(data['recovery_metadata_matches'])

    def test_inspector_accepts_only_direct_registry_artifact_locations(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            _,lock=self.module_fixture(root)
            origin='https://registry.npmjs.org'
            tarball='/x/-/x-1.0.0.tgz'
            for url in (origin+':8443'+tarball,origin+tarball+'?fixture',origin+tarball+'#fragment',
                        origin+'/../x.tgz',origin+'.invalid'+tarball,origin,origin+tarball+'\n',
                        'https://@registry.npmjs.org'+tarball, 'http://registry.npmjs.org'+tarball):
                with self.subTest(url=url):
                    lock['packages']['node_modules/x']['resolved']=url
                    for f in (root/'package-lock.json',root/'node_modules'/'.package-lock.json'):
                        f.write_text(json.dumps(lock))
                    data=self.run_tool('inspect_npm.py','--workspace',root)
                    self.assertIn('non-public-or-local-dependency',data['holds'])
                    self.assertFalse(data['recovery_metadata_matches'])
                    self.assertNotIn(url,json.dumps(data))

    def test_mismatch_and_private_dependency_hold(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); pkg,lock=self.module_fixture(root)
            installed=json.loads((root/'node_modules'/'.package-lock.json').read_text())
            installed['packages']['node_modules/x']['version']='2.0.0'
            (root/'node_modules'/'.package-lock.json').write_text(json.dumps(installed))
            data=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertFalse(data['recovery_metadata_matches'])
            self.assertIn('installed-lock-drift',data['holds'])
            lock['packages']['node_modules/x']['resolved']='https://private.invalid/x.tgz'
            (root/'package-lock.json').write_text(json.dumps(lock))
            data=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertIn('non-public-or-local-dependency',data['holds'])

    def test_manifest_drift_lifecycle_and_unknown_runtime_hold(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); pkg,lock=self.module_fixture(root)
            pkg['dependencies']['x']='2.0.0'
            pkg['scripts']={'prepare':'node unique-install.js'}
            pkg.pop('engines')
            (root/'package.json').write_text(json.dumps(pkg))
            data=self.run_tool('inspect_npm.py','--workspace',root)
            for reason in ('manifest-lock-drift','root-install-lifecycle','node-requirement-unknown'):
                self.assertIn(reason,data['holds'])
            self.assertFalse(data['recovery_metadata_matches'])

    def test_foreign_optional_binary_not_false_drift_but_missing_required_holds(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); pkg,lock=self.module_fixture(root)
            extra=dict(lock['packages']['node_modules/x'])
            extra.update(optional=True,os=['darwin' if sys.platform!='darwin' else 'win32'])
            lock['packages']['node_modules/foreign-binary']=extra
            (root/'package-lock.json').write_text(json.dumps(lock))
            data=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertTrue(data['recovery_metadata_matches'])
            self.assertEqual(data['omitted_incompatible_optional_packages'],['node_modules/foreign-binary'])
            lock['packages']['node_modules/foreign-binary']['optional']=False
            (root/'package-lock.json').write_text(json.dumps(lock))
            data=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertIn('installed-lock-drift',data['holds'])

    def test_official_registry_host_does_not_prove_scoped_package_public(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); pkg,lock=self.module_fixture(root)
            entry=lock['packages'].pop('node_modules/x')
            entry['resolved']='https://registry.npmjs.org/@private/name/-/name-1.0.0.tgz'
            lock['packages']['node_modules/@private/name']=entry
            pkg['dependencies']={'@private/name':'1.0.0'}; lock['packages']['']=pkg
            (root/'package.json').write_text(json.dumps(pkg))
            for p in (root/'package-lock.json',root/'node_modules'/'.package-lock.json'): p.write_text(json.dumps(lock))
            data=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertFalse(data.get('network_recovery_verified',True))
            self.assertEqual(data.get('scoped_package_visibility_unverified'),['@private/name'])
            self.assertFalse(data['delete_authorized'])

    def test_direct_helpers_cannot_overwrite_analyzed_files(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); self.module_fixture(root)
            targets=[('storage_inventory.py','--root',root/'diagnostic.txt'),('inspect_npm.py','--workspace',root/'package-lock.json')]
            (root/'diagnostic.txt').write_bytes(b'unique evidence')
            for script,flag,target in targets:
                before=target.read_bytes()
                p=subprocess.run([sys.executable,'-I','-S','-B',str(TOOLS/script),flag,str(root),'--out',str(target)],capture_output=True,text=True)
                self.assertNotEqual(p.returncode,0,p.stdout)
                self.assertEqual(target.read_bytes(),before)

    def test_new_outside_report_is_exclusive_and_preserves_existing_report(self):
        with tempfile.TemporaryDirectory() as t, tempfile.TemporaryDirectory() as reports:
            root=Path(t); (root/'x').write_bytes(b'abc'); out=Path(reports)/'report.json'
            data=self.run_tool('storage_inventory.py','--root',root,'--out',out)
            self.assertEqual(data['logical_bytes'],3)
            before=out.read_bytes()
            p=subprocess.run([sys.executable,'-I','-S','-B',str(TOOLS/'storage_inventory.py'),'--root',str(root),'--out',str(out)],capture_output=True,text=True)
            self.assertNotEqual(p.returncode,0)
            self.assertEqual(out.read_bytes(),before)

    def test_version_files_are_parsed_without_comments_or_secret_echo(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); pkg,lock=self.module_fixture(root); pkg.pop('engines')
            (root/'package.json').write_text(json.dumps(pkg))
            (root/'.nvmrc').write_text('22.22.3 # _authToken=FAKE_TEST_SENTINEL\n')
            data=self.run_tool('inspect_npm.py','--workspace',root)
            self.assertEqual(data['.nvmrc'],'22.22.3')
            self.assertNotIn('FAKE_TEST_SENTINEL',json.dumps(data))
            for invalid in ('','not-a-node-version'):
                (root/'.nvmrc').write_text(invalid)
                data=self.run_tool('inspect_npm.py','--workspace',root)
                self.assertFalse(data['recovery_metadata_matches'])
                self.assertIn('node-requirement-unknown',data['holds'])

    def test_late_allocation_error_is_unknown_not_fatal(self):
        import importlib.util
        from unittest.mock import patch
        spec=importlib.util.spec_from_file_location('storage_test',TOOLS/'storage_inventory.py')
        module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
        with patch.object(module.os,'name','posix'), patch.object(module.os,'stat',side_effect=FileNotFoundError('disappeared')):
            self.assertIsNone(module.allocation('synthetic-file'))

    def test_directory_enumeration_failure_keeps_observed_files_and_marks_partial(self):
        import runpy
        from unittest.mock import patch
        inventory=runpy.run_path(str(TOOLS/'storage_inventory.py'))['inventory']
        scandir=os.scandir
        class Interrupted:
            def __init__(self,path): self.handle=scandir(path)
            def __enter__(self): return self
            def __exit__(self,*_): self.handle.close()
            def __iter__(self):
                yield next(self.handle)
                raise PermissionError('synthetic interruption')
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            (root/'fixture').write_bytes(b'abc')
            with patch.object(os,'scandir',Interrupted):
                data=inventory(root,workspace_metadata=True)
            self.assertEqual(data['status'],'partial')
            self.assertEqual(data['files'],1)
            self.assertEqual(data['logical_bytes'],3)
            self.assertEqual(data['error_count'],1)
            self.assertEqual(data['errors'][0]['path'],str(root))
            self.assertIn('unreadable-or-changed',data['root_files']['boundaries'])

    def test_node_engine_operator_validation_and_spaced_comparators(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); pkg,lock=self.module_fixture(root)
            for valid in ('>= 22.12.0','^22.22.3 || >=24.0.0','22.0.0 - 24.0.0'):
                pkg['engines']['node']=valid
                (root/'package.json').write_text(json.dumps(pkg))
                data=self.run_tool('inspect_npm.py','--workspace',root)
                self.assertEqual(data['node_requirement'],valid)
            for invalid in ('^^22.0.0','>>22.0.0','<=^22.0.0','22.00.1','22.0.0-01'):
                pkg['engines']['node']=invalid
                (root/'package.json').write_text(json.dumps(pkg))
                data=self.run_tool('inspect_npm.py','--workspace',root)
                self.assertFalse(data['recovery_metadata_matches'])
                self.assertIn('invalid-node-engine-range',data['holds'])

    def test_non_npm_manager_never_receives_npm_recovery_recipe(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); pkg,lock=self.module_fixture(root)
            for manager in ('pnpm@10.9.7','yarn@4.9.2','bun@1.2.0'):
                pkg['packageManager']=manager
                (root/'package.json').write_text(json.dumps(pkg))
                data=self.run_tool('inspect_npm.py','--workspace',root)
                self.assertFalse(data['recovery_metadata_matches'])
                self.assertIn('package-manager-ownership-needs-review',data['holds'])
                self.assertIsNone(data['reinstall_command_template'])

    def test_direct_scanner_rejects_nonfinite_budget_and_invalid_exclusions(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); (root/'x').write_bytes(b'abc')
            for args in (['--max-seconds','nan'],['--max-seconds','inf'],['--exclude',str(root)],['--exclude',str(root.parent/'not-in-root')]):
                p=subprocess.run([sys.executable,'-I','-S','-B',str(TOOLS/'storage_inventory.py'),'--root',str(root),*args],capture_output=True,text=True)
                self.assertNotEqual(p.returncode,0,p.stdout)

    @unittest.skipUnless(os.name=='nt','Windows short-path exclusion fixture')
    def test_windows_short_alias_exclusion_fails_explicitly(self):
        import ctypes
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); excluded=root/'long-excluded-directory-name'; excluded.mkdir()
            (root/'kept').write_bytes(b'abc'); (excluded/'payload').write_bytes(b'x'*900)
            get_short=ctypes.WinDLL('kernel32',use_last_error=True).GetShortPathNameW
            get_short.argtypes=[ctypes.c_wchar_p,ctypes.c_wchar_p,ctypes.c_ulong]
            get_short.restype=ctypes.c_ulong
            buffer=ctypes.create_unicode_buffer(32768)
            if not get_short(str(excluded),buffer,len(buffer)) or os.path.normcase(buffer.value)==os.path.normcase(str(excluded)):
                self.skipTest('Filesystem does not expose an 8.3 alias for this fixture')
            command=[sys.executable,'-I','-S','-B',str(TOOLS/'storage_inventory.py'),'--root',str(root),'--exclude']
            ordinary=subprocess.run([*command,str(excluded)],capture_output=True,text=True)
            self.assertEqual(ordinary.returncode,0,ordinary.stderr)
            self.assertEqual(json.loads(ordinary.stdout)['logical_bytes'],3)
            alias=subprocess.run([*command,str(root/Path(buffer.value).name)],capture_output=True,text=True)
            self.assertNotEqual(alias.returncode,0,alias.stdout)
            self.assertIn('EXCLUSION_REQUIRES_CANONICAL_NON_REDIRECTED_PATH',alias.stderr)

    @unittest.skipUnless(os.name=='nt','Windows short-path boundary fixture')
    def test_windows_short_alias_cannot_put_report_inside_analysis_root(self):
        import ctypes
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)/'long-analysis-directory-name'; root.mkdir(); self.module_fixture(root)
            get_short=ctypes.WinDLL('kernel32',use_last_error=True).GetShortPathNameW
            get_short.argtypes=[ctypes.c_wchar_p,ctypes.c_wchar_p,ctypes.c_ulong]
            get_short.restype=ctypes.c_ulong
            buffer=ctypes.create_unicode_buffer(32768)
            if not get_short(str(root),buffer,len(buffer)) or os.path.normcase(buffer.value)==os.path.normcase(str(root)):
                self.skipTest('Filesystem does not expose an 8.3 alias for this fixture')
            for script,flag in [('storage_inventory.py','--root'),('inspect_npm.py','--workspace')]:
                target=Path(buffer.value)/(script+'.json')
                p=subprocess.run([sys.executable,'-I','-S','-B',str(TOOLS/script),flag,str(root),'--out',str(target)],capture_output=True,text=True)
                self.assertNotEqual(p.returncode,0,p.stdout)
                self.assertFalse(target.exists())

if __name__=='__main__': unittest.main()
