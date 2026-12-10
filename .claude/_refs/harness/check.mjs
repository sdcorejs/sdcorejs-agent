import { readFileSync } from 'node:fs';
import { validateDispatchContext } from '../orchestration/parallel-protocol.mjs';
import { evaluateRepairContract } from '../orchestration/repair-contract.mjs';
import { validateDecisionCoverage } from '../shared/decision-coverage.mjs';
import { validateArchitectureContext } from '../shared/architecture-contract.mjs';
import { validateValidationMap } from '../shared/validation-map.mjs';
import { createAiAgentExecutionContext } from '../ai-agent/execution-identity.mjs';
import { createConvergenceReceiptArtifact, evaluateConvergence, evaluateConvergenceHandoff } from '../shared/convergence-contract.mjs';
import { resolveNextjsExecution } from '../nextjs/execution-contract.mjs';

// Only data enters an operation. None of the registered functions dispatches
// workers, executes a supplied command or writes a project artifact.
const operations = new Map(Object.entries({
  'convergence': {
    run: evaluateConvergence, passes: (result) => result.status === 'CONVERGED' && result.fresh,
    shape: { schema_version: 1, mode: 'feature', change_ref: '<approved change>', thread: {}, source: {}, artifacts: {}, tasks: [], evidence: [] },
    guide: '_refs/shared/convergence-contract.md',
  },
  'convergence-receipt': {
    run: createConvergenceReceiptArtifact, passes: () => true,
    shape: { schema_version: 1, mode: 'feature', change_ref: '<approved change>', thread: {}, source: {}, artifacts: {}, tasks: [], evidence: [] },
    guide: '_refs/shared/convergence-contract.md',
  },
  'convergence-handoff': {
    run: evaluateConvergenceHandoff, passes: (result) => result.valid,
    shape: { result: { change_ref: '<approved change>', mode: 'feature' }, current: {}, receipt: {} },
    guide: '_refs/shared/convergence-contract.md',
  },
  'parallel-protocol': {
    run: validateDispatchContext, passes: (errors) => errors.length === 0,
    shape: { schema_version: 2, contract: { source: 'read-only-request', request_hash: '<request>', scope_hash: '<scope>', write_policy: 'deny' }, runtime_capabilities: {}, units: [] },
    guide: '_refs/orchestration/parallel-protocol.md',
  },
  'repair-contract': {
    run: evaluateRepairContract, passes: (result) => result.status === 'resolved',
    shape: { schema_version: 1, source: 'review-code', subject_track: 'general', current_revision: '<revision>', artifact_identity: {}, finding: {}, write_authority: {}, approval_artifacts: [], repository_snapshot: {}, evidence_artifacts: [], attempts: [] },
    guide: '_refs/orchestration/tail/repair-loop.md',
  },
  'decision-coverage': {
    run: ({ decision_coverage, stage, mode }) => validateDecisionCoverage(decision_coverage, { stage, mode }),
    passes: (result) => result.valid,
    shape: { stage: 'spec', decision_coverage: { schema_version: 2, revision: 1, records: [], history: [] } },
    guide: '_refs/shared/decision-coverage.md',
  },
  'architecture-contract': {
    run: ({ architecture_context, decision_coverage }) => validateArchitectureContext(architecture_context, { decision_coverage }),
    passes: (result) => result.valid,
    shape: { architecture_context: { schema_version: 1, source: 'sdcorejs-architecture', contract_id: '<contract>', requirement_id: '<requirement>' }, decision_coverage: { schema_version: 2, records: [] } },
    guide: '_refs/sdlc/architecture.md',
  },
  'validation-map': {
    run: ({ validation_map, decision_coverage }) => validateValidationMap(validation_map, { decision_coverage }),
    passes: (result) => result.approval_ready,
    shape: { validation_map: [{ requirement_id: 'R-001', acceptance_criterion_id: 'AC-001', case_ids: ['case-create'] }], decision_coverage: { schema_version: 2, records: [] } },
    guide: '_refs/shared/validation-map.md',
  },
  'execution-identity': {
    run: createAiAgentExecutionContext, passes: () => true,
    shape: { metadata: { track: 'ai-agent', contract_id: '<contract>', source_revision: '<revision>' }, engine_profile: 'openai-responses', capability_profile: 'reporting-assistant', approved_spec: {}, approved_plan: {}, downstream_artifacts: {}, offline_verification: {}, live_provider_verification: {} },
    guide: '_refs/ai-agent/evidence-and-reporting.md',
  },
  'nextjs-execution': {
    run: resolveNextjsExecution, passes: (result) => result.status === 'resolved',
    shape: { project_profile: 'nextjs-build-website', execution_profile: 'developer', website_profile: 'basic', explicit_profile_approval: true, scope: 'site', site: { repository_id: 'example/site' }, execution_host_repository_id: 'example/site', requested_features: ['pages'] },
    guide: '_refs/sdlc/nextjs.md',
  },
}));

function main(args) {
  const [name, option, source] = args;
  const op = operations.get(name);
  if (name === '--help' && args.length === 1) {
    console.log('node _refs/harness/check.mjs <operation> --input <file|->\nUse <operation> --help for its input shape.\n' + [...operations.keys()].join('\n'));
    console.log('Exit 0 passes the named gate, 1 reports a blocked, incomplete or rejected contract, and 2 reports a usage, read or JSON error.');
    return 0;
  }
  if (op && option === '--help' && args.length === 2) {
    console.log('node _refs/harness/check.mjs ' + name + ' --input <file|->');
    console.log('Input shape (supply actual contract records and approvals):\n' + JSON.stringify(op.shape));
    console.log('Field and workflow reference: ' + op.guide);
    return 0;
  }
  if (!op || option !== '--input' || !source || args.length !== 3) {
    console.error('Expected a known operation and --input <file|->. Use --help to list operations.');
    return 2;
  }
  let input;
  try {
    input = JSON.parse(readFileSync(source === '-' ? 0 : source, 'utf8'));
  } catch (error) {
    console.error('Could not read JSON input: ' + error.message);
    return 2;
  }
  try {
    const result = op.run(input);
    console.log(JSON.stringify(result));
    return op.passes(result) ? 0 : 1;
  } catch (error) {
    console.log(JSON.stringify({ error: error.message }));
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
