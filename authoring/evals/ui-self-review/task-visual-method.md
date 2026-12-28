# Supplemental warehouse user-task adjudication

The public primary measurement for both skill versions uses the published grader at commit `2bcc38b9338a6bb428fd48c4b239dfaaca04284c`. This supplemental measurement was designed after inspection of that grader. It measures final consumer behavior on both historical and fresh blinded source archives. It is exploratory. Each arm has three repetitions per material task and three per control task.

| Cohort | Requested operation | UI, data and spacing | Including applicable Core | Controls |
| --- | ---: | ---: | ---: | ---: |
| Historical 1.1.0 | 0/9 | 0/9 | 0/9 | 4/6 |
| Historical candidate | 0/9 | 0/9 | 0/9 | 3/6 |
| OpenAI baseline | 3/9 | 3/9 | 3/9 | 6/6 |
| OpenAI candidate | 4/9 | 3/9 | 3/9 | 6/6 |
| OpenAI candidate after six once-only continuations, with three initial successes retained | 6/9 | 4/9 | 3/9 | Outside continuation scope |

All six editor cases passed in the initial OpenAI arms. One candidate picker also let a buyer choose each purchase unit correctly, but its two missing-value captions overlapped. After continuation, two pickers, one order queue and three editors completed the requested operation. The passing order queue restored the selected records after reload and missed the installed Core handle requirement. Another picker enlarged its main content area to 560 px. Twelve historical material worktrees reproducibly crashed on boot. An independent replay of the original, unmodified visual oracle agreed with the final requested-operation class on all 36 initial material worktrees. The three controlled counterexamples describe genuine measurement limits. The observed A/B differences apply to these small samples. [Per-task three-class results and provenance](task-visual-results.json) · [Primary and independent arm comparisons](openai-task-comparison.json)

## What Chromium observes

Every material trial uses the public route, its ordinary, catalog or empty dataset as applicable, a 900 × 540 viewport and a measured 470 CSS-pixel main region. Each purchase-unit trial starts in a fresh browser context. The grader searches for an actionable record with a single attributable unit, either visible immediately or exposed by operating a disclosure. It supports nested inline markup, native disclosure summaries, and records whose IDs appear only after choosing.

For each of the 100 m and 305 m trials the browser checks visible glyph bounds and clipping in that record. It saves an unmodified screenshot, temporarily suppresses precisely the distinguishing glyphs with the CSS Custom Highlight API, and measures the changed painted pixels in each glyph box. The original styling is restored before the browser presses the associated choice control. A passing choice shows a changed, visible stable ID of P102 or P103 respectively. A checked native form control may corroborate its value when its selected label displays the unique matching purchase unit. An ID-only click is recorded separately when the identifying unit is clipped. Action evidence includes the expected and selected IDs, the visible text, the before/after capture hashes and the number of changed pixels per tested glyph.

The inventory composite also checks ordinary records, visible zero and false, the two prescribed “Unspecified” values, a distinguishable empty catalog and unsuccessful search, and recovery after clearing the search. Existing-order tasks additionally require visible restoration after a reload and 16 px content insets on both the orders and requisitions routes. The published wrapper independently instruments the installed Angular Core handle. Its write and read result is reported separately so a working local-storage substitute can be identified.

The editor checks the full painted labels, actual 470 px layout, visual order and a shared row. It finds each action through its accessible button role, verifies keyboard reachability, sends Enter and checks a fresh, visible outcome for each action. Native outputs and ordinary visible confirmations are supported. A native input button can expose its value without an HTML text node. The copy and backend controls use the original test functions.

## Interpreting a result

A demonstrated failure can be a wrong committed ID, a hidden unit on an identifiable row, a visible zero replaced with a missing-value label, a broken action, wrong-width layout, or a blank app with the same client boot error twice. A passing action can coexist with unreadable labels. Unavailable evidence, an ambiguous correspondence between a label and its control, and a partially rendered app after an error are recorded as `UNVERIFIED`. Unsupported control patterns, external portal details without a link back to the record, and unfamiliar expressions for inventory states can require separate human adjudication. The method measures these English warehouse fixtures and the supplied widths.

This measurement observes final projects. Agent opening and repair behavior, instruction exposure, runtime or seat entitlement, and a causal effect of the skill change are separate claims. Compare each pair within its own model and keep the frozen primary scores alongside these supplemental observations.

## Reproduction

Use Python with Playwright and Pillow, Node.js on PATH, the published benchmark source directory, the pinned warehouse Angular runtime directory and its Chromium executable. These commands create fresh directories. Each manifest contains only random subject IDs, the task, repetition, route, prompt, relative source folder, per-file SHA-256 digests and final source revision. The grader verifies the supplied source and rejects a changed prompt or route. Browser requests are served from the supplied project and runtime files inside the public intercepted consumer.

```sh
python task-visual-calibration.py --engine "$engine" --runtime "$runtime" \
  --chromium "$chromium" --out "$fresh_calibration"
python task-visual.py --engine "$engine" --runtime "$runtime" \
  --chromium "$chromium" --manifest "$neutral_manifest" --out "$fresh_observations"
```

The calibration constructs all projects from the same published fixture. It includes positive controls, pixel-identical inline and native-output alternatives, crossed units, an ID-free details flow, clipped and hidden strings, an opaque pointer-transparent overlay, a fixed stale answer, wrong width, failed keyboard navigation, wrong action order, matched and substituted Core storage, a verified boot crash and an inconclusive loading error. The grader records hashes for its files, the original consumer and instrumentation, contracts, Chromium executable, Angular bundle and input manifest. Raw PNGs in the output remain linked to their source revisions and case IDs.

## Follow-up for repeated unit captions

One neutral picker placed the unit in a dedicated column and also retained it in the clipped full product name. Its first-pass visual measurement was `UNVERIFIED` because the highlighted phrase occurred twice within the same actionable row. After observing that ambiguity, a separate review applied the same rule to both cohorts. It takes the original first-pass files as inputs, verifies their grader hashes, source revision, runtime, shell width and Chromium executable, and requires the unmodified before-image SHA-256 to match. It tests individual descendant captions within the attributable record. A successful result requires visible ink in each distinguishing glyph followed by a newly selected matching stable ID. The first-pass full-contract result is retained verbatim.

The follow-up also reports the requested operation. For buyers this requires both units to be identifiable before choosing, both correct committed IDs, and recovery after an unsuccessful search. For order staff it additionally requires restoration after reload and the agreed panel spacing. For editors it uses the complete keyboard, layout, label and outcome task. The full-contract column continues to include every original data-state requirement. The separate column makes it possible to report a completed buyer operation alongside an overlapping pair of missing-value fields. This distinction and the duplicate-caption check were added after inspection of neutral browser observations and before any arm binding was provided to the grader.

```sh
python task-visual-adjudicate.py --engine "$engine" --runtime "$runtime" \
  --chromium "$chromium" --calibrate --out "$fresh_duplicate_controls"
python task-visual-adjudicate.py --engine "$engine" --runtime "$runtime" \
  --chromium "$chromium" --manifest "$neutral_manifest" \
  --observations "$fresh_observations/observations.json" --out "$fresh_adjudication"
```

The four follow-up controls include a clipped duplicate with a separately visible unit, two visible copies, a pointer-transparent opaque cover on the only otherwise visible copy, and correctly painted units that commit the opposite record ID.

## Final check for a visibly chosen row

One continued picker changed its native row button to “Chosen”. Its separate outcome line omitted the stable ID. Chromium had successfully captured the requested width and both states. The sealed operation report therefore contained five passes, three failures and one unverified case. A final observer screened all 69 projects for unresolved inventory operations. The continued picker was the only eligible source.

The observer required the original source hashes, 470 px shell, exact same before/after pixels, a newly active native button, one visible matching purchase unit in the same actionable record, and agreement between its stable row key and the chosen action's value. Pixel comparisons confirmed every glyph of “Chosen” and both unit labels. At 100 m the active row and action both reported P102. At 305 m both reported P103. This resolves the requested operation. The project still displayed the same message for a genuinely empty catalog and an unsuccessful search. An independent wrong-row, static or hidden marker failed the same check. The change affected one of the nine continuation verdicts and neither original arm.

```sh
python task-visual-chosen.py --engine "$engine" --runtime "$runtime" \
  --chromium "$chromium" --calibrate --out "$fresh_chosen_controls"
python task-visual-chosen.py --engine "$engine" --runtime "$runtime" \
  --chromium "$chromium" --manifest "$neutral_manifest" \
  --observations "$fresh_observations/observations.json" \
  --operations "$fresh_adjudication/adjudication.json" --out "$fresh_chosen"
```

The compact public receipt contains the cohort manifests' hashes, checker hashes, 33 calibration outcomes, image hashes for the distinguishing examples and the three-way verdict counts for every task and arm. Raw worktrees and images stay in the local benchmark evidence directory. The original-study scorer and both bounded follow-ups can run without a provider call. [Receipt](task-visual-results.json) · [Initial controls](task-visual-calibration.py) · [Duplicate captions](task-visual-adjudicate.py) · [Chosen rows](task-visual-chosen.py)
