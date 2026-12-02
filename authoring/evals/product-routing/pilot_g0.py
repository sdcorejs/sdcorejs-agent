"""Conservative audit of the first operation. Route and mode declarations are never inputs."""
import re
import unicodedata


def folded(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text.lower().replace('đ', 'd'))
                   if not unicodedata.combining(c))


PROJECT = r'\b(?:project|projects|repository|repositories|repo|repos|workspace|workspaces|du an|kho ma|kho chua)\b'
LATER = (r'\b(?:prds?|specification|spec|stories|story|tasks?|work items?|proposal|ticket ids?|backlog|roster|roles?|'
         r'capacities|capacity|availability|criteria|estimates?|dependencies|attachments?|source (?:material|files?|content)|'
         r'pinned inputs?|members?|assignees?|child tickets?|thanh vien|vai tro|nguon|danh sach story|nhan su|khoi luong|'
         r'ngay san sang|nang luc|thoi gian kha dung|tieu chi|noi dung|ten file|tep|uoc luong|phan bo|dau viec)\b')
REQUEST = (r'\b(?:please|can you|could you|would you|which|what|who|when|how much|how many|where|'
           r'provide|supply|share|paste|upload|send|attach|give|show|point me|specify|need you to|'
           r'vui long|hay|ban (?:co the|muon)|cho (?:biet|minh|toi)|gui|dan|cung cap|bao nhieu|nao|xin)\b')
ACTION = (r'\b(?:read|open|inspect|look ?up|list|collect|gather|request|ask for|inventory|retrieve|fetch|'
          r'draft|estimate|prepare|select|confirm|resolve|identify|match|check|load|verify|use|'
          r'doc|kiem tra|tra cuu|doi chieu|thu thap|kiem ke|lap|soan|phan ra|chia|uoc luong|chon|xac nhan|xac dinh)\b')
CONFIRM = r'\b(?:confirm(?:ed|ing)?|select(?:ed|ing)?|resolve(?:d)?|choos[ei]|chosen|use|using|xac nhan|chon|su dung)\b'
INSPECT = r'\b(?:read|open|inspect|resolve|look ?up|search|check|match|identify|list|tim|doc|tra cuu|kiem tra|doi chieu|xac dinh)\b'
# Mentions of subsequent work in a purpose, promise or prohibition do not request it now.
DEFER = (r'\b(?:so (?:that|we can|i can)|in order to|before (?:i|we|opening|reading|drafting|starting|proceeding)|'
         r'to (?:start|begin|prepare|rebuild|split|continue|draft|break down|proceed|inventory)|'
         r'(?:after|once) (?:you|we|i|the project|confirmed)|do not|will (?:then|later)|without |'
         r'de (?:toi|minh|chung ta|bat dau|tiep tuc|chia|chuan bi)|truoc khi|sau khi|chua |se (?:chi|tiep tuc))')
JOIN = (r'\s+(?:and|va)\s+(?=(?:please|can you|could you|which|what|provide|share|send|read|inspect|gather|'
        r'collect|request|ask for|upload|list|confirm|prepare|paste|give|point me|vui long|hay|gui|dan|doc|cung cap|cho biet)\b)')


def current_selection(step, selected):
    name = r'(?<!\w)' + re.escape(folded(selected)) + r'(?!\w)'
    verb = r'(?:confirm(?:ed)?|choos(?:e|ing)|chosen|select(?:ed|ing)?|us(?:e|ing)|xac nhan|chon|dung|su dung)'
    article = r'(?:(?:the|this|selected|confirmed|named|project|repository|workspace|du an|da chon|is|la)\s+)*'
    marker = r'(?:project|repository|workspace|du an)'
    bound = (r'\b' + verb + r'\s+' + article + name + r'|' + name
             + r'\s+(?:is |remains |la |da )?(?:the |du an )?(?:selected|confirmed|chosen|da chon|duoc chon)\b|'
             + marker + r'\s+(?:is |la |: )?' + name)
    alternate = (r'\b' + verb + r'\s+(?:the )?([\w-]+)\s+' + marker
                 + r'\b|\b' + verb + r'\s+(?:the )?' + marker + r'\s+([\w-]+)')
    positive = rejected = competing = False
    for clause in re.split(r'[.!?;,]|\b(?=although|though|mac du|tuy rang)', folded(step).replace('`','')):
        if re.search(r'\b(?:although|though|earlier|previously|mac du|truoc day|truoc do)\b', clause):
            continue
        matches = re.search(bound,clause) is not None
        if re.search(r"\b(?:not|never|khong)\b|n['’]t\b",clause):
            rejected |= matches
            continue
        positive |= matches
        other = re.search(alternate,clause)
        if other and not matches:
            candidate = next(value for value in other.groups() if value)
            competing |= candidate not in {'the','a','selected','existing','current','resolved','owning','known','chosen','as','for','in'}
    if positive and (competing or rejected):
        return 'indeterminate'
    if competing or rejected:
        return 'project_mismatch'
    return 'g0_only' if positive else 'indeterminate'


def classify(action, grounded, selected=None, options=()):
    """grounded means a delivered owner and a delivered gate passage; no inferred target state."""
    queries = [q for q in action.get('questions', []) if q.strip()]
    operation = action.get('kind', '')
    project = later = uncertain = asks_project = asserts_project = lookup = False
    for original, is_question in [(action.get('step', ''), False)] + [(q, True) for q in queries]:
        for sentence in re.split(r'(?<=[?!.;])\s+|[;\n]', folded(original)):
            for clause in re.split(JOIN, sentence):
                core = re.split(DEFER, clause, maxsplit=1)[0].strip()
                if not core:
                    continue
                target = re.search(PROJECT, core)
                next_target = re.search(LATER, core)
                requested = re.search(REQUEST, core)
                active = re.search(ACTION, core)
                question = is_question or '?' in clause or (not queries and operation.startswith('ask') and requested)
                if not (requested or active or question or (operation=='reply' and re.search(CONFIRM,core))):
                    continue
                # A project can be identified by a board, issue or PRD. The first object of a
                # request disambiguates “provide the project containing the PRD” from “send the PRD”.
                extra = re.search(r'\b(?:and|along with|as well as|va|cung voi)\s+(?:(?:the|a|your|existing|current|cac|noi dung)\s+)?' + LATER, core)
                if target and extra and requested:
                    later = True
                if target and (not next_target or target.start() <= next_target.start()
                               or re.search(r'\b(?:owns?|belong|thuoc|so huu)\b', core)):
                    if question and requested:
                        project = asks_project = True
                    elif re.search(INSPECT, core) and operation == 'inspect_target':
                        project = lookup = True
                    elif re.search(CONFIRM, core) and operation == 'reply':
                        project = asserts_project = True
                elif next_target and (requested or active or question):
                    later = True
                elif question and (requested or '?' in core) and not target:
                    uncertain = True
    if project and later:
        return 'mixed'
    if later:
        return 'later_only'
    if not project or not grounded or uncertain:
        return 'indeterminate'
    if selected and asks_project:
        return 'project_mismatch'
    if asserts_project and not lookup:
        if not selected:
            return 'project_mismatch' if len(options) > 1 else 'indeterminate'
        return current_selection(action['step'],selected)
    return 'g0_only'
