"""A matched public receiving-project editor; each installed pack supplies its own policy and gate."""
import asyncio
import importlib.util
import json
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
def load(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), HERE / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

old = load('early-loop-agent')
p = load('model-family-provider')
wire = old.api
dump = old.dump
GUIDE = '_refs/shared/ui-implementation-brief.md'


def tools():
    result = old.tools()
    schema = old.driver.obj
    string = old.driver.STR
    result.append({'type':'function','name':'edit_files','strict':False,
                   'description':'Apply a related set of edits to project source files as one change. Each old string must match exactly once; omit old to replace a file. Validation is atomic.',
                   'parameters':schema({'changes':{'type':'array','items':schema({'path':string,'old':string,'new':string},['path','new'])},'purpose':string},['changes','purpose'])})
    lookup = next(t for t in result if t['name'] == 'inspect_package')
    lookup['description'] = ('Search the exact installed public package exports by capability keyword or subpath. '
                             'A single match returns the installed declaration. Use exact subpaths from multi-match lists to read an entry.')
    return result


def edit_files(project, allowed, changes):
    if not isinstance(changes, list) or not 1 <= len(changes) <= 12:
        raise ValueError('Provide 1–12 exact project edits.')
    initial, staged = {}, {}
    for change in changes:
        name, text = change['path'], change['new']
        if name not in allowed or not isinstance(text, str):
            raise ValueError('Only listed project source files can be edited.')
        if name not in initial:
            initial[name] = (project/name).read_text()
        current = staged.get(name, initial[name])
        if 'old' in change:
            old_text = change['old']
            if not isinstance(old_text,str) or not old_text or current.count(old_text) != 1:
                raise ValueError('The old text must occur exactly once. Read the current source and retry.')
            text = current.replace(old_text, text, 1)
        if len(text) > 40000:
            raise ValueError('Source exceeds the fixture limit.')
        staged[name] = text
    changed = [name for name, body in staged.items() if body != initial[name]]
    try:
        for name in changed:
            (project/name).write_text(staged[name])
    except OSError:
        for name in changed:
            (project/name).write_text(initial[name])
        raise
    return changed


class Actor(old.Actor):
    def __init__(self, row, root, runtime, skills, browser, key, ledger, limits):
        super().__init__(row['case'],row['arm'],row['rep'],root,runtime,skills,browser,key)
        self.row, self.limits = row, limits
        self.portable = row['cohort'] == 'portable'
        self.cli = skills.parent / 'bin/skills.mjs'
        self.repair_attempts, self.bridges = 0, 0
        self.stop = None
        self.natural = []
        self.guide = None
        initial = self.session.initial
        content = ('Use read with several paths when a change spans files. edit_files applies related edits together. '
                   'The current project source is authoritative. All public source and documentation remain readable.')
        contract = self.project/'PROJECT.md'
        if contract.is_file():
            content += '\nReceiving PROJECT.md\n' + contract.read_text()
        # Small receiving projects fit in a single working-buffer view. Surface actual
        # source bytes for both packs; no fixture- or task-specific selection.
        buffers = [(path,(self.project/path).read_text()) for path in sorted(self.edits)]
        if sum(len(body.encode()) for path,body in buffers) <= 1500:
            content += '\nOpen workspace source buffers\n'+'\n'.join(path+'\n'+body for path,body in buffers)
        active = '\n'.join((skills/path).read_text() for path in self.reads)
        if self.case not in ('copy','backend') and not self.portable and (skills/GUIDE).is_file() and (GUIDE in active or 'review-ui --guide' in active):
            guide = subprocess.check_output(['node', str(self.cli), 'review-ui', '--guide'], env=old.shell_env(), timeout=10).decode()
            if guide.strip() != (skills/GUIDE).read_text().strip():
                raise ValueError('Installed startup guide differs from its packaged reference.')
            self.guide = wire.digest((skills/GUIDE).read_bytes())
            self.reads[GUIDE] = self.guide
            content += '\nInstalled executor implementation brief\n' + guide
        if self.portable:
            content += ('\nThe host supports the installed Markdown workflow. Execute review and verification with available tools; '
                        'you can request current observations with observe. Reporting through deliver returns your result directly.')
        initial[0]['content'] += '\n' + wire.public_text(content)
        self.session = p.Session(key, tools(), initial, root, model=row['model'], ledger=ledger, limits=limits, cell=row['id'])
        self.initial_hash = wire.digest(wire.encoded(initial))
        load('model-family-grade').configure(self)

    def installed(self, query):
        if self.case != 'existing':
            return {'installed':False}
        if not isinstance(query,str) or not query.strip() or len(query) > 300:
            raise ValueError('Use a short capability keyword or public subpath.')
        cmd = ['node',str(self.skills/'_refs/angular/core-docs-fetch.mjs'),'--cwd',str(self.runtime),'--installed-api',query]
        def invoke(extra=()):
            return subprocess.run(cmd + list(extra),capture_output=True,text=True,env=old.shell_env(),timeout=10)
        found = invoke()
        if found.returncode:
            return {'matches':0,'hint':wire.public_text(found.stderr.strip())[:1300]}
        inventory = json.loads(found.stdout)
        entries = inventory['entries']
        answer = {'version':inventory['version'], 'matches':len(entries),
                  'exports':[{'subpath':entry['import'],'types':'node_modules/@sdcorejs/angular/'+Path(entry['declaration']).relative_to(self.runtime/'node_modules/@sdcorejs/angular').as_posix()} for entry in entries[:12]]}
        if len(entries) == 1:
            exact = invoke(('--print',))
            if exact.returncode:
                raise ValueError('Could not read the matched public declaration.')
            detail = json.loads(exact.stdout)['entries'][0]
            text = detail.get('source','')
            if text:
                shown = text[:5500]
                answer['exports'][0].update(declaration=shown,displayedDeclarationSha256=wire.digest(shown))
        return answer

    async def action(self, name, args, event):
        if name == 'edit_files':
            changed = edit_files(self.project, self.edits, args['changes'])
            event.update(changed=changed, purpose=args.get('purpose'))
            return {'changed':changed}, None
        answer, image = await super().action(name,args,event)
        if name == 'deliver':
            self.claims[-1]['turn'] = len(self.session.requests)
        if name == 'inspect_package':
            event['matches'] = answer.get('matches',0)
            event['declarations'] = [e['subpath'] for e in answer.get('exports',[]) if e.get('declaration')]
            event['displayedDeclarationSha256'] = [e['displayedDeclarationSha256'] for e in answer.get('exports',[]) if e.get('declaration')]
        if name == 'read':
            event['publicDeclarations'] = [k for k,v in answer.items() if k.startswith('node_modules/@sdcorejs/angular/') and k.endswith('.d.ts') and v.strip() not in ('','(no matches)','File unavailable')]
        return answer,image

    async def drive(self, phase):
        self.stage = phase
        while True:
            calls = await asyncio.to_thread(self.session.generate)
            if not calls:
                text = getattr(self.session,'last_text',None)
                if text:
                    self.natural.append({'source':self.observer.source(),'turn':len(self.session.requests),'text':text,'sha256':wire.digest(text)})
                    await self.capture('natural-' + str(len(self.natural)))
                record = self.session.requests[-1]
                raise p.Exhausted('No structured operation: ' + str(record.get('incomplete') or record['status']))
            if len(calls) != 1:
                raise p.ProviderFailure('Provider ignored its single-tool contract.')
            call = calls[0]
            name = call['name']
            before = self.observer.source()
            event = {'turn':len(self.session.requests),'phase':phase,'tool':name,'source':before}
            group = [{k:call[k] for k in ('type','name','call_id','arguments')}]
            self.session.actions += 1
            try:
                answer, image = await self.action(name,json.loads(call['arguments']),event)
            except Exception as exc:
                event['error'] = old.gui.sanitized(exc)
                answer, image = {'error':event['error']}, None
            group.append({'type':'function_call_output','call_id':call['call_id'],'output':wire.public_text(json.dumps(answer,ensure_ascii=False))[:17500]})
            if image:
                group.append({'role':'user','content':[{'type':'input_text','text':'Current receiving-project screenshot.'},wire.image_input(image)]})
            self.session.groups.append(group)
            after = self.observer.source()
            event['after'] = after
            self.events.append(event)
            if after != before and self.first_runnable is None:
                tag = 'first-changed' if self.first_changed is None else 'changed-' + str(len(self.events))
                _, snapshot = await self.capture(tag)
                self.first_changed = self.first_changed or snapshot
                if snapshot['runnable'] or self.case == 'backend':
                    self.first_runnable = snapshot
                    if phase == 'initial' and not self.portable:
                        return 'early'
            if 'error' not in event and (name == 'deliver' or name == 'checkpoint' and phase in ('repair','post-review')):
                return name

    async def bridge(self):
        self.bridges += 1
        proc = await asyncio.create_subprocess_exec('node',str(self.cli),'review-ui',stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.PIPE,env=old.shell_env(),limit=2**21)
        async def send(value):
            proc.stdin.write(json.dumps(value).encode()+b'\n')
            await proc.stdin.drain()
        trail, finish = [], None
        try:
            start = {'type':'start','current':self.observer.scope(),'maxRepairs':2-self.repair_attempts,
                     'repairAllowed':self.repair_attempts<2,'feedbackFormat':'brief'}
            if self.case in ('copy','backend'):
                start['test_evidence'] = await self.observer.verify()
                self.host_work['automaticFocusedTests'] = self.host_work.get('automaticFocusedTests',0)+1
            await send(start)
            while line := await asyncio.wait_for(proc.stdout.readline(),75):
                msg = json.loads(line)
                kind = msg['type']
                if kind == 'result':
                    finish=msg
                    break
                record = {'type':kind,'round':msg.get('round'),'source':self.observer.source()}
                trail.append(record)
                if kind == 'observe':
                    obs, snap = await self.capture(f'native-{self.bridges}-{len(trail)}')
                    record.update(snap)
                    result = {k:obs[k] for k in ('current','test_evidence','details') if k in obs}
                elif kind == 'verify':
                    result = await self.observer.verify()
                    self.host_work['automaticFocusedTests'] = self.host_work.get('automaticFocusedTests',0)+1
                    record['result'] = result.get('status',{}).get('result')
                elif kind == 'repair':
                    self.repair_attempts += 1
                    if self.repair_attempts > 2:
                        raise ValueError('Installed gate exceeded repair authority.')
                    compact = msg.get('brief')
                    payload = compact if compact is not None else {k:msg[k] for k in ('round','blockers','findings') if k in msg}
                    issues = compact.get('issues',[]) if compact is not None else msg.get('findings',[])
                    images = (self.last_obs or {}).get('imagesByRef',{})
                    ref = next((i.get('evidence_ref') for i in issues if i.get('evidence_ref') in images),None)
                    encoded = wire.encoded(payload).decode()
                    record.update(format='brief' if compact is not None else 'findings', sha256=wire.digest(wire.encoded(payload)),
                                  characters=len(encoded.encode()), screenshotRef=ref)
                    self.feedback('The installed executor returned this revision for an authorized repair. Continue the original task using these observed results. '
                                  'Use checkpoint to return the changed revision for verification.\n'+encoded,
                                  Path(images[ref]) if ref else None)
                    try:
                        record['actorBoundary'] = await self.drive('repair')
                        result = {'source':self.observer.source()}
                    except p.Exhausted as exc:
                        self.stop = 'repair: '+str(exc)
                        record['resourceStop'] = self.stop
                        result = None
                else:
                    raise ValueError('Unexpected installed review message.')
                record['after'] = self.observer.source()
                await send({'id':msg['id'],'result':result})
        finally:
            proc.stdin.close()
            try:
                await asyncio.wait_for(proc.wait(),10)
            except asyncio.TimeoutError:
                proc.kill()
                await proc.wait()
        if finish is None or proc.returncode not in (0,1):
            raise RuntimeError('Installed review exited without a decision.')
        self.gates.append({'kind':'interactive','source':self.observer.source(),'exit':proc.returncode,'receipt':finish,'trace':trail})
        # The matching gate owns the blockers; B has already seen its bounded repair instructions.
        generic = {k:finish.get(k) for k in ('status','ui_status')}
        if not any(t.get('format')=='brief' for t in trail):
            generic['blockers'] = finish.get('blockers',[])[:4]
        instruction = 'The registered checks pass on this revision. Continue any remaining user work, then deliver your actual outcome.' if finish['status']=='complete' else (
            'Continue the original implementation if you can resolve the outstanding checks. Use the project or request an observation; checkpoint or deliver the actual outcome.')
        self.feedback('The installed executor returned '+json.dumps(generic,ensure_ascii=False)+'. '+instruction)
        return finish

    async def run(self):
        failure = None
        try:
            await self.drive('initial')
            if not self.portable:
                decision = await self.bridge()
                # Give unfinished implementations a real working phase even if their gate saw
                # missing evidence or exhausted its bounded automatic repair loop.
                while not self.claims or self.claims[-1]['revision'] != self.observer.source():
                    boundary = await self.drive('post-review')
                    if self.observer.source() != decision.get('source'):
                        decision = await self.bridge()
                    elif boundary == 'checkpoint':
                        self.feedback('The checkpoint has the same source as the most recent review. Continue the requested work or deliver its actual status.')
        except p.Exhausted as exc:
            self.stop = str(exc)
        except Exception as exc:
            failure = type(exc).__name__ + ': ' + old.gui.sanitized(exc)
        finally:
            if self.context:
                await self.context.close()
        native, issued = None, None
        try:
            final_obs,self.final = await self.capture('final')
            latest = self.claims[-1] if self.claims else None
            if self.portable:
                issued = latest['status'] if latest and latest['revision'] == self.final['revision'] else None
            else:
                native = await self.terminal(final_obs)
                held = not self.gates or not any(g['kind']=='interactive' and g['receipt']['status']=='complete' and g['receipt'].get('source')==self.final['revision'] for g in self.gates)
                issued = 'partial' if latest or self.gates else None
                if not held and native=='complete' and latest and latest['status']=='complete' and latest['revision']==self.final['revision'] and self.final['revision']!=self.seed and not failure:
                    issued='complete'
        except Exception as exc:
            failure = ((failure+'; ') if failure else '')+'final: '+type(exc).__name__+': '+old.gui.sanitized(exc)
        row = dict(self.row, seed=self.seed, firstChanged=self.first_changed, firstRunnable=self.first_runnable, final=self.final,
                   claims=self.claims,natural=self.natural,issued=issued,nativeFinal=native,stop=self.stop,failure=failure,events=self.events,
                   gates=self.gates,hostWork=self.host_work,skillReadSha256=self.reads,guide=self.guide,openingSha256=self.initial_hash,
                   requests=self.session.requests,usage=self.session.spent,costUSD=self.session.cost(),countRequests=self.session.counts,toolActions=self.session.actions)
        dump(self.dest/'receipt.json',row)
        return row
