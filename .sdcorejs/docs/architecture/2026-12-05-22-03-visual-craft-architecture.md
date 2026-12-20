# Architecture - Visual craft - 2026-12-05 22:03

`draft` · revision 1 · gate `required` (`public-api-contract`) · track `workflow` · spec `spec-visual-craft-20261205-r1`

Chỉ ghi các quyết định mà ba đợt A, B, C có thể hiểu khác nhau nếu làm độc lập. Thứ tự file và task thuộc plan. Bản này đã sửa theo một lượt review architecture độc lập, chỉ đọc (1 blocker, 6 important, 5 minor; xem mục 7).

## 1. Gate và ownership

- Gate `required`, tín hiệu `public-api-contract`, lý do giữ nguyên từ spec đã duyệt.
- Owner: `github.com/sdcorejs/sdcorejs-agent` (standalone), đồng thời là execution host và integration owner. Không có repository con.

## 2. Hợp đồng công khai

### PC-001 · Preview input (cộng thêm, tùy chọn)

Phạm vi tương thích: **input của `createPatternPreview`**. Preview object và screen đã tạo trước đó vẫn bị từ chối là stale khi library revision đổi (`library.mjs:95`), như hiện nay; chỉ thumbnail có fallback HTML.

| Trường | Kiểu | Ràng buộc |
|---|---|---|
| `content.column_roles` | mảng enum `id \| text \| number \| date \| status \| person` | độ dài bằng `columns` |
| `content.status_tones` | map nhãn → `neutral \| info \| success \| warning \| danger` | ≤ 12 mục, nhãn 1–1000 ký tự |
| `content.navigation_icons` | mảng enum `inbox \| overview \| people \| reports \| settings \| files \| messages \| calendar \| catalog \| docs` | độ dài bằng `navigation` |
| `metrics[].delta`, `metrics[].delta_tone`, `metrics[].period` | chuỗi ≤ 40; enum `positive \| negative \| neutral`; chuỗi ≤ 120 | `delta_tone` chỉ đi cùng `delta` |
| `tokens.success/warning/danger/info` | màu hex | cùng validator màu hiện có |
| `labels.cancel/previous/results` | chuỗi | cùng validator label |

Quy tắc bắt buộc:

1. **Không** thêm khóa mới vào `DEFAULT_CONTENT`, `PREVIEW_LABELS`, `DEFAULT_TOKENS`, hay các danh sách `required` của `preview.schema.json` (`content`, `labels`, `metrics`). Chỉ mở rộng allow-list: content ở `library.mjs:104`, label ở `library.mjs:102`, token ở `library.mjs:60`. Ở `library.mjs:121`, tách allow-list của metric khỏi danh sách bắt buộc `[label, value]`.
2. **Chú thích theo lớp.** Mặc định của `column_roles`, `navigation_icons`, `status_tones` nằm trong một map riêng theo từng lớp (nền, website, sample của pattern). Một chú thích chỉ được áp khi mảng gốc nó chú thích (`columns`, `navigation`, `rows`) đến từ **cùng lớp** và input không ghi đè mảng đó. Input ghi đè `columns` mà không gửi `column_roles` thì chú thích kế thừa bị bỏ, không bị từ chối. Các ví dụ ghép cặp nhận chú thích giống nhau.
3. **Label tùy chọn** nằm trong map riêng `OPTIONAL_PREVIEW_LABELS`. Bản tiếng Anh chỉ được điền khi `input.labels` vắng mặt. Thiếu khóa nào thì renderer bỏ phần tử phụ thuộc khóa đó, ở mọi locale. `results` là nhãn danh từ, render dạng `<results>: 1–8 / 248` để không phụ thuộc trật tự từ.
4. **Token trạng thái** không vào `DEFAULT_TOKENS`. Renderer dùng các cặp chữ/nền tự đủ trong `CRAFT_STATUS_TONES`; theme hoặc dự án có thể ghi đè. Mỗi cặp đạt ≥ 4.5:1 dưới cả 7 theme (`project` và 6 theme có sẵn).
5. Renderer không bao giờ suy ra ngữ nghĩa từ nội dung chuỗi. Không có `status_tones` thì cột `status` render badge tone `neutral`. Icon là SVG stroke inline (CSP chặn data URI).

### PC-002 · API của `_refs/shared/visual-craft.mjs`

Module thuần, không import file nào. Lý do: `library.mjs` đọc file ngay khi import nên không thuần; digest chỉ quét thư mục visual-library (`library.mjs:44-56`), nên đặt module ở `_refs/shared` đã nằm ngoài digest. Renderer **không** import module này.

- `collectCraftRecords({ region, limit })`: hàm tự đủ (không closure), chạy qua Playwright `page.evaluate(collectCraftRecords, args)` như test hiện có, không chèn thẻ script. Vùng mặc định `.pp-main` cho pattern có shell, `.pp-frame` cho website. `limit` mặc định 2000 phần tử. Chỉ đọc DOM và computed style; không mạng, không storage, không ghi.
- Bản ghi phần tử: `{ path, tag, role, text_length, font_size_px, font_weight, line_height_px, color, background_color, padding_px[4], margin_px[4], gap_px[2], border_radius_px, height_px, left_px, right_px, text_align, tabular_nums, numeric_text, control, primary_action, icon, region }`.
- `scoreCraft(records, { scale = CRAFT_SCALE_FALLBACK })`: trả về điểm 0/1/2 cho các tiêu chí đo được theo `CRAFT_THRESHOLDS`, danh sách issue `{ rule_id, metric, observed, expected, path }` và các mục cần phán đoán.
- `combineCraftScore(measured, { scores, tropes })`: `scores` chỉ cho các mục phán đoán; `tropes` là mảng ID trong `CRAFT_TROPES`. Trả về tổng /16 và kết luận theo `CRAFT_THRESHOLDS.verdict`.
- Hằng số xuất ra: `CRAFT_SCALE_FALLBACK`, `CRAFT_DIMENSIONS`, `CRAFT_THRESHOLDS`, `CRAFT_TROPES`, `CRAFT_STATUS_TONES`. Input sai dạng ném `TypeError`; cùng input luôn cho cùng output.

### PC-003 · Rule, tiêu chí và bộ giá trị dự phòng

**Nguồn sự thật máy đọc được** là các hằng số của `visual-craft.mjs`. `craft.md` và `review-visual-craft.md` nhúng các giá trị đó trong khối JSON có rào; `styles.mjs` xuất hằng số mà nó dùng để sinh CSS. Một test kiểm ba nơi bằng nhau.

| Tiêu chí | Rule | Cách chấm |
|---|---|---|
| typography | UX-CRAFT-02 | đo P-TYPE |
| spacing | UX-CRAFT-04 | đo P-SPACE |
| alignment | UX-CRAFT-03 | đo P-ALIGN |
| color | UX-CRAFT-01 | đo P-COLOR |
| hierarchy-action | UX-CRAFT-07 | đo P-ACTION (đúng một nút chính mỗi vùng) + phán đoán thứ bậc |
| data | UX-CRAFT-05, UX-CRAFT-10 | phán đoán; badge status khi có `column_roles` được đo phụ |
| consistency | UX-CRAFT-09, UX-CRAFT-08 | đo P-COMP (chiều cao control mỗi toolbar, radius mỗi lớp, cỡ icon, card lồng card) |
| content | UX-CRAFT-06 | phán đoán |

Mỗi tiêu chí: 2 = đạt mọi ngưỡng; 1 = một chỉ số trong dải dung sai; 0 = còn lại. Kết luận: ≥ 14 `craft-ready`, 10–13 `polish`, ≤ 9 `rework`; có trope thì tổng tối đa 13.

Bộ dự phòng (px ở root 16px, renderer xuất ra rem để giữ phép thử phóng chữ 200%): cỡ chữ `12, 13, 14, 16, 24, 32`; cỡ display chỉ cho tiêu đề hero của website `40, 48, 56, 64, 72, 80` (tối đa một cỡ mỗi màn, không tính vào giới hạn 6 cỡ); bước spacing 4; radius `6, 8, 12`; một accent; năm tone trạng thái. Radius bổ sung chi tiết cho danh sách ví dụ của D-002, không đổi ý nghĩa của nó.

## 3. Ranh giới và chiều phụ thuộc

- **Đo và phán đoán:** probe chỉ báo số đo. Phân cấp, dữ liệu, nội dung do người review hoặc implementer phán đoán, kèm vùng và ảnh chụp.
- **Token dự án và bộ dự phòng:** có token thì đo theo thang của dự án; bộ dự phòng chỉ dùng khi không có token.
- **Phân loại finding (D-003), giữ nguyên `review-contract.mjs`:**
  - Che dữ liệu hoặc hành động → `functional` (dimension `code`); chữ quá nhỏ hoặc tương phản → `accessibility`.
  - Lệch token hoặc quy ước **đã chấp nhận** → `convention` (dimension `consistency`), `finding_kind: CONVENTION_VIOLATION` cùng đủ trường của consistency contract. Với review hẹp thì thêm `affects_requested_dimension`.
  - Lệch giá trị chỉ **quan sát được**, chưa chấp nhận → `aesthetic`; có thể kèm `CONVENTION_CANDIDATE`.
  - `aesthetic` và `functional` chỉ hợp lệ khi review yêu cầu `code`, `ALL` hoặc `site-audit`; `aesthetic` giữ trần Minor/Low/Info.
- Chiều phụ thuộc: `review-visual-craft.md` → `craft.md`; `ui-self-review.md` và skill review → `review-visual-craft.md`; Design → `craft.md` + `review-visual-craft.md`; test visual-library → `visual-craft.mjs`. Renderer và `visual-craft.mjs` không import nhau.

## 4. Chủ sở hữu dữ liệu và trạng thái

| Đối tượng | Chủ |
|---|---|
| Định nghĩa rule (văn bản) | `_refs/design/uiux/craft.md` |
| Hằng số thang, tiêu chí, ngưỡng, trope, tone | `_refs/shared/visual-craft.mjs` |
| Rubric và ánh xạ finding (văn bản) | `_refs/shared/review-visual-craft.md` |
| Giá trị render mặc định | `styles.mjs`, buộc bằng hằng số của `visual-craft.mjs` qua test |
| Điểm của một lần review | bằng chứng tạm của phiên; không lưu vào artifact đã duyệt |

## 5. Invariants và nghĩa vụ xác minh

- INV-001 · Review chỉ đọc, `aesthetic` không chặn.
- INV-002 · Cổng duyệt và ngữ nghĩa `design-feedback-only` giữ nguyên.
- INV-003 · Nguồn skill và ref chỉ tiếng Anh.

VAL-001 → VAL-009 trong khối dữ liệu gắn từng nghĩa vụ với AC. VAL-004 (đo trong trình duyệt) chạy qua lệnh tùy chọn `npm run test:e2e:design-browser`, không nằm trong suite chính; thiếu trình duyệt thì báo `NOT RUN`, không báo pass.

## 6. Tương thích, merge và rollback

- Mọi thay đổi hợp đồng là cộng thêm cho input của `createPatternPreview`.
- **Thumbnail thuộc suite chính:** `design-thumbnails.test.mjs:96-101` đòi mọi thumbnail mặc định khớp revision hiện hành. Đợt B (renderer) chỉ merge được khi đã chụp lại đủ 42 thumbnail. Nếu A-001 sai (không có module Playwright), đợt B bị chặn merge; đợt A và C vẫn merge độc lập vì không đụng thư mục visual-library.
- Rollback = revert commit; không có migration dữ liệu.

## 7. Kết quả review architecture độc lập

Đã sửa: tầng chú thích (blocker), những gì không được thêm vào DEFAULT_* và `required`, tone dưới theme tối, thumbnail chặn merge, hợp đồng chấm điểm máy đọc được, đơn vị và ngoại lệ display, quy tắc phân loại của D-003, lý do digest, cách gọi collector dưới CSP, VAL-004 là tùy chọn, phạm vi tương thích, bộ dự phòng so với spec.

<details>
<summary>architecture_context</summary>

```yaml
architecture_context:
  schema_version: 1
  source: sdcorejs-architecture
  contract_id: visual-craft-20261205
  requirement_id: R-001
  approved_spec_reference:
    repository_id: github.com/sdcorejs/sdcorejs-agent
    artifact_id: spec-visual-craft-20261205-r1
    artifact_kind: spec
    revision: 719ee8224d8474fa62d53f884a7f9de8b262de2a
    approval_hash: sha256:v1:24e1bc5cc4ea2ebc578361680288a06766aa1f224c93853ab37c53ea1a6780e9
  approved_architecture_path: ""
  approved_architecture_hash: ""
  owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  owner_module_id: null
  execution_host_repository_id: github.com/sdcorejs/sdcorejs-agent
  integration_owner_repository_id: github.com/sdcorejs/sdcorejs-agent
  trigger:
    required: true
    signals: [public-api-contract]
    rationale: Adds optional fields to the closed preview schema and label/token bundles, plus a scoring module shared by Design, Review and ui-self-review.
  invariants:
    - id: INV-001
      statement: Review stays read-only and aesthetic findings never block.
      scope: sdcorejs-review, ui-self-review and review-contract.mjs
      owner: sdcorejs-review
      rationale: Craft findings reuse existing classifications per D-003.
      verification_method: review-contract.mjs unchanged; sample craft findings per classification pass evaluateReviewContract and an Important aesthetic finding is rejected.
      requirement_refs: [R-006]
      decision_refs: [D-003]
    - id: INV-002
      statement: Approval gates and design-feedback-only visual selection semantics remain unchanged.
      scope: sdcorejs-design, visual-library and visual companion
      owner: sdcorejs-design
      rationale: Craft scores are self-review evidence, not approval.
      verification_method: visual-offer, design-handoff-contract and design-visual-library tests pass.
      requirement_refs: [R-002, R-003]
      decision_refs: [D-005]
    - id: INV-003
      statement: Reusable skill and ref source stays English-only and locale-neutral.
      scope: skills/** and _refs/**
      owner: integration owner
      rationale: Pack source language rule from CLAUDE.md.
      verification_method: English-only and mirror checks in the repository suite.
      requirement_refs: [R-008]
      decision_refs: [D-001]
  boundaries:
    - id: B-001
      statement: The probe reports measurements only; hierarchy, data presentation and content realism are judgement items that cite region and capture.
      invariant_refs: [INV-001]
    - id: B-002
      statement: Measurements compare against project tokens when present; the fallback scale applies only without tokens.
      invariant_refs: [INV-001]
    - id: B-003
      statement: Annotation defaults apply only when their base array comes from the same defaults layer and is not overridden by input.
      invariant_refs: [INV-002]
    - id: B-004
      statement: The renderer and visual-craft.mjs never import each other; visual-craft.mjs imports nothing.
      invariant_refs: [INV-002]
  dependency_directions:
    - from: _refs/shared/review-visual-craft.md
      to: _refs/design/uiux/craft.md
      rationale: Rubric dimensions reference craft rule IDs only.
      invariant_refs: [INV-001]
    - from: _refs/shared/ui-self-review.md and skills/shared/workflow/review.md
      to: _refs/shared/review-visual-craft.md
      rationale: Review consumers load the rubric for UI scope only.
      invariant_refs: [INV-001]
    - from: visual-library tests
      to: _refs/shared/visual-craft.mjs
      rationale: Renderer output and exported scale constants are checked by the shared probe and constants; the renderer itself does not import the probe.
      invariant_refs: [INV-002]
  data_state_owners:
    - subject: craft rule text
      owner_repository_id: github.com/sdcorejs/sdcorejs-agent
      owner_path: _refs/design/uiux/craft.md
      invariant_refs: [INV-003]
    - subject: machine-readable scale, dimensions, thresholds, tropes and status tones
      owner_repository_id: github.com/sdcorejs/sdcorejs-agent
      owner_path: _refs/shared/visual-craft.mjs
      invariant_refs: [INV-001]
    - subject: rubric text and finding mapping
      owner_repository_id: github.com/sdcorejs/sdcorejs-agent
      owner_path: _refs/shared/review-visual-craft.md
      invariant_refs: [INV-001]
  public_contracts:
    - id: PC-001
      kind: api
      statement: Optional createPatternPreview inputs column_roles, status_tones, navigation_icons, metric delta, delta_tone and period, optional status tokens and cancel/previous/results labels. Nothing is added to DEFAULT_CONTENT, PREVIEW_LABELS, DEFAULT_TOKENS or schema required lists; only allow-lists grow.
      owner: sdcorejs-design (visual-library)
      compatibility: Inputs without the new fields keep validating and rendering; inherited annotations are dropped when their base array is overridden; localized bundles without new labels omit dependent elements. Previously created preview objects and screens stay stale on revision change as today.
      migration: None required; the library revision changes through the existing digest.
      invariant_refs: [INV-002]
    - id: PC-002
      kind: api
      statement: visual-craft.mjs exports collectCraftRecords, scoreCraft, combineCraftScore and the constants CRAFT_SCALE_FALLBACK, CRAFT_DIMENSIONS, CRAFT_THRESHOLDS, CRAFT_TROPES and CRAFT_STATUS_TONES; pure, deterministic, TypeError on malformed input, no imports.
      owner: shared refs (integration owner)
      compatibility: New module; no existing consumer changes behavior.
      migration: None; consumers opt in by loading the rubric for UI scope.
      invariant_refs: [INV-001]
    - id: PC-003
      kind: api
      statement: Rule IDs UX-CRAFT-01 to UX-CRAFT-10, the eight-dimension mapping and the fallback scale come from the visual-craft.mjs constants; craft.md, review-visual-craft.md and styles.mjs embed equal values.
      owner: sdcorejs-design (uiux knowledge)
      compatibility: New rule namespace; existing UX-* rule IDs are unchanged.
      migration: None; the uiux catalog gains one reference entry.
      invariant_refs: [INV-003]
  security_trust_boundaries: []
  cross_repository_integration: []
  adopted_decision_refs: [D-002, D-003, D-004, D-005, D-006]
  deferred_decision_refs: []
  assumption_refs: [A-001, A-002, A-003]
  validation_obligations:
    - id: VAL-001
      expected_proof: Old examples and old localized createPatternPreview inputs validate and render; unknown enums, length mismatches and delta_tone without delta are rejected; an override of columns drops inherited column_roles; localized bundles missing new labels emit no English.
      owner: design-visual-library tests
      acceptance_criterion_refs: [AC-006]
      invariant_refs: [INV-002]
    - id: VAL-002
      expected_proof: Fixture records yield identical scores across runs; malformed input throws TypeError; collectCraftRecords source contains no fetch, XMLHttpRequest, storage or write calls; visual-craft.mjs has no import statements.
      owner: visual-craft tests
      acceptance_criterion_refs: [AC-009]
      invariant_refs: [INV-001]
    - id: VAL-003
      expected_proof: The fenced JSON in craft.md and review-visual-craft.md and the styles.mjs exported scale equal the visual-craft.mjs constants.
      owner: visual-craft and uiux-knowledge tests
      acceptance_criterion_refs: [AC-001, AC-002]
      invariant_refs: [INV-003]
    - id: VAL-004
      expected_proof: Default op-list, op-dashboard, op-form and op-detail previews at 1280px meet the measured thresholds via npm run test:e2e:design-browser, reported NOT RUN when no browser is available.
      owner: design browser test
      acceptance_criterion_refs: [AC-004, AC-005]
      invariant_refs: [INV-002]
    - id: VAL-005
      expected_proof: review-contract.mjs is unchanged; one sample craft finding per classification passes evaluateReviewContract and an Important aesthetic finding is rejected.
      owner: review-contract and uiux-knowledge tests
      acceptance_criterion_refs: [AC-008]
      invariant_refs: [INV-001]
    - id: VAL-006
      expected_proof: All 42 thumbnails are recaptured against the new library revision before wave B merges, and the full repository suite passes after mirror sync.
      owner: integration owner
      acceptance_criterion_refs: [AC-007, AC-010]
      invariant_refs: [INV-003]
    - id: VAL-007
      expected_proof: Every CRAFT_STATUS_TONES text/background pair reaches at least 4.5 to 1 under the project theme and all six shipped themes.
      owner: design-visual-library tests
      acceptance_criterion_refs: [AC-005]
      invariant_refs: [INV-002]
    - id: VAL-008
      expected_proof: Design guidance documents the render, probe, score and fix loop with the 14 of 16 threshold, two rounds and the browser limitation.
      owner: design contract test
      acceptance_criterion_refs: [AC-003]
      invariant_refs: [INV-002]
    - id: VAL-009
      expected_proof: A reviewer compares rendered op-list, op-dashboard, op-form and op-detail at 1280px and 390px with the canvas references and records a rubric score of at least 14 with captures.
      owner: reviewer
      acceptance_criterion_refs: [AC-011]
      invariant_refs: [INV-002]
  profile_sections:
    frontend_architecture_ref: null
    agent_architecture_ref: null
  change_control:
    revision: 1
    supersedes: null
```

</details>
