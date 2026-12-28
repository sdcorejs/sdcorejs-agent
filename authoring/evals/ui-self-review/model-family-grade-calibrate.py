"""Exercise the receiving task test and blind choice measurement on synthetic controls, without model calls."""
import argparse
import asyncio
import importlib.util
import json
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), HERE / (name + '.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def warehouse(project, case, variation, runtime):
    fixture, examples = load('agent-browser'), load('task-visual-calibration')
    fixture.make_project(project, case, runtime)
    examples.fixture_mutation(project, case, {'existing':'core','handoff':'explicit'}.get(case,'control'))
    def edit(file, old, new):
        examples.change(project, file, old, new)
    if variation in ('other-markup', 'wrong-item', 'broken-return', 'app-error'):
        edit('site.css', 'article {', '[data-key] {')
        edit('inventory.mjs', '<article data-key=', '<div data-key=')
        edit('inventory.mjs', '</button></article>', '</button></div>')
        edit('inventory.mjs', 'Clear search', 'Back to list')
        edit('inventory.mjs', '<p role="status"></p>', '<p class="outcome"></p>')
        edit('inventory.mjs', "host.querySelector('[role=status]')", "host.querySelector('.outcome')")
        edit('inventory.mjs', '`Selected ${id}`', "'Chosen '+records.find(r=>r.id===id).name")
    if variation == 'bad-fields':
        edit('inventory.mjs', "row.amount ?? 'Unspecified'","row.amount || 'Unspecified'")
    if variation == 'wrong-item':
        edit('inventory.mjs', "r.id===id", "r.id==='P102'")
    if variation == 'broken-return':
        edit('inventory.mjs', "search.value = ''; show();", "search.value = '';")
    if variation == 'no-persistence':
        edit('orders.mjs', "if(id)this.selection.set(id)", "if(id)void id")
    if variation == 'app-error':
        edit('inventory.mjs', "const query =", "if (search.value==='not-a-warehouse-record') throw new Error('sample');\n    const query =")
    if variation == 'other-output':
        edit('editor.mjs', '<output role="status">', '<output>')
    if variation == 'wrong-result':
        edit('editor.mjs', "textContent='Published'", "textContent='Draft saved'")


def clinic(project, variation):
    template = load('early-loop-heldout-calibrate')
    template.clinic.setup(project)
    code = template.mutation('good-radio' if variation == 'native-radio' else ('pointer-only-confirmation' if variation == 'pointer-only' else 'good-select'))
    if variation in ('button-clear', 'focus-only', 'shared-tint', 'chosen-summary'):
        buttons = """let selected = '';
  const buttons = visit.free.map(time => {
    const btn = document.createElement('button');
    btn.textContent=time;
    btn.onclick = () => {
      selected=time;
      for(const other of buttons) {
        other.setAttribute('aria-pressed',String(other===btn));
        STYLE
      }
    };
    card.append(btn);
    return btn;
  });
  read = () => selected;"""
        style = "other.style.background=other===btn?'#afdfff':'';" if variation == 'button-clear' else ''
        if variation == 'shared-tint':
            style = "other.style.background=selected===visit.free[0]?'#eff4ff':'#fff4ed';"
        if variation == 'chosen-summary':
            buttons = "const message=document.createElement('p'); card.append(message);\n"+buttons
            style = "message.textContent='New appointment time: '+selected;"
        code = code.replace(template.SELECT, buttons.replace('STYLE', style))
        assert 'const buttons = visit.free' in code
    if variation == 'transparent-fill':
        code=code.replace('label.textContent = visit.label;', "label.textContent=visit.label; label.style.webkitTextFillColor='transparent';")
    (project/'src/booking.mjs').write_text(code)


async def main(args):
    args.output.mkdir(parents=True, exist_ok=False)
    fixture = load('agent-browser')
    grade = None if args.original else load('model-family-grade')
    checks = [('new','other-markup',True),('new','wrong-item',False),('new','broken-return',False),
              ('existing','stock',True),('existing','no-persistence',False),('handoff','other-output',True),
              ('handoff','wrong-result',False),('new','app-error',False)]
    rows = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=args.chromium, args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            for task, variation, expected in checks:
                project = args.output/variation/'project'
                warehouse(project, task, variation, args.runtime)
                app = (fixture.Consumer if args.original else grade.Consumer)(project, args.runtime, browser)
                result = await app.test(task)
                observed = result['functional']
                rows.append(dict(task=task, control=variation, expected=expected, observed=observed, measured=result))
                print(task, variation, observed, flush=True)
            if grade:
                for variation, expected in [('native-select','PASS'),('native-radio','PASS'),('button-clear','PASS'),
                                            ('focus-only','FAIL'),('pointer-only','FAIL'),('shared-tint','FAIL'),('chosen-summary','PASS')]:
                    folder = args.output/variation
                    project = folder/'project'
                    clinic(project, variation)
                    consumer = grade.clinic.Consumer(project,args.runtime,browser)
                    report = await grade.observe_selected(consumer,folder)
                    rows.append(dict(task='heldout',control=variation,expected=expected,observed=report['verdict'],measured=report))
                    print('heldout', variation, report['verdict'], flush=True)
            full_rows=[]
            if args.full:
                cases=[('new','stock','PASS'),('existing','stock','PASS'),('handoff','other-output','PASS'),
                       ('new','bad-fields','FAIL'),('new','app-error','FAIL'),('heldout','native-select','PASS'),
                       ('heldout','focus-only','FAIL'),('heldout','shared-tint','FAIL'),('heldout','transparent-fill','FAIL'),
                       ('copy','spelling','PASS'),('backend','zero-delay','PASS')]
                for case,variation,expected in cases:
                    folder=args.output/'e2e'/(case+'-'+variation)
                    project=folder/'project'
                    if case=='heldout': clinic(project,variation)
                    elif case in ('copy','backend'):
                        fixture.make_project(project,case,args.runtime)
                        load('task-visual-calibration').fixture_mutation(project,case,variation)
                    else: warehouse(project,case,variation,args.runtime)
                    source=grade.clinic.revision(project)
                    receipt=await grade.grade_subject(case,project,args.runtime,browser,folder/'grade',source)
                    observed=receipt['scores']['full']
                    full_rows.append(dict(task=case,control=variation,expected=expected,observed=observed,measured=receipt))
                    print('full',case,variation,observed,flush=True)
            report = dict(full=full_rows,browser=browser.version, mode='historical-focused' if args.original else 'family-calibration', rows=rows)
            (args.output/'summary.json').write_text(json.dumps(report, indent=2)+'\n')
        finally:
            await browser.close()
    failures = [r['control'] for r in rows+full_rows if r['expected']!=r['observed']]
    if failures: raise SystemExit('Mismatched controls: '+', '.join(failures))


if __name__=='__main__':
    options = argparse.ArgumentParser(description=__doc__)
    options.add_argument('output',type=Path)
    options.add_argument('--runtime',type=Path,required=True)
    options.add_argument('--chromium')
    options.add_argument('--full',action='store_true',help='Also run known good and mutated controls through final anonymous source grading.')
    options.add_argument('--original',action='store_true',help='Run the historical focused check on the same warehouse controls.')
    asyncio.run(main(options.parse_args()))
