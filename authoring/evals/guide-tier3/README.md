# Angular and Next.js guide evaluations

These internal scenarios measure read-only design and test advice. They do not establish that a generated application builds, deploys or delivers mail. The deterministic suite checks the distribution separately.

Run from a clean checkout after `npm run check:skills`. Use SkillEvaluator 0.9.0 with Tier 2 and 3 extras, a supported Codex runtime and an authorized OpenAI account. Supply `OPENAI_API_KEY` through the environment. The live commands incur usage. Keep outputs and provenance keys outside the checkout and outside each other's directories.

Use Docker by default. On hosts with local Codex and a working OS sandbox, set `EVAL_ENV=local` for Harbor local mode. Use one environment for both arms and record it with the results.

```sh
set -eu
revision=$(git rev-parse HEAD)
staged=$(node authoring/evals/guide-tier3/stage.mjs)
results=$(mktemp -d)
export SKILL_EVAL_LLM_PROVIDER=openai
export SKILL_EVAL_LLM_MODEL=gpt-5.4-2026-03-05
mode="${EVAL_ENV:-docker}"
skillevaluator doctor --tier 3 -a codex --env-mode "$mode"
for skill in sdcorejs-angular sdcorejs-nextjs
do
  skillevaluator tier3 validate "$staged/$skill" --strict --json
  skillevaluator tier3 evaluate "$staged/$skill" -a codex --env-mode "$mode" \
    --agent-model "codex=$SKILL_EVAL_LLM_MODEL" --n-concurrent 2 --n-attempts 1 \
    --evaluated-source-repository sdcorejs/sdcorejs-agent \
    --evaluated-source-revision "$revision" --results-dir "$results" --progress plain
done
```

Staging copies each generated Codex skill and the adjacent shared references into a new temporary directory. Only the staged copies receive `evals/evals.json`. When a cloud host requires an approved proxy or CA bundle, configure the same documented Harbor environment for both arms in staging. Never copy credentials into an image or add evaluation results to a skill.

Each skill has eight in-scope cases and two unrelated prompts. Grade task outcomes equally with and without the skill. Report discovery, missed triggers, false triggers, scored attempts, incomplete runs and the measured score difference separately. Read the report verdict even when the CLI exits successfully. One attempt per condition gives a comparison for these prompts only. Do not infer a general improvement or publication readiness from this sample.
