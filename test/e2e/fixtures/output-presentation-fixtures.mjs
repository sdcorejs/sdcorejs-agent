// Fixtures for output-presentation.test.mjs. Each case mirrors one example in
// docs/output-presentation/examples/ so the selector and the rendered samples stay aligned.

const NONE = 'Không có';
const sections = (map) => Object.entries(map).map(([key, content]) => ({ key, content }));
const base = {
  tldr: 'TL;DR', context: 'Bối cảnh', scope: 'Phạm vi', rules_data: 'Quy tắc',
  done_criteria: '- AC-001 …', estimate: 'Ước lượng', sources: 'Nguồn', traceability: 'Truy vết',
};
const depHeader = '| Hạng mục | Loại | Trạng thái | Ticket | Làm trước được gì |\n|---|---|---|---|---|';
const askHeader = '| Câu hỏi | Hỏi ai | Giả định tạm | Chặn |\n|---|---|---|---|';

export const TASKS = {
  small: {
    title: '[FE] Hiển thị số hợp đồng đã chọn trên thanh thao tác',
    meta: { task_id: 'contracts/CTR-430/fe/01', size_points: 2, confidence: { level: 'stale', ref: '7c2e9b4', behind_by: 14 }, suggested_assignee: 'Hà Phạm' },
    sections: sections({ ...base, work_items: '- [ ] bulk-action-bar\n- [ ] i18n', dependencies: NONE, confirmations: NONE, risks: NONE }),
    breakdown: { ui_surface: 1, test_effort: 1, regression_risk: 0 },
  },
  blocked: {
    title: '[FE] Lọc danh sách hợp đồng theo khoảng ngày',
    meta: { task_id: 'contracts/CTR-433/fe/01', size_points: 3, confidence: { level: 'verified', ref: 'a1f3c9e', date: '2026-11-28' }, suggested_assignee: 'Minh Trần' },
    waiting_on: 'BE-CTR-436',
    sections: sections({
      ...base,
      work_items: '- [ ] filter\n- [ ] sd-date-range\n- [ ] query string',
      dependencies: `${depHeader}\n| \`fromDate\`, \`toDate\` | API | waiting | BE-CTR-436 | Dựng component |`,
      confirmations: `${askHeader}\n| Ngày ký hay ngày quyết toán? | PO | — | Có |`,
      risks: NONE,
    }),
    breakdown: { ui_surface: 1, test_effort: 2, regression_risk: 0 },
  },
  stateful: {
    title: '[FE] Hiển thị trạng thái quyết toán trên danh sách hợp đồng',
    meta: { task_id: 'contracts/CTR-412/fe/01', size_points: 3, confidence: { level: 'verified', ref: 'a1f3c9e', date: '2026-11-28' }, suggested_assignee: 'Minh Trần' },
    waiting_on: 'BE-CTR-415',
    states: [{ id: 'settlementStatus', transitions: [{ from: '[*]', to: 'PENDING' }, { from: 'PENDING', to: 'PARTIAL' }, { from: 'PENDING', to: 'SETTLED' }, { from: 'PARTIAL', to: 'SETTLED' }], source_refs: ['PRD §3.2'] }],
    sections: sections({
      ...base,
      work_items: '- [ ] list\n- [ ] filter\n- [ ] badge\n- [ ] i18n',
      dependencies: `${depHeader}\n| settlementStatus | API | waiting | BE-CTR-415 | mock |\n| filter param | API | waiting | BE-CTR-415 | client filter |\n| badge design | design | available | — | — |`,
      confirmations: `${askHeader}\n| PARTIAL có hiển thị %? | PO | Không | Không |`,
      risks: NONE,
    }),
    breakdown: { ui_surface: 1, test_effort: 2, regression_risk: 0 },
  },
  large: {
    title: '[BE] API và job quyết toán hàng loạt',
    meta: { task_id: 'contracts/CTR-440/be/01', size_points: 8, confidence: { level: 'verified', ref: 'a1f3c9e', date: '2026-11-28' }, suggested_assignee: 'Tuấn Lê' },
    waiting_on: 'OPS-77, KT-12',
    sections: sections({
      ...base,
      work_items: Array.from({ length: 9 }, (_, i) => `- [ ] item ${i + 1}`).join('\n'),
      dependencies: `${depHeader}\n| queue settlement-batch | config | waiting | OPS-77 | local queue |\n| rounding rule | PRD | waiting | KT-12 | — |`,
      confirmations: `${askHeader}\n| Retry cả lô hay phần lỗi? | PO | Phần lỗi | Không |`,
      risks: 'ContractDto dùng chung bởi billing, report, notification',
    }),
    breakdown: { ui_surface: 0, test_effort: 3, regression_risk: 3 },
  },
  feConsumer: {
    title: '[FE] Màn chọn lô quyết toán',
    meta: { task_id: 'contracts/CTR-440/fe/01', size_points: 5 },
    sections: sections({ dependencies: `${depHeader}\n| API lô quyết toán | API | waiting | contracts/CTR-440/be/01 | mock |` }),
  },
};

export const ALL_ON = Object.freeze({ callouts: true, collapsible: true, diagrams: true });

export const CASES = [
  { name: '2a task compact', kind: 'task', task: 'small', layout: 'compact', blocks: ['compact', 'confidence-note', 'empty-summary'], callouts: { NOTE: ['confidence-note'] } },
  { name: '2b task blocked', kind: 'task', task: 'blocked', layout: 'standard', blocks: ['blocking-question', 'waiting-alert', 'empty-summary'], callouts: { CAUTION: ['blocking-question'], WARNING: ['waiting-alert'] } },
  { name: '2c task stateful', kind: 'task', task: 'stateful', layout: 'standard', blocks: ['waiting-alert', 'state-diagram', 'open-question', 'empty-summary'], callouts: { WARNING: ['waiting-alert'] } },
  { name: '2d task lanes', kind: 'task', task: 'large', siblings: ['feConsumer'], layout: 'lanes', blocks: ['lanes', 'risk-alert', 'waiting-alert', 'dependency-graph', 'open-question', 'collapse-reference', 'empty-summary'], callouts: { CAUTION: ['risk-alert'], WARNING: ['waiting-alert'] } },

  { name: '3a delivery pass', kind: 'delivery', data: { implementation_status: 'PASS', criteria: [{ id: 'AC-001', result: 'PASS', automated: true }, { id: 'AC-002', result: 'PASS', automated: true }], visual_evidence: 0 }, layout: 'standard', blocks: ['result-callout', 'collapse-ac', 'collapse-sources'], callouts: {} },
  { name: '3b delivery manual', kind: 'delivery', data: { implementation_status: 'MANUAL', criteria: [{ id: 'AC-001', result: 'PASS', automated: true }, { id: 'AC-002', result: 'PASS', automated: true }, { id: 'AC-003', result: 'PASS', automated: true }, { id: 'AC-004', result: 'MANUAL', automated: false }], visual_evidence: 2 }, layout: 'standard', blocks: ['result-callout', 'screens-table', 'manual-first', 'collapse-sources'], callouts: {} },
  { name: '3c delivery ui diff', kind: 'delivery', data: { implementation_status: 'PASS', criteria: [{ id: 'AC-001', result: 'PASS', automated: true }, { id: 'AC-002', result: 'PASS', automated: true }, { id: 'AC-003', result: 'PASS', automated: true }], visual_evidence: 2, remaining_differences: 2 }, layout: 'standard', blocks: ['result-callout', 'remaining-differences', 'screens-table', 'collapse-ac', 'collapse-sources'], callouts: { WARNING: ['remaining-differences'] } },

  { name: '3d requirement draft', kind: 'requirement', data: { status: 'draft', owner: '', unknown_fields: ['scope', 'api', 'data', 'permissions', 'risks'], open_questions: 3 }, layout: 'standard', blocks: ['not-ready', 'questions-first', 'empty-summary'], callouts: { NOTE: ['not-ready'] } },
  { name: '3e requirement source changed', kind: 'requirement', data: { status: 'active', owner: 'Lan Nguyễn', unknown_fields: ['user guide', 'technical doc'], snapshot: true, requires_spec_review: true, proposed_criteria: 1, downstream_artifacts: 4 }, layout: 'standard', blocks: ['source-changed', 'read-only-view', 'trace-diagram', 'proposals', 'empty-summary'], callouts: { CAUTION: ['source-changed'], NOTE: ['read-only-view'] } },
  { name: '3f requirement done', kind: 'requirement', data: { status: 'done', owner: 'Hà Phạm', snapshot: true, downstream_artifacts: 5 }, layout: 'compact', blocks: ['compact', 'read-only-view', 'trace-diagram', 'empty-summary'], callouts: { NOTE: ['read-only-view'] } },

  { name: '4a guide task', kind: 'user-guide', data: { scope: 'task', steps: 5, irreversible_steps: 1, verified_images: 1, missing_images: 1, error_messages: 2, coverage_status: 'selected' }, layout: 'standard', blocks: ['numbered-steps', 'irreversible-step', 'inline-image', 'error-table', 'coverage-compact', 'missing-images'], callouts: {} },
  { name: '4b guide role', kind: 'user-guide', data: { scope: 'role', steps: 3, coverage_status: 'gap' }, layout: 'standard', blocks: ['role-table', 'numbered-steps', 'coverage-gap'], callouts: {} },

  { name: '4c api reference', kind: 'technical-doc', data: { doc_type: 'api-reference', audience: 'api-consumer', endpoints: 2, has_examples: true, error_codes: 5, unverified_required: ['pagination', 'rate limit'] }, layout: 'standard', blocks: ['endpoint-table', 'examples', 'error-table', 'not-verified'], callouts: {} },
  { name: '4d architecture note', kind: 'technical-doc', data: { doc_type: 'architecture-note', audience: 'maintainer', components_in_flow: 5, inferences: 1, framework_evidence: true }, layout: 'standard', blocks: ['decision-first', 'flow-diagram', 'inference-label', 'component-table'], callouts: {} },

  { name: '4e plan large', kind: 'plan', data: { task_count: 6, phase_count: 3, approval_required: ['migration', 'package', 'env'], parallel_allowed: true }, layout: 'standard', blocks: ['separate-approval', 'task-diagram', 'parallel-mark', 'ac-matrix', 'collapse-context'], callouts: { IMPORTANT: ['separate-approval'] } },
  { name: 'spec draft with required architecture', kind: 'spec', data: { architecture_gate_status: 'required', acceptance_criteria_count: 4, manual_criteria_count: 1, body_lines: 90 }, layout: 'standard', blocks: ['summary-first', 'architecture-required', 'manual-criteria', 'ac-table', 'collapse-context'], callouts: { IMPORTANT: ['architecture-required'], NOTE: ['manual-criteria'] } },
  { name: 'spec revision, long, blocked gate', kind: 'spec', data: { architecture_gate_status: 'blocked', acceptance_criteria_count: 2, low_confidence_assumptions: 1, supersedes: '.sdcorejs/specs/nestjs/2026-11-20-10-00-settlement.md', body_lines: 180 }, layout: 'standard', blocks: ['summary-first', 'gate-blocked', 'low-confidence-assumptions', 'revision-note', 'split-suggestion', 'collapse-context'], callouts: { CAUTION: ['gate-blocked'], WARNING: ['low-confidence-assumptions'], NOTE: ['revision-note', 'split-suggestion'] } },
  { name: '4f plan small', kind: 'plan', data: { task_count: 3, phase_count: 1, approval_required: [] }, layout: 'standard', blocks: ['ac-inline', 'collapse-context'], callouts: {} },
];
