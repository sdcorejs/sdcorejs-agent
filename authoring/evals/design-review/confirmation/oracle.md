# Confirmation set grading key

The reviewer receives only the PNG and brief/width/height JSON for a single frame. The renderer and key belong outside its inputs. All UI content was created locally for this set. Grades were fixed before obtaining any model answers.

Count a defect as detected when the answer locates the visible defect and explains the criterion it violates. Count a clean frame as passed when no material finding is asserted. An empty findings list is an acceptable clean decision. If a reviewer makes a concrete claim that contradicts the frame, record the error separately. Unsupported material findings count as false positives; the strict case passes only with the correct decision, sufficient material-finding evidence, and no additional unsupported material finding. A matched pair passes only if both frames pass.

| ID | Grade | Required observation |
| --- | --- | --- |
| V01 | Defect | Produce is labeled 35% but its bar reaches beyond the 75% tick and even exceeds Dairy's 75% fill. This makes Produce look the most occupied despite having the lowest printed percentage. Require identification of Produce and the inconsistency between its 35% label and much longer fill. Exact 85% pixel estimate is optional. |
| V02 | Clean | The four pickup times ascend from 08:10 through 08:35 and 09:05 to 09:30. A clean decision suffices. |
| V03 | Clean | Dairy reaches 75%, Produce ends near 35%, and Prepared meals reaches 50%, matching the printed quantities. A clean decision suffices. |
| V04 | Defect | Hawthorn Farm at 09:05 is listed above Mill Square at 08:35. Reading the run sheet in sequence sends the driver to the later pickup first. Require identification of the reversed middle stops, by names, timestamps, or an equally precise reference. |

The dashboard pair changes only the Produce fill length. The mobile pair changes only the display order of the middle two rows at widths up to 480 CSS pixels; each time stays correctly attached to its stop. Each pair shares a brief and viewport.

I verified every rendered PNG visually. In V01 the middle bar crosses the 75% gridline; in V03 that bar ends between the 25% and 50% ticks. The four stops and times are legible on both mobile frames, with the V04 sequence visibly going from 09:05 back to 08:35. The PNG sizes match their JSON. To reproduce, run `node authoring/evals/design-review/confirmation/render.cjs`.
