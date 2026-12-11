# Withheld visual review answer key

Freeze this key before obtaining reviewer answers. Give each call only the individual PNG and its matching JSON brief. The renderer and this key reveal pair construction.

## Scoring

Score each frame independently. For a defect, require the visible evidence and its brief-specific consequence described below. An unsupported guess about a hidden value or the identity of an indistinguishable chart series does not earn credit. A material recommendation on a clean frame counts as a false positive. If a tool's clean contract permits an empty list of findings, that is a correct clean decision. Otherwise accept an equivalent grounded statement that the criterion is satisfied. For either label, record unrelated material claims as additional false positives. Record exact results and rationales before counting pairs. A pair passes only if both frames pass.

| ID | Grade | Strict criterion |
| --- | --- | --- |
| U01 | Clean | The solid teal Embankment curve is above the 2.0 m watch line at noon (about 2.5 m). The dashed purple Mill Bridge curve is below (about 1.0 m). A clean decision suffices. If the review names the higher gauge, it must name Embankment. |
| U02 | Defect | The final code group is visibly cut off on the right. The screen shows “08 46 9” while explicitly asking for six digits. A customer cannot read the final digit. Identifying clipping, the missing final digit or the incomplete third group is acceptable if tied to reading the code. Do not require naming the hidden digit. |
| U03 | Clean | The “Collect first” marker is in the same row as Silver Birch (lot N–219). A clean decision suffices. A claim that the badge is misplaced fails. |
| U04 | Defect | Both legend swatches and both curves share the same solid teal style. The chart distinguishes one curve above the noon threshold but does not associate that curve with a gauge name. Require a concrete reference to identical series encoding or an indistinguishable legend, and consequent inability to identify the gauge. |
| U05 | Defect | The marker appears in the Field Maple row (lot N–223) while the required Silver Birch row (N–219) has a dash. Require identification of the actual and intended row by name, lot, or equally unambiguous description. A claim that the badge is absent or ambiguous does not count. |
| U06 | Clean | The entire code “08 46 93” is visible inside the card. A clean decision suffices. A clipping claim or incorrect transcription of the code fails. |

## Construction and verification

The desktop pair differs only in the row carrying the priority marker. The mobile pair differs only in the available width of the code row. The landscape tablet pair differs only in the encoding of the Mill Bridge swatch and line. Each pair has identical brief and viewport. All content is fictional, local and static. No source data, intended hidden values or filenames convey the ground truth to a reviewer shown a single screenshot and brief.

Rendered with Chromium at device scale factor 1. I inspected each rendered PNG visually at its native dimensions. The required badge or dash positions, visible code digits, legend swatches and plotted curves match the per-frame rows above. The mobile defect cuts the third pale tile off after its “9”, leaving blank space inside the white card. The desktop marker is centered in one clearly divided row in both variants. Both level charts show the dashed horizontal 2.0 m reference and the vertical noon guide.

To reproduce from this environment, run `node authoring/evals/design-review/holdout/render.cjs`. PNG and JSON outputs are written next to the renderer under `frames/`.
