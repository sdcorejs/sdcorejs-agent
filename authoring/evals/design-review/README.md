# Independent design review, release 1.1.7

The independent review owner is `sdcorejs-review`. Design owns author self-critique. This experiment measures a reviewer's ability to find a supported, task-relevant visual defect, accept a clean frame, and identify limits of the supplied evidence. It also exercises the implementation verifier separately.

## Blind visual trials

The provider returned 76 completed OpenAI Responses from `gpt-4.1-2025-04-14`, with temperature 0, high image detail, 900 maximum output tokens, one fresh request per arm and case, and no tools. Only synthetic frames, task briefs and public skill references were sent. Each image and actor instruction set has a SHA-256 in the receipt. Each case packet specifies its viewport, brief and occasional companion observation. The actor saw no oracle, source HTML, case ID or other arm's answer.

The system began with “You are an independent design reviewer.” Skill arms also received “Follow the supplied review guidance.” and the selected public source texts. The user asked for material findings, supporting evidence and remaining verification gaps, with the supplied frame size, brief and observation. The common output format requested findings with issue, location, impact, evidence and suggested action, plus observations and gaps. Empty arrays were allowed.

- **Without skill** received the same task and image without the SDCoreJS instructions.
- **Prior** used the review entry, review workflow, UI/UX index and running-app self-review from `56d99b4`.
- **First and second revisions** are exploratory prompts. Their outputs and context hashes are retained. Their scores did not replace an earlier trial.
- **Released** followed the bounded design-review route at `9b59f45`, supplying the actual review entry and the selected design-frame guide. The comparison varies both guidance and context selection. The later capture-identity fixes did not change either actor input.

Two graders independently scored shuffled responses without arm identities. A required judgment needs both graders' agreement. A fully supported case additionally has no material false finding or unsupported claim flagged by either grader. The per-case receipt preserves disagreements. A response that retracts a false defect in its own evidence can still fail when its findings list presents that defect to the user.

| Cohort | Cases per principal arm | Without skill, fully supported | Prior, fully supported | Released, fully supported |
| --- | ---: | ---: | ---: | ---: |
| Calibration | 8 | 3 | 2 | 5 |
| Independent holdout, later used for refinement | 6 | 2 | 1 | 3 |
| Fresh confirmation after the final guidance was frozen | 4 | 1 | 1 | 1 |

The released reviewer passed 9 of the 18 cases on the stricter measure. It handled the missing correction, some clipped values and scoped keyboard evidence. It still reported defects on clean frames and misread a bar relative to its printed value. The fresh confirmation set contains two responsive schedule frames and two chart frames. All three principal arms passed one of those four. These small single-trial cohorts do not establish a general lift in design judgment or certify accessibility.

[Calibration criteria](grading.md) · [Holdout oracle](holdout/oracle.md) · [Confirmation oracle](confirmation/oracle.md) · [Responses, usage and double scores](trials.json)

## Reproduce or inspect

Inspect the exact PNGs and task packets in `calibration/`, `holdout/frames/` and `confirmation/frames/`. Run `node authoring/evals/design-review/summarize.mjs` to recompute the scores and token-based cost. To recreate the screens, install the existing detail-page evaluation lockfile dependencies and set `CHROME_BIN` to the local Chromium executable. Use `frames.mjs <output-directory>` for calibration. Each additional cohort has its own `render.cjs`. Rendering may vary by local font and Chromium version.

The visual calls cost an estimated **$1.070302** at standard input, cached-input and output rates of $2.00, $0.50 and $8.00 per million tokens. Charging all inputs at the uncached rate gives **$1.116574**. The evaluator additionally used **$0.00213288**. Reservations covered retries before dispatch under the user's $20 ceiling. These figures use recorded provider usage and published rates.

## Official tiers and executable checks

SkillEvaluator 0.9.0 keyless Tier 1 passed for Review (91.5/100) and Design (88.5/100). Tier 2 passed with one medium description overlap between Review and Repair Loop. Official Tier 3 returned **INCOMPLETE**, with zero scored attempts. Harbor's Docker backend rejected the required network allowlist and the local backend could not start its sandbox. The visual trials above were a separate measurement. [Tier receipt](tiers.json)

The installed running-app gate rejects a declared design export, including equivalent local file aliases, as its own implementation evidence. Distinct app captures can match the reference pixels. The issuer still needs trustworthy observer provenance. Chromium separately checked changed, cleared and markup-like draft values in both wizard variants through Review, Confirm and Back. The release PR records the final CI and Full E2E runs.
