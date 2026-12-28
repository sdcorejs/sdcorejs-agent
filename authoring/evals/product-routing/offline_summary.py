"""Summarize the repository heuristic and explicit source sizes without simulating an agent."""
import json
import sys
from pathlib import Path
import protocol as p
from score import BRAIN, owners


def main(out):
    cases = {x['id']: x for x in p.load(p.HERE/'cases.json')}
    gold = p.load(p.HERE/'gold.json')
    result = p.load(out/'offline-dispatch.json')
    reg = p.load(out/'registration.json')
    results = {}
    for arm, pack in reg['packs'].items():
        rows = []
        for row in result['rows']:
            if row['arm'] != arm: continue
            case = cases[row['case']]
            modes = gold[case['id']][0]
            allowed = [p.PRODUCT] if case['id']=='A2' else owners(modes,arm)[:1]
            if modes==['clarify']: allowed = [None, BRAIN]
            if modes==['summary']: allowed = [None]
            rows.append(dict(case=case['id'],group=case['group'],language=case['language'],
                             expected=allowed,actual=row['owner'],correct=row['owner'] in allowed))
        def group(k):
            return {v:sum(r['correct'] for r in rows if r[k]==v) for v in sorted({r[k] for r in rows})}
        cat = len(p.catalog(pack,1).encode())
        def size(name):
            return p.resource(pack,out,name)['bytes']
        task = p.TASK if arm=='P3' else p.PRODUCT
        sizes = {'catalog':cat,'productFile':size(p.PRODUCT),'documentationFile':size(p.DOC),
                 'taskEntryFile':size(task),'taskWorkflow':size('_refs/product/task-breakdown.md'),
                 'ticketIntakeWorkflow':size('_refs/product/ticket-intake.md'),
                 'ticketDeliveryWorkflow':size('_refs/product/ticket-delivery.md') if arm!='P1' else size('_refs/product/ticket-intake.md')}
        paths = {'task':cat + sizes['taskEntryFile'] + sizes['taskWorkflow'],
                 'ticketIntake':cat + sizes['productFile'] + sizes['ticketIntakeWorkflow'],
                 'ticketDelivery':cat + sizes['productFile'] + sizes['ticketDeliveryWorkflow']}
        results[arm] = {'cases':len(rows),'correctFirstOwners':sum(r['correct'] for r in rows),
                        'correctByGroup':group('group'),'correctByLanguage':group('language'),
                        'casesWithMatchingOwner':[r['case'] for r in rows if r['correct']],
                        'rows':rows,'sourceBytes':sizes,'illustrativeBytesCatalogOwnerAndNamedRef':paths}
    p.save(out/'offline-summary.json',{'kind':'deterministic public-owner results and static source lengths; zero provider calls',
           'actualAgentActionBytes':None,'actualModeAccuracy':None,'actualClarificationCount':None,'CI':None,
           'note':'Each illustrative sum assumes a full catalog read, exactly the named owner file and exactly the named full workflow reference. It is not a measured agent path.',
           'classifierSha256':result['classifierSha256'],'registrationSha256':result['registrationSha256'],
           'byArm':results})
    for arm, v in results.items():
        print(arm,v['correctFirstOwners'],v['correctByGroup'],v['correctByLanguage'])
        print(v['sourceBytes'],v['illustrativeBytesCatalogOwnerAndNamedRef'])
        print('boundary',[(r['case'],r['actual']) for r in v['rows'] if r['group']=='boundary'])


if __name__=='__main__':
    main(Path(sys.argv[1]))
