"""Rebuild observed actions and instruction delivery from original Responses tool receipts."""
import pilot

VERSION = 'task-pilot-native-history-v1'


def verified_state(state, manifest, root):
    rebuilt = pilot.fresh(state['case'], state['arm'], state['model'])
    captured = state['transcript']
    pack = manifest['packs'][state['arm']]

    def require(condition, detail):
        if not condition:
            raise ValueError('Native tool receipt differs: ' + detail)

    for number, event in enumerate(state['events'], 1):
        start = len(rebuilt['transcript'])
        delivery = len(rebuilt['navigation'])
        require(rebuilt['status'] == 'ready', 'another generation follows a terminal operation')
        require(event['n'] == number and event['historyItems'] == start, 'generation or conversation offset')
        require(event['deliveredGroups'] == delivery, 'delivered groups at generation')
        rebuilt['deliveredGroups'] = delivery
        calls = event['toolCalls']
        native = calls
        if len(calls) == 1 and calls[0].get('name') == 'navigate':
            # A delivered continuation contains the original call, any replayable encrypted
            # reasoning beside it, and a function output. Rebuild the latter from source bytes.
            index = next((i for i in range(start,len(captured))
                          if captured[i].get('type') == 'function_call_output'), None)
            if index is not None and captured[index].get('call_id') == calls[0].get('call_id'):
                native = captured[start:index]
                require([r for r in native if r.get('type') == 'function_call'] == calls, 'original function call')
                require(all(r.get('type') == 'function_call'
                            or (r.get('type') == 'reasoning' and r.get('encrypted_content')) for r in native),
                        'unrecognized native history item')
        rebuilt['status'] = pilot.consume(rebuilt,native,pack,root)
        rebuilt['events'].append(event)
        require(rebuilt['transcript'] == captured[:len(rebuilt['transcript'])], 'original call ID or function output')

    require(rebuilt['transcript'] == captured, 'unconsumed transcript')
    for field in ('navigation','deliveredGroups','firstAction','stalls'):
        require(rebuilt[field] == state[field], field)
    if rebuilt['status'] == 'ready':
        external_stop = ('ready','budget','count_error','unsettled','checkpoint_missing','resource_window')
        require(state['status'] in external_stop or (state['status']=='unattempted' and not state['events']),
                'unsupported terminal status')
        rebuilt['status'] = state['status']
    else:
        require(rebuilt['status'] == state['status'], 'terminal status')
    return rebuilt
