# Spec - Visual craft cho design template và UI review - 2026-12-05 19:30

`draft` · revision 1 · 11 AC (1 manual) · architecture required · track `workflow`

> [!IMPORTANT]
> Architecture gate `required` (tín hiệu `public-api-contract`): spec thêm trường tùy chọn vào `preview.schema.json`, thêm token và label tùy chọn, và một module chấm điểm mới dùng chung cho Design, Review và ui-self-review. Sau khi duyệt spec, chuyển sang `sdcorejs-architecture` trước khi lập plan.

> [!NOTE]
> A-001 chưa xác nhận: đường dẫn module Playwright cục bộ để chụp lại thumbnail chưa được định vị (Chromium đã có trong cache `ms-playwright`). Nếu thiếu, AC-007 phải chờ.

**Summary**

- **Goal:** Bộ skill tạo và review UI đạt độ hoàn thiện thị giác tương đương Claude Design, bằng quy tắc đo được thay vì cảm tính.
- **Scope:** A) quy tắc craft trong `_refs/design/uiux`; B) renderer visual-library và thumbnail; C) rubric review craft cùng probe đo DOM, gắn vào Design, Review và ui-self-review.
- **Files:** 4 tạo mới, khoảng 20 sửa, cùng 42 thumbnail và mirror sinh lại.
- **Acceptance:** 11 tiêu chí, 1 manual.
- **Non-goals:** không thêm skill công khai, không đổi enum phân loại UI/UX của review, không phát hành hay tag version.
- **Risks:** xung đột với nguyên tắc "thẩm mỹ chỉ là góp ý"; vỡ tương thích preview cũ hoặc bản địa hóa; thiếu trình duyệt để chụp lại thumbnail.

## Problem & Goals

Audit trên `main @ 719ee82` (canvas https://claude.ai/artifact/9WC77szqgxEiRdu832yzBJ) cho thấy bộ skill đã chặt về hành vi, trạng thái, accessibility và fidelity, nhưng chưa có lớp craft đo được. Template của visual-library dùng chữ 10–12px, status là chữ xám, icon điều hướng là ô vuông giữ chỗ, KPI thiếu kỳ và delta, form lặp nút chính, detail lồng card trong card. Phía review chỉ có 3 rule chung trong `visual.md`; mọi khác biệt màu, radius, mật độ đều chỉ là góp ý, không có rubric hay ngưỡng.

Mục tiêu: (1) Design và implementer có hệ quy tắc craft đo được và vòng tự phê bình trên bản render; (2) template mặc định đạt chuẩn của các màn tham chiếu trên canvas; (3) Review đo được độ lệch craft và phân loại đúng giữa lỗi ảnh hưởng tác vụ, lệch quy ước dự án và góp ý thuần thẩm mỹ.

## Requirements

- R-001 - Thêm `_refs/design/uiux/craft.md` gồm rule UX-CRAFT-01…10 và danh sách trope bị loại, đăng ký trong catalog/index; `visual.md` và `frontend-design.md` dẫn tới. Nguồn: lựa chọn của người dùng (A). Owner: `github.com/sdcorejs/sdcorejs-agent`.
- R-002 - Design track chấm preview và handoff bằng rubric craft trên bản render, sửa tối đa 2 vòng, ghi rõ độ lệch được chấp nhận hoặc giới hạn khi không có trình duyệt.
- R-003 - Renderer visual-library tạo output đạt quy tắc craft cho các family vận hành và website: thang chữ có sàn, status dạng badge có tone, bộ icon stroke, toolbar lọc, chân bảng, KPI có kỳ/delta, form một hành động chính, detail không lồng card, nội dung mặc định thực tế.
- R-004 - Hợp đồng preview mở rộng theo kiểu cộng thêm tùy chọn; preview cũ, ví dụ cũ và bundle bản địa hóa cũ vẫn hợp lệ.
- R-005 - Chụp lại toàn bộ 42 thumbnail mặc định, gắn với library revision mới.
- R-006 - Thêm `_refs/shared/review-visual-craft.md` (8 tiêu chí, probe, điểm → kết luận, ánh xạ finding) và gắn vào phần UI/UX của `sdcorejs-review` và bước sau triển khai của `ui-self-review`.
- R-007 - Thêm `_refs/shared/visual-craft.mjs`: hàm chấm điểm thuần từ bản ghi style đã đo cùng đoạn thu thập chạy trong trình duyệt, không phụ thuộc thêm.
- R-008 - Giữ vệ sinh pack: nguồn tiếng Anh, mirror đồng bộ, toàn bộ test repository xanh.

## Decisions

- D-001 - Phạm vi: làm cả A + B + C trong một contract. Nguồn: người dùng chọn phương án 1.
- D-002 - Rule craft đo **độ nhất quán với thang của chính dự án**; bộ giá trị dự phòng (6 cỡ chữ, bước 4px, một accent, năm tone trạng thái) chỉ áp dụng khi dự án chưa có token. Không rule nào áp palette, radius hay số màu tuyệt đối lên dự án đã có hệ thống.
- D-003 - Không thêm phân loại review mới. Lỗi craft che dữ liệu hoặc hành động → `functional` hoặc `accessibility`; lệch token/quy ước đã chấp nhận → `convention`; còn lại → `aesthetic` (giữ trần Minor/Low/Info). Nhãn "craft-advisory" trên canvas tương ứng `aesthetic`. `review-contract.mjs` giữ nguyên.
- D-004 - Hợp đồng preview chỉ cộng thêm tùy chọn: `content.column_roles`, `content.status_tones`, `content.navigation_icons`, `metrics[].delta`, `metrics[].delta_tone`, `metrics[].period`; token tùy chọn `success`, `warning`, `danger`, `info`; label tùy chọn. Bundle bản địa hóa thiếu label mới thì renderer bỏ phần tử phụ thuộc, không chèn chữ tiếng Anh.
- D-005 - Ngưỡng Design: preview bàn giao đạt ≥ 14/16 hoặc ghi độ lệch được chấp nhận; tối đa 2 vòng sửa. Điểm là bằng chứng tự review, không phải cổng chặn của Review hay Ship.
- D-006 - Probe là một module thuần trong `_refs/shared`, chạy được offline với fixture; phần thu thập trong trình duyệt chỉ đọc computed style, không mạng, không ghi.

## Assumptions

- A-001 - Có module Playwright cục bộ dùng được với Chromium trong cache `ms-playwright`. Nguồn: suy luận từ cache; độ tin cậy trung bình; không chặn spec. Nếu sai, AC-007 và phần browser của AC-004 phải chờ. Xác minh bằng cách định vị module trước khi thực thi. Owner: executor.
- A-002 - Người dùng preview chỉ dựa vào schema đã công bố, nên trường cộng thêm tùy chọn không làm vỡ họ. Nguồn: suy luận; độ tin cậy cao. Xác minh bằng ví dụ cũ và input bản địa hóa cũ trong test.
- A-003 - Các màn tham chiếu trên canvas là đích thẩm mỹ người dùng chấp nhận (họ chọn phạm vi sau khi xem). Độ tin cậy trung bình. Xác minh qua việc duyệt spec này và AC-011.

## Architecture gate classification
- Status: required
- Signals: `public-api-contract`
- Rationale/bypass: Thêm trường tùy chọn vào schema preview đóng và bundle label/token, cùng một module chấm điểm dùng chung cho ba consumer (Design, Review, ui-self-review).

## Non-goals

- Không thêm skill công khai mới và không đổi enum `uiux.classification`.
- Không biến điểm craft thành cổng chặn của Review hoặc Ship.
- Không thêm font, gói icon, thư viện chart hay dependency runtime.
- Không đổi luồng approval, ý nghĩa `design-feedback-only` của lựa chọn visual hay quyền ghi của Review.
- Không phát hành, bump version hay tag trong contract này.

## Architecture

Ba phần dùng chung một nguồn sự thật: rule ID UX-CRAFT-* trong `craft.md`. Design đọc rule khi lập design plan và chấm bản render ở Pass 2. Renderer hiện thực bộ giá trị dự phòng làm mặc định, nhưng token của dự án luôn đè lên. Review và ui-self-review gọi `visual-craft.mjs` trên DOM đã render để lấy số đo (P-TYPE, P-SPACE, P-ALIGN, P-COLOR, P-COMP), còn các tiêu chí phán đoán (phân cấp, trình bày dữ liệu, độ thực của nội dung) trích vùng và ảnh chụp. Finding đi qua hợp đồng review hiện có theo D-003. Khi không render được, kết luận ghi `rendered NOT RUN` và chỉ báo phần đọc từ mã nguồn.

## Stack profile and technology assumptions
- Track: workflow
- Stack profile: markdown-skill-pack
- Profile evidence: nguồn skill/ref dạng Markdown, helper `.mjs` chạy Node, test `node --test`, mirror qua `npm run sync:skills`.
- Technology assumptions: Node hiện có của repo; Playwright và Chromium chỉ là công cụ tùy chọn cho test trình duyệt và chụp thumbnail (A-001).

## File structure
- `_refs/design/uiux/craft.md` - tạo: UX-CRAFT-01…10, trope, thang dự phòng.
- `_refs/shared/review-visual-craft.md` - tạo: rubric 8 tiêu chí, probe, ngưỡng, ánh xạ finding.
- `_refs/shared/visual-craft.mjs` - tạo: chấm điểm thuần và collector trình duyệt.
- `test/e2e/visual-craft.test.mjs` - tạo: test offline cho probe.
- `_refs/design/uiux/{catalog.json,index.md,visual.md}`, `_refs/design/frontend-design.md`, `skills/tracks/design/sdcorejs-design.md` - sửa: đăng ký và dẫn rule, vòng render-critique.
- `skills/shared/workflow/review.md`, `_refs/shared/ui-self-review.md` - sửa: nạp rubric cho phạm vi UI.
- `_refs/design/visual-library/{styles.mjs,styles-expanded.mjs,render-pattern.mjs,render-expanded.mjs,library.mjs,preview.schema.json,sample-content.json,README.md}`, `examples/*.json` - sửa: renderer, hợp đồng cộng thêm, nội dung mặc định.
- `_refs/design/visual-library/thumbnails/**` - sinh lại.
- `test/e2e/{design-visual-library,design-thumbnails,uiux-knowledge}.test.mjs`, `test/e2e/design-visual-browser.mjs`, `package.json` - sửa: test mới và danh sách test.
- `.claude/skills/`, `plugin/skills/`, `codex/skills/`, `.cursor/rules/sdcorejs-agent.mdc` - sinh lại bằng `npm run sync:skills`.

## Acceptance criteria

| ID | Criterion | Verification |
|---|---|---|
| AC-001 | `craft.md` có UX-CRAFT-01…10, mỗi rule đủ Applies/Excludes/Do/Avoid/Verify như các ref uiux khác; catalog có reference `craft`; `select-references.mjs` trả về nó cho topic `craft`/`polish`. | automated - uiux-knowledge |
| AC-002 | Rule craft chỉ đo độ nhất quán với token dự án; thang dự phòng chỉ áp khi không có token; test hiện có về góp ý thẩm mỹ vẫn xanh. | automated - uiux-knowledge, uiux-review-regression |
| AC-003 | `frontend-design.md` Pass 2 và `sdcorejs-design` mô tả vòng render → probe → chấm → sửa, ngưỡng 14/16, tối đa 2 vòng, ghi độ lệch, giới hạn khi không có trình duyệt. | automated - design contract test |
| AC-004 | Preview mặc định của op-list, op-dashboard, op-form, op-detail ở 1280px: không chữ nội dung < 12px, ô dữ liệu ≥ 13px, ≤ 6 cỡ chữ trong vùng chính, ≥ 90% giá trị spacing theo bước 4px, một nút chính mỗi vùng. | automated - browser test qua visual-craft |
| AC-005 | HTML render có status dạng badge kèm nhãn khi `column_roles` khai báo, KPI có kỳ/delta khi có dữ liệu, icon điều hướng stroke hoặc không icon (không ô vuông giữ chỗ), form không lặp nút chính, detail không lồng card và không lặp bảng list. | automated - design-visual-library |
| AC-006 | Ví dụ cũ, input bản địa hóa cũ không có khóa mới vẫn validate và render; trường mới được validate (enum, độ dài); tone lạ bị từ chối; bundle bản địa hóa thiếu label mới không sinh chữ tiếng Anh. | automated - design-visual-library |
| AC-007 | 42 thumbnail được chụp lại, `thumbnails/index.json` gắn library revision mới, test thumbnail xanh. | automated - design-thumbnails (phụ thuộc A-001) |
| AC-008 | `review-visual-craft.md` định nghĩa 8 tiêu chí, probe, ngưỡng và ánh xạ finding theo D-003; `sdcorejs-review` và `ui-self-review` chỉ nạp nó cho phạm vi UI; Review vẫn read-only; `review-contract.mjs` không đổi. | automated - review-contract, uiux-knowledge |
| AC-009 | `visual-craft.mjs` cho kết quả xác định với fixture, từ chối input sai dạng, collector không có network hay ghi file. | automated - visual-craft.test |
| AC-010 | `npm run sync:skills` cập nhật mirror; kiểm tra nguồn tiếng Anh và mirror xanh; `npm run test:e2e:repository` xanh. | automated |
| AC-011 | So op-list, op-dashboard, op-form, op-detail ở 1280px và 390px với màn tham chiếu trên canvas; chấm rubric ≥ 14/16. | manual - reviewer, có ảnh chụp |

## Risks & mitigations
- **Risk:** Rule craft mâu thuẫn nguyên tắc "thẩm mỹ chỉ là góp ý" và test hiện có. -> **Mitigation:** D-002 và D-003; giữ nguyên `review-contract.mjs`; AC-002, AC-008.
- **Risk:** Mở rộng schema làm vỡ consumer cũ hoặc trộn tiếng Anh vào bản địa hóa. -> **Mitigation:** chỉ cộng thêm tùy chọn, quy tắc bỏ phần tử khi thiếu label; AC-006.
- **Risk:** Không có trình duyệt để chụp thumbnail hoặc chạy test browser. -> **Mitigation:** A-001 xác minh trước khi thực thi; AC-007 và phần browser của AC-004 giữ trạng thái chưa xác minh, không báo pass.
- **Risk:** Phạm vi lớn (ba phần, ~24 file). -> **Mitigation:** plan chia đợt theo A → C → B, mỗi đợt có test tập trung; B có thể tách contract riêng nếu architecture yêu cầu.

## Out of scope (deferred)
- Bổ sung probe vào `ui-review-loop.mjs` để tự động chặn — defer đến khi rubric chạy ổn định trên dự án thật.
- Theme mới hoặc chế độ tối cho visual-library — defer đến khi có yêu cầu cụ thể.
- Áp rubric cho mobile native — defer đến khi có nguồn accessibility nền tảng tương ứng.

<details>
<summary>spec_context</summary>

```yaml
spec_context:
  source: sdcorejs-spec
  decision_coverage:
    schema_version: 1
    revision: 1
    records:
      - id: R-001
        type: requirement
        statement: Add _refs/design/uiux/craft.md with UX-CRAFT-01..10 and a trope reject list, registered in the uiux catalog and index and linked from visual.md and frontend-design.md.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-002
        type: requirement
        statement: The design track scores rendered previews and handoffs with the craft rubric, fixes at most two rounds, and records accepted deviations or the browser limitation.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-003
        type: requirement
        statement: The visual-library renderer meets the craft rules for operational and website families.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-004
        type: requirement
        statement: The preview contract grows only through optional fields; existing previews, examples and localized bundles stay valid.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-005
        type: requirement
        statement: All 42 default thumbnails are recaptured and bound to the new library revision.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-006
        type: requirement
        statement: Add _refs/shared/review-visual-craft.md and load it for UI scope in sdcorejs-review and ui-self-review.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-007
        type: requirement
        statement: Add _refs/shared/visual-craft.mjs, a pure scorer over measured style records plus a read-only browser collector, with no new dependency.
        source: explicit-user
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: R-008
        type: requirement
        statement: Keep English-only source, synchronized mirrors and a green repository suite.
        source: authoritative-contract
        status: active
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        owner_module_id: null
        task_refs: []
      - id: AC-001
        type: acceptance-criterion
        statement: craft.md ships UX-CRAFT-01..10 in the uiux rule format and the catalog selects it.
        behavior: select-references returns the craft reference for craft or polish topics.
        expected_result: uiux-knowledge tests pass with the new reference and rule IDs.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-001]
        task_refs: []
      - id: AC-002
        type: acceptance-criterion
        statement: Craft rules measure consistency with project tokens and keep preferences advisory.
        behavior: Fallback values apply only when no source tokens exist.
        expected_result: Existing aesthetic-advisory regression tests stay green.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-001, R-006]
        task_refs: []
      - id: AC-003
        type: acceptance-criterion
        statement: Design guidance describes the render-critique loop.
        behavior: frontend-design Pass 2 and sdcorejs-design require render, probe, score and fix with threshold 14 of 16 and at most two rounds.
        expected_result: A design contract test finds the loop, threshold, deviation record and browser limitation.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-002]
        task_refs: []
      - id: AC-004
        type: acceptance-criterion
        statement: Default operational previews meet measured craft thresholds.
        behavior: op-list, op-dashboard, op-form and op-detail render at 1280px.
        expected_result: No content text below 12px, data cells at least 13px, at most six sizes, at least 90 percent spacing on the 4px step, one primary action per region.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-003, R-007]
        task_refs: []
      - id: AC-005
        type: acceptance-criterion
        statement: Rendered HTML carries the craft structures.
        behavior: Declared status columns render tone badges with labels, metrics show period and delta when supplied, navigation uses stroke icons or none.
        expected_result: Forms have one primary action and detail has no nested cards or duplicated list.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-003]
        task_refs: []
      - id: AC-006
        type: acceptance-criterion
        statement: The preview contract stays backward compatible.
        behavior: Old examples and old localized inputs without new keys validate and render; new fields are validated.
        expected_result: Unknown tones are rejected and localized bundles missing new labels emit no English text.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-004]
        task_refs: []
      - id: AC-007
        type: acceptance-criterion
        statement: Thumbnails match the new library revision.
        behavior: All 42 default thumbnails are recaptured.
        expected_result: thumbnails/index.json binds the new revision and design-thumbnails tests pass.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-005]
        task_refs: []
      - id: AC-008
        type: acceptance-criterion
        statement: The craft rubric is wired into review without changing the review contract.
        behavior: sdcorejs-review and ui-self-review load review-visual-craft.md only for UI scope.
        expected_result: Review stays read-only, review-contract.mjs is unchanged and finding mapping follows D-003.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-006]
        task_refs: []
      - id: AC-009
        type: acceptance-criterion
        statement: The craft probe is deterministic and safe.
        behavior: visual-craft.mjs scores fixture records and rejects malformed input.
        expected_result: Identical input yields identical scores; the collector performs no network or file writes.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-007]
        task_refs: []
      - id: AC-010
        type: acceptance-criterion
        statement: Pack hygiene holds.
        behavior: npm run sync:skills regenerates mirrors.
        expected_result: English-only, mirror and npm run test:e2e:repository checks pass.
        verification_kind: automated
        blocking: true
        requirement_refs: [R-008]
        task_refs: []
      - id: AC-011
        type: acceptance-criterion
        statement: Rendered templates reach the canvas reference quality.
        behavior: A reviewer compares op-list, op-dashboard, op-form and op-detail at 1280px and 390px with the canvas references.
        expected_result: Each scores at least 14 of 16 on the rubric with captures attached.
        verification_kind: manual
        blocking: true
        requirement_refs: [R-003, R-005]
        task_refs: []
      - id: A-001
        type: assumption
        statement: A local Playwright module usable with the cached Chromium exists for browser tests and thumbnail capture.
        source: inferred
        confidence: medium
        status: proposed
        blocking: false
        evidence_refs: [EVIDENCE-MS-PLAYWRIGHT-CACHE]
        consequence_if_wrong: AC-007 and the browser part of AC-004 stay unverified until a module is available.
        validation_method: Locate the module path before execution and run the existing browser test.
        owner: executor
        rationale: Chromium builds are present in the ms-playwright cache; the module path is not yet located.
        impacted_refs: [AC-004, AC-007]
      - id: A-002
        type: assumption
        statement: Preview consumers rely only on the published schema, so optional additions do not break them.
        source: inferred
        confidence: high
        status: proposed
        blocking: false
        evidence_refs: [EVIDENCE-PREVIEW-SCHEMA]
        consequence_if_wrong: A consumer relying on undocumented output structure may need adjustment.
        validation_method: Render old examples and old localized inputs in tests.
        owner: executor
        rationale: The schema is closed and validated, which limits undocumented coupling.
        impacted_refs: [R-004, AC-006]
      - id: A-003
        type: assumption
        statement: The canvas reference screens are the accepted aesthetic target.
        source: inferred
        confidence: medium
        status: proposed
        blocking: false
        evidence_refs: [EVIDENCE-CANVAS-9WC77szqgxEiRdu832yzBJ]
        consequence_if_wrong: Renderer styling would need another revision round.
        validation_method: Spec approval and AC-011 comparison.
        owner: user
        rationale: The user chose the full scope after viewing the canvas.
        impacted_refs: [R-003, AC-011]
      - id: D-001
        type: decision
        statement: Deliver A, B and C in one contract.
        question: Which scope should the spec cover?
        selected_value: craft rules, renderer upgrade and review rubric together
        source: explicit-user
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: The user selected option 1 after viewing the audit canvas.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-001, R-003, R-006]
        task_refs: []
      - id: D-002
        type: decision
        statement: Craft rules measure consistency with the project's own scale; fallback values apply only without tokens.
        question: How do craft rules coexist with the advisory-aesthetics principle?
        selected_value: relative consistency rules plus a no-token fallback scale
        source: approved-spec
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Keeps existing token-first and no-universal-value principles while making craft measurable.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-001, AC-002]
        task_refs: []
      - id: D-003
        type: decision
        statement: Craft findings use existing UI/UX classifications; no new enum.
        question: How are craft findings classified in review?
        selected_value: functional or accessibility for task impact, convention for accepted-token drift, aesthetic otherwise
        source: approved-spec
        status: approved
        blocking: true
        scope: public-contract
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Avoids changing review-contract.mjs and keeps preferences non-blocking.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-006, AC-008]
        task_refs: []
      - id: D-004
        type: decision
        statement: The preview contract grows only through optional fields, tokens and labels.
        question: How does the renderer receive status, icon and metric semantics?
        selected_value: optional column_roles, status_tones, navigation_icons, metric delta, delta_tone and period, optional status tokens and labels
        source: approved-spec
        status: approved
        blocking: true
        scope: public-contract
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: The renderer never guesses semantics from strings, and existing inputs stay valid.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-004, AC-006]
        task_refs: []
      - id: D-005
        type: decision
        statement: Design handoff previews reach 14 of 16 or record an accepted deviation, with at most two polish rounds.
        question: What craft threshold applies to design output?
        selected_value: 14 of 16, two rounds, self-review evidence only
        source: approved-spec
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Matches the existing two-round repair cap and keeps Review and Ship gates unchanged.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-002, AC-003]
        task_refs: []
      - id: D-006
        type: decision
        statement: The craft probe is one pure module under _refs/shared with a read-only browser collector.
        question: Where does measurement logic live?
        selected_value: _refs/shared/visual-craft.mjs
        source: approved-spec
        status: approved
        blocking: true
        scope: repository
        owner_repository_id: github.com/sdcorejs/sdcorejs-agent
        rationale: Shared by Design, Review and ui-self-review, testable offline, no dependency.
        supersedes: null
        revisit_condition: null
        convention_impact:
          candidate: false
          category: null
        downstream_refs: [R-007, AC-009]
        task_refs: []
      - id: INV-001
        type: invariant
        statement: Review stays read-only and aesthetic findings never block.
        protected_refs: [R-006, AC-008]
        task_refs: []
        evidence_refs: []
      - id: INV-002
        type: invariant
        statement: Approval gates and design-feedback-only visual selection semantics remain unchanged.
        protected_refs: [R-002, R-003]
        task_refs: []
        evidence_refs: []
      - id: INV-003
        type: invariant
        statement: Reusable skill and ref source stays English-only and locale-neutral.
        protected_refs: [R-008, AC-010]
        task_refs: []
        evidence_refs: []
    history:
      - revision: 1
        active:
          - { id: R-001, type: requirement }
          - { id: R-002, type: requirement }
          - { id: R-003, type: requirement }
          - { id: R-004, type: requirement }
          - { id: R-005, type: requirement }
          - { id: R-006, type: requirement }
          - { id: R-007, type: requirement }
          - { id: R-008, type: requirement }
          - { id: AC-001, type: acceptance-criterion }
          - { id: AC-002, type: acceptance-criterion }
          - { id: AC-003, type: acceptance-criterion }
          - { id: AC-004, type: acceptance-criterion }
          - { id: AC-005, type: acceptance-criterion }
          - { id: AC-006, type: acceptance-criterion }
          - { id: AC-007, type: acceptance-criterion }
          - { id: AC-008, type: acceptance-criterion }
          - { id: AC-009, type: acceptance-criterion }
          - { id: AC-010, type: acceptance-criterion }
          - { id: AC-011, type: acceptance-criterion }
          - { id: A-001, type: assumption }
          - { id: A-002, type: assumption }
          - { id: A-003, type: assumption }
          - { id: D-001, type: decision }
          - { id: D-002, type: decision }
          - { id: D-003, type: decision }
          - { id: D-004, type: decision }
          - { id: D-005, type: decision }
          - { id: D-006, type: decision }
          - { id: INV-001, type: invariant }
          - { id: INV-002, type: invariant }
          - { id: INV-003, type: invariant }
        tombstones: []
  goal_backward_review:
    schema_version: 1
    mode: "sdcorejs-plan:goal-backward"
    stage: spec
    future_gaps:
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-001, path: records.AC-001.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-002, path: records.AC-002.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-003, path: records.AC-003.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-004, path: records.AC-004.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-005, path: records.AC-005.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-006, path: records.AC-006.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-007, path: records.AC-007.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-008, path: records.AC-008.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-009, path: records.AC-009.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-010, path: records.AC-010.task_refs }
      - { code: AC_PLAN_COVERAGE_MISSING, record_id: AC-011, path: records.AC-011.task_refs }
      - { code: INVARIANT_EVIDENCE_TRACE_MISSING, record_id: INV-001, path: records.INV-001.evidence_refs }
      - { code: INVARIANT_EVIDENCE_TRACE_MISSING, record_id: INV-002, path: records.INV-002.evidence_refs }
      - { code: INVARIANT_EVIDENCE_TRACE_MISSING, record_id: INV-003, path: records.INV-003.evidence_refs }
      - { code: INVARIANT_TASK_TRACE_MISSING, record_id: INV-001, path: records.INV-001.task_refs }
      - { code: INVARIANT_TASK_TRACE_MISSING, record_id: INV-002, path: records.INV-002.task_refs }
      - { code: INVARIANT_TASK_TRACE_MISSING, record_id: INV-003, path: records.INV-003.task_refs }
      - { code: REQUIREMENT_PLAN_COVERAGE_MISSING, record_id: R-001, path: records.R-001.task_refs }
      - { code: REQUIREMENT_PLAN_COVERAGE_MISSING, record_id: R-002, path: records.R-002.task_refs }
      - { code: REQUIREMENT_PLAN_COVERAGE_MISSING, record_id: R-003, path: records.R-003.task_refs }
      - { code: REQUIREMENT_PLAN_COVERAGE_MISSING, record_id: R-004, path: records.R-004.task_refs }
      - { code: REQUIREMENT_PLAN_COVERAGE_MISSING, record_id: R-005, path: records.R-005.task_refs }
      - { code: REQUIREMENT_PLAN_COVERAGE_MISSING, record_id: R-006, path: records.R-006.task_refs }
      - { code: REQUIREMENT_PLAN_COVERAGE_MISSING, record_id: R-007, path: records.R-007.task_refs }
      - { code: REQUIREMENT_PLAN_COVERAGE_MISSING, record_id: R-008, path: records.R-008.task_refs }
  architecture_gate:
    valid: true
    required: true
    status: required
    signals: [public-api-contract]
    bypass: null
    rationale: Adds optional fields to the closed preview schema and label/token bundles, plus a scoring module shared by Design, Review and ui-self-review.
  contract_id: visual-craft-20261205
  requirement_id: R-001
  approved_spec_path: ""
  approved_spec_hash: ""
  supersedes: null
  target_root: C:/Users/Admin/Documents/sdcorejs/sdcorejs-agent
  target_root_kind: sdcorejs-agent-authoring-repo
  owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  owner_repository_role: standalone
  owner_module_id: null
  execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
  track: workflow
  stack_profile: markdown-skill-pack
  profile_confidence: high
  source_requirement_context: "Conversation 2026-12-05: audit canvas 9WC77szqgxEiRdu832yzBJ; user selected scope option 1 (A + B + C)."
  acceptance_criteria_count: 11
  manual_criteria_count: 1
  non_goals:
    - No new public skill and no change to the uiux classification enum.
    - Craft score is not a Review or Ship gate.
    - No new font, icon pack, chart library or runtime dependency.
    - No change to approval gates or design-feedback-only selection semantics.
    - No release, version bump or tag.
  risks:
    - Conflict with the advisory-aesthetics principle and its tests.
    - Schema growth breaking old or localized consumers.
    - No browser available for thumbnail capture.
    - Large scope across three parts.
  assumptions:
    - A-001 local Playwright module available
    - A-002 consumers rely only on the published schema
    - A-003 canvas references are the accepted target
  redaction_applied: false
  approval:
    approved: false
    approved_at: null
    approval_source: explicit-user-choice
    instruction_reference: null
    document_review_performed: false
  change_control:
    revision: 1
    supersedes: null
    change_reason: null
```

</details>
